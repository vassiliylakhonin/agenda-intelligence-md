"""Exercise the offline finality example, not a deployed provider."""

import copy
import hashlib
import json
import os
import re
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from agenda_intelligence.effect_acceptance import EXPECTATION, OBSERVATION

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples" / "agent-effect-finality"
CODE = runpy.run_path(str(EXAMPLE / "review.py"))
review = CODE["review"]
contract_digest = CODE["contract_digest"]
BASE = {
    "schema": CODE["CONTRACT"],
    "expectation": {
        "schema": EXPECTATION,
        "scope": {"operation_id": "op", "effect_kind": "test", "target_ref": "queue"},
        "expected_effect": "exactly_one",
        "effect_fingerprint": hashlib.sha256(b"test").hexdigest(),
    },
    "provider_ref": "provider",
    "source_ref": "ledger",
    "finality_basis": "declared_bounded_late_commit",
    "window_start_tick": 2,
    "submission_closed_tick": 5,
    "max_late_commit_ticks": 6,
}
MATCH = "matches_supplied_finality_contract"
HOLD = "review_required"


def observation(contract=BASE):
    scope = contract["expectation"]["scope"]
    return {
        "schema": CODE["OBSERVATION"],
        "contract_sha256": contract_digest(contract),
        "provider_ref": contract["provider_ref"],
        "source_ref": contract["source_ref"],
        "submission_state": "closed",
        "closed_at_tick": contract["submission_closed_tick"],
        "snapshot_tick": 11,
        "covered_from_tick": 2,
        "covered_through_tick": 11,
        "effect_observation": {
            "schema": OBSERVATION,
            "scope": copy.deepcopy(scope),
            "status": "complete",
            "records": [{**scope, "record_id": "r1", "effect_fingerprint": BASE["expectation"]["effect_fingerprint"]}],
        },
    }


