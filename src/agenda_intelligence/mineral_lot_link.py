"""Review a normalized, single-step lot link without verifying origin or credentials."""

from .mineral_dte_handoff import resolve_mineral_container

SOURCING_AUDIT_TYPES = {"responsible_sourcing_due_diligence", "csddd_human_rights_and_esg_audit"}
CONTEXT_ONLY_TYPES = {
    "global_market_pricing_benchmark",
    "substitute_chemistry_risk_assessment",
    "refinery_smelter_capacity_analysis",
}


def review_mineral_lot_link(lineage, source_reviews):
    shipment, transformation, origins = (lineage[k] for k in ("shipment", "transformation", "origins"))
    issues = []

    def add(code, reference):
        issues.append({"code": code, "reference": reference})

    eligible, sourcing_audits, context_only = set(), set(), set()
    for row in source_reviews:
        if row["status"] == "eligible_for_review":
            source_type = row.get("source_type")
            if source_type in SOURCING_AUDIT_TYPES:
                sourcing_audits.add(row["source_ref"])
            elif source_type in CONTEXT_ONLY_TYPES:
                context_only.add(row["source_ref"])
            else:
                eligible.add(row["source_ref"])
    handoff = lineage.get("dte_container_handoff")
    loading = handoff.get("loading") if handoff is not None else None
    audit_refs_used, context_refs_used = {}, {}
    for record in (shipment, transformation, *origins):
        ref = record["source_ref"]
        if ref in sourcing_audits:
            audit_refs_used[ref] = None
        elif ref in context_only:
            context_refs_used[ref] = None
        elif ref not in eligible:
            add("record_not_reviewable", ref)
    if loading is not None and loading["source_ref"] in sourcing_audits:
        audit_refs_used[loading["source_ref"]] = None
    if loading is not None and loading["source_ref"] in context_only:
        context_refs_used[loading["source_ref"]] = None
    for ref in audit_refs_used:
        add("sourcing_audit_not_lot_evidence", ref)
    for ref in context_refs_used:
        add("context_record_not_lot_evidence", ref)
    outputs = set(transformation["output_lot_ids"])
    inputs = transformation["input_lot_ids"]
    lot = resolve_mineral_container(shipment, handoff, eligible, add) if handoff is not None else shipment["lot_id"]
    if lot is not None and lot not in outputs:
        add("shipment_output_link_missing", lot)
    for ids in (transformation["input_lot_ids"], transformation["output_lot_ids"]):
        seen = set()
        for lot_id in ids:
            if lot_id in seen:
                add("duplicate_transformation_lot", lot_id)
            seen.add(lot_id)
    origin_ids = {}
    for record in origins:
        lot_id = record["lot_id"]
        if lot_id in origin_ids:
            add("duplicate_origin_lot", lot_id)
        origin_ids[lot_id] = None
    for lot_id in inputs:
        if lot_id not in origin_ids:
            add("input_origin_link_missing", lot_id)
        if lot_id in outputs:
            add("input_output_lot_reused", lot_id)
    for lot_id in origin_ids:
        if lot_id not in inputs:
            add("origin_not_used_in_transformation", lot_id)
    return {
        "profile": "mineral-lot-link.v1",
        "status": "needs_evidence" if issues else "linked_as_supplied",
        "shipment_lot_id": lot,
        **({"shipment_container_id": shipment["lot_id"]} if handoff is not None else {}),
        "issues": issues,
        "origin_verified": False,
    }
