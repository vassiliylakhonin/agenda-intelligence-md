import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packet, gttaPacket, vizier4devPacket } from '../../../examples/output-verification/typed-claim-contract/fixture.mjs';
import { reviewTypedClaims, reviewTypedClaimJson } from '../../../examples/output-verification/typed-claim-contract/review.mjs';

function trial(change=()=>{}) {
  const p=structuredClone(packet);
  change(p,p.claims[0],p.evidence[0]);
  const result=reviewTypedClaims(p);
  assert.equal(result.authorization_granted,false);
  assert.equal(result.human_review_required,true);
  assert.equal(result.factuality_status,'not_assessed');
  assert.equal(result.semantic_support,'not_assessed');
  assert.equal(result.source_authenticity,'not_assessed');
  return result;
}
function match(change) {assert.equal(trial(change).status,'matched_declarations');}
function held(code,change) {
  const r=trial(change);assert.equal(r.status,'hold');assert.ok((r.rows[0]?.findings??r.findings).includes(code),JSON.stringify(r));
}
test('exact typed control uses existing exact decimal comparison',()=>match());
test('reviewer-approved alternative modality and equivalent numeric representation',()=>match((p,c)=>{c.modality='possible';c.value='+8.000';}));
test('fully typed nonnumeric claim control',()=>match((p,c,e)=>{for(const x of [c,e]) x.metric_id=x.unit=x.value=null;}));
test('historical as-of within explicitly reviewed interval, inclusive',()=>match((p,c)=>{c.as_of='2026-07-03';}));
const changes=[
  ['assertion_mismatch',(p,c)=>{c.assertion_id='unrelated-statement';}],
  ['entity_mismatch',(p,c)=>{c.entity_id='other-project';}],
  ['scope_mismatch',(p,c)=>{c.scope='nationwide';}],
  ['period_mismatch',(p,c)=>{c.period_start='2026-02-01';}],
  ['relationship_mismatch',(p,c)=>{c.relationship='causal';}],
  ['polarity_mismatch',(p,c)=>{c.polarity='negative';}],
  ['modality_not_permitted',(p,c)=>{c.modality='asserted';}],
  ['as_of_outside_reviewed_validity',(p,c)=>{c.as_of='2026-10-01';}],
  ['evidence_not_yet_published',(p,c)=>{c.as_of='2026-07-02';}],
  ['evidence_not_reviewed',(p,c,e)=>{e.review_status='superseded';}],
  ['evidence_not_reviewed',(p,c,e)=>{e.review_status='uncertain';}],
  ['source_id_mismatch',(p,c)=>{c.source.source_id='other-source';}],
  ['revision_id_mismatch',(p,c)=>{c.source.revision_id='other-revision';}],
  ['locator_mismatch',(p,c)=>{c.source.locator='sheet 1 row 9';}],
  ['metric_mismatch',(p,c)=>{c.metric_id='participants';}],
  ['unit_mismatch',(p,c)=>{c.unit='people';}],
  ['numeric_value_mismatch',(p,c)=>{c.value='8.000000001';}],
  ['evidence_missing',(p)=>{p.evidence=[];}],
  ['invalid_declaration',(p,c,e)=>{delete e.valid_through;}],
  ['invalid_declaration',(p,c)=>{delete c.relationship;}],
  ['invalid_declaration',(p,c)=>{c.as_of='2026-02-30';}],
  ['invalid_declaration',(p,c)=>{c.value=8;}],
  ['invalid_declaration',(p,c)=>{c.metric_id=null;}],
  ['invalid_declaration',(p,c,e)=>{e.allowed_modalities=[];}],
  ['invalid_declaration',(p,c,e)=>{e.allowed_modalities=['possible','possible'];}],
  ['duplicate_id',(p,c,e)=>{p.evidence.push(structuredClone(e));}],
  ['duplicate_id',(p,c)=>{p.claims.push(structuredClone(c));}],
  ['invalid_declaration',(p,c)=>{c.unexpected='unreviewed extension';}],
];
for(const [code,change] of changes) test('held '+code,()=>held(code,change));
test('a held claim is not erased by a matched one',()=>{
  const r=trial((p,c)=>{p.claims.push({...structuredClone(c),claim_id:'second',modality:'asserted'});});
  assert.equal(r.status,'hold'); assert.deepEqual(r.rows.map(x=>x.status),['matched_declaration','hold']);
});
test('compact JSON round trip rejects duplicate members and noncompact encodings',()=>{
  const text=JSON.stringify(packet);
  assert.equal(reviewTypedClaimJson(text).status,'matched_declarations');
  assert.equal(reviewTypedClaimJson(text.replace('"contract":','"contract":"other","contract":')).status,'hold');
  assert.equal(reviewTypedClaimJson(JSON.stringify(packet,null,2)).status,'hold');
  assert.equal(reviewTypedClaimJson('x'.repeat(500001)).status,'hold');
});
test('public CLI entry point always holds and never authorizes release',()=>{
  const cli=fileURLToPath(new URL('../../../examples/output-verification/typed-claim-contract/cli.mjs',import.meta.url));
  const okay=spawnSync(process.execPath,[cli,'--example'],{encoding:'utf8'});
  assert.equal(okay.status,3); assert.equal(JSON.parse(okay.stdout).authorization_granted,false);
  const rejected=spawnSync(process.execPath,[cli,'-'],{input:'{}',encoding:'utf8'});
  assert.equal(rejected.status,2); assert.equal(JSON.parse(rejected.stdout).status,'hold');
  const p=structuredClone(packet); p.claims[0].modality='asserted';
  const mismatch=spawnSync(process.execPath,[cli,'-'],{input:JSON.stringify(p),encoding:'utf8'});
  assert.equal(mismatch.status,2); assert.equal(JSON.parse(mismatch.stdout).rows[0].findings[0],'modality_not_permitted');
});


test('sparse programmatic arrays are not silently ignored',()=>{
  held('invalid_packet',p=>{p.claims.length=2;});
  held('invalid_declaration',(p,c,e)=>{e.allowed_modalities.length=3;});
});
test('GTTA worked mapping compares possible versus asserted conclusions',()=>{
  const p=structuredClone(gttaPacket);
  assert.equal(reviewTypedClaims(p).status,'matched_declarations');
  p.claims[0].modality='asserted';
  assert.deepEqual(reviewTypedClaims(p).rows[0].findings,['modality_not_permitted']);
});
test('Vizier4Dev worked mapping refuses extrapolation of one partner return',()=>{
  const p=structuredClone(vizier4devPacket);
  assert.equal(reviewTypedClaims(p).status,'matched_declarations');
  p.claims[0].scope='all-partners';
  assert.deepEqual(reviewTypedClaims(p).rows[0].findings,['scope_mismatch']);
});
