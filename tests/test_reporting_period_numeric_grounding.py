import pytest

from agenda_intelligence.services import check_evidence_packet


def _check(claim, source):
    packet = {
        "claims": [{"claim_id": "report", "text": claim, "source_ids": ["report-data"]}],
        "sources": [{"source_id": "report-data", "text": source}],
    }
    return check_evidence_packet(packet)["response"]["claims"][0]


SOURCE = "In the first nine months of 2026, 201 people enrolled in the PrEP programme."


@pytest.mark.parametrize("period", ["nine", "9"])
def test_same_reporting_period_supports_words_and_digits(period):
    claim = f"In the first {period} months of 2026, 201 people enrolled in the PrEP programme."
    result = _check(claim, SOURCE)
    assert result["packet_status"] == "packet_complete"
    assert result["lexical_support"]["unmatched_numbers"] == []


@pytest.mark.parametrize("period", ["twelve", "12"])
def test_changed_reporting_period_with_same_count_requires_review(period):
    claim = f"In the first {period} months of 2026, 201 people enrolled in the PrEP programme."
    result = _check(claim, SOURCE)
    assert result["packet_status"] == "source_review_required"
    assert f"first {period} months of 2026" in result["lexical_support"]["unmatched_numbers"]


def test_report_period_does_not_borrow_other_year_count():
    claim = "In the first nine months of 2026, 201 people enrolled in the PrEP programme."
    source = "In the first nine months of 2025, 201 people enrolled in the PrEP programme."
    assert "first nine months of 2026" in _check(claim, source)["lexical_support"]["unmatched_numbers"]


def test_source_without_explicit_window_cannot_supply_window():
    result = _check(SOURCE, "In 2026, 201 people enrolled in the PrEP programme.")
    assert result["packet_status"] == "source_review_required"
    assert "first nine months of 2026" in result["lexical_support"]["unmatched_numbers"]


def test_different_window_with_equal_context_cannot_lend_its_count():
    longer = "In the first twelve months of 2026, 250 people enrolled in the PrEP programme."
    source = f"{SOURCE} {longer}"
    assert _check(SOURCE, source)["packet_status"] == "packet_complete"
    assert _check(longer, source)["packet_status"] == "packet_complete"
    swapped = longer.replace("250", "201")
    result = _check(swapped, source)
    assert result["packet_status"] == "source_review_required"
    assert "201" in result["lexical_support"]["unmatched_numbers"]
