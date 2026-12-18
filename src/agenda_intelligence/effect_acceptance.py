"""Review supplied after-action evidence without invoking or authenticating an executor."""

import argparse
import json
import re
from pathlib import Path

EXPECTATION = "agenda.effect-expectation.v1"
OBSERVATION = "agenda.effect-observation.v1"
RESULT = "agenda.effect-acceptance.v1"
SCOPE = {"operation_id", "effect_kind", "target_ref"}
MAX_BYTES = 1024 * 1024
MAX_RECORDS = 1000


def _text(value):
    return type(value) is str and 0 < len(value) <= 256 and value == value.strip() and value.isprintable()


def _fingerprint(value):
    return type(value) is str and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def _scope(value):
    return type(value) is dict and value.keys() == SCOPE and all(_text(item) for item in value.values())


def _result(outcome, *findings):
    return {
        "schema": RESULT,
        "outcome": outcome,
        "findings": list(findings),
        "authenticity": "not_assessed",
        "authorization": "not_assessed",
    }


def review(expected, observed):
    """Correlate supplied records; neither source nor caller policy is independently authenticated."""
    if (
        type(expected) is not dict
        or expected.keys() != {"schema", "scope", "expected_effect", "effect_fingerprint"}
        or expected["schema"] != EXPECTATION
        or not _scope(expected["scope"])
        or expected["expected_effect"] not in ("exactly_one", "none")
        or (expected["expected_effect"] == "exactly_one" and not _fingerprint(expected["effect_fingerprint"]))
        or (expected["expected_effect"] == "none" and expected["effect_fingerprint"] is not None)
    ):
        return _result("review_required", "invalid_expectation")
    if observed is None:
        return _result("review_required", "observation_unavailable")
    if (
        type(observed) is not dict
        or observed.keys() != {"schema", "scope", "status", "records"}
        or observed["schema"] != OBSERVATION
        or not _scope(observed["scope"])
        or observed["status"] not in ("complete", "partial", "unavailable")
    ):
        return _result("review_required", "invalid_observation")
    if observed["scope"] != expected["scope"]:
        return _result("review_required", "observation_scope_mismatch")
    rows = observed["records"]
    if observed["status"] == "unavailable":
        if rows is not None:
            return _result("review_required", "invalid_observation")
        return _result("review_required", "observation_unavailable")
    if (
        type(rows) is not list
        or len(rows) > MAX_RECORDS
        or any(
            type(row) is not dict
            or row.keys() != SCOPE | {"record_id", "effect_fingerprint"}
            or not all(_text(row[key]) for key in SCOPE | {"record_id"})
            or not _fingerprint(row["effect_fingerprint"])
            for row in rows
        )
    ):
        return _result("review_required", "invalid_observation")
    if observed["status"] == "partial":
        return _result("review_required", "observation_partial")
    if not rows:
        if expected["expected_effect"] == "none":
            return _result("no_effect_in_supplied_observation")
        return _result("review_required", "expected_effect_not_observed")
    if expected["expected_effect"] == "none":
        return _result("review_required", "effect_when_none_expected")
    matching = [row for row in rows if all(row[key] == expected["scope"][key] for key in SCOPE)]
    findings = []
    if len(matching) != len(rows):
        findings.append("record_scope_mismatch")
    if any(row["effect_fingerprint"] != expected["effect_fingerprint"] for row in matching):
        findings.append("record_effect_mismatch")
    if len(matching) > 1:
        findings.append("duplicate_effect")
    if findings:
        return _result("review_required", *findings)
    return _result("one_effect_matches_supplied_expectation")


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON member")
        result[key] = value
    return result


def _read(path):
    with path.open("rb") as file:
        raw = file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("oversized input")
    return json.loads(raw.decode("utf-8"), object_pairs_hook=_unique_object)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expectation", type=Path, required=True)
    parser.add_argument("--observation", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        expected = _read(args.expectation)
    except (OSError, ValueError, RecursionError):
        result = _result("review_required", "expectation_input_unreadable")
    else:
        try:
            observed = _read(args.observation)
        except (OSError, ValueError, RecursionError):
            result = _result("review_required", "observation_input_unreadable")
        else:
            result = review(expected, observed)
    print(json.dumps(result, sort_keys=True))
    return 1 if result["outcome"] == "review_required" else 0


if __name__ == "__main__":
    raise SystemExit(main())
