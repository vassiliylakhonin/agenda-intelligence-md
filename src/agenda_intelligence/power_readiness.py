"""Bounded, opt-in evidence screen; not a power system or certification model."""

from __future__ import annotations

PROFILE = "data_center_power_v1"
# Stable caller-facing claim IDs, exact claim texts and required evidence kinds.
CRITERIA = {
    "power": ("Firm net power at the project delivery point covers peak facility demand.", "firm_power_record"),
    "energization": (
        "The selected site has documented energization and commissioning acceptance.",
        "energization_acceptance",
    ),
    "gas": (
        "Firm site-specific gas allocation covers required gas flow, pressure and curtailment conditions.",
        "gas_allocation",
    ),
    "reserve": (
        "Site-level redundancy and reserve performance is documented at the critical-load boundary.",
        "reserve_test",
    ),
    "approvals": ("Applicable site-specific approval and permit conditions have been documented.", "permit_register"),
    "cost": (
        "Comparable delivered electricity cost is supported by committed commercial terms and load assumptions.",
        "cost_schedule",
    ),
    "emissions": (
        "Project emissions estimates are supported by documented fuel, efficiency and boundary assumptions.",
        "emissions_record",
    ),
    "availability": (
        "Measured critical-load availability meets the declared availability target over the declared interval.",
        "availability_record",
    ),
}


def profile_errors(request: dict) -> list[str]:
    """Reject incomplete, mixed-site or weakened profile requests."""
    claims = {c["claim_id"]: c for c in request["claims"]}
    errors = []
    sites = set()
    for criterion, (text, _) in CRITERIA.items():
        item = claims.get(criterion)
        if item is None:
            errors.append(f"readiness_profile: missing required claim {criterion}")
            continue
        ids = item.get("subject_identifiers", [])
        jurisdiction = item.get("jurisdiction")
        if len(ids) != 1 or not ids[0].strip() or not jurisdiction or not jurisdiction.strip():
            errors.append(f"readiness_profile: {criterion} requires one site identifier and jurisdiction")
        else:
            sites.add((ids[0], jurisdiction))
        if item["claim_text"] != text or item["claim_kind"] != "world_fact":
            errors.append(f"readiness_profile: {criterion} requires its canonical world_fact claim text")
        if item["min_independent_sources"] < 2 or item["freshness_horizon_days"] > 30:
            errors.append(
                f"readiness_profile: {criterion} requires at least two independent groups and at most 30 retrieval days"
            )
    if len(sites) > 1:
        errors.append("readiness_profile: all criteria must refer to the same site and jurisdiction")
    return errors


def relevant_support(item: dict, criterion: str) -> bool:
    """Do not turn an announcement/target into a verified operating claim."""
    metadata = item.get("readiness_document", {})
    allowed_kinds = {CRITERIA[criterion][1], "independent_review"}
    return metadata.get("criterion") == criterion and metadata.get("kind") in allowed_kinds


def role_independence(support: list[dict], criterion: str) -> bool:
    """Two differently typed records must also have different source groups."""
    kind = CRITERIA[criterion][1]
    primary = {i["source_group"] for i in support if i["readiness_document"]["kind"] == kind}
    reviews = {i["source_group"] for i in support if i["readiness_document"]["kind"] == "independent_review"}
    return any(a != b for a in primary for b in reviews)


def screen(results: list[dict]) -> dict:
    verdicts = {r["claim_id"]: r["verdict"] for r in results}
    missing = [key for key in CRITERIA if verdicts[key] != "verified"]
    return {
        "profile": PROFILE,
        "status": "review_required" if missing else "evidence_threshold_met_human_review_required",
        "criteria_count": len(CRITERIA),
        "unresolved_criteria": missing,
        "human_review_required": True,
        "not_certification": True,
    }
