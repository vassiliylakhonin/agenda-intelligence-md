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

// Run the original event bodies through the real MCP trial handler, using
// local metering and synthetic dossier rows. No public endpoint is contacted.
const { handleRequest } = await import('../../../deploy/cloudflare-worker/src/index.js');
const { memoryD1 } = await import('../../../deploy/cloudflare-worker/test/helpers/d1.js');
const request = JSON.parse(readFileSync(new URL('../contract/ready_for_human_review.request.json', import.meta.url), 'utf8'));
for (const source of request.supplied_sources) {
  source.title = source.title.replace('Illustrative', 'Provided');
  source.excerpt = source.excerpt.replace('ILLUSTRATIVE ONLY. ', '');
}
const native = structuredClone(lineage);
native.shipment.lot_id = departure.epcList[0];
native.dte_container_handoff = {
  departure: {credentialSubject: [departure]},
  loading: {source_ref: 'supplied_sources[3]', credential: {credentialSubject: [loading]}},
};
const outcomes = {};
for (const mode of ['linked', 'missing', 'wrong_container']) {
  request.lot_lineage = structuredClone(native);
  const handoff = request.lot_lineage.dte_container_handoff;
  if (mode === 'missing') delete handoff.loading;
  if (mode === 'wrong_container') handoff.loading.credential.credentialSubject[0].parentID = 'urn:example:other';
  const env = {AGENT_PROFILE:'critical_minerals_due_diligence',WORKER_FREE_TRIAL:'1',
    BILLING_MODE:'pay_per_call',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
  const response = await handleRequest(new Request('https://example.test/mcp/agent',{
    method:'POST',headers:{'content-type':'application/json','cf-connecting-ip':'192.0.2.53',
      'x-client-id':'agenda-owner-untp-copper-replay'}, body:JSON.stringify({
      jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'free_trial',arguments:request},
    }),
  }), env);
  const evaluation = (await response.json()).result.structuredContent.evaluation;
  const review = evaluation.dossier_review.lot_lineage_review;
  const reasons = {linked:null,missing:'container_loading_record_missing',wrong_container:'container_loading_wrong_container'};
  assert.deepEqual(review.issues.map(item => item.code), reasons[mode] ? [reasons[mode]] : []);
  assert.equal(review.shipment_lot_id, reasons[mode] ? null : loadedLot.epcClass);
  assert.equal(review.origin_verified, false);
  assert.equal(evaluation.operational_decision.decision, reasons[mode] ? 'request_evidence' : 'require_approval');
  outcomes[mode] = reasons[mode] ?? review.status;
}
console.log(JSON.stringify({worker_mcp: outcomes}, null, 2));
