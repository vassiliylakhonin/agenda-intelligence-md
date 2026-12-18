import hashlib
import io
import json
import sqlite3
import unittest
from contextlib import closing, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from agenda_intelligence.effect_acceptance import (
    EXPECTATION,
    MAX_BYTES,
    OBSERVATION,
    main,
    review,
)

SCOPE = {"operation_id": "demo-op-01", "effect_kind": "ticket_created", "target_ref": "demo-queue"}


def fingerprint(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def expected(policy="exactly_one"):
    return {
        "schema": EXPECTATION,
        "scope": dict(SCOPE),
        "expected_effect": policy,
        "effect_fingerprint": fingerprint("priority=1") if policy == "exactly_one" else None,
    }


def sqlite_observation(*rows):
    with closing(sqlite3.connect(":memory:")) as sink:
        sink.row_factory = sqlite3.Row
        sink.execute(
            "CREATE TABLE effects (record_id TEXT, operation_id TEXT, effect_kind TEXT, target_ref TEXT, value TEXT)"
        )
        sink.executemany("INSERT INTO effects VALUES (?, ?, ?, ?, ?)", rows)
        records = []
        for sql_row in sink.execute("SELECT * FROM effects ORDER BY record_id"):
            row = dict(sql_row)
            row["effect_fingerprint"] = fingerprint(row.pop("value"))
            records.append(row)
    return {"schema": OBSERVATION, "scope": dict(SCOPE), "status": "complete", "records": records}


ONE = ("row-1", *SCOPE.values(), "priority=1")
DUPLICATE = ("row-2", *SCOPE.values(), "priority=1")
FOREIGN = ("row-3", "other-op", SCOPE["effect_kind"], SCOPE["target_ref"], "priority=1")
WRONG_TARGET = ("row-4", SCOPE["operation_id"], SCOPE["effect_kind"], "other-queue", "priority=1")
WRONG_EFFECT = ("row-5", SCOPE["operation_id"], "ticket_closed", SCOPE["target_ref"], "priority=1")
WRONG_VALUE = ("row-6", *SCOPE.values(), "priority=2")


class TestEffectAcceptance(unittest.TestCase):
    def test_independent_sqlite_observation(self):
        for policy, rows, outcome, findings in [
            ("exactly_one", (ONE,), "one_effect_matches_supplied_expectation", []),
            ("exactly_one", (), "review_required", ["expected_effect_not_observed"]),
            ("none", (), "no_effect_in_supplied_observation", []),
            ("none", (ONE,), "review_required", ["effect_when_none_expected"]),
            ("exactly_one", (ONE, DUPLICATE), "review_required", ["duplicate_effect"]),
            ("exactly_one", (ONE, ONE), "review_required", ["duplicate_effect"]),
            ("exactly_one", (WRONG_TARGET,), "review_required", ["record_scope_mismatch"]),
            ("exactly_one", (WRONG_EFFECT,), "review_required", ["record_scope_mismatch"]),
            ("exactly_one", (WRONG_VALUE,), "review_required", ["record_effect_mismatch"]),
            (
                "exactly_one",
                (ONE, DUPLICATE, FOREIGN),
                "review_required",
                ["record_scope_mismatch", "duplicate_effect"],
            ),
        ]:
            with self.subTest(policy=policy, rows=rows):
                result = review(expected(policy), sqlite_observation(*rows))
                self.assertEqual(result["outcome"], outcome)
                self.assertEqual(result["findings"], findings)
                self.assertEqual(result["authenticity"], "not_assessed")
                self.assertEqual(result["authorization"], "not_assessed")
                self.assertNotIn("demo-op-01", str(result))

    def test_no_observation_is_not_observed_absence(self):
        unavailable = {"schema": OBSERVATION, "scope": SCOPE, "status": "unavailable", "records": None}
        self.assertEqual(review(expected("none"), None)["findings"], ["observation_unavailable"])
        self.assertEqual(review(expected("none"), unavailable)["findings"], ["observation_unavailable"])
        malformed = {**unavailable, "records": []}
        self.assertEqual(review(expected("none"), malformed)["findings"], ["invalid_observation"])

    def test_partial_observation_never_accepts_presence_or_absence(self):
        for policy, rows in [("none", ()), ("exactly_one", (ONE,))]:
            observed = sqlite_observation(*rows)
            observed["status"] = "partial"
            self.assertEqual(review(expected(policy), observed)["findings"], ["observation_partial"])

    def test_empty_observation_must_match_requested_scope(self):
        observed = sqlite_observation()
        observed["scope"]["target_ref"] = "other-queue"
        self.assertEqual(review(expected("none"), observed)["findings"], ["observation_scope_mismatch"])

    def test_malformed_and_agent_self_report_fail_closed(self):
        unexpected = sqlite_observation(ONE)
        unexpected["records"][0]["status"] = "completed"
        self.assertEqual(review(expected(), unexpected)["findings"], ["invalid_observation"])
        wrong_policy = {**expected(), "expected_effect": True}
        self.assertEqual(review(wrong_policy, sqlite_observation(ONE))["findings"], ["invalid_expectation"])

    def test_malformed_or_missing_fingerprint_fails_closed(self):
        observation = sqlite_observation(ONE)
        observation["records"][0].pop("effect_fingerprint")
        self.assertEqual(review(expected(), observation)["findings"], ["invalid_observation"])
        wrong_hash = {**expected(), "effect_fingerprint": fingerprint("priority=1").upper()}
        self.assertEqual(review(wrong_hash, sqlite_observation(ONE))["findings"], ["invalid_expectation"])
        bad_none = {**expected(), "expected_effect": "none"}
        self.assertEqual(review(bad_none, sqlite_observation())["findings"], ["invalid_expectation"])

    def test_actual_langgraph_replay_summary_is_not_a_row_export(self):
        summary = {
            "agent_report": "completed",
            "approved_fixture": True,
            "attempts": 2,
            "deduplicating_sink": True,
            "factuality": "not_assessed",
            "findings": [],
            "observed_rows": 1,
            "result": "synthetic_effect_correlated",
            "scenario": "idempotent_sink",
        }
        self.assertEqual(review(expected(), summary)["findings"], ["invalid_observation"])

    def test_cli_exit_codes_and_ambiguous_input(self):
        for payload, status, findings in [
            (json.dumps(sqlite_observation(ONE)), 0, []),
            (json.dumps(sqlite_observation(ONE, DUPLICATE)), 1, ["duplicate_effect"]),
            ('{"status":"complete","status":"unavailable"}', 1, ["observation_input_unreadable"]),
            (" " * (MAX_BYTES + 1), 1, ["observation_input_unreadable"]),
        ]:

            def open_input(path, mode):
                self.assertEqual(mode, "rb")
                value = json.dumps(expected()) if path.name == "expect.json" else payload
                return io.BytesIO(value.encode("utf-8"))

            out = io.StringIO()
            with patch.object(Path, "open", open_input), redirect_stdout(out):
                code = main(["--expectation", "expect.json", "--observation", "observe.json"])
            self.assertEqual(code, status)
            self.assertEqual(json.loads(out.getvalue())["findings"], findings)
