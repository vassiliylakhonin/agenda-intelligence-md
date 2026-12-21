"""The packet checker must not turn a directive into a completed event."""

import pytest

from agenda_intelligence.sarif import render_evidence_packet_sarif
from agenda_intelligence.services import check_evidence_packet

CLAIM = (
    "The Energy Inspection implemented online monitoring through integration between the oil depots and Energonazorat."
)
ORDER = (
    "The Energy Inspection was instructed to take steps to implement online monitoring "
    "through integration between the oil depots and Energonazorat."
)
ISSUE = "lexical_support_completion_unconfirmed"


def check(claim, texts):
    ids = [f"s{i}" for i in range(len(texts))]
    request = {
        "claims": [{"claim_id": "c1", "text": claim, "source_ids": ids}],
        "sources": [{"source_id": sid, "text": text} for sid, text in zip(ids, texts)],
    }
    return check_evidence_packet(request)["response"]


def test_resolution_678_directive_is_not_implementation():
    result = check(CLAIM, [ORDER])
    assert result["packet_status"] == "source_review_required"
    assert result["factuality_status"] == "not_assessed"
    assert result["claims"][0]["issues"] == [ISSUE]
    assert "dated" in result["owner_actions"][0].lower()
    sarif = render_evidence_packet_sarif(result, "fixture.json")
    assert sarif["runs"][0]["results"][0]["ruleId"] == ISSUE


def test_resolution_678_full_implementation_detail_in_directive():
    detailed = (
        "The Energy Inspection was instructed to take steps to implement online monitoring "
        "through integration between the oil depots' 1C software and Energonazorat."
    )
    assert ISSUE in check(CLAIM, [detailed])["claims"][0]["issues"]


@pytest.mark.parametrize(
    "claim,sources",
    [
        (ORDER, [ORDER]),
        (CLAIM, [CLAIM]),
        (CLAIM, [ORDER, CLAIM]),
        (CLAIM, [ORDER + " " + CLAIM]),
        (CLAIM, ["On 2026-12-19, " + CLAIM.replace("The", "the", 1), ORDER]),
        (CLAIM, [ORDER, CLAIM.removesuffix(".") + " on 2026-12-19."]),
        ("The depot launched its new receiving portal.", ["The depot launched its new receiving portal."]),
    ],
)
def test_directive_claim_or_matching_completion_is_not_flagged(claim, sources):
    result = check(claim, sources)
    assert result["packet_status"] == "packet_complete", result["claims"][0]
    assert result["factuality_status"] == "not_assessed"


@pytest.mark.parametrize(
    "not_confirmation",
    [
        CLAIM.replace("implemented", "will implement"),
        CLAIM.replace("implemented", "did not implement"),
        CLAIM.replace("implemented", "had not implemented"),
        CLAIM.replace("Energonazorat", "another platform"),
        CLAIM.replace("The Energy Inspection", "The transport ministry"),
        (
            "If the Energy Inspection implemented online monitoring through integration between"
            " the oil depots and Energonazorat, it would issue an alert."
        ),
        CLAIM.removesuffix(".") + " if the budget cleared.",
        "The operator implemented a separate fuel-loading digitization project.",
    ],
)
def test_unrelated_prospective_or_negated_claim_does_not_clear(not_confirmation):
    assert ISSUE in check(CLAIM, [ORDER, not_confirmation])["claims"][0]["issues"]


def test_launch_verb_uses_same_guard():
    claim = "The depot launched its new receiving portal."
    assert ISSUE in check(claim, ["The depot was ordered to launch its new receiving portal."])["claims"][0]["issues"]


def test_deploy_verb_uses_same_guard():
    claim = "The depot deployed its new receiving system."
    assert ISSUE in check(claim, ["The depot must deploy its new receiving system."])["claims"][0]["issues"]
