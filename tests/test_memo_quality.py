import json
from pathlib import Path

import pytest
from jsonschema import validate

from agenda_intelligence.memo_quality import check_memo_quality
from agenda_intelligence.memo_quality_bench import run_memo_quality_bench
from agenda_intelligence.product import validate_memo

ROOT = Path(__file__).resolve().parents[1]
FIXTURE_ROOT = Path(__file__).parent / "fixtures" / "memo_quality"
MANIFEST_SCHEMA = ROOT / "schemas" / "v1" / "memo-quality-fixture-manifest.schema.json"
GOLDEN = sorted((FIXTURE_ROOT / "golden").glob("*.json"))
FAILURE = sorted((FIXTURE_ROOT / "failure").glob("*.json"))


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def test_fixture_sets_non_empty():
    assert GOLDEN, f"no golden fixtures under {FIXTURE_ROOT / 'golden'}"
    assert FAILURE, f"no failure fixtures under {FIXTURE_ROOT / 'failure'}"


def test_memo_quality_fixture_manifest_validates_schema():
    manifest = load_json(FIXTURE_ROOT / "manifest.json")
    schema = load_json(MANIFEST_SCHEMA)

    validate(manifest, schema)


def test_memo_quality_bench_module_uses_fixture_manifest():
    payload = run_memo_quality_bench(FIXTURE_ROOT)

    assert payload["summary"]["ok"] is True
    assert payload["summary"]["manifest_present"] is True
    assert payload["summary"]["manifest_errors"] == []
    assert payload["summary"]["golden_total"] == len(GOLDEN)
    assert payload["summary"]["failure_total"] == len(FAILURE)


@pytest.mark.parametrize("path", GOLDEN, ids=[p.stem for p in GOLDEN])
def test_golden_memos_pass_schema_and_quality(path: Path):
    memo = load_json(path)

    schema_result = validate_memo(memo)
    assert schema_result["valid"], schema_result["errors"]

    quality = check_memo_quality(memo)
    assert quality["ok"], quality["errors"]


@pytest.mark.parametrize(
    ("filename", "source", "marker", "expected"),
    [
        ("mixed-sanctions-exposure-gap.json", " ", "", False),
        ("user-provided-procurement-gap.json", "\t\u00a0", "", False),
        ("user-provided-procurement-gap.json", " ", " [verify].", True),
        ("user-provided-procurement-gap.json", " S1 RFP extract ", "", True),
        ("reasoning-only-strategy-memo.json", "\t ", "", False),
        ("reasoning-only-strategy-memo.json", "S1 RFP extract", "", False),
    ],
)
def test_memo_quality_checks_source_content_by_evidence_mode(filename: str, source: str, marker: str, expected: bool):
    memo = load_json(FIXTURE_ROOT / "golden" / filename)
    entry = memo["audit"]["provenance"][0]
    entry["source"] = source
    entry["claim"] += marker

    assert validate_memo(memo)["valid"]
    quality = check_memo_quality(memo)
    assert quality["ok"] is expected, quality["errors"]
    assert ("evidence_mode_discipline" in quality["passed"]) is expected, quality["errors"]


@pytest.mark.parametrize("path", FAILURE, ids=[p.stem for p in FAILURE])
def test_bad_memos_pass_schema_but_fail_quality(path: Path):
    memo = load_json(path)

    schema_result = validate_memo(memo)
    assert schema_result["valid"], schema_result["errors"]

    quality = check_memo_quality(memo)
    assert not quality["ok"]
    assert quality["errors"]
