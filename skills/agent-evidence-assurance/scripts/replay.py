"""Fixed synthetic examples only. No provider, payment, network, or model calls."""

import argparse
import json
from copy import deepcopy


def payment_fixture_review(case):
    """Illustrate a review routing decision, not settlement verification."""
    if case["settlement_records"] != 1:
        return "review_settlement_count"
    if not case["declared_settlement_confirmed"] or not case["declared_terms_match"]:
        return "review_settlement_evidence"
    if not case["exact_request_retained"] or not case["documented_recovery"]:
        return "review_request_or_contract"
    if not case["result_delivered"]:
        return "human_review_existing_result_recovery"
    return "bounded_delivery_claim_for_human_review"


COMPARISON_FIELDS = (
    "sample_fingerprint",
    "scoring_fingerprint",
    "grader_fingerprint",
    "inference_settings_fingerprint",
    "harness_fingerprint",
    "exclusions_fingerprint",
)


def benchmark_fixture_review(base, candidate):
    """Only compare declared fixture identities; no model evaluation."""
    if any(not base.get(key) or not candidate.get(key) for key in COMPARISON_FIELDS):
        return "review_metadata_missing"
    if any(base[key] != candidate[key] for key in COMPARISON_FIELDS):
        return "review_noncomparable_runs"
    return "bounded_reported_score_difference_for_human_review"


def replay():
    from agenda_intelligence.effect_acceptance import EXPECTATION, OBSERVATION, review
    from agenda_intelligence.services import check_evidence_packet

    rows = []

    def record(name, actual, expected):
        rows.append({"case": name, "observed": actual, "expected": expected, "matches": actual == expected})

    payment = {
        "settlement_records": 1,
        "declared_settlement_confirmed": True,
        "declared_terms_match": True,
        "exact_request_retained": True,
        "documented_recovery": True,
        "result_delivered": False,
    }
    record("settled_but_result_missing", payment_fixture_review(payment), "human_review_existing_result_recovery")
    record(
        "duplicate_settlement",
        payment_fixture_review(dict(payment, settlement_records=2)),
        "review_settlement_count",
    )
    record(
        "unconfirmed_settlement",
        payment_fixture_review(dict(payment, declared_settlement_confirmed=False)),
        "review_settlement_evidence",
    )
    record(
        "recovery_contract_missing",
        payment_fixture_review(dict(payment, documented_recovery=False)),
        "review_request_or_contract",
    )
    record(
        "exact_request_missing",
        payment_fixture_review(dict(payment, exact_request_retained=False)),
        "review_request_or_contract",
    )
    record(
        "result_delivered",
        payment_fixture_review(dict(payment, result_delivered=True)),
        "bounded_delivery_claim_for_human_review",
    )

    scope = {"operation_id": "fixture-op", "effect_kind": "ticket_created", "target_ref": "demo-queue"}
    fingerprint = "a" * 64  # synthetic agreed fingerprint, not a production record
    expectation = {
        "schema": EXPECTATION,
        "scope": scope,
        "expected_effect": "exactly_one",
        "effect_fingerprint": fingerprint,
    }
    row = dict(scope, record_id="row-1", effect_fingerprint=fingerprint)
    observation = {"schema": OBSERVATION, "scope": scope, "status": "complete", "records": [row]}
    record(
        "one_effect",
        review(expectation, observation)["outcome"],
        "one_effect_matches_supplied_expectation",
    )
    record(
        "duplicate_effect",
        review(expectation, dict(observation, records=[row, dict(row, record_id="row-2")]))["findings"],
        ["duplicate_effect"],
    )
    record(
        "partial_observation",
        review(expectation, dict(observation, status="partial", records=[]))["findings"],
        ["observation_partial"],
    )
    record("no_observation", review(expectation, None)["findings"], ["observation_unavailable"])

    baseline = {key: "fixture-" + key for key in COMPARISON_FIELDS}
    baseline["score"] = "82/100"
    candidate = dict(baseline, score="85/100")
    record(
        "declared_comparable_score_difference",
        benchmark_fixture_review(baseline, candidate),
        "bounded_reported_score_difference_for_human_review",
    )
    record(
        "changed_benchmark_sample",
        benchmark_fixture_review(baseline, dict(candidate, sample_fingerprint="different-sample")),
        "review_noncomparable_runs",
    )
    record(
        "missing_benchmark_grader",
        benchmark_fixture_review(baseline, dict(candidate, grader_fingerprint=None)),
        "review_metadata_missing",
    )

    packet = {
        "claims": [{"claim_id": "demo", "text": "The workshop had 120 participants.", "source_ids": ["source"]}],
        "sources": [{"source_id": "source", "text": "The workshop had 102 participants."}],
    }
    flagged = check_evidence_packet(packet)["response"]
    corrected_packet = deepcopy(packet)
    corrected_packet["claims"][0]["text"] = "The workshop had 102 participants."
    corrected = check_evidence_packet(corrected_packet)["response"]
    record("unsupported_number", flagged["packet_status"], "source_review_required")
    record("corrected_number", corrected["packet_status"], "packet_complete")
    record("factuality_boundary", corrected["factuality_status"], "not_assessed")

    return {
        "fixture_only": True,
        "human_review_required": True,
        "settlement_verified": False,
        "authorization_verified": False,
        "factuality_verified": False,
        "external_actions": 0,
        "all_expected_outcomes": all(item["matches"] for item in rows),
        "cases": rows,
    }


def main():
    argparse.ArgumentParser(description=__doc__).parse_args()
    try:
        result = replay()
    except ImportError:
        raise SystemExit("Install the documented Agenda Intelligence package first; no installation was attempted.")
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result["all_expected_outcomes"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
