"""Verify the deliberately offline, fixture-driven comparison gate."""

import json
import runpy
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "evals" / "claim_checks" / "numeric_comparability.py"
CASES = SCRIPT.with_name("numeric_comparability_cases.json")
HOLDOUT = SCRIPT.with_name("numeric_comparability_holdout.json")
COMPARE = runpy.run_path(str(SCRIPT))["compare"]


def cli(*args):
    return subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        text=True,
        capture_output=True,
        check=False,
    )


def test_annotated_public_and_synthetic_suite_passes_guardrails():
    result = cli("--check")
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout)
    assert data["summary"] == {
        "cases": 21,
        "review_conflicts_detected": 2,
        "review_conflicts_expected": 2,
        "non_conflict_controls": 19,
        "naive_false_conflict_alarms": 15,
        "false_conflict_alarms": 0,
        "outcomes": {
            "not_comparable": 14,
            "numeric_disagreement": 2,
            "numeric_agreement": 1,
            "cannot_decide": 4,
        },
        "all_expected_statuses_match": True,
    }
    cases = {c["id"]: c for c in data["results"]}
    aktau = cases["aktau-grant-ceiling-vs-annex-contribution"]
    assert aktau["status"] == "not_comparable" and "figure_basis" in aktau["differences"]
    assert "APIF co-financing grant schedule" in aktau["request_or_check"]
    assert aktau["missing_dimensions"] == {"left": ["reference_period"], "right": ["reference_period"]}
    mointy = cases["mointy-appraisal-vs-design-option-1"]
    assert mointy["status"] == "not_comparable" and "scope" in mointy["differences"]
    assert mointy["values"] == ["322.3", "366"]
    assert "approved alignment schedule" in mointy["request_or_check"]
    same = cases["same-number-planned-vs-signed"]
    assert same["values"] == ["10", "10"]
    assert same["status"] == "not_comparable" and "evidence_status" in same["differences"]
    assert "signature date" in same["request_or_check"]
    assert all(c["factuality_status"] == "not_assessed" for c in cases.values())


def test_gate_fails_when_gold_label_is_changed(tmp_path):
    suite = json.loads(CASES.read_text())
    suite["cases"][0]["expected"] = "numeric_disagreement"
    target = tmp_path / "mutated.json"
    target.write_text(json.dumps(suite))
    output = cli("--cases", str(target), "--check")
    assert output.returncode == 1
    assert not json.loads(output.stdout)["summary"]["all_expected_statuses_match"]


@pytest.mark.parametrize("invalid", [10.4, "NaN", "1,234", "1e3", "1 000"])
def test_value_is_explicit_unambiguous_decimal_text(invalid):
    fixed = {"source_id": "a", "value": "1"}
    with pytest.raises(ValueError, match="decimal string"):
        COMPARE({**fixed, "value": invalid}, fixed, next_document="Named test document")


def test_order_does_not_change_the_comparability_decision():
    for case in json.loads(CASES.read_text())["cases"]:
        result = COMPARE(case["right"], case["left"], next_document=case["next_document"])
        assert result["status"] == case["expected"]


def test_public_reviewer_note_keeps_provenance_and_requests_a_document():
    output = cli("--case", "mointy-appraisal-vs-design-option-1")
    assert output.returncode == 0, output.stderr
    assert "**322.3 km**" in output.stdout and "**366 km**" in output.stdout
    assert "World Bank Component 1 financing announcement" in output.stdout
    assert "route-options table" in output.stdout
    assert "**Request/check:** KTZ approved alignment schedule" in output.stdout


def test_offline_holdout_matches_the_frozen_routing_labels():
    result = cli("--cases", str(HOLDOUT), "--check")
    assert result.returncode == 0, result.stderr
    data = json.loads(result.stdout)
    assert data["summary"]["all_expected_statuses_match"]
    assert data["summary"]["outcomes"] == {
        "numeric_agreement": 1,
        "cannot_decide": 3,
        "not_comparable": 5,
        "numeric_disagreement": 1,
    }
    assert data["summary"]["false_conflict_alarms"] == 0
    results = data["results"]
    assert len(results) == 10
    assert sum(row["kind"] == "public_snapshot" for row in results) == 6
    assert sum(row["kind"] == "synthetic" for row in results) == 4
    assert all(row["factuality_status"] == "not_assessed" for row in results)


def test_holdout_labels_are_order_invariant():
    for case in json.loads(HOLDOUT.read_text(encoding="utf-8"))["cases"]:
        result = COMPARE(case["right"], case["left"], next_document=case["next_document"])
        assert result["status"] == case["expected"]


def test_wrong_scope_label_can_create_an_apparent_disagreement():
    cases = json.loads(HOLDOUT.read_text(encoding="utf-8"))["cases"]
    case = next(row for row in cases if row["id"] == "laos-subset-and-total")
    left, right = case["left"], case["right"]
    review_document = case["next_document"]
    original = COMPARE(left, right, next_document=review_document)
    assert original["status"] == "not_comparable"
    # Change only the supplied label. The source still identifies this as the
    # overall total, which the offline comparator cannot independently know.
    mislabeled = COMPARE(left, {**right, "scope": left["scope"]}, next_document=review_document)
    assert mislabeled["status"] == "numeric_disagreement"
    assert mislabeled["factuality_status"] == "not_assessed"
