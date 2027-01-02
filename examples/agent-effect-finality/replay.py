"""Original synthetic event schedule; compare a snapshot and bounded terminal evidence."""

import json
import sqlite3
from contextlib import closing
from hashlib import sha256

from review import CONTRACT, OBSERVATION, contract_digest, review

from agenda_intelligence.effect_acceptance import EXPECTATION
from agenda_intelligence.effect_acceptance import OBSERVATION as SNAPSHOT

SCOPE = {"operation_id": "synthetic-ticket-01", "effect_kind": "ticket_created", "target_ref": "fictional-queue"}
FINGERPRINT = sha256(b"priority=1").hexdigest()
MATCH = "matches_supplied_finality_contract"
HOLD = "review_required"


def make_contract(policy):
    # Clock ticks are a single declared logical coordinate system, not
    # wall-clock time. The fictional provider stops accepting submissions
    # at tick 4 and may commit existing submissions for another 6 ticks.
    return {
        "schema": CONTRACT,
        "expectation": {
            "schema": EXPECTATION,
            "scope": dict(SCOPE),
            "expected_effect": policy,
            "effect_fingerprint": FINGERPRINT if policy == "exactly_one" else None,
        },
        "provider_ref": "synthetic-provider",
        "source_ref": "synthetic-sqlite-ledger",
        "finality_basis": "declared_bounded_late_commit",
        "window_start_tick": 0,
        "submission_closed_tick": 4,
        "max_late_commit_ticks": 6,
    }


def export_snapshot(
    contract, commits, tick, *, status="complete", closure="closed", covered_from=0, covered_through=None
):
    """Independent in-memory ledger: scripted commits, then export at cutoff."""
    # The expected number of rows is NOT used to populate the ledger.
    # Commits come from an independent scripted scenario.
    through = tick if covered_through is None else covered_through
    with closing(sqlite3.connect(":memory:")) as ledger:
        ledger.execute("CREATE TABLE effects (record_id TEXT PRIMARY KEY, committed_tick INTEGER, payload TEXT)")
        ledger.executemany("INSERT INTO effects VALUES (?, ?, ?)", commits)
        rows = [
            {**SCOPE, "record_id": record_id, "effect_fingerprint": sha256(payload.encode("utf-8")).hexdigest()}
            for record_id, payload in ledger.execute(
                "SELECT record_id, payload FROM effects WHERE committed_tick BETWEEN ? AND ? ORDER BY record_id",
                (covered_from, through),
            )
        ]
    return {
        "schema": OBSERVATION,
        "contract_sha256": contract_digest(contract),
        "provider_ref": contract["provider_ref"],
        "source_ref": contract["source_ref"],
        "submission_state": closure,
        "closed_at_tick": contract["submission_closed_tick"] if closure == "closed" else None,
        "snapshot_tick": tick,
        "covered_from_tick": covered_from,
        "covered_through_tick": through,
        "effect_observation": {
            "schema": SNAPSHOT,
            "scope": dict(SCOPE),
            "status": status,
            "records": rows if status != "unavailable" else None,
        },
    }


FIRST = ("r1", 2, "priority=1")
LATE = ("r2", 8, "priority=1")
AT_BOUND = ("r3", 10, "priority=1")


def run():
    one, none = make_contract("exactly_one"), make_contract("none")
    cases = [
        ("single_at_early_cutoff", one, export_snapshot(one, (FIRST, LATE), 5), HOLD),
        ("late_duplicate_at_bound", one, export_snapshot(one, (FIRST, LATE), 10), HOLD),
        ("absence_at_early_cutoff", none, export_snapshot(none, (LATE,), 5), HOLD),
        ("late_effect_at_bound", none, export_snapshot(none, (LATE,), 10), HOLD),
        ("one_at_bound", one, export_snapshot(one, (FIRST,), 10), MATCH),
        ("late_single_at_bound", one, export_snapshot(one, (AT_BOUND,), 10), MATCH),
        ("absence_at_bound", none, export_snapshot(none, (), 10), MATCH),
        ("still_pending", one, export_snapshot(one, (FIRST,), 10, closure="pending"), HOLD),
        ("partial_export", one, export_snapshot(one, (FIRST,), 10, status="partial"), HOLD),
        ("unavailable_export", none, export_snapshot(none, (), 10, status="unavailable"), HOLD),
        ("stale_coverage", one, export_snapshot(one, (FIRST,), 12, covered_through=5), HOLD),
        ("coverage_starts_late", one, export_snapshot(one, (FIRST,), 10, covered_from=1), HOLD),
    ]
    results = []
    for name, contract, observed, expected in cases:
        result = review(contract, observed)
        assert result["outcome"] == expected, (name, result)
        assert result["actual_finality"] == "not_assessed"
        assert result["retry_allowed"] is False and result["release_allowed"] is False
        results.append({"scenario": name, **result})
    return results


if __name__ == "__main__":
    for result in run():
        print(json.dumps(result, sort_keys=True))
