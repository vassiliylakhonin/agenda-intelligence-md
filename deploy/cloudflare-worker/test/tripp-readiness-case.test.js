import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {handleResearch} from '../src/research-http.js';
import {TRIPP_PATH,TRIPP_DATA_PATH,TRIPP_TITLE,trippReadinessEvidence} from '../src/tripp-readiness-case.js';

const root='https://agendamcp.dpdns.org';
const middle='https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org';
const read=(path,options={},origin=root,profile='agenda')=>handleRequest(new Request(origin+path,options),{AGENT_PROFILE:profile,RESEARCH_ENABLED:'1'});

test('TRIPP snapshot separates announcements, observed volumes, plans and calculations',()=>{
  const x=trippReadinessEvidence();
  assert.equal(x.as_of,'2026-12-29');
  assert.equal(x.decision,'HOLD_FOR_EVIDENCE');
  assert.equal(x.human_review_required,true);
  assert.equal(x.authorizes_action,false);
  assert.equal(x.throughput.find(v=>v.kind==='arithmetic_not_forecast').value,5.4);
  assert.match(x.throughput.find(v=>v.value===11).unit,/definition unconfirmed/);
  assert.equal(x.throughput.find(v=>v.value===10).kind,'planned_capacity_not_accepted_capacity');
  assert.deepEqual(x.scenario.conditional_kazakhstan_residual_million,[6,10]);
  assert.equal(x.scenario.status,'hypothetical_not_commitment_or_capacity');
  assert.equal(x.gates.length,7);
  assert.equal(new Set(x.gates.map(g=>g.id)).size,7);
  assert.equal(x.gates.find(g=>g.id==='through_rate').status,'missing');
  assert.equal(x.gates.find(g=>g.id==='freight_commitment').status,'missing');
  for(const s of [...x.throughput.map(i=>i.source),...x.tariffs.map(i=>i.source),...x.gates.flatMap(i=>i.sources)]) assert.match(x.sources[s]?.url??'',/^https:\/\//);
  assert.deepEqual(x.tariffs.map(t=>t.usd),[2563,3861,67,77.64]);
  assert.match(x.tariff_status,/31 December 2026/);
  assert.match(x.tariff_status,/31 March 2026/);
  assert.match(x.tariff_status,/Not a current quote or TRIPP rate/);
  assert.match(x.tariff_limits[0],/Different route endpoints and cargo categories are not price alternatives/);
  assert.equal(x.next_step.url,middle+'/');
  x.sources.traffic.url='changed';
  assert.notEqual(trippReadinessEvidence().sources.traffic.url,'changed');
});

test('TRIPP canonical page and JSON expose the same sources without mutating state',async()=>{
  const r=await read(TRIPP_PATH,{headers:{'user-agent':'Googlebot'}});
  assert.equal(r.status,200);
  assert.match(r.headers.get('content-type'),/^text\/html/);
  const h=await r.text();
  assert.ok(h.includes(TRIPP_TITLE));
  assert.ok(h.includes(`rel="canonical" href="${root}${TRIPP_PATH}"`));
  assert.ok(h.includes('HOLD FOR EVIDENCE'));
  assert.ok(h.includes('Not an authorization to sign or ship'));
  assert.ok(h.includes('6–10 million'));
  assert.ok(h.includes('$2563.00'));
  assert.ok(h.includes('$3861.00'));
  assert.ok(h.includes('31 March 2026'));
  const data=await read(TRIPP_DATA_PATH);
  assert.equal(data.status,200);
  const json=await data.json();
  assert.deepEqual(json,trippReadinessEvidence());
  for(const g of json.gates) {assert.ok(h.includes(g.label)); for(const s of g.sources) assert.ok(h.includes(json.sources[s].url));}
  assert.equal((await read(TRIPP_PATH,{method:'HEAD'})).status,200);
  assert.equal(await (await read(TRIPP_DATA_PATH,{method:'HEAD'})).text(),'');
  assert.equal((await read(TRIPP_PATH,{method:'POST'})).status,405);
  assert.equal((await read(TRIPP_DATA_PATH,{method:'POST'})).status,405);
  const redirect=await read(TRIPP_PATH+'/?test=1');
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get('location'),root+TRIPP_PATH+'?test=1');
  assert.equal(await (await read(TRIPP_PATH,{headers:{'user-agent':'OAI-SearchBot'}})).text(),h);
});

test('existing Middle Corridor worker exposes public read-only handoff, no new tool or profile',async()=>{
  for(const path of [TRIPP_PATH,TRIPP_DATA_PATH]) {
    const redirect=await read(path,{},middle,'kazakhstan');
    assert.equal(redirect.status,308);
    assert.equal(redirect.headers.get('location'),root+path);
    assert.equal((await read(path,{method:'POST'},middle,'kazakhstan')).status,405);
    const other=await read(path,{},'https://output-verification.agendamcp.dpdns.org','agent_output_verification');
    assert.equal(other.status,404);
  }
  const html=await (await read('/',{headers:{accept:'text/html'}},middle,'kazakhstan')).text();
  assert.ok(html.includes(root+TRIPP_PATH));
  assert.ok(html.includes(root+TRIPP_DATA_PATH));
  assert.match(html,/without starting a new evaluation or trial/);
  const llms=await (await read('/llms.txt',{},middle,'kazakhstan')).text();
  assert.ok(llms.includes(root+TRIPP_DATA_PATH));
  for(const [origin,profile] of [[root,'agenda'],[middle,'kazakhstan']]) {
    const cat=await (await read('/.well-known/ai-catalog.json',{},origin,profile)).json();
    assert.deepEqual(cat.entries.find(e=>e.url===root+TRIPP_PATH)?.capabilities,['read-public-case']);
    assert.deepEqual(cat.entries.find(e=>e.url===root+TRIPP_DATA_PATH)?.capabilities,['read-public-data']);
  }
  const tools=await read('/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})},middle,'kazakhstan');
  const body=await tools.json();
  assert.ok(body.result?.tools?.some(t=>t.name==='middle_corridor_deal_risk'));
  assert.ok(!body.result.tools.some(t=>/tripp/i.test(t.name)));
});

test('Agenda discovery finds case and JSON, canonical sitemap excludes data and specialist duplicates',async()=>{
  for(const path of ['/','/project-directory','/llms.txt','/sitemap.xml']){
    const response=await read(path,{headers:{accept:'text/html'}});
    assert.equal(response.status,200);
    assert.ok((await response.text()).includes(TRIPP_PATH),path);
  }
  const research=await handleResearch(new Request(root+'/research'),{AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'1'});
  assert.ok((await research.text()).includes(TRIPP_PATH));
  const sitemap=await (await read('/sitemap.xml')).text();
  assert.ok(!sitemap.includes(TRIPP_DATA_PATH));
  assert.ok(!(await (await read('/sitemap.xml',{},middle,'kazakhstan')).text()).includes(TRIPP_PATH));
});
