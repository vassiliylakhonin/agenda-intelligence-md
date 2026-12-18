#!/usr/bin/env python3
"""Offline synthetic demonstration only; no sanctions list, personal data, or network."""

import json
from datetime import datetime
from hashlib import sha256

START = "2026-12-17T12:00:00+00:00"
END = "2026-12-18T12:00:00+00:00"
REQUIRED = {"synthetic-coverage-A", "synthetic-coverage-B"}
EXPECTED_OUTCOME = "synthetic_test_marker_observed"


def timestamp(value):
    date = datetime.fromisoformat(value)
    if date.utcoffset() is None:
        raise ValueError("A timezone is required")
    return date


def check(manifest, receipt):
    """Correlate supplied fixtures; do not authenticate either source."""
    issues = []
    digest = sha256(json.dumps(manifest, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    if set(manifest["verified_scope"]) != REQUIRED:
        issues.append("required_change_scope_not_reconciled")
    if not (timestamp(START) <= timestamp(manifest["source_update_at"]) <= timestamp(manifest["built_at"])):
        issues.append("source_update_precedes_event_or_follows_build")
    if receipt is None:
        issues.append("independently_observed_receipt_missing")
    else:
        if receipt["observed_manifest_sha256"] != digest or receipt["observed_version"] != manifest["version"]:
            issues.append("screening_version_or_manifest_mismatch")
        if not timestamp(manifest["built_at"]) <= timestamp(receipt["observed_at"]) <= timestamp(END):
            issues.append("receipt_outside_test_window")
        if receipt["observed_outcome"] != EXPECTED_OUTCOME:
            issues.append("synthetic_canary_outcome_mismatch")
    return {"result": "BLOCKED_REVIEW" if issues else "PASS_SYNTHETIC_FIXTURE_ONLY", "issues": issues}


def scenarios():
    manifest = {
        "version": "fixture-v2",
        "source_update_at": "2026-12-17T14:00:00+00:00",
        "built_at": "2026-12-17T15:00:00+00:00",
        "verified_scope": sorted(REQUIRED),
    }
    # Fixed dummy receipt, not derived from the candidate at check time.
    receipt = {
        "observed_manifest_sha256": "eec99da3f25165a13f54c3a0a24ba7692e80d46269e329ed15f338ec0c2befc9",
        "observed_version": "fixture-v2",
        "observed_at": "2026-12-17T16:00:00+00:00",
        "observed_outcome": EXPECTED_OUTCOME,
    }
    return {
        "matched_fixture": (manifest, receipt),
        "missing_scope": (
            {**manifest, "verified_scope": ["synthetic-coverage-A"]},
            {
                **receipt,
                "observed_manifest_sha256": "68cea7af99ffb5013e4a181df528b477e489415c6e8e73483f627e9e0d7ed184",
            },
        ),
        "mismatched_observed_version": (manifest, {**receipt, "observed_version": "fixture-v1"}),
        "missing_receipt": (manifest, None),
    }


if __name__ == "__main__":
    print(json.dumps({name: check(*pair) for name, pair in scenarios().items()}, indent=2))
