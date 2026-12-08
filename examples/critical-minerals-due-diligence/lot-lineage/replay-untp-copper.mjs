import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { reviewMineralLotLink } from '../../../deploy/cloudflare-worker/src/mineral_lot_link.js';

// Offline replay of named official sample files. No URL resolution, credential validation or live Worker call.
const directory = process.argv[2];
if (!directory) throw new Error('Usage: node replay-untp-copper.mjs <directory-of-official-samples>');
const sample = (name = '') => JSON.parse(readFileSync(resolve(directory,
  `DigitalTraceabilityEvent_${name ? `${name}_` : ''}instance.json`), 'utf8')).credentialSubject;
const [dispatch] = sample();
const [receipt] = sample('concentrate_arrives_at_refinery');
const [packing] = sample('concentrate_packed_at_mine');
const [unpacking] = sample('concentrate_unpacked_at_refinery');
const [smelting] = sample('concentrate_smelted_into_anodes');
const refining = sample('anodes_refined_into_cathode');
const [loading] = sample('cathode_loaded_into_container');
const [departure] = sample('container_leaves_refinery');
const despatch = event => {
  const ids = event.bizTransactionList.filter(row => row.type === 'desadv');
  assert.equal(ids.length, 1);
  return ids[0].bizTransaction;
};
assert.equal(despatch(dispatch), despatch(receipt));
assert.equal(dispatch.epcList[0], packing.parentID);
assert.equal(receipt.epcList[0], unpacking.parentID);
assert.deepEqual(packing.childQuantityList, unpacking.childQuantityList);
assert.deepEqual(unpacking.childQuantityList[0], smelting.inputQuantityList[0]);
assert.equal(refining.length, 2);
const [charge, harvest] = refining;
assert.ok(charge.transformationID);
assert.equal(charge.transformationID, harvest.transformationID);
assert.deepEqual(charge.inputQuantityList[0], smelting.outputQuantityList[0]);
assert.equal(loading.parentID, departure.epcList[0]);
const loadedLot = loading.childQuantityList[0];
const madeLot = harvest.outputQuantityList.find(item => item.epcClass === loadedLot.epcClass);
assert.ok(madeLot);
assert.equal(loadedLot.uom, madeLot.uom);
assert.ok(loadedLot.quantity > 0 && loadedLot.quantity < madeLot.quantity);

// Scope is intentionally the last transformation only. These references are
// control inputs to the pure reviewer, not results of a documentary/issuer audit.
const refs = ['supplied_sources[0]', 'supplied_sources[1]', 'supplied_sources[2]'];
const sourceReviews = refs.map(source_ref => ({ source_ref, status: 'eligible_for_review' }));
const lineage = {
  shipment: { lot_id: loadedLot.epcClass, source_ref: refs[2] },
  transformation: {
    input_lot_ids: charge.inputQuantityList.map(row => row.epcClass),
    output_lot_ids: harvest.outputQuantityList.map(row => row.epcClass),
    source_ref: refs[1],
  },
  origins: [{ lot_id: smelting.outputQuantityList[0].epcClass, source_ref: refs[0] }],
};
const linked = reviewMineralLotLink(lineage, sourceReviews);
assert.equal(linked.status, 'linked_as_supplied');
assert.equal(linked.origin_verified, false);
const containerOnly = structuredClone(lineage);
containerOnly.shipment.lot_id = departure.epcList[0];
const unlinked = reviewMineralLotLink(containerOnly, sourceReviews);
assert.equal(unlinked.status, 'needs_evidence');
assert.deepEqual(unlinked.issues.map(row => row.code), ['shipment_output_link_missing']);
console.log(JSON.stringify({
  inbound_despatch_matched: true,
  packed_concentrate_kg_matches_unpacked_and_smelting_input: packing.childQuantityList[0].quantity,
  cathode_output_kg: madeLot.quantity,
  cathode_loaded_kg: loadedLot.quantity,
  projected_last_step: linked.status,
  container_id_without_aggregation: unlinked.issues[0].code,
  origin_verified: false,
}, null, 2));
