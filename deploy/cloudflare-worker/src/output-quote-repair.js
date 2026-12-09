// A bounded comparison of caller-supplied strings, not a factual check or rewrite.
const VALUE = /(?<![\d.])(?:0|[1-9]\d{0,3})(?:\.\d{1,3})?%/g;
const ID = /^[A-Za-z0-9._:-]{1,80}$/;
const LEAD = /^(?:(?:in|during|over) the (?:sample|same|current|reporting|observed|stated) period,? )?$/;
const TAIL = /^(?: compared (?:with|to) the (?:previous|prior) period)?$/;
const QUALIFIER = /\b(?:not|never|no|without|might|may|could|would|expected|projected|forecast|target|hypothetical|estimate)\b/;
const clean = text => text.replace(/\s+/g, ' ').trim().replace(/\.$/, '').toLowerCase();

function onePercent(text) {
  const hits = [...text.matchAll(VALUE)];
  if (hits.length !== 1) return null;
  const [value] = hits[0], at = hits[0].index;
  const before = text.slice(0, at), after = text.slice(at + value.length);
  return /[\d.%]/.test(before + after) ? null : {value, before, after};
}

export function numericQuoteRepairHint(claim, evidenceById, contentFields) {
  const ids = claim?.evidence_ids, quotes = claim?.supporting_quotes;
  if (!Array.isArray(ids) || ids.length !== 1 || !ID.test(ids[0] || '') || !ID.test(claim.claim_id || '') ||
      !Array.isArray(quotes) || quotes.length !== 1 || quotes[0]?.evidence_id !== ids[0]) return null;
  const item = evidenceById.get(ids[0]);
  if (!item) return null;
  const contents = contentFields.map(key => item[key]).filter(value => typeof value === 'string' && value.trim());
  const rawQuote = quotes[0]?.quote || quotes[0]?.text;
  if (contents.length !== 1 || typeof rawQuote !== 'string' || rawQuote.length > 100 || contents[0].length > 200 ||
      !/^[A-Za-z0-9 ,.%\-]+$/.test(rawQuote.trim()) || !/^[A-Za-z0-9 ,.%\-]+$/.test(contents[0].trim())) return null;
  const excerpt = contents[0].trim(), quote = clean(rawQuote), source = clean(excerpt);
  if (QUALIFIER.test(source) || QUALIFIER.test(quote)) return null;
  const q = onePercent(quote), s = onePercent(source);
  if (!q || !s || q.after || !/^(?:[a-z]+(?:[ -][a-z]+){1,10}) $/.test(q.before) ||
      Number.parseFloat(q.value) === Number.parseFloat(s.value) || !s.before.endsWith(q.before) ||
      !LEAD.test(s.before.slice(0,-q.before.length)) || !TAIL.test(s.after)) return null;
  return {claimId: claim.claim_id, sourceId: ids[0], quoted: q.value, observed: s.value, excerpt};
}

export function numericQuoteRepairAction({claimId,sourceId,quoted,observed,excerpt}) {
  return `Review claim ${claimId}: the submitted quote says ${quoted}; supplied source ${sourceId} shows ${observed}: “${excerpt}” Check the quote and claim before sharing; this is not factual verification.`;
}
