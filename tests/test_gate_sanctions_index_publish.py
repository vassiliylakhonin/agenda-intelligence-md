"""Tests for the fail-closed sanctions-index publication gate."""

from __future__ import annotations

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "gate_sanctions_index_publish.py"
SPEC = importlib.util.spec_from_file_location("gate_sanctions_index_publish", SCRIPT)
assert SPEC and SPEC.loader
GATE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(GATE)


def index(timestamp: str, names: int = 84_000, sources: int = 4) -> dict[str, object]:
    return {
        "schema_version": "sanctions-name-index-compact.v1",
        "generated_at_utc": timestamp,
        "eu_source_provenance": {
            "generation_date": "2026-12-18T12:00:00+01:00",
            "global_file_id": "267729",
            "sha256": "a" * 64,
        },
        "summary": {"source_count": sources, "name_count": names},
    }


def test_new_candidate_with_bounded_drift_is_accepted():
    published = index("2026-12-20T04:20:00+00:00", names=84_000)
    candidate = index("2026-12-21T04:20:00+00:00", names=84_500)

    assert GATE.gate(candidate, published, 0.10) == []


def test_material_name_loss_is_rejected():
    published = index("2026-12-20T04:20:00+00:00", names=84_000)
    candidate = index("2026-12-21T04:20:00+00:00", names=60_000)

    problems = GATE.gate(candidate, published, 0.10)

    assert len(problems) == 1
    assert "28.6% drift" in problems[0]


def test_timestamp_rollback_is_rejected():
    published = index("2026-12-21T04:20:00+00:00")
    candidate = index("2026-12-20T04:20:00+00:00")

    problems = GATE.gate(candidate, published, 0.10)

    assert len(problems) == 1
    assert "not newer than production" in problems[0]


def test_malformed_production_baseline_is_rejected():
    published = index("2026-12-20T04:20:00+00:00", sources=3)
    candidate = index("2026-12-21T04:20:00+00:00")

    problems = GATE.gate(candidate, published, 0.10)

    assert problems == ["published index source_count is 3, expected 4"]


def test_new_build_cannot_refresh_old_official_eu_source():
    published = index("2026-12-20T04:20:00+00:00")
    candidate = index("2026-12-22T11:19:58+00:00")
    candidate["eu_source_provenance"]["generation_date"] = "2026-12-16T17:36:34.526+01:00"
    problems = GATE.gate(candidate, published, 0.10)
    assert len(problems) == 1
    assert "predates 17 December 2026" in problems[0]


def test_missing_provenance_is_unknown_not_replaced_by_build_time():
    published = index("2026-12-20T04:20:00+00:00")
    candidate = index("2026-12-22T11:19:58+00:00")
    del candidate["eu_source_provenance"]
    assert GATE.gate(candidate, published, 0.10) == ["candidate EU official feed provenance missing; coverage unknown"]


def test_legacy_published_baseline_need_not_have_provenance():
    published = index("2026-12-20T04:20:00+00:00")
    del published["eu_source_provenance"]
    assert GATE.gate(index("2026-12-22T11:19:58+00:00"), published, 0.10) == []


def test_unzoned_or_future_generation_rejected():
    published = index("2026-12-20T04:20:00+00:00")
    candidate = index("2026-12-22T11:19:58+00:00")
    for generation, reason in [
        ("2026-12-18T12:00:00", "invalid"),
        ("2026-12-23T12:00:00+00:00", "later than build"),
    ]:
        candidate["eu_source_provenance"]["generation_date"] = generation
        assert reason in GATE.gate(candidate, published, 0.10)[0]
