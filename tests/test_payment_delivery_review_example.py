"""Replay the published synthetic payment/delivery/effect example without live calls."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(shutil.which("node") is None, reason="optional Node example")
def test_payment_delivery_review_example():
    root = Path(__file__).resolve().parents[1]
    example = root / "examples" / "payment-delivery-review"
    completed = subprocess.run(
        ["node", str(example / "replay.mjs")],
        cwd=root,
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    )
    result = json.loads(completed.stdout)
    assert result == json.loads((example / "results.json").read_text(encoding="utf-8"))
    assert result["payment_reference"]["settlement_status"] == "not_assessed"
    assert result["delivery"]["preserved_binding_fields"] == 7
    assert result["result"] == "human_review_required"
    assert result["release_allowed"] is False and result["retry_allowed"] is False
