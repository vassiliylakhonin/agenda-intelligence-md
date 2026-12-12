import { resolveMineralContainer } from './mineral_dte_handoff.js';

const SOURCING_AUDIT_TYPES = new Set(['responsible_sourcing_due_diligence', 'csddd_human_rights_and_esg_audit']);
const CONTEXT_ONLY_TYPES = new Set(['global_market_pricing_benchmark', 'substitute_chemistry_risk_assessment', 'refinery_smelter_capacity_analysis']);

// Checks caller-supplied links only. Never resolves URLs, verifies credentials, or infers origin.
export function reviewMineralLotLink(lineage, sourceReviews) {
  const { shipment, transformation, origins } = lineage;
  const issues = [];
  const add = (code, reference) => issues.push({code, reference});
  const eligible = new Set(), sourcingAudits = new Set(), contextOnly = new Set();
  for (const row of sourceReviews) if (row.status === 'eligible_for_review') {
    (SOURCING_AUDIT_TYPES.has(row.source_type) ? sourcingAudits : CONTEXT_ONLY_TYPES.has(row.source_type) ? contextOnly : eligible).add(row.source_ref);
  }
  const handoff = lineage.dte_container_handoff;
  const auditRefsUsed = new Set(), contextRefsUsed = new Set();
  for (const record of [shipment, transformation, ...origins]) {
    if (sourcingAudits.has(record.source_ref)) auditRefsUsed.add(record.source_ref);
    else if (contextOnly.has(record.source_ref)) contextRefsUsed.add(record.source_ref);
    else if (!eligible.has(record.source_ref)) add('record_not_reviewable', record.source_ref);
  }
  const loadingRef = handoff?.loading?.source_ref;
  if (sourcingAudits.has(loadingRef)) auditRefsUsed.add(loadingRef);
  if (contextOnly.has(loadingRef)) contextRefsUsed.add(loadingRef);
  for (const ref of auditRefsUsed) add('sourcing_audit_not_lot_evidence', ref);
  for (const ref of contextRefsUsed) add('context_record_not_lot_evidence', ref);
  const lot = handoff ? resolveMineralContainer(shipment, handoff, eligible, add) : shipment.lot_id;
  if (lot !== null && !transformation.output_lot_ids.includes(lot)) add('shipment_output_link_missing', lot);
  for (const ids of [transformation.input_lot_ids, transformation.output_lot_ids]) {
    const seen = new Set();
    for (const id of ids) {
      if (seen.has(id)) add('duplicate_transformation_lot', id);
      seen.add(id);
    }
  }
  const originIds = new Set();
  for (const {lot_id} of origins) {
    if (originIds.has(lot_id)) add('duplicate_origin_lot', lot_id);
    originIds.add(lot_id);
  }
  for (const id of transformation.input_lot_ids) {
    if (!originIds.has(id)) add('input_origin_link_missing', id);
    if (transformation.output_lot_ids.includes(id)) add('input_output_lot_reused', id);
  }
  for (const id of originIds) {
    if (!transformation.input_lot_ids.includes(id)) add('origin_not_used_in_transformation', id);
  }
  return {profile:'mineral-lot-link.v1', status:issues.length ? 'needs_evidence' : 'linked_as_supplied',
    shipment_lot_id:lot, ...(handoff ? {shipment_container_id:shipment.lot_id} : {}), issues, origin_verified:false};
}
