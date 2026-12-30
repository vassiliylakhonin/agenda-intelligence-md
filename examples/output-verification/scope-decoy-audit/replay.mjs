// Offline and fictional. Explicit row mappings are human supplied, not extracted
// from the prose. Compare existing text review and existing structured reconciler.
import assert from 'node:assert/strict';
import { reviewAnswer } from '../../../deploy/cloudflare-worker/src/answer-review.js';
import { reconcile } from '../report-reconciliation/reconcile.mjs';

const cases = [
  ['correct-period','Programme North reported 120 participants in 2025. [s]',
    'Programme North reported 120 participants in 2025.', ['participants','2025','North','people','120'],
    [['participants','2025','North','people','120']], 'match'],
  ['wrong-programme','Programme North reported 120 participants. [s]',
    'Programme South reported 120 participants. Programme North reported 102 participants.', ['participants','Q1','North','people','120'],
    [['participants','Q1','South','people','120'],['participants','Q1','North','people','102']], 'value_discrepancy'],
  ['wrong-period','Programme North reported 120 participants in 2026. [s]',
    'Programme North reported 120 participants in 2025. Programme North reported 102 participants in 2026.', ['participants','2026','North','people','120'],
    [['participants','2025','North','people','120'],['participants','2026','North','people','102']], 'value_discrepancy'],
  ['wrong-metric','Programme North trained 120 officials. [s]',
    'Programme North trained 102 officials. Programme North surveyed 120 officials.', ['trained','Q1','North','people','120'],
    [['trained','Q1','North','people','102'],['surveyed','Q1','North','people','120']], 'value_discrepancy'],
  ['wrong-stage','Fictional site accepted 8 GW IT load. [s]',
    'Fictional site plans 8 GW IT load; accepted delivery not documented.', ['accepted_it','2028','site','GW','8'],
    [['planned_it','2028','site','GW','8']], 'missing_source'],
  ['wrong-financing','Fictional campus spent USD 10 billion. [s]',
    'Fictional campus announces USD 10 billion planned investment.', ['spent','2026','campus','USD_billion','10'],
    [['planned_investment','2026','campus','USD_billion','10']], 'missing_source'],
  ['wrong-table-row','North reported 120 participants. [s]',
    '| Programme | Participants |\n|---|---|\n| North | 102 |\n| South | 120 |', ['participants','Q1','North','people','120'],
    [['participants','Q1','North','people','102'],['participants','Q1','South','people','120']], 'value_discrepancy'],
  ['correct-table-row','South reported 120 participants. [s]',
    '| Programme | Participants |\n|---|---|\n| North | 102 |\n| South | 120 |', ['participants','Q1','South','people','120'],
    [['participants','Q1','North','people','102'],['participants','Q1','South','people','120']], 'match'],
  ['wrong-invoice-status','Invoice payment settled at USD 49. [s]',
    'Invoice payment quoted USD 49, settlement not observed.', ['settled','2026-12','invoice-1','USD','49'],
    [['quoted','2026-12','invoice-1','USD','49']], 'missing_source'],
  ['wrong-unit','Freight weighed 2.5 kilograms. [s]',
    'Freight weighed 2.5 tonnes.', ['gross_weight','2026-12','lot-1','kg','2.5'],
    [['gross_weight','2026-12','lot-1','tonne','2.5']], 'unit_mismatch'],
  ['wrong-value','The workshop had 900 participants. [s]',
    'The workshop had 102 participants.', ['participants','Q1','workshop','people','900'],
    [['participants','Q1','workshop','people','102']], 'value_discrepancy'],
  ['wrong-row-label','Project B disbursed USD 120. [s]',
    'Project A disbursed USD 120. Project B disbursed USD 102.', ['disbursed','2026','B','USD','120'],
    [['disbursed','2026','A','USD','120'],['disbursed','2026','B','USD','102']], 'value_discrepancy'],
];

const csv = rows => [
  'metric_id,period,scope,unit,value,reference',
  ...rows.map((row,i) => [...row, 'synthetic-row-'+(i+1)].join(','))
].join('\n');
const result=cases.map(([id,answer,source,draft,rows,expected])=>{
  const text=reviewAnswer({answer,sources:[{source_id:'s',text:source}],numeric_context_check:true});
  const structured=reconcile(csv([draft]),csv(rows));
  assert.equal(structured.rows[0].status,expected,id);
  assert.equal(text.human_review_required,true,id);
  assert.equal(text.authorization_granted,false,id);
  assert.equal(structured.summary.human_review_required,true,id);
  assert.equal(structured.summary.authorization_granted,false,id);
  return {id,expected,prose_route:text.route,prose_findings:text.findings.map(f=>f.code),
    mapped_status:structured.rows[0].status,human_review_required:true,authorization_granted:false};
});
const decoys=result.filter(x=>x.expected!=='match');
assert.equal(decoys.length,10);
assert.equal(result.filter(x=>x.expected==='match'&&x.mapped_status==='match').length,2);
assert.equal(decoys.filter(x=>x.mapped_status!=='match').length,10);
console.log(JSON.stringify({synthetic:true,cases:result.length,decoys:10,
  prose_decoys_flagged:decoys.filter(x=>x.prose_route==='revise').length,
  prose_decoys_no_findings_human_review:decoys.filter(x=>x.prose_route==='human_review').length,
  mapped_decoys_flagged:decoys.filter(x=>x.mapped_status!=='match').length,
  valid_controls_match:result.filter(x=>x.expected==='match'&&x.mapped_status==='match').length,
  automatic_releases:0,limitations:'Manually mapped IDs, periods, scopes and units; no extraction or truth/authenticity assessment. No production traffic or model calls.',result},null,2));
