import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const base = 'https://agendamcp.dpdns.org';
const env = {AGENT_PROFILE:'agenda', RESEARCH_ENABLED:'1'};
const get = (path, accept='text/html') => handleRequest(new Request(base+path,{headers:{accept}}),env);
async function html(path) {
  const r = await get(path);
  assert.equal(r.status,200,path);
  assert.match(r.headers.get('content-type'),/^text\/html/);
  return r.text();
}
async function json(path) {
  const r = await get(path,'application/json');
  assert.equal(r.status,200,path);
  return r.json();
}
const link=(page,path)=>assert.ok(page.includes('href="'+path+'"'),path);
const pinnedDataCenterReplay=/href="https:\/\/github\.com\/vassiliylakhonin\/agenda-intelligence-md\/tree\/[a-f0-9]{40}\/examples\/data-center-power-readiness\/?"/;

test('pinned data-center replay accepts the exact path with or without a trailing slash',()=>{
  const root='href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/';
  const sha='a'.repeat(40), path='/examples/data-center-power-readiness';
  for(const suffix of ['', '/']) assert.match(root+sha+path+suffix+'"',pinnedDataCenterReplay);
  for(const wrong of [root+'main'+path+'"',root+'a'.repeat(39)+path+'"',root+sha+path+'-other"',root+sha+path+'/other"',root+sha+path+'?x=1"',root+sha+path+'#other"']) assert.doesNotMatch(wrong,pinnedDataCenterReplay);
});

test('visitor 1/5: buyer can read a synthetic discrepancy and reach the matching quote scope',async()=>{
  const home=await html('/overview');
  link(home,'/research/ecmr-d25a-handoff?source=agenda-home#ecmr-review');
  link(home,'/work-with-vassiliy#freight-handoff-review');
  const sample=await html('/research/ecmr-d25a-handoff?source=agenda-home');
  assert.match(sample,/id="ecmr-review"/);
  assert.match(sample,/Both files passed the tested schema/);
  assert.match(sample,/Carrier ID changed from <code>DEMO-CARRIER-013<\/code> to missing/);
  const scope=await html('/work-with-vassiliy');
  assert.match(scope,/id="freight-handoff-review"/);
  assert.match(scope,/No attachments in the first email/);
});
test('visitor 2/5: developer finds remote endpoint, input example and no-payment first step',async()=>{
  const home=await html('/overview');
  assert.match(home,/id="connect-mcp"/);
  assert.match(home,/\/mcp\/agent/);
  assert.match(home,/Download the first-check client/);
  assert.match(home,/Input schema/);
  assert.match(home,/Connecting and listing tools are free/);
  const example=await json('/.well-known/examples/tools/strategic_risk_triage.json');
  assert.equal(example.tool,'strategic_risk_triage');
  assert.equal(example.example_is_synthetic,true);
});
test('visitor 3/5: researcher sees a DOI, pinned replay and explicit evidence limitations',async()=>{
  const home=await html('/overview');
  link(home,'/research/data-center-power-readiness-kazakhstan-memphis');
  const sample=await html('/research/data-center-power-readiness-kazakhstan-memphis');
  link(sample,'https://doi.org/10.5281/zenodo.25662601');
  assert.match(sample,pinnedDataCenterReplay);
  assert.match(sample,/not a readiness score/);
});
test('visitor 4/5: agent discovers a free orientation, access manifest and inert saved example',async()=>{
  const root=await json('/');
  assert.equal(root.ok,true);
  const card=await json('/.well-known/mcp/server-card.json');
  assert.equal(card.onboarding.first_call.payment_required,false);
  assert.equal(card.onboarding.first_call.trial_attempt_consumed,false);
  assert.equal(card.onboarding.first_call.mcp_endpoint,base+'/mcp/agent');
  const price=await json('/.well-known/x402');
  const offer=price.offers.find(o=>o.tool==='strategic_risk_triage');
  assert.equal(offer.payment_required,false);
  assert.equal(offer.price_usdc,0);
  const sample=await json('/landing-examples.json');
  assert.equal(sample.evaluation_performed,false);
  assert.equal(sample.attempt_consumed,false);
  assert.equal(sample.example.response.orientation.authorization_granted,false);
});
test('visitor 5/5: recruiter can discover the named author, real programme roles and direct contact',async()=>{
  const home=await html('/overview');
  link(home,'/work-with-vassiliy');
  const work=await html('/work-with-vassiliy');
  assert.match(work,/Regional Monitoring and Evaluation Manager/);
  assert.match(work,/Open to remote roles and contracts/);
  link(work,'https://orcid.org/0000-0002-7967-8150');
  assert.match(work,/mailto:vassiliy\.lakhonin@gmail\.com/);
});

test('canonical home adds four direct visitor intentions and two explicit connection lanes',async()=>{
  for(const path of ['/overview','/']){
    const home=await html(path);
    const rail=home.match(/<nav[^>]+id="visitor-start"[\s\S]*?<\/nav>/)?.[0];
    assert.ok(rail);
    for(const href of ['/research/donor-report-evidence-check','/research/ecmr-d25a-handoff?source=agenda-home#ecmr-review','#agent-integration','/selected-work']) link(rail,href);
    assert.ok(home.indexOf('id="visitor-start"')<home.indexOf('class="home-freight-actions"'));
    assert.match(home,/Read the saved synthetic examples without payment or a trial attempt/);
    assert.match(home,/Standard MCP clients:<\/strong> use <code>\/mcp\/agent<\/code>/);
    assert.match(home,/Payment-aware HTTP clients:<\/strong> the <code>\/mcp<\/code> alias preserves HTTP payment statuses/);
    assert.match(home,/never pay automatically/);
  }
  const selected=await html('/selected-work');
  assert.match(selected,/Selected research &amp; assurance work/);
  const specialist=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org/',{headers:{accept:'text/html'}}),{AGENT_PROFILE:'agent_output_verification'});
  assert.doesNotMatch(await specialist.text(),/id="visitor-start"|Payment-aware HTTP clients:<\/strong> the <code>\/mcp<\/code> alias/);
});
