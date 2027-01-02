"""Reproduce a fictional archive record observation at two cutoffs."""
import json
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-effect-finality"))
from review import CONTRACT, OBSERVATION, contract_digest, review  # noqa: E402
from agenda_intelligence.effect_acceptance import EXPECTATION, OBSERVATION as SNAPSHOT  # noqa: E402


def run(binding):
    scope = {"operation_id": binding["delivery_id"], "effect_kind": "report_archived",
             "target_ref": "fictional-review-queue"}
    digest = binding["delivery_sha256"]
    contract = {
        "schema": CONTRACT,
        "expectation": {"schema": EXPECTATION, "scope": scope,
                        "expected_effect": "exactly_one", "effect_fingerprint": digest},
        "provider_ref": "fictional-archive-provider", "source_ref": "fictional-sqlite-log",
        "finality_basis": "declared_bounded_late_commit",
        "window_start_tick": 0, "submission_closed_tick": 4, "max_late_commit_ticks": 6,
    }

    def observe(schedule, cutoff):
        # Fixed scenario events, not inferred from the expectation.
        with closing(sqlite3.connect(":memory:")) as ledger:
            ledger.execute("CREATE TABLE records (id TEXT PRIMARY KEY, tick INTEGER, digest TEXT)")
            ledger.executemany("INSERT INTO records VALUES (?, ?, ?)", schedule)
            ledger.commit()
            rows = [{"record_id": rec, "effect_fingerprint": value, **scope}
                    for rec, value in ledger.execute(
                        "SELECT id, digest FROM records WHERE tick BETWEEN 0 AND ? ORDER BY id", (cutoff,))]
        result = review(contract, {
            "schema": OBSERVATION, "contract_sha256": contract_digest(contract),
            "provider_ref": contract["provider_ref"], "source_ref": contract["source_ref"],
            "submission_state": "closed", "closed_at_tick": 4, "snapshot_tick": cutoff,
            "covered_from_tick": 0, "covered_through_tick": cutoff,
            "effect_observation": {"schema": SNAPSHOT, "scope": scope,
                                   "status": "complete", "records": rows},
        })
        return {"cutoff": cutoff, "observed_records": len(rows), "review": result}

    first = ("record-1", 2, digest)
    late = ("record-2", 8, digest)
    return {"early_duplicate_scenario": observe([first, late], 5),
            "terminal_duplicate_scenario": observe([first, late], 10),
            "terminal_single_control": observe([first], 10)}


if __name__ == "__main__":
    print(json.dumps(run(json.load(sys.stdin)), sort_keys=True))
