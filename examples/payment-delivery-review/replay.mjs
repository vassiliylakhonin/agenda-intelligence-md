import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { prepareCitationDelivery } from '../output-verification/source-recovery/review.mjs';
import { reviewTypedClaims } from '../output-verification/typed-claim-contract/review.mjs';
import { packet as typedFixture } from '../output-verification/typed-claim-contract/fixture.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = Buffer.from('Fictional north-region, January through June 2026: 8 workshops.', 'utf8');
const quote = '8 workshops';
const packet = structuredClone(typedFixture);
// The source and the draft are both fictional, explicitly mapped by a reviewer in
// this example. A clean digest is not proof that these mappings bind actual prose.
for (const row of [...packet.claims, ...packet.evidence]) row.source.locator = 'page 1';
const body = Buffer.from(JSON.stringify({source_id:packet.evidence[0].source.source_id,
  citations:[{page:1,quote}]}), 'utf8');
const deliveryId = 'fictional-delivery-workshops-01';
const paymentId = 'fictional-payment-reference-01';
const check = prepareCitationDelivery({deliveryId,paymentId,
  paymentProofSha256:sha('fictional payment correlation label only'),
  deliveredBytes:body,deliverySha256:sha(body),
  sourceId:packet.evidence[0].source.source_id,sourceSha256:sha(source),
  requiredQuotes:[quote]});
const before = check.observe();
const after = check.observe(source);
const bindingKeys = ['delivery_id','payment_id','payment_proof_sha256','delivery_sha256',
  'actual_delivery_sha256','source_id','source_sha256'];
const preserved = bindingKeys.every(key=>before[key]===after[key]);
assert.equal(preserved,true);
assert.deepEqual([before.verdict,after.verdict],['inconclusive','matched']);

const matched = reviewTypedClaims(packet);
// Same delivered citation and numeric value, but a separate draft mapping
// now asserts all regions rather than the north-region described by the source.
const wrongScope = structuredClone(packet);
wrongScope.claims[0].scope='all-regions';
const mismatched = reviewTypedClaims(wrongScope);
assert.equal(matched.status,'matched_declarations');
assert.equal(mismatched.status,'hold');
assert.deepEqual(mismatched.rows[0].findings,['scope_mismatch']);

const python = spawnSync('python3',[fileURLToPath(new URL('./ledger.py',import.meta.url))],{
  encoding:'utf8',input:JSON.stringify(after),env:{...process.env,
    PYTHONPATH:fileURLToPath(new URL('../../src',import.meta.url))}});
assert.ifError(python.error);
assert.equal(python.status,0,python.stderr);
const ledger = JSON.parse(python.stdout);
const {early_duplicate_scenario:early,terminal_duplicate_scenario:late,terminal_single_control:single}=ledger;
assert.equal(early.observed_records,1);
assert.deepEqual(early.review.findings,['coverage_ends_before_terminal_bound']);
assert.equal(late.observed_records,2);
assert.deepEqual(late.review.snapshot_review.findings,['duplicate_effect']);
assert.equal(single.observed_records,1);
assert.equal(single.review.outcome,'matches_supplied_finality_contract');
for(const observation of [before,after,matched,mismatched]) {
  assert.equal(observation.human_review_required,true);
  assert.equal(observation.authorization_granted,false);
}
for(const {review} of [early,late,single]) {
  assert.equal(review.actual_finality,'not_assessed');
  assert.equal(review.human_review_required,true);
  assert.equal(review.release_allowed,false);
  assert.equal(review.retry_allowed,false);
}
console.log(JSON.stringify({
  schema:'agenda.synthetic-payment-delivery-review.example.v1',synthetic:true,
  payment_reference:{payment_id:paymentId,settlement_status:'not_assessed'},
  delivery:{observations:check.history(),preserved_binding_fields:bindingKeys.length},
  claim_review:{matching_mapping:matched,wrong_scope_mapping:mismatched},
  archive_observations:ledger,
  result:'human_review_required',release_allowed:false,retry_allowed:false,
},null,2));
