// Opt-in, offline comparison of reviewer-supplied typed declarations.
// Never interprets prose, fetches evidence, or authorizes publication.
import { reconcile } from '../report-reconciliation/reconcile.mjs';

export const CONTRACT = 'agenda.typed-claim.v1';
const MAX_ROWS = 100;
const denseArray = (x,max) => Array.isArray(x) && x.length <= max &&
  Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)).every(Boolean);
const common = ['assertion_id','entity_id','scope','period_start','period_end','relationship','polarity','metric_id','unit','value'];
const claimKeys = ['claim_id','evidence_id','draft_locator','source','as_of','modality',...common];
const evidenceKeys = ['evidence_id','source','review_status','published_on','valid_from','valid_through','allowed_modalities',...common];
const keysAre = (x, keys) => x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype &&
  Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));
const label = x => typeof x === 'string' && x.length > 0 && x.length <= 200 && x === x.trim() && !/[\u0000-\u001f\u007f]/u.test(x);
const identifier = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/u.test(x);
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
const modes = new Set(['possible','qualified','asserted']);
const validSource = x => keysAre(x,['source_id','revision_id','locator']) &&
  identifier(x.source_id) && identifier(x.revision_id) && label(x.locator);
const decimal = x => typeof x === 'string' && /^[+-]?\d{1,15}(?:\.\d{1,9})?$/u.test(x);
const validNumeric = x => [x.metric_id,x.unit,x.value].every(v => v === null) ||
  identifier(x.metric_id) && label(x.unit) && decimal(x.value);
const validCommon = x => ['assertion_id','entity_id','relationship'].every(k=>identifier(x[k])) &&
  label(x.scope) && date(x.period_start) && date(x.period_end) && x.period_start <= x.period_end &&
  ['positive','negative'].includes(x.polarity) && validNumeric(x);
const validClaim = x => keysAre(x,claimKeys) && identifier(x.claim_id) && identifier(x.evidence_id) &&
  label(x.draft_locator) && validSource(x.source) && date(x.as_of) && modes.has(x.modality) && validCommon(x);
const validEvidence = x => keysAre(x,evidenceKeys) && identifier(x.evidence_id) && validSource(x.source) &&
  ['reviewed','superseded','uncertain'].includes(x.review_status) && date(x.published_on) &&
  date(x.valid_from) && date(x.valid_through) && x.valid_from <= x.valid_through &&
  denseArray(x.allowed_modalities,modes.size) && x.allowed_modalities.length > 0 &&
  x.allowed_modalities.every(m=>modes.has(m)) && new Set(x.allowed_modalities).size === x.allowed_modalities.length && validCommon(x);
const unique = (rows,key) => new Set(rows.map(r=>r[key])).size===rows.length;
const flags = {authorization_granted:false,human_review_required:true,factuality_status:'not_assessed',semantic_support:'not_assessed',source_authenticity:'not_assessed'};
const summary = (status, findings, rows=[]) => ({contract:CONTRACT,status,findings,rows,...flags});

// Use the already tested report reconciliation engine for exact decimal
// comparison (no floating point, unit conversions or arithmetic inference).
const csv = (x,scope) => 'metric_id,period,scope,unit,value,reference\n' +
  [x.metric_id, x.period_start+'/'+x.period_end, scope, x.unit, x.value, 'local typed declaration']
    .map(v=>'"'+v.replaceAll('"','""')+'"').join(',')+'\n';

export function reviewTypedClaims(packet) {
  if (!keysAre(packet,['contract','claims','evidence']) || packet.contract!==CONTRACT ||
      !denseArray(packet.claims,MAX_ROWS) || !packet.claims.length ||
      !denseArray(packet.evidence,MAX_ROWS))
    return summary('hold',['invalid_packet']);
  // A malformed declaration cannot be silently dropped, even if unreferenced.
  if (!packet.claims.every(validClaim) || !packet.evidence.every(validEvidence))
    return summary('hold',['invalid_declaration']);
  if (!unique(packet.claims,'claim_id') || !unique(packet.evidence,'evidence_id'))
    return summary('hold',['duplicate_id']);
  const index = new Map(packet.evidence.map(e=>[e.evidence_id,e]));
  const rows = packet.claims.map(claim => {
    const evidence = index.get(claim.evidence_id);
    const findings=[];
    if (!evidence) findings.push('evidence_missing');
    else {
      const compare=(field,code)=>{if(claim[field]!==evidence[field]) findings.push(code);};
      for (const field of ['source_id','revision_id','locator'])
        if (claim.source[field]!==evidence.source[field]) findings.push(field+'_mismatch');
      compare('assertion_id','assertion_mismatch');
      compare('entity_id','entity_mismatch');
      compare('scope','scope_mismatch');
      if (claim.period_start!==evidence.period_start || claim.period_end!==evidence.period_end)
        findings.push('period_mismatch');
      compare('relationship','relationship_mismatch');
      compare('polarity','polarity_mismatch');
      if (!evidence.allowed_modalities.includes(claim.modality)) findings.push('modality_not_permitted');
      if (evidence.review_status!=='reviewed') findings.push('evidence_not_reviewed');
      if (evidence.published_on>claim.as_of) findings.push('evidence_not_yet_published');
      if (claim.as_of<evidence.valid_from || claim.as_of>evidence.valid_through)
        findings.push('as_of_outside_reviewed_validity');
      compare('metric_id','metric_mismatch');
      compare('unit','unit_mismatch');
      if (claim.metric_id!==null && evidence.metric_id!==null &&
          !findings.some(f=>['metric_mismatch','unit_mismatch','scope_mismatch','period_mismatch','entity_mismatch'].includes(f))) {
        const numeric = reconcile(csv(claim,claim.scope),csv(evidence,evidence.scope)).rows[0];
        if(numeric.status!=='match') findings.push('numeric_value_mismatch');
      }
    }
    return {claim_id:claim.claim_id,evidence_id:claim.evidence_id,draft_locator:claim.draft_locator,
      source:{...claim.source},status:findings.length?'hold':'matched_declaration',findings};
  });
  return summary(rows.some(r=>r.status==='hold')?'hold':'matched_declarations',[],rows);
}

// Compact JSON.stringify representation, as used by the offline delivery
// example. A round trip refuses duplicate members and alternate encodings.
export function reviewTypedClaimJson(text) {
  if (typeof text!=='string' || text.length>500000) return summary('hold',['invalid_json']);
  try {
    const trimmed = text.trim();
    const packet = JSON.parse(trimmed);
    if(JSON.stringify(packet)!==trimmed) return summary('hold',['invalid_json_encoding']);
    return reviewTypedClaims(packet);
  } catch {
    return summary('hold',['invalid_json']);
  }
}
