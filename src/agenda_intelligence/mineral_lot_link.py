"""Review a normalized, single-step lot link without verifying origin or credentials."""

from .mineral_dte_handoff import resolve_mineral_container


def review_mineral_lot_link(lineage, source_reviews):
    shipment, transformation, origins = (lineage[k] for k in ("shipment", "transformation", "origins"))
    issues = []

    def add(code, reference):
        issues.append({"code": code, "reference": reference})

    eligible = {row["source_ref"] for row in source_reviews if row["status"] == "eligible_for_review"}
    for record in (shipment, transformation, *origins):
        if record["source_ref"] not in eligible:
            add("record_not_reviewable", record["source_ref"])
    outputs = set(transformation["output_lot_ids"])
    inputs = transformation["input_lot_ids"]
    handoff = lineage.get("dte_container_handoff")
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
