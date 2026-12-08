import { resolveMineralContainer } from './mineral_dte_handoff.js';

// Checks caller-supplied links only. Never resolves URLs, verifies credentials, or infers origin.
export function reviewMineralLotLink(lineage, sourceReviews) {
  const { shipment, transformation, origins } = lineage;
  const issues = [];
  const add = (code, reference) => issues.push({code, reference});
  const eligible = new Set(sourceReviews.filter(row => row.status === 'eligible_for_review').map(row => row.source_ref));
  for (const record of [shipment, transformation, ...origins]) {
    if (!eligible.has(record.source_ref)) add('record_not_reviewable', record.source_ref);
  }
  const handoff = lineage.dte_container_handoff;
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
