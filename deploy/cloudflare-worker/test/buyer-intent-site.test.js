import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {WORKED_EXAMPLES} from '../src/worked-examples.js';
import {replayResult} from '../src/carec-border-replay.js';
import {donorEvidenceReplay} from '../src/donor-report-evidence-case.js';
const origin='https://agendamcp.dpdns.org';
const request=(path,headers={})=>handleRequest(new Request(origin+path,{headers}));
async function page(path) {
  const r=await request(path);
  assert.equal(r.status,200,path);
  assert.match(r.headers.get('content-type'),/^text\/html/);
  return r.text();
}
test('search entry is stable HTML, broad metadata matches the scope and existing eCMR path is preserved', async()=>{
  const body=await page('/overview');
  assert.match(body,/<title>Kazakhstan Research &amp; AI Report Evidence Review/);
  assert.match(body,/<meta name="description" content="Kazakhstan market entry due diligence, Middle Corridor shipping risk research/);
  assert.match(body,/<h1>Kazakhstan and Central Asia research &amp; AI report evidence review/);
  for (const path of ['/work-with-vassiliy#kazakhstan-market-entry-due-diligence','/project-directory#middle-corridor-shipping-risk','/research/donor-report-evidence-check','/research/ecmr-d25a-handoff?source=agenda-home#ecmr-review']) {
    assert.ok(body.includes('href="'+path+'"'),path);
  }
  assert.match(body,/<h2>Check an eCMR handoff before go-live<\/h2>/);
  assert.match(body,/<link rel="canonical" href="https:\/\/agendamcp.dpdns.org\/overview"/);
  const machine=await request('/',{accept:'application/json'});
  assert.equal(machine.status,200);
  assert.equal((await machine.json()).ok,true);
});
test('market entry example matches the existing fictional response and names the commissioning scope',async()=>{
  const body=await page('/work-with-vassiliy');
  const section=body.match(/<div class="row" id="kazakhstan-market-entry-due-diligence">[\s\S]*?<\/div>\s*<\/div>/)?.[0];
  assert.ok(section);
  const saved=WORKED_EXAMPLES.market_entry_readiness;
  assert.equal(saved.request.decision_stage,'pre_signature');
  for(const s of [saved.response.gate_decision,saved.response.readiness_label,'Fictional pre-signature case','named partner','company profile','local counsel','No','Request a written scope and quote'].filter(x=>x!=='No')) assert.ok(section.includes(s),s);
  assert.match(section,/not permission to proceed/);
  assert.match(section,/without confidential files/);
});
test('corridor buyer section uses dated historical evidence and separates scopes',async()=>{
  const body=await page('/project-directory');
  const section=body.match(/<section aria-labelledby="middle-corridor-shipping-risk">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for(const row of replayResult().railBrief.railGateways) assert.ok(section.includes(row.kazakhstanHours.toFixed(1)+' hours at '+row.kazakhstan));
  for(const path of ['/research/kazakhstan-china-border-crossing-times','/research/kuryk-alat-departure-evidence','/research/mointy-kyzylzhar-railway','/research/aktau-port-financing','/research/shipment-decision-card']) {
    assert.ok(section.includes(path));
    assert.equal((await request(path)).status,200,path);
  }
  assert.match(section,/not live queues, matched shipments/);
  assert.match(section,/No live transit-time forecast/);
});
test('AI report page links the actual local CLI, retains fixture semantics and indexable canonical URL',async()=>{
  const path='/research/donor-report-evidence-check', body=await page(path);
  assert.match(body,/<title>AI report citation verification/);
  const section=body.match(/<section id="acceptance-workflow">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for(const row of donorEvidenceReplay().cases) assert.ok(section.includes(row.recorded.route));
  for(const value of ['hold_for_repair','hold_for_human_review','release_allowed: false','No automated publication or approval','acceptance-check.mjs --example','not semantic entailment']) assert.ok(section.includes(value),value);
  assert.deepEqual(await (await request(path+'.json')).json(),donorEvidenceReplay());
  const sitemap=await (await request('/sitemap.xml')).text();
  for(const existing of ['/overview','/work-with-vassiliy','/project-directory',path]) assert.ok(sitemap.includes('<loc>'+origin+existing+'</loc>'),existing);
});
