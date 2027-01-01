import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { prepareCitationDelivery } from '../../../examples/output-verification/source-recovery/review.mjs';

const bytes = text => Buffer.from(text, 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const first = 'Invoices accepted: 18.';
const second = 'Review closes Monday.';
const source = bytes('Synthetic ledger L-4\n' + first + '\fSynthetic review schedule\n' + second);
const original = (citations, source_id='ledger-v4') =>
  bytes(JSON.stringify({ source_id, citations }));
const A = { page: 1, quote: first };
const B = { page: 2, quote: second };
const setup = (deliveredBytes, overrides={}) => ({
  deliveryId: 'delivery-synthetic-001', paymentId: 'payment-synthetic-001',
  paymentProofSha256: sha('synthetic correlation reference, not a proof'),
  deliveredBytes, deliverySha256: sha(deliveredBytes),
  sourceId: 'ledger-v4', sourceSha256: sha(source), requiredQuotes: [first, second],
  ...overrides
});

for (const [label, citations, outcomes] of [
  ['correct pages', [A, B], ['inconclusive', 'matched']],
  ['wrong page', [{page: 2, quote: first}, B], ['inconclusive', 'rejected']],
  ['missing quote', [A], ['rejected', 'rejected']],
]) {
  test('two observations: ' + label, () => {
    const review = prepareCitationDelivery(setup(original(citations)));
    const a = review.observe();
    const b = review.observe(source);
    assert.deepEqual([a.verdict,b.verdict], outcomes);
    assert.deepEqual(a.findings, label === 'missing quote' ?
      ['missing_quote','source_unavailable'] : ['source_unavailable']);
    assert.deepEqual(b.findings, label === 'wrong page' ?
      ['wrong_page'] : label === 'missing quote' ? ['missing_quote'] : []);
    for (const k of ['delivery_id','payment_id','payment_proof_sha256','source_id',
      'source_sha256','actual_delivery_sha256','delivery_sha256']) assert.equal(a[k],b[k]);
    assert.deepEqual(review.history(), [a,b]);
    for (const x of review.history()) {
      assert.equal(x.human_review_required, true);
      assert.equal(x.factuality_status, 'not_assessed');
      assert.equal(x.settlement_status, 'not_assessed');
      assert.equal(x.authorization_granted, false);
    }
  });
}

test('wrong source snapshot cannot resolve a pending verdict; exact bytes can', () => {
  const review = prepareCitationDelivery(setup(original([A,B])));
  assert.deepEqual(review.observe(bytes('other document')).findings, ['snapshot_mismatch']);
  assert.equal(review.observe(source).verdict, 'matched');
});
test('source mismatch does not erase a confirmed missing-quote finding', () => {
  const review = prepareCitationDelivery(setup(original([A])));
  const outcome = review.observe(bytes('other document'));
  assert.equal(outcome.verdict,'rejected');
  assert.deepEqual(outcome.findings,['missing_quote','snapshot_mismatch']);
});
test('body mutation and criteria mutation by caller cannot alter the pinned delivery', () => {
  const delivered = original([A,B]);
  const input = setup(delivered);
  const review = prepareCitationDelivery(input);
  const before = review.observe();
  delivered.fill(0);
  input.requiredQuotes.splice(0);
  input.paymentId = 'different-payment';
  input.deliveryId = 'different-delivery';
  input.sourceSha256 = sha('new source');
  const after = review.observe(source);
  assert.equal(after.verdict,'matched');
  assert.equal(after.payment_id,before.payment_id);
  assert.equal(after.delivery_id,before.delivery_id);
  assert.equal(after.source_sha256,before.source_sha256);
  assert.equal(after.actual_delivery_sha256,before.actual_delivery_sha256);
  assert.throws(() => before.findings.push('fake'), TypeError);
  assert.throws(() => review.history().pop(), TypeError);
});
test('digest and shape errors remain independent when the source is not available', () => {
  const review = prepareCitationDelivery(setup(bytes('not JSON'), {deliverySha256: sha('other body')}));
  assert.deepEqual(review.observe().findings,['digest_mismatch','schema_violation','source_unavailable']);
  assert.deepEqual(review.observe(source).findings,['digest_mismatch','schema_violation']);
});
test('a body with failed digest never becomes matched after source restoration', () => {
  const review = prepareCitationDelivery(setup(original([A,B]), {deliverySha256: sha('other body')}));
  assert.deepEqual(review.observe(source).findings,['digest_mismatch']);
  assert.equal(review.history()[0].verdict,'rejected');
});
test('duplicate quote, unexpected quote and wrong source ID remain independently visible', () => {
  const review = prepareCitationDelivery(setup(original([A,A,B,{page:1,quote:'extra'}],'other-source')));
  assert.deepEqual(review.observe().findings, ['duplicate_quote','source_id_mismatch','source_unavailable','unexpected_quote']);
  assert.deepEqual(review.observe(source).findings, ['duplicate_quote','quote_absent','source_id_mismatch','unexpected_quote']);
});
test('out of range page is rejected only with the pinned source', () => {
  const review = prepareCitationDelivery(setup(original([A,{...B,page:3}])));
  assert.equal(review.observe().verdict,'inconclusive');
  assert.deepEqual(review.observe(source).findings,['page_out_of_range']);
});
test('unreadable pinned source does not become a match', () => {
  const invalid = Buffer.from([0xff]);
  const review = prepareCitationDelivery(setup(original([A,B]), {sourceSha256: sha(invalid)}));
  assert.equal(review.observe(invalid).verdict,'inconclusive');
  assert.deepEqual(review.history()[0].findings,['source_unreadable']);
});
test('duplicate JSON member and non-integer page fail the narrow shape contract', () => {
  for (const body of [bytes('{"source_id":"other","source_id":"ledger-v4","citations":[]}'),
    original([{page:true,quote:first},B])]) {
    assert.ok(prepareCitationDelivery(setup(body)).observe(source).findings.includes('schema_violation'));
  }
});
test('bad agreement and proof references refuse initialization', () => {
  for (const change of [{requiredQuotes:[first,first]}, {paymentProofSha256:'unverified'}, {deliveryId:''}]) {
    assert.throws(() => prepareCitationDelivery(setup(original([A,B]),change)),TypeError);
  }
});
