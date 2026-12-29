"""Exercise the local example's CLI and existing HTTP evidence contract."""

import copy
import json
import subprocess
import sys
from pathlib import Path

import pytest

from agenda_intelligence import http_api

EXAMPLE = Path(__file__).resolve().parents[1] / "examples" / "output-verification" / "csv-json-handoff"
GOLD = json.loads((EXAMPLE / "correct.json.txt").read_text(encoding="utf-8"))


def modified(field, value):
    output = copy.deepcopy(GOLD)
    output["items"][0][field] = value
    return output


def without_field(field):
    output = copy.deepcopy(GOLD)
    del output["items"][0][field]
    return output


CASES = [
    ("correct", GOLD, []),
    ("reordered", {"items": list(reversed(GOLD["items"]))}, []),
    ("missing", {"items": GOLD["items"][:-1]}, ["MISSING_ROW"]),
    ("duplicate", {"items": GOLD["items"] + GOLD["items"][:1]}, ["DUPLICATE_ROW"]),
    ("unexpected", modified("sku", "Z-999"), ["MISSING_ROW", "UNEXPECTED_ROW"]),
    ("wrong_value", modified("label", "Tea, black"), ["VALUE_MISMATCH"]),
    ("wrong_type", modified("units", True), ["TYPE_MISMATCH"]),
    ("missing_field", without_field("available"), ["MISSING_FIELD"]),
    ("extra_field", modified("unexpected", "extra"), ["EXTRA_FIELD"]),
    ("invalid_root", [], ["INVALID_ROOT"]),
    ("invalid_row", {"items": GOLD["items"] + [None]}, ["INVALID_ROW"]),
    ("malformed", '{"items":[}', ["INVALID_JSON"]),
    ("duplicate_key", '{"items":[],"items":[]}', ["DUPLICATE_JSON_KEY"]),
    ("nonfinite", '{"items":[{"units":NaN}]}', ["INVALID_JSON"]),
    ("whitespace", modified("label", "Tea, green "), ["VALUE_MISMATCH"]),
]


@pytest.mark.parametrize("name,delivery,reasons", CASES)
def test_local_delivery_handoff(tmp_path, name, delivery, reasons):
    path = tmp_path / "delivery.json"
    path.write_text(delivery if isinstance(delivery, str) else json.dumps(delivery), encoding="utf-8")
    completed = subprocess.run(
        [sys.executable, str(EXAMPLE / "preflight.py"), str(EXAMPLE / "source.csv"), str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert completed.returncode == (2 if reasons else 3)
    assert not completed.stderr
    output = json.loads(completed.stdout)
    assert output["review"] == {
        "decision": "hold_for_repair" if reasons else "hold_for_human_review",
        "reasons": reasons,
        "release_allowed": False,
        "human_review_required": True,
    }
    assert "Tea, green" not in completed.stdout
    assert "Crème" not in completed.stdout
    if name in ("correct", "missing"):
        assert output["packet"] == json.loads((EXAMPLE / f"{name}.packet.json").read_text(encoding="utf-8"))
    status, body = http_api.handle_post("/v1/agent-output/verification", output["packet"])
    assert status == 200
    assert body["verdict"] == ("block_unsafe_claims" if reasons else "verify_before_relay")
    assert body["human_review_required"] is True


def test_invalid_source_is_held(tmp_path):
    source = tmp_path / "source.csv"
    source.write_text("sku,label,units,available\nX,a,2,true\nX,b,3,true\n", encoding="utf-8")
    run = subprocess.run(
        [sys.executable, str(EXAMPLE / "preflight.py"), str(source), str(EXAMPLE / "correct.json.txt")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert run.returncode == 2
    assert json.loads(run.stdout)["review"]["reasons"] == ["INVALID_SOURCE"]
