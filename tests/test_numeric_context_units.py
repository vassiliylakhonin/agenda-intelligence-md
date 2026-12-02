"""Bounded numeric context diagnostics, including positive conversion controls."""

import pytest

from agenda_intelligence import review_rag_answer
from agenda_intelligence.grounding import _numeric_fact_keys
from agenda_intelligence.services import check_evidence_packet


def review(claim, source):
    return review_rag_answer(claim + " [source]", [{"source_id": "source", "text": source}])


@pytest.mark.parametrize(
    "claim,source",
    [
        ("The Hazel container weighs 1 kg.", "The Hazel container weighs 1000 grams."),
        ("The Orchid cable spans 2 km.", "The Orchid cable spans 2000 meters."),
        ("The Fern session lasts 2 hours.", "The Fern session lasts 120 minutes."),
        ("The Thorn dose is 3 grams.", "The Thorn dose is 3000 milligrams."),
        ("Груз Лилия весит 2 килограмма.", "Груз Лилия весит 2000 граммов."),
        ("The Ash balance is -62 dollars.", "The Ash balance is negative 62 dollars."),
    ],
)
def test_supported_dimensional_conversions_do_not_require_revision(claim, source):
    result = review(claim, source)
    assert result["route"] == "human_review"
    assert result["verification"]["factuality_status"] == "not_assessed"


@pytest.mark.parametrize(
    "claim,source",
    [
        ("The Lotus crate weighs 72 kilograms.", "The Lotus crate weighs 72 grams."),
        ("The Lotus crate weighs 72 meters.", "The Lotus crate weighs 72 grams."),
        ("The Ash balance is positive 62 dollars.", "The Ash balance is negative 62 dollars."),
        ("The Oak session lasts 6 hours.", "The Oak session lasts 6 minutes."),
        (
            "The Olive branch employs 96 staff.",
            "The Olive branch employs 48 staff. The Hawthorn branch employs 96 staff.",
        ),
        (
            "The Olive branch employs 96 staff.",
            "The Olive branch employs 48 staff and the Hawthorn branch employs 96 staff.",
        ),
        ("The Olive branch employs 96 staff.", "The Hawthorn branch employs 96 staff."),
        (
            "The Olive branch employs 96 staff.",
            "The Olive branch employs 48 staff and uses 96 desks.",
        ),
    ],
)
def test_wrong_unit_sign_entity_or_attribute_requires_review(claim, source):
    result = review(claim, source)
    assert result["route"] == "revise"
    assert result["verification"]["claims"][0]["lexical_support"]["unmatched_numbers"]


def test_explicit_multiple_claims_keep_their_own_numeric_context():
    result = review(
        "The Olive branch employs 48 staff and the Hawthorn branch employs 96 staff.",
        "The Olive branch employs 48 staff. The Hawthorn branch employs 96 staff.",
    )
    assert result["route"] == "human_review"


def test_measurement_parser_does_not_steal_currency_scales():
    assert _numeric_fact_keys("-$5M") == _numeric_fact_keys("-5000000 USD")
    assert _numeric_fact_keys("5m USD") == _numeric_fact_keys("5000000 USD")
    assert _numeric_fact_keys("5 m") == _numeric_fact_keys("500 cm")


_TEU_REPORT = "Rotterdam container throughput in 2025 rose 3.1% to {} million TEU."


def test_published_quantity_at_lower_precision_is_supported_for_local_review():
    result = review(_TEU_REPORT.format("14.2"), _TEU_REPORT.format("14.245"))
    assert result["route"] == "human_review"
    assert result["verification"]["claims"][0]["lexical_support"]["unmatched_numbers"] == []
    strict = check_evidence_packet(result["packet"])["response"]
    assert strict["claims"][0]["lexical_support"]["unmatched_numbers"] == ["14.2"]


@pytest.mark.parametrize(
    "source,unmatched",
    [
        (_TEU_REPORT.format("14.250"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("2025", "2024"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("TEU", "tonnes"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("Rotterdam", "Antwerp"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("throughput", "capacity"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("rose", "fell"), "14.2"),
        (_TEU_REPORT.format("14.245").replace("3.1%", "3.149%"), "3.1%"),
        (_TEU_REPORT.format("14.245").replace("to ", "to at least "), "14.2"),
    ],
)
def test_near_values_with_conflicting_quantities_or_context_require_revision(source, unmatched):
    result = review(_TEU_REPORT.format("14.2"), source)
    assert result["route"] == "revise"
    assert unmatched in result["verification"]["claims"][0]["lexical_support"]["unmatched_numbers"]


def test_conflicting_source_quantities_cannot_be_resolved_by_rounding_one_source():
    result = review_rag_answer(
        _TEU_REPORT.format("14.2") + " [a] [b]",
        [
            {"source_id": "a", "text": _TEU_REPORT.format("14.245")},
            {"source_id": "b", "text": _TEU_REPORT.format("14.345")},
        ],
    )
    assert result["route"] == "revise"
    assert "14.2" in result["verification"]["claims"][0]["lexical_support"]["unmatched_numbers"]
