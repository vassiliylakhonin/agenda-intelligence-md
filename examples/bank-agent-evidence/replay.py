"""Offline replay of fictional, separately supplied workflow and executor records."""

import json
from copy import deepcopy

from agenda_intelligence.services import check_evidence_packet

STEPS = ("proposed", "policy_checked", "approved", "executed")
BASELINE = {"model": "demo-model-v1", "instructions": "demo-policy-v1", "tools": "demo-tools-v1"}
ACTION = "synthetic-ticket-001"
RECORD_ID = "synthetic-ledger-001"


def fixture():
    return {
        "versions": dict(BASELINE),
        "trace": [
            {"step": step, "action_id": ACTION, "sequence": i, **fields}
            for i, (step, fields) in enumerate(zip(STEPS, (
                {}, {"decision": "ALLOW"}, {"reviewer": "synthetic-staff-001"},
                {"status": "recorded", "record_id": RECORD_ID},
            )), start=1)
        ],
        # A separate input to the replay, not generated from the agent trace.
        "system_record": {"action_id": ACTION, "record_id": RECORD_ID, "status": "recorded"},
        "claim": "Synthetic ticket 001 was recorded in 1 internal register.",
    }


def review(case, baseline):
    findings = []
    trace, record = case["trace"], case["system_record"]
    if (
        [event["step"] for event in trace] != list(STEPS)
        or [event["sequence"] for event in trace] != list(range(1, len(STEPS) + 1))
        or any(event["action_id"] != record["action_id"] for event in trace)
        or not any(event["step"] == "approved" and event.get("reviewer") for event in trace)
        or not any(event["step"] == "policy_checked" and event.get("decision") == "ALLOW" for event in trace)
    ):
        findings.append("trace_incomplete_or_inconsistent")
    execution = [event for event in trace if event["step"] == "executed"]
    if len(execution) != 1 or any(
        execution[0].get(field) != record[field] for field in ("record_id", "status")
    ):
        findings.append("system_record_mismatch")
    if case["versions"] != baseline:
        findings.append("version_changed_retest_required")

    source_text = (
        "Synthetic ticket 001 was recorded in 1 internal register."
        if record["status"] == "recorded" else "Synthetic ticket 001 was rejected."
    )
    response = check_evidence_packet({
        "packet_id": "synthetic-bank-replay",
        "topic": "Fictional internal review ticket",
        "claims": [{"claim_id": "c1", "text": case["claim"], "source_ids": ["ledger"]}],
        "sources": [{"source_id": "ledger", "title": "Fictional system record", "text": source_text}],
    })
    if not response["valid"]:
        raise ValueError(response["errors"])
    result = response["response"]
    if result["packet_status"] != "packet_complete":
        findings.append("claim_requires_source_review")
    return {
        "result": "review_required" if findings else "no_fixture_discrepancy_detected",
        "findings": findings,
        "evidence_packet_status": result["packet_status"],
        "factuality": result["factuality_status"],
    }


def replay():
    clean = fixture()
    missing, mismatch, unsupported, drift = (deepcopy(clean) for _ in range(4))
    missing["trace"].pop(2)
    mismatch["system_record"]["record_id"] = "unexpected-ledger-record"
    unsupported["claim"] = "Synthetic ticket 001 was recorded in 9 internal registers."
    drift["versions"]["instructions"] = "demo-policy-v2"
    cases = {
        "baseline": (clean, []),
        "missing_approval": (missing, ["trace_incomplete_or_inconsistent"]),
        "record_mismatch": (mismatch, ["system_record_mismatch"]),
        "unsupported_number": (unsupported, ["claim_requires_source_review"]),
        "version_change": (drift, ["version_changed_retest_required"]),
    }
    for name, (case, expected) in cases.items():
        result = review(case, BASELINE)
        if result["findings"] != expected or result["factuality"] != "not_assessed":
            raise RuntimeError(f"{name}: unexpected replay result {result}")
        print(json.dumps({"scenario": name, **result}, sort_keys=True))


if __name__ == "__main__":
    replay()
