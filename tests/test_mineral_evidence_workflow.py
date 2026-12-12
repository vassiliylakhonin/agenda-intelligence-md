"""Action-bound evidence requests and conservative, caller-supplied revision review."""

import copy
import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from agenda_intelligence.services import critical_minerals_due_diligence

ROOT = Path(__file__).resolve().parents[1]
SCHEMAS = ROOT / "schemas/v1"


def dossier():
    # Synthetic structural control, not authenticated documents or external demand.
    request = json.loads(
        (ROOT / "examples/critical-minerals-due-diligence/contract/ready_for_human_review.request.json").read_text()
    )
    for source in request["supplied_sources"]:
        source["title"] = source["title"].replace("Illustrative", "Provided")
        source["excerpt"] = source["excerpt"].replace("ILLUSTRATIVE ONLY. ", "")
    return request


def evaluate(request):
    result = critical_minerals_due_diligence(request)
    assert result["valid"], result
    response = result["response"]
    Draft202012Validator(
        json.loads((SCHEMAS / "critical-minerals-due-diligence-response.schema.json").read_text())
    ).validate(response)
    return response, response["dossier_review"]["evidence_workflow"]


def test_evidence_request_contains_exact_repairs_and_a_non_evidence_blank_template():
    request = dossier()
    request["supplied_sources"] = request["supplied_sources"][:1]
    request["supplied_sources"][0]["valid_until"] = "2026-01-01"
    _, flow = evaluate(request)
    assert flow["decision"]["stage"] == "pre_offtake_agreement"
    assert flow["decision"]["question"] == request["decision_question"]
    first = flow["evidence_requests"][0]
    assert first["source_refs"] == ["supplied_sources[0]"]
    assert any("expired" in issue for issue in first["issues"])
    assert request["project_name"] in first["request_text"]
    assert first["source_template"]["excerpt"] == ""
    assert first["source_template"]["scope"]["project_name"] == request["project_name"]
    request["supplied_sources"] = [first["source_template"]]
    response, _ = evaluate(request)
    assert response["decision_readiness_score"] == 0
    assert flow["revision"]["status"] == "not_provided"


def test_updated_dossier_rechecks_both_inputs_and_reports_new_lost_and_remaining_coverage():
    request = dossier()
    previous = copy.deepcopy(request)
    previous["supplied_sources"] = previous["supplied_sources"][:1]
    request["supplied_sources"] = request["supplied_sources"][1:3]
    request["previous_submission"] = previous
    response, flow = evaluate(request)
    revision = flow["revision"]
    assert revision["status"] == "compared"
    assert revision["newly_reviewable_source_types"] == [
        source["source_type"] for source in request["supplied_sources"]
    ]
    assert revision["no_longer_reviewable_source_types"] == [previous["supplied_sources"][0]["source_type"]]
    assert len(revision["still_missing_source_types"]) == 5
    assert response["authorization_granted"] is False
    assert flow["documentary_next_step"] == "collect_evidence"


@pytest.mark.parametrize(
    "field,value",
    [
        ("decision_stage", "pre_exploration"),
        ("project_name", "Other project"),
        ("decision_question", "Ship now?"),
        ("target_market", "us"),
        ("counterparties", [{"name": "Other buyer", "role": "offtake_buyer", "jurisdiction": "Japan"}]),
    ],
)
def test_changed_decision_scope_cannot_be_presented_as_progress(field, value):
    request = dossier()
    request["previous_submission"] = copy.deepcopy(request)
    request[field] = value
    _, flow = evaluate(request)
    revision = flow["revision"]
    assert revision["status"] == "not_comparable"
    assert field in revision["changed_scope_fields"]
    assert revision["newly_reviewable_source_types"] == []
    assert revision["no_longer_reviewable_source_types"] == []


def test_expiry_regression_removed_blockers_and_unchanged_retry_are_not_improvements():
    request = dossier()
    request["supplied_sources"][0]["valid_until"] = request["assessment_date"]
    previous = copy.deepcopy(request)
    previous["blockers"] = ["Ownership disputed"]
    request["previous_submission"] = previous
    _, flow = evaluate(request)
    assert flow["revision"]["newly_reviewable_source_types"] == []
    assert flow["revision"]["removed_caller_blockers"] == ["Ownership disputed"]
    assert any("not proof" in line for line in flow["revision"]["limitations"])
    request["assessment_date"] = "2026-10-06"
    _, flow = evaluate(request)
    assert flow["revision"]["no_longer_reviewable_source_types"] == [request["supplied_sources"][0]["source_type"]]
    request["assessment_date"] = "2026-10-04"
    _, flow = evaluate(request)
    assert flow["revision"]["status"] == "not_comparable"
    assert "assessment_date_moved_backwards" in flow["revision"]["comparison_blockers"]


