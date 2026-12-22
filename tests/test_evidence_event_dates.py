"""The date of opening registration must not become the launch date."""

import pytest

from agenda_intelligence.services import check_evidence_packet

PUBLIC_REPORT = (
    "The information system opened for registration on 6 November 2024 and was launched on 4 December 2024, "
    "allowing operators and their authorised representatives to submit due diligence statements."
)
COMPACT = "The information system opened for registration on 6 November 2024 and was launched on 4 December 2024."
LAUNCH = "The information system was launched on "
REGISTRATION = "The information system opened for registration on "


def check(claim, *sources):
    ids = [f"s{i}" for i in range(len(sources))]
    r = check_evidence_packet(
        {
            "claims": [{"claim_id": "event", "text": claim, "source_ids": ids}],
            "sources": [{"source_id": sid, "text": text} for sid, text in zip(ids, sources)],
        }
    )["response"]
    assert r["factuality_status"] == "not_assessed"
    return r["claims"][0]


@pytest.mark.parametrize("source", [PUBLIC_REPORT, COMPACT])
@pytest.mark.parametrize("claim,date", [(LAUNCH, "6 November 2024"), (REGISTRATION, "4 December 2024")])
def test_different_event_date_is_not_numeric_support(source, claim, date):
    r = check(claim + date + ".", source)
    assert r["packet_status"] == "source_review_required"
    assert "unmatched_numbers" in r["issues"]


@pytest.mark.parametrize("source", [PUBLIC_REPORT, COMPACT])
@pytest.mark.parametrize("claim", [LAUNCH + "4 December 2024.", REGISTRATION + "2024-11-06."])
def test_both_correct_dates_are_preserved(source, claim):
    r = check(claim, source)
    assert r["packet_status"] == "packet_complete"
    assert r["lexical_support"]["unmatched_numbers"] == []


def test_later_launch_belongs_to_the_explicitly_named_second_system():
    r = check(
        LAUNCH + "6 November 2024.",
        "The information system opened for registration on 6 November 2024 and the test portal was "
        "launched on 6 November 2024.",
    )
    assert r["packet_status"] == "source_review_required"
    assert "unmatched_numbers" in r["issues"]


def test_separate_explicitly_supporting_source_is_not_ignored():
    claim = LAUNCH + "6 November 2024."
    assert check(claim, PUBLIC_REPORT, claim)["lexical_support"]["unmatched_numbers"] == []


def test_date_without_a_recognized_event_keeps_existing_behavior():
    claim = "The filing deadline is 12 May 2024."
    assert check(claim, "The filing deadline is 2024-05-12.")["packet_status"] == "packet_complete"


def test_other_system_with_correct_launch_date_cannot_clear_mismatch():
    r = check(LAUNCH + "6 November 2024.", PUBLIC_REPORT, "The audit portal was launched on 6 November 2024.")
    assert r["packet_status"] == "source_review_required"
    assert "unmatched_numbers" in r["issues"]


@pytest.mark.parametrize(
    "other_text",
    [
        "The information system was not launched on 6 November 2024.",
        "The information system was scheduled to be launched on 6 November 2024.",
        "The information system was to be launched on 6 November 2024.",
        "If the information system was launched on 6 November 2024, users would be notified.",
    ],
)
def test_nonactual_launch_report_does_not_satisfy_competing_date(other_text):
    r = check(LAUNCH + "6 November 2024.", PUBLIC_REPORT, other_text)
    assert r["packet_status"] == "source_review_required"
    assert "unmatched_numbers" in r["issues"]
