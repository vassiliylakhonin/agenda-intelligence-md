import json
import runpy
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/check_north_south_case.py"
CONTRACT = runpy.run_path(str(SCRIPT))
validate_case = CONTRACT["validate_case"]
shipment_status = CONTRACT["shipment_status"]


@pytest.fixture
def case():
    return json.loads(CONTRACT["CASE_PATH"].read_text(encoding="utf-8"))


def test_reviewed_snapshot_passes(case):
    validate_case(case)


@pytest.mark.parametrize(
    "field, wrong", [("evidence_id", "bilateral-rail-growth"), ("value", 69), ("period", "2026"), ("unit", "tonnes")]
)
def test_displayed_corridor_measure_must_match_the_source_scope_and_value(case, field, wrong):
    case["display_metrics"][1][field] = wrong
    with pytest.raises(ValueError, match="Unsupported metric"):
        validate_case(case)


@pytest.mark.parametrize("evidence_id", ["documented-line", "listed-service", None])
@pytest.mark.parametrize("check", ["booking", "insurance"])
def test_route_and_catalogue_do_not_confirm_a_shipment(case, evidence_id, check):
    case["shipment"]["id"] = "synthetic-consignment"
    case["shipment"]["checks"][check] = {"status": "confirmed", "evidence_id": evidence_id}
    with pytest.raises(ValueError, match=f"Unsupported {check} status"):
        validate_case(case)


def test_signed_terminal_agreement_does_not_mean_open(case):
    case["evidence"]["terminal-agreement"]["value"] = "operational"
    with pytest.raises(ValueError, match="terminal-agreement"):
        validate_case(case)


def test_broken_provenance_rejected(case):
    del case["sources"]["ministry-2026"]
    with pytest.raises(ValueError, match="Unknown source"):
        validate_case(case)


@pytest.mark.parametrize(
    "override, expected",
    [
        ({}, "confirmed"),
        ({"valid_through": "2026-12-11"}, "not_confirmed"),
        ({"issued_on": "2026-12-13"}, "not_confirmed"),
        ({"issued_on": None}, "not_confirmed"),
        ({"shipment_id": "another-shipment"}, "not_confirmed"),
        ({"scope": "another-route"}, "not_confirmed"),
        ({"kind": "shipment_insurance_confirmation"}, "not_confirmed"),
    ],
)
def test_only_current_scoped_confirmation_changes_booking(case, override, expected):
    case["shipment"]["id"] = "synthetic-consignment"
    case["sources"]["synthetic"] = {
        "url": "https://example.invalid/fixture",
        "locator": "synthetic booking fixture",
        "publisher": "synthetic carrier",
        "published_on": None,
    }
    case["evidence"]["fixture"] = {
        "kind": "shipment_booking_confirmation",
        "scope": case["route"]["id"],
        "source_id": "synthetic",
        "shipment_id": "synthetic-consignment",
        "issued_on": "2026-12-12",
        "valid_through": "2026-12-12",
        **override,
    }
    assert shipment_status(case, "booking", "fixture") == expected
    assert shipment_status(case, "insurance", None) == "not_confirmed"
