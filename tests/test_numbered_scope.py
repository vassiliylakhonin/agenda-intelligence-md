"""Frozen, illustrative scope controls. No truth or market claims."""
import json
from pathlib import Path

import pytest

from agenda_intelligence.services import check_evidence_packet


def trial():
    return json.loads((Path(__file__).parents[1] / "examples/evidence-packet/warehouse-trial.json").read_text())


def check(packet):
    result = check_evidence_packet(packet)
    assert result["valid"]
    assert result["response"]["factuality_status"] == "not_assessed"
    return result["response"]["claims"][0]


@pytest.mark.parametrize("reverse", [True, False])
def test_address_and_price_must_share_a_context(reverse):
    p = trial()
    if reverse:
        p["claims"][0]["source_ids"].reverse()
    item = check(p)
    assert item["packet_status"] == "source_review_required"
    assert item["lexical_support"]["best_source_id"] == "A"
    assert item["lexical_support"]["unmatched_numbers"] == ["2400 USD"]


@pytest.mark.parametrize("label,other", [
    ("warehouse 17", "warehouse 22"),
    ("warehouse 17", "terminal 17"),
    ("invoice 031", "invoice 31"),
    ("склад 17", "склад 22"),
])
def test_one_document_cannot_pool_distinct_identifiers(label, other):
    p = trial()
    claim = p["claims"][0]
    claim["source_ids"] = ["A"]
    claim["text"] = f"Equipment for {label} costs 2400 USD."
    p["sources"][0]["text"] = f"Equipment for {label} costs 2800 USD. Equipment for {other} costs 2400 USD."
    assert check(p)["packet_status"] == "source_review_required"
    claim["text"] = f"Equipment for {label} costs 2800 USD."
    assert check(p)["packet_status"] == "packet_complete"


@pytest.mark.parametrize("claim,source,status", [
    ("Warehouse 17 costs 2400 USD.", "Warehouse 17 costs $2,400.", "packet_complete"),
    ("Warehouse 17 costs 2400 USD.", "Warehouse 17 costs 2400 EUR.", "source_review_required"),
    ("The team shipped 17 units.", "The team shipped 17 units.", "packet_complete"),
])
def test_existing_units_and_counts(claim, source, status):
    p = trial()
    p["claims"][0].update(text=claim, source_ids=["A"])
    p["sources"][0]["text"] = source
    assert check(p)["packet_status"] == status