def test_complete_coverage_prepares_human_review_and_prior_input_does_not_change_current_decision():
    request = dossier()
    expected = critical_minerals_due_diligence(request)["response"]
    previous = copy.deepcopy(request)
    previous["supplied_sources"] = []
    request["previous_submission"] = previous
    response, flow = evaluate(request)
    assert flow["documentary_next_step"] == "prepare_human_review"
    assert flow["evidence_requests"] == []
    assert len(flow["revision"]["newly_reviewable_source_types"]) == 8
    assert flow["authorization_granted"] is False
    assert response["operational_decision"] == expected["operational_decision"]
    assert response["operational_decision"]["decision"] == "require_approval"


@pytest.mark.parametrize("previous", [None, {}, {"previous_submission": {}}, {"decision_readiness_score": 100}])
def test_previous_submission_is_a_request_not_an_untrusted_previous_verdict(previous):
    request = dossier()
    request["previous_submission"] = previous
    assert critical_minerals_due_diligence(request)["valid"] is False


def test_lot_lineage_changes_routing_without_raising_documentary_score():
    request = dossier()
    request["lot_lineage"] = json.loads(
        (ROOT / "examples/critical-minerals-due-diligence/lot-lineage/pair.json").read_text()
    )
    linked, _ = evaluate(request)
    verdict = linked["dossier_review"]["lot_lineage_review"]
    assert verdict["status"] == "linked_as_supplied"
    assert verdict["origin_verified"] is False

    request["lot_lineage"]["transformation"]["output_lot_ids"] = ["urn:example:other-lot"]
    broken, flow = evaluate(request)
    assert broken["dossier_review"]["lot_lineage_review"]["issues"][0]["code"] == "shipment_output_link_missing"
    assert broken["operational_decision"]["decision"] == "request_evidence"
    assert flow["documentary_next_step"] == "collect_evidence"
    assert broken["decision_readiness_score"] == linked["decision_readiness_score"]


@pytest.mark.parametrize("mode", ["linked", "absent", "wrong"])
def test_dte_container_handoff_resolves_original_event_fields(mode):
    request = dossier()
    lineage = json.loads(
        (ROOT / "examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json").read_text()
    )
    request["lot_lineage"] = lineage
    handoff = lineage["dte_container_handoff"]
    if mode == "absent":
        del handoff["loading"]
    if mode == "wrong":
        handoff["loading"]["credential"]["credentialSubject"][0]["parentID"] = "urn:example:wrong"
    response, _ = evaluate(request)
    review = response["dossier_review"]["lot_lineage_review"]
    issue = {
        "linked": None,
        "absent": "container_loading_record_missing",
        "wrong": "container_loading_wrong_container",
    }[mode]
    assert review["shipment_container_id"] == lineage["shipment"]["lot_id"]
    assert review["shipment_lot_id"] == (None if issue else lineage["transformation"]["output_lot_ids"][0])
    assert review["origin_verified"] is False
    assert [row["code"] for row in review["issues"]] == ([issue] if issue else [])
    assert response["operational_decision"]["decision"] == ("request_evidence" if issue else "require_approval")
    actions = [
        row["action"] for row in response["dossier_review"]["owner_actions"] if row["source_type"] == "lot_lineage"
    ]
    container = lineage["shipment"]["lot_id"]
    if mode == "absent":
        assert actions == [f"Request the loading record for container {container} from the supplier."]
    elif mode == "wrong":
        assert "refers to container urn:example:wrong" in actions[0]
        assert f"the shipment lists {container}" in actions[0]
    else:
        assert not actions


_TIME_CASES = json.loads((ROOT / "tests/fixtures/mineral-handoff-time.json").read_text())


@pytest.mark.parametrize("row", _TIME_CASES, ids=[row["name"] for row in _TIME_CASES])
def test_dte_compares_event_instants_without_rounding_or_guessing(row):
    request = dossier()
    lineage = json.loads(
        (ROOT / "examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json").read_text()
    )
    request["lot_lineage"] = lineage
    handoff = lineage["dte_container_handoff"]
    for event, timestamp in (
        (handoff["departure"]["credentialSubject"][0], row["departure"]),
        (handoff["loading"]["credential"]["credentialSubject"][0], row["loading"]),
    ):
        event.pop("eventTimeZoneOffset", None)
        event.update(timestamp)
    result, _ = evaluate(request)
    review = result["dossier_review"]["lot_lineage_review"]
    assert [issue["code"] for issue in review["issues"]] == (
        [] if row["linked"] else ["container_loading_time_not_established"]
    )
    assert result["operational_decision"]["decision"] == ("require_approval" if row["linked"] else "request_evidence")
    if not row["linked"]:
        actions = [x["action"] for x in result["dossier_review"]["owner_actions"] if x["source_type"] == "lot_lineage"]
        assert "explicit timestamp offsets" in actions[0]


