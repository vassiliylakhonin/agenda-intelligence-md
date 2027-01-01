// Offline, opt-in example. No network, wallet, persistence or seller execution.
import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('hex');
const digestPattern = /^[0-9a-f]{64}$/;
const nonempty = value => typeof value === 'string' && value.length > 0;
const keysAre = (value, keys) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const copyBytes = value => {
  if (!(value instanceof Uint8Array)) throw new TypeError('Supply exact bytes as Uint8Array');
  return Buffer.from(value);
};
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

// All digests and IDs must come from the caller's trusted agreement/receipt.
// Payment proof digest is an opaque correlation identifier, not proof of settlement.
export function prepareCitationDelivery({
  deliveryId, paymentId, paymentProofSha256, deliveredBytes, deliverySha256,
  sourceId, sourceSha256, requiredQuotes
}) {
  if (![deliveryId, paymentId, sourceId].every(nonempty) ||
      ![paymentProofSha256, deliverySha256, sourceSha256].every(v =>
        typeof v === 'string' && digestPattern.test(v)) ||
      !Array.isArray(requiredQuotes) || !requiredQuotes.length ||
      !requiredQuotes.every(nonempty) || new Set(requiredQuotes).size !== requiredQuotes.length) {
    throw new TypeError('Invalid pinned delivery, payment or citation criteria');
  }
  const body = copyBytes(deliveredBytes);
  const required = new Set(requiredQuotes);
  const bodyFindings = new Set();
  const actualDeliverySha256 = digest(body);
  if (actualDeliverySha256 !== deliverySha256) bodyFindings.add('digest_mismatch');

  let parsed;
  let shapeValid = false;
  try {
    const text = decode(body);
    parsed = JSON.parse(text);
    // Deliberately narrow example contract: compact JSON.stringify encoding.
    // This refuses duplicate object keys and alternative serializations rather
    // than claiming to implement general JSON Schema or JSON canonicalization.
    shapeValid = JSON.stringify(parsed) === text &&
      keysAre(parsed, ['source_id', 'citations']) && nonempty(parsed.source_id) &&
      Array.isArray(parsed.citations) && parsed.citations.length <= 32 &&
      parsed.citations.every(c => keysAre(c, ['page', 'quote']) &&
        Number.isSafeInteger(c.page) && c.page >= 1 && nonempty(c.quote));
  } catch {
    shapeValid = false;
  }
  if (!shapeValid) bodyFindings.add('schema_violation');
  else {
    if (parsed.source_id !== sourceId) bodyFindings.add('source_id_mismatch');
    const quotes = parsed.citations.map(c => c.quote);
    const present = new Set(quotes);
    if ([...required].some(q => !present.has(q))) bodyFindings.add('missing_quote');
    if ([...present].some(q => !required.has(q))) bodyFindings.add('unexpected_quote');
    if (quotes.length !== present.size) bodyFindings.add('duplicate_quote');
  }

  const observations = [];
  const binding = Object.freeze({
    delivery_id: deliveryId, payment_id: paymentId,
    payment_proof_sha256: paymentProofSha256,
    delivery_sha256: deliverySha256, actual_delivery_sha256: actualDeliverySha256,
    source_id: sourceId, source_sha256: sourceSha256
  });

  function observe(sourceBytes) {
    const findings = new Set(bodyFindings);
    let sourceStatus = 'unavailable';
    if (sourceBytes === undefined || sourceBytes === null) {
      findings.add('source_unavailable');
    } else {
      const source = copyBytes(sourceBytes);
      if (digest(source) !== sourceSha256) {
        sourceStatus = 'digest_mismatch';
        findings.add('snapshot_mismatch');
      } else {
        let pages;
        try {
          pages = decode(source).split('\f');
          sourceStatus = 'digest_matched';
        } catch {
          sourceStatus = 'unreadable';
          findings.add('source_unreadable');
        }
        if (pages && shapeValid) {
          for (const { page, quote } of parsed.citations) {
            if (page > pages.length) findings.add('page_out_of_range');
            else if (!pages[page - 1].includes(quote)) {
              findings.add(pages.some(p => p.includes(quote)) ? 'wrong_page' : 'quote_absent');
            }
          }
        }
      }
    }
    const uncertain = new Set(['source_unavailable', 'snapshot_mismatch', 'source_unreadable']);
    const confirmedFailure = [...findings].some(f => !uncertain.has(f));
    // A matching citation is not proof of factual accuracy or authorization.
    const verdict = confirmedFailure ? 'rejected' : findings.size ? 'inconclusive' : 'matched';
    const observation = Object.freeze({
      ...binding, observation: observations.length + 1,
      source_status: sourceStatus, verdict,
      findings: Object.freeze([...findings].sort()), human_review_required: true,
      factuality_status: 'not_assessed', settlement_status: 'not_assessed',
      authorization_granted: false
    });
    observations.push(observation);
    return observation;
  }
  // Only the source can change between observations. Original delivery and
  // payment bindings are retained; no API to submit or replace a payment.
  return Object.freeze({ observe, history: () => Object.freeze([...observations]) });
}
