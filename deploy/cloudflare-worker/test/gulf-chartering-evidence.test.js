import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRequest } from '../src/index.js';
import { GULF_EVIDENCE_PATH as path, GULF_EVIDENCE_JSON_PATH as jsonPath, GULF_EVIDENCE_ORIGIN as origin, gulfCharteringEvidence } from '../src/gulf-chartering-evidence.js';

const env={AGENT_PROFILE:'gulf_maritime_exposure', BILLING_MODE:'pay_per_call'};
const get=(p, method='GET', active=env, base=origin)=>handleRequest(new Request(base+p,{method,headers:{accept:'text/html'}}),active);

test('Gulf-only historical brief serves matching HTML and JSON without access or payment', async () => {
  const htmlResponse=await get(path);
  const jsonResponse=await get(jsonPath);
  assert.equal(htmlResponse.status,200);
  assert.equal(jsonResponse.status,200);
  assert.match(htmlResponse.headers.get('content-type'), /text\/html/);
  assert.match(jsonResponse.headers.get('content-type'), /application\/json/);
  const html=await htmlResponse.text();
  const data=await jsonResponse.json();
  for (const row of data.observations) {
    assert.ok(html.includes('data-count="'+row.count+'"'));
    assert.ok(html.includes(row.start) && html.includes(row.end));
  }
  assert.ok(html.includes(data.snapshot_id));
  assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'));
  assert.ok(html.includes('rel="alternate" type="application/json" href="'+jsonPath+'"'));
  assert.equal(data.live_feed,false);
  assert.equal(data.example.status,'evidence_incomplete');
  assert.match(html,/Evidence incomplete/);
  assert.match(html,/P&amp;I/);
  assert.match(html,/written confirmation/);
  assert.ok(!/iframe|<script|data-lat|data-lon/.test(html));
  for(const p of [path,jsonPath]) {
    assert.equal((await get(p,'HEAD')).status,200);
    assert.equal(await (await get(p,'HEAD')).text(),'');
    assert.equal((await get(p,'POST')).status,405);
    assert.equal((await get(p,'GET',{AGENT_PROFILE:'agenda'},'https://agendamcp.dpdns.org')).status,404);
    const alias=await get(p,'GET',env,'https://gulf-maritime-exposure-a2a.vassiliy-lakhonin.workers.dev');
    assert.equal(alias.status,308);
    assert.equal(alias.headers.get('location'),origin+p);
  }
  assert.ok((await (await get('/')).text()).includes('href="'+path+'"'));
});

test('same-method weekly data and differing source scopes are distinguished', ()=>{
  const data=gulfCharteringEvidence({asOf:'2026-12-18'});
  assert.equal(data.source_checked_on,'2026-12-18');
  assert.deepEqual(data.observations.map(r=>r.count),[19,31,161]);
  assert.deepEqual(data.imf_weekly_change,{status:'comparable_windows',delta:12});
  assert.equal(data.cross_source_comparison.status,'incompatible');
  assert.equal(data.cross_source_comparison.delta,null);
  const [imf_previous,imf_current,ukmto_current]=data.observations;
  for(const patch of [{method_id:'different_method'},{unit:'other unit'}]) {
    const change=gulfCharteringEvidence({asOf:'2026-12-18',observations:{imf_previous,imf_current:{...imf_current,...patch},ukmto_current}});
    assert.deepEqual(change.imf_weekly_change,{status:'incompatible',delta:null});
  }
});

test('missing, incomplete and stale observations cannot become live or yield false certainty', ()=>{
  const asOf='2026-12-18';
  const all=gulfCharteringEvidence({asOf});
  const [imf_previous,imf_current,ukmto_current]=all.observations;
  for(const bad of [undefined,{...imf_current,count:null},{...imf_current,days:6}]) {
    const data=gulfCharteringEvidence({asOf,observations:{imf_previous,imf_current:bad,ukmto_current}});
    assert.equal(data.observations[1].count,null);
    assert.equal(data.observations[1].availability,'unknown');
    assert.deepEqual(data.imf_weekly_change,{status:'unknown',delta:null});
  }
  assert.equal(gulfCharteringEvidence({asOf:'2026-12-08'}).observations[1].availability,'unknown');
  assert.equal(gulfCharteringEvidence({asOf:'2026-12-10'}).observations[2].availability,'unknown');
  const stale=gulfCharteringEvidence({asOf:'2026-12-24'});
  assert.ok(stale.observations.every(row=>row.freshness==='stale_historical'));
  assert.deepEqual(stale.imf_weekly_change,{status:'historical_only',delta:12});
  assert.equal(stale.live_feed,false);
  assert.equal(stale.example.status,'evidence_incomplete');
});