class TestEffectFinalityExample(unittest.TestCase):
    def assert_safe(self, result, outcome, finding=None):
        self.assertEqual(result["outcome"], outcome)
        self.assertEqual(result["actual_finality"], "not_assessed")
        self.assertEqual(result["authenticity"], "not_assessed")
        self.assertEqual(result["authorization"], "not_assessed")
        self.assertIs(result["retry_allowed"], False)
        self.assertIs(result["release_allowed"], False)
        self.assertIs(result["human_review_required"], True)
        if finding:
            self.assertIn(finding, result["findings"])

    def test_bound_and_broader_valid_coverage(self):
        for updates in [{}, {"covered_from_tick": 0}, {"snapshot_tick": 14, "covered_through_tick": 14}]:
            with self.subTest(updates):
                self.assert_safe(review(BASE, {**observation(), **updates}), MATCH)

    def test_zero_margin_and_no_effect(self):
        contract = copy.deepcopy(BASE)
        contract["max_late_commit_ticks"] = 0
        contract["expectation"].update(expected_effect="none", effect_fingerprint=None)
        observed = observation(contract)
        observed["covered_through_tick"] = 5
        observed["snapshot_tick"] = 5
        observed["effect_observation"]["records"] = []
        self.assert_safe(review(contract, observed), MATCH)

    def test_unknown_bounds_and_invalid_contracts(self):
        for updates in [
            {"finality_basis": "unbounded"},
            {"window_start_tick": 6},
            {"max_late_commit_ticks": -1},
            {"max_late_commit_ticks": True},
            {"max_late_commit_ticks": 1.5},
            {"max_late_commit_ticks": 2**53},
            {"submission_closed_tick": 2**53 - 1},
            {"provider_ref": ""},
            {"extra": "untrusted"},
            {"expectation": None},
        ]:
            with self.subTest(updates):
                self.assert_safe(review({**BASE, **updates}, observation()), HOLD, "invalid_finality_contract")

    def test_pending_or_unknown_closure_is_not_final(self):
        for state in ("pending", "unknown"):
            with self.subTest(state):
                result = review(BASE, {**observation(), "submission_state": state, "closed_at_tick": None})
                self.assert_safe(result, HOLD, "submission_closure_not_established")
                self.assertEqual(result["snapshot_review"]["outcome"], "one_effect_matches_supplied_expectation")

    def test_closure_timestamp_must_match_declared_boundary(self):
        self.assert_safe(review(BASE, {**observation(), "closed_at_tick": 9}), HOLD, "submission_closure_tick_mismatch")
        for updates in [{"closed_at_tick": 12}, {"closed_at_tick": None}, {"submission_state": "unknown"}]:
            with self.subTest(updates):
                self.assert_safe(review(BASE, {**observation(), **updates}), HOLD, "invalid_finality_observation")

    def test_coverage_start_and_end_fail_independently(self):
        for updates, finding in [
            ({"covered_from_tick": 3}, "coverage_starts_after_window"),
            ({"covered_through_tick": 10}, "coverage_ends_before_terminal_bound"),
            ({"snapshot_tick": 30, "covered_through_tick": 10}, "coverage_ends_before_terminal_bound"),
        ]:
            with self.subTest(updates):
                self.assert_safe(review(BASE, {**observation(), **updates}), HOLD, finding)

    def test_invalid_observation_shape_and_ticks(self):
        for updates in [
            {"snapshot_tick": 10},
            {"covered_through_tick": 1},
            {"covered_from_tick": False},
            {"covered_through_tick": 11.0},
            {"snapshot_tick": 2**53},
            {"submission_state": "completed"},
            {"source_ref": ""},
            {"unknown_field": True},
        ]:
            with self.subTest(updates):
                self.assert_safe(review(BASE, {**observation(), **updates}), HOLD, "invalid_finality_observation")
        self.assert_safe(review(BASE, {}), HOLD, "invalid_finality_observation")
        self.assert_safe(review(BASE, None), HOLD, "finality_observation_unavailable")

    def test_digest_scope_and_source_binding(self):
        for updates in [{"provider_ref": "other"}, {"source_ref": "other"}]:
            with self.subTest(updates):
                self.assert_safe(
                    review(BASE, {**observation(), **updates}), HOLD, "observation_provider_or_source_mismatch"
                )
        self.assert_safe(
            review({**BASE, "submission_closed_tick": 4}, observation()), HOLD, "finality_contract_mismatch"
        )
        self.assert_safe(review(BASE, {**observation(), "contract_sha256": ""}), HOLD, "finality_contract_mismatch")
        self.assertEqual(contract_digest(dict(reversed(list(BASE.items())))), contract_digest(BASE))
        wrong_scope = observation()
        wrong_scope["effect_observation"]["scope"]["operation_id"] = "different"
        result = review(BASE, wrong_scope)
        self.assert_safe(result, HOLD, "snapshot_review_required")
        self.assertIn("observation_scope_mismatch", result["snapshot_review"]["findings"])

    def test_v1_invalid_partial_unavailable_and_mismatch_still_hold(self):
        for status in ("partial", "unavailable", "invalid"):
            observed = observation()
            observed["effect_observation"]["status"] = status
            if status == "unavailable":
                observed["effect_observation"]["records"] = None
            self.assert_safe(review(BASE, observed), HOLD, "snapshot_review_required")
        for change in ("duplicate", "missing", "wrong"):
            observed = observation()
            records = observed["effect_observation"]["records"]
            if change == "duplicate":
                records.append({**records[0], "record_id": "r2"})
            elif change == "missing":
                records.clear()
            else:
                records[0]["effect_fingerprint"] = "0" * 64
            self.assert_safe(review(BASE, observed), HOLD, "snapshot_review_required")

    def test_cli_real_entry_point(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            contract_file, observation_file = root / "contract.json", root / "observation.json"
            contract_file.write_text(json.dumps(BASE), encoding="utf-8")
            observation_file.write_text(json.dumps(observation()), encoding="utf-8")
            command = [sys.executable, str(EXAMPLE / "review.py"), "--contract", str(contract_file)]

            def run_command(*args):
                result = subprocess.run(
                    [*command, *args],
                    env={**os.environ, "PYTHONPATH": str(ROOT / "src")},
                    capture_output=True,
                    text=True,
                    check=False,
                    timeout=20,
                )
                return result.returncode, json.loads(result.stdout)

            code, result = run_command("--observation", str(observation_file))
            self.assertEqual(code, 0)
            self.assert_safe(result, MATCH)
            code, result = run_command()
            self.assertEqual(code, 1)
            self.assert_safe(result, HOLD, "finality_observation_unavailable")
            observation_file.write_text('{"schema":"duplicate","schema":"member"}', encoding="utf-8")
            code, result = run_command("--observation", str(observation_file))
            self.assertEqual(code, 1)
            self.assert_safe(result, HOLD, "finality_observation_input_unreadable")
            contract_file.write_text(" " * (1024 * 1024 + 1), encoding="utf-8")
            code, result = run_command()
            self.assertEqual(code, 1)
            self.assert_safe(result, HOLD, "finality_contract_input_unreadable")

    def test_documented_contract_and_observation_match(self):
        blocks = re.findall(r"```json\n(.*?)\n```", (EXAMPLE / "README.md").read_text(encoding="utf-8"), re.S)
        self.assertEqual(len(blocks), 2)
        contract, observed = map(json.loads, blocks)
        self.assertEqual(contract_digest(contract), observed["contract_sha256"])
        self.assert_safe(review(contract, observed), MATCH)

    def test_scripted_sqlite_replay(self):
        completed = subprocess.run(
            [sys.executable, str(EXAMPLE / "replay.py")],
            env={**os.environ, "PYTHONPATH": str(ROOT / "src")},
            capture_output=True,
            text=True,
            check=True,
            timeout=20,
        )
        cases = {row["scenario"]: row for row in map(json.loads, completed.stdout.splitlines())}
        self.assertEqual(len(cases), 12)
        self.assertEqual(sum(row["outcome"] == MATCH for row in cases.values()), 3)
        for scenario in ("single_at_early_cutoff", "absence_at_early_cutoff"):
            self.assert_safe(cases[scenario], HOLD, "coverage_ends_before_terminal_bound")
        self.assertEqual(
            cases["single_at_early_cutoff"]["snapshot_review"]["outcome"], "one_effect_matches_supplied_expectation"
        )
        self.assertEqual(
            cases["absence_at_early_cutoff"]["snapshot_review"]["outcome"], "no_effect_in_supplied_observation"
        )
        self.assertIn("duplicate_effect", cases["late_duplicate_at_bound"]["snapshot_review"]["findings"])
        self.assertIn("effect_when_none_expected", cases["late_effect_at_bound"]["snapshot_review"]["findings"])
        for scenario in ("one_at_bound", "late_single_at_bound", "absence_at_bound"):
            self.assert_safe(cases[scenario], MATCH)
