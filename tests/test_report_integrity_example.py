"""Run the opt-in synthetic report-integrity example without network or live calls."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(shutil.which("node") is None, reason="optional Node example")
def test_report_integrity_example():
    root = Path(__file__).resolve().parents[1]
    example = root / "examples" / "output-verification" / "report-integrity-review"
    completed = subprocess.run(
        ["node", str(example / "test.mjs")],
        cwd=root,
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    )
    result = json.loads(completed.stdout)
    assert result["tests"] == 35
    assert len(result["baseline"]) == 2
    for case in result["baseline"]:
        assert case["summary"]["status_counts"] == {"match": 13}
        assert case["summary"]["rows_requiring_review"] == 0
    altered = result["altered"]
    assert altered["metrics"]["participating"]["aggregate"] == {"expected": "112", "reported": "116", "delta": "4"}
    assert [finding["code"] for finding in altered["repair_queue"]] == [
        "aggregate_discrepancy",
        "unexplained_constant_offset_review",
    ]
    assert result["control"]["repair_queue"] == []
    assert altered["human_review_required"] is True
    assert altered["authorization_granted"] is False
    assert altered["source_authenticity"] == altered["fraud"] == "not_assessed"
    assert result["binary"]["outcome"]["population_rate_bounds"] == {
        "lower": {"numerator": 64, "denominator": 100},
        "upper": {"numerator": 84, "denominator": 100},
    }
