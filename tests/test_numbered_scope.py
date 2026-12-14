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
    assert item["lexical_support"]["unmatched_numbers"] == ["2400"]


@pytest.mark.parametrize(
    "label,other",
    [
        ("warehouse 17", "warehouse 22"),
        ("warehouse 17", "terminal 17"),
        ("invoice 031", "invoice 31"),
        ("склад 17", "склад 22"),
    ],
)
def test_one_document_cannot_pool_distinct_identifiers(label, other):
    p = trial()
    claim = p["claims"][0]
    claim["source_ids"] = ["A"]
    claim["text"] = f"Equipment for {label} costs 2400 USD."
    p["sources"][0]["text"] = f"Equipment for {label} costs 2800 USD. Equipment for {other} costs 2400 USD."
    assert check(p)["packet_status"] == "source_review_required"
    claim["text"] = f"Equipment for {label} costs 2800 USD."
    assert check(p)["packet_status"] == "packet_complete"


@pytest.mark.parametrize(
    "claim,source,status",
    [
        ("Warehouse 17 costs 2400 USD.", "Warehouse 17 costs $2,400.", "packet_complete"),
        ("Warehouse 17 costs 2400 USD.", "Warehouse 17 costs 2400 EUR.", "source_review_required"),
        ("The team shipped 17 units.", "The team shipped 17 units.", "packet_complete"),
    ],
)
def test_existing_units_and_counts(claim, source, status):
    p = trial()
    p["claims"][0].update(text=claim, source_ids=["A"])
    p["sources"][0]["text"] = source
    assert check(p)["packet_status"] == status


@pytest.mark.parametrize("separator", [". ", "; ", " and "])
def test_span_stays_on_target_when_price_is_in_another_clause(separator):
    p = trial()
    a, b = p["sources"]
    expected = a["text"].rstrip(".")
    a["text"] = b["text"].rstrip(".") + separator + expected + "."
    p["claims"][0]["source_ids"] = ["A"]
    item = check(p)
    assert item["packet_status"] == "source_review_required"
    support = item["lexical_support"]
    span = a["text"][support["start_char"] : support["end_char"]]
    assert span.rstrip(".") == expected


def test_corrected_offer_can_support_a_claim_without_borrowing_a_price():
    p = trial()
    p["sources"][1]["text"] = p["sources"][1]["text"].replace("22", "17")
    item = check(p)
    assert item["packet_status"] == "packet_complete"
    assert item["lexical_support"]["best_source_id"] == "B"


def test_undeclared_correct_source_cannot_repair_a_mismatch():
    p = trial()
    p["claims"][0]["source_ids"] = ["B"]
    p["sources"][0]["text"] = p["claims"][0]["text"]
    assert check(p)["packet_status"] == "source_review_required"


@pytest.mark.parametrize(
    "source,claim",
    [
        ("Invoice 831 confirms delivery to warehouse 17 for 2800 USD.", "Delivery to warehouse 17 for 2800 USD."),
        ("Transport from terminal 4 to warehouse 17 costs 2800 USD.", "Transport to warehouse 17 costs 2800 USD."),
    ],
)
def test_additional_roles_preserve_the_matching_clause(source, claim):
    p = trial()
    p["claims"][0].update(text=claim, source_ids=["B", "A"])
    p["sources"][1]["text"] = claim.replace("17", "22")
    p["sources"][0]["text"] = "Invoice 820 lists warehouse 22 for 2400 USD. " + source
    item = check(p)
    assert item["packet_status"] == "packet_complete"
    support = item["lexical_support"]
    assert support["best_source_id"] == "A"
    assert p["sources"][0]["text"][support["start_char"] : support["end_char"]] == source


@pytest.mark.parametrize("other", ["warehouse 22", "warehouse 017", "склад 22"])
def test_competing_warehouse_in_one_clause_cannot_supply_a_price(other):
    p = trial()
    p["claims"][0].update(text="Delivery to warehouse 17 costs 2400 USD.", source_ids=["A"])
    p["sources"][0]["text"] = f"Invoice 831 lists delivery to warehouse 17 or {other} at 2400 USD."
    assert check(p)["packet_status"] == "source_review_required"


def test_diagnostic_points_to_requested_warehouse_despite_other_roles():
    p = trial()
    expected = "Invoice 831 confirms delivery to warehouse 17 for 2800 USD."
    p["claims"][0].update(text="Delivery to warehouse 17 for 2400 USD.", source_ids=["B", "A"])
    p["sources"][0]["text"] = expected
    p["sources"][1]["text"] = "Delivery to warehouse 22 for 2400 USD."
    item = check(p)
    support = item["lexical_support"]
    assert item["packet_status"] == "source_review_required"
    assert support["best_source_id"] == "A"
    assert support["unmatched_numbers"] == ["2400"]
    assert expected[support["start_char"] : support["end_char"]] == expected