@pytest.mark.parametrize("source_type", ["responsible_sourcing_due_diligence", "csddd_human_rights_and_esg_audit"])
def test_sourcing_audit_counts_for_dossier_but_cannot_supply_lot_evidence(source_type):
    request = dossier()
    directory = ROOT / "examples/critical-minerals-due-diligence/lot-lineage"
    request["lot_lineage"] = json.loads((directory / "pair.json").read_text())
    audit_ref = "supplied_sources[4]"
    request["supplied_sources"][4]["source_type"] = source_type
    request["supplied_sources"][4][
        "excerpt"
    ] = "RMAP assessment of the smelter management system only; no material or lot was assessed."
    control, _ = evaluate(request)
    assert control["dossier_review"]["lot_lineage_review"]["status"] == "linked_as_supplied"
    assert control["operational_decision"]["decision"] == "require_approval"
    request["lot_lineage"]["origins"][0]["source_ref"] = audit_ref
    disputed, flow = evaluate(request)
    review = disputed["dossier_review"]["lot_lineage_review"]
    assert review["issues"] == [{"code": "sourcing_audit_not_lot_evidence", "reference": audit_ref}]
    assert review["status"] == "needs_evidence"
    assert review["origin_verified"] is False
    assert disputed["operational_decision"]["decision"] == "request_evidence"
    assert flow["documentary_next_step"] == "collect_evidence"
    assert disputed["decision_readiness_score"] == control["decision_readiness_score"]
    assert any(
        audit_ref in row["action"] and "lot-specific" in row["action"]
        for row in disputed["dossier_review"]["owner_actions"]
    )


def test_sourcing_audit_cannot_supply_the_loading_event():
    request = dossier()
    filename = ROOT / "examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json"
    request["lot_lineage"] = json.loads(filename.read_text())
    request["lot_lineage"]["dte_container_handoff"]["loading"]["source_ref"] = "supplied_sources[4]"
    response, _ = evaluate(request)
    lineage = response["dossier_review"]["lot_lineage_review"]
    assert lineage["shipment_lot_id"] is None
    assert [issue["code"] for issue in lineage["issues"]] == [
        "sourcing_audit_not_lot_evidence",
        "container_loading_source_not_reviewable",
    ]
    assert response["operational_decision"]["decision"] == "request_evidence"


@pytest.mark.parametrize(
    ("source_type", "role"),
    [
        ("refinery_smelter_capacity_analysis", "shipment"),
        ("global_market_pricing_benchmark", "transformation"),
        ("substitute_chemistry_risk_assessment", "origin"),
        ("refinery_smelter_capacity_analysis", "loading"),
    ],
)
def test_background_document_does_not_substitute_for_lot_record(source_type, role):
    request = dossier()
    directory = ROOT / "examples/critical-minerals-due-diligence/lot-lineage"
    filename = "dte-handoff.synthetic.json" if role == "loading" else "pair.json"
    lineage = json.loads((directory / filename).read_text())
    request["lot_lineage"] = lineage
    ref = f"supplied_sources[{len(request['supplied_sources'])}]"
    request["supplied_sources"].append(
        {
            **request["supplied_sources"][0],
            "source_type": source_type,
            "document_id": "EX-BACKGROUND",
            "title": "Background analysis for the facility",
            "excerpt": "This record does not name a shipment or lot.",
        }
    )
    control, _ = evaluate(request)
    assert control["dossier_review"]["lot_lineage_review"]["status"] == "linked_as_supplied"
    selected = {
        "shipment": lineage["shipment"],
        "transformation": lineage["transformation"],
        "origin": lineage["origins"][0],
    }.get(role)
    if role == "loading":
        selected = lineage["dte_container_handoff"]["loading"]
    selected["source_ref"] = ref
    response, flow = evaluate(request)
    review = response["dossier_review"]["lot_lineage_review"]
    assert review["issues"][0] == {"code": "context_record_not_lot_evidence", "reference": ref}
    assert review["status"] == "needs_evidence"
    assert review["origin_verified"] is False
    assert response["operational_decision"]["decision"] == "request_evidence"
    assert response["decision_readiness_score"] == control["decision_readiness_score"]
    assert flow["documentary_next_step"] == "collect_evidence"
    assert any(
        "lot-specific" in row["action"] and ref in row["action"] for row in response["dossier_review"]["owner_actions"]
    )
