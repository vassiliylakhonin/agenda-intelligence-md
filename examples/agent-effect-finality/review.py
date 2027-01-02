"""Optional offline check of an effect snapshot against supplied finality assumptions.

This is an example contract, not a provider adapter, authenticated finality
proof, authorization gate, retry policy, or replacement for effect acceptance v1.
"""

import argparse
import hashlib
import json
from pathlib import Path

from agenda_intelligence.effect_acceptance import _read
from agenda_intelligence.effect_acceptance import review as review_snapshot

CONTRACT = "agenda.effect-finality-contract.example.v1"
OBSERVATION = "agenda.effect-finality-observation.example.v1"
RESULT = "agenda.effect-finality-review.example.v1"
MAX_TICK = 2**53 - 1


def _tick(value):
    return type(value) is int and 0 <= value <= MAX_TICK


def _ref(value):
    return type(value) is str and 0 < len(value) <= 256 and value == value.strip() and value.isprintable()


def _result(*findings, snapshot=None):
    return {
        "schema": RESULT,
        "outcome": "review_required" if findings else "matches_supplied_finality_contract",
        "findings": list(findings),
        "snapshot_review": snapshot,
        "authenticity": "not_assessed",
        "authorization": "not_assessed",
        "actual_finality": "not_assessed",
        "human_review_required": True,
        "retry_allowed": False,
        "release_allowed": False,
    }


def contract_digest(contract):
    """Stable digest of this restricted string/integer JSON contract, not a signature."""
    encoded = json.dumps(contract, sort_keys=True, ensure_ascii=True, separators=(",", ":")).encode("ascii")
    return hashlib.sha256(encoded).hexdigest()


def _valid_contract(contract):
    if type(contract) is not dict or contract.keys() != {
        "schema",
        "expectation",
        "provider_ref",
        "source_ref",
        "finality_basis",
        "window_start_tick",
        "submission_closed_tick",
        "max_late_commit_ticks",
    }:
        return False
    if (
        contract["schema"] != CONTRACT
        or contract["finality_basis"] != "declared_bounded_late_commit"
        or not all(_ref(contract[k]) for k in ("provider_ref", "source_ref"))
        or not all(_tick(contract[k]) for k in ("window_start_tick", "submission_closed_tick", "max_late_commit_ticks"))
    ):
        return False
    # Reuse the existing strict expectation validator. A valid expectation
    # accompanied by no observation has the unambiguous unavailable finding.
    if review_snapshot(contract["expectation"], None)["findings"] != ["observation_unavailable"]:
        return False
    start, closed, delay = (
        contract[k] for k in ("window_start_tick", "submission_closed_tick", "max_late_commit_ticks")
    )
    return start <= closed and closed + delay <= MAX_TICK


def review(contract, observed):
    """Fail closed unless both v1 records and declared terminal coverage match."""
    if not _valid_contract(contract):
        return _result("invalid_finality_contract")
    if observed is None:
        return _result("finality_observation_unavailable")
    if type(observed) is not dict or observed.keys() != {
        "schema",
        "contract_sha256",
        "provider_ref",
        "source_ref",
        "submission_state",
        "closed_at_tick",
        "snapshot_tick",
        "covered_from_tick",
        "covered_through_tick",
        "effect_observation",
    }:
        return _result("invalid_finality_observation")
    if (
        observed["schema"] != OBSERVATION
        or not all(_ref(observed[k]) for k in ("provider_ref", "source_ref"))
        or observed["submission_state"] not in ("closed", "pending", "unknown")
        or not all(_tick(observed[k]) for k in ("snapshot_tick", "covered_from_tick", "covered_through_tick"))
        or not observed["covered_from_tick"] <= observed["covered_through_tick"] <= observed["snapshot_tick"]
        or (
            observed["submission_state"] == "closed"
            and (not _tick(observed["closed_at_tick"]) or observed["closed_at_tick"] > observed["snapshot_tick"])
        )
        or (observed["submission_state"] != "closed" and observed["closed_at_tick"] is not None)
    ):
        return _result("invalid_finality_observation")
    if observed["contract_sha256"] != contract_digest(contract):
        return _result("finality_contract_mismatch")
    if any(observed[k] != contract[k] for k in ("provider_ref", "source_ref")):
        return _result("observation_provider_or_source_mismatch")

    snapshot = review_snapshot(contract["expectation"], observed["effect_observation"])
    findings = []
    if snapshot["outcome"] == "review_required":
        findings.append("snapshot_review_required")
    if observed["submission_state"] != "closed":
        findings.append("submission_closure_not_established")
    elif observed["closed_at_tick"] != contract["submission_closed_tick"]:
        findings.append("submission_closure_tick_mismatch")
    if observed["covered_from_tick"] > contract["window_start_tick"]:
        findings.append("coverage_starts_after_window")
    terminal_tick = contract["submission_closed_tick"] + contract["max_late_commit_ticks"]
    if observed["covered_through_tick"] < terminal_tick:
        findings.append("coverage_ends_before_terminal_bound")
    return _result(*findings, snapshot=snapshot)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--contract", required=True, type=Path)
    parser.add_argument("--observation", type=Path)
    args = parser.parse_args(argv)
    try:
        contract = _read(args.contract)
    except (OSError, ValueError, RecursionError):
        result = _result("finality_contract_input_unreadable")
    else:
        try:
            observation = None if args.observation is None else _read(args.observation)
        except (OSError, ValueError, RecursionError):
            result = _result("finality_observation_input_unreadable")
        else:
            result = review(contract, observation)
    print(json.dumps(result, sort_keys=True))
    return 1 if result["outcome"] == "review_required" else 0


if __name__ == "__main__":
    raise SystemExit(main())
