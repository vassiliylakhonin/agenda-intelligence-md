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

test('30 December connectivity update is bounded, source-linked and does not redate or override the 29 December evidence snapshot',async()=>{
  const d=trippReadinessEvidence();
  assert.equal(d.as_of,'2026-12-29');
  assert.equal(d.last_updated,'2026-12-30');
  const u=d.connectivity_update;
  assert.equal(u.as_of,'2026-12-30');
  assert.equal(u.decision_unchanged,d.decision);
  assert.equal(u.relates_to_gate,'segment_capacity');
  assert.equal(d.gates.find(g=>g.id===u.relates_to_gate).status,'partial');
  assert.equal(d.human_review_required,true);
  assert.equal(d.authorizes_action,false);
  assert.equal(u.procurement.signed_on,'2026-12-15');
  assert.equal(u.procurement.reported_on,'2026-12-16');
  assert.match(u.procurement.limits,/not an awarded public contract/);
  assert.match(u.timeline.finding,/2027.*end of 2029/);
  assert.match(u.timeline.limits,/neither an opening date nor a measured two-year operational delay/);
  assert.deepEqual(u.route_scenarios.map(x=>x.id),['georgia_btk','armenia_interim','direct_southern']);
  assert.deepEqual(u.route_scenarios.map(x=>x.status),['existing_connection_shipment_terms_unverified','conditional_not_confirmed_service','conditional_not_confirmed_service']);
  assert.equal(u.segment_evidence.length,5);
  assert.match(u.segment_evidence[0].evidence,/5 million tons\/year capacity after 2024 reconstruction/);
  assert.match(u.segment_evidence[1].evidence,/11 August 2026.*43,000 tons carried by that date/);
  assert.match(u.segment_evidence[3].evidence,/intended capacity of 15 million tons\/year/);
  assert.match(u.route_scenarios[1].required,/operator identity alone establishes no legal conclusion/);
  assert.match(u.route_scenarios[2].finding,/distinct segment capacities, not actual through traffic, combined usable capacity or utilization/);
  assert.match(u.commercial_review.cost,/Unknown items remain unknown, not zero/);
  assert.match(u.commercial_review.decision_rule,/not automatically authorize a shipment/);
  assert.equal(u.method_checks.length,3);
  assert.match(u.limitations,/not new executions or evidence of actual route, price or operator performance/);
  const keys=[...u.procurement.sources,...u.timeline.sources,...u.segment_evidence.flatMap(x=>x.sources),...u.route_scenarios.flatMap(x=>x.sources),...u.commercial_review.sources,...u.method_checks.map(x=>x.source)];
  const html=await(await read(TRIPP_PATH)).text();
  for(const k of new Set(keys)) {
    assert.match(d.sources[k]?.url??'',/^https:\/\//);
    assert.ok(html.includes(d.sources[k].url),k);
  }
  for(const phrase of ['30 December update: the connectivity gap','Three commercial scenarios','Separate procurement from freight readiness','Reusable checks from existing public research','not an awarded public contract','nor a measured two-year operational delay']) assert.ok(html.includes(phrase),phrase);
  const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(ld.datePublished,'2026-12-29');
  assert.equal(ld.dateModified,'2026-12-30');
  assert.equal(ld.url,root+TRIPP_PATH);
  assert.doesNotMatch(html,/chatgpt\.com\/.*page_|page_[0-9a-f]{32}/);
});

test('TRIPP archived DOI is cited without changing the decision or date semantics',async()=>{
  const d=trippReadinessEvidence(),doi='https://doi.org/10.5281/zenodo.25785970';
  assert.deepEqual(d.archived_report,{
    title:"TRIPP and the Middle Corridor: Kazakhstan's railway investment opportunity and the 2027–2029 connectivity gap",
    doi:'10.5281/zenodo.25785970',url:doi,creator:'Vassiliy Lakhonin',orcid:'https://orcid.org/0000-0002-7967-8150',
    resource_type:'Report',version:'1.0',publication_year:2026,license:'CC BY 4.0',
    license_url:'https://creativecommons.org/licenses/by/4.0/',peer_reviewed:false,
    limits:'Archived independent report; the DOI registers the report, not a verified operating freight service, investment recommendation or authorization.'
  });
  assert.equal(d.as_of,'2026-12-29');
  assert.equal(d.last_updated,'2026-12-30');
  assert.equal(d.decision,'HOLD_FOR_EVIDENCE');
  assert.equal(d.gates.length,7);
  assert.equal(d.authorizes_action,false);
  const h=await(await read(TRIPP_PATH)).text();
  assert.equal(h.split('href="'+doi+'"').length-1,1);
  assert.ok(h.includes('Not peer reviewed.'));
  assert.ok(h.includes('https://orcid.org/0000-0002-7967-8150'));
  assert.equal(JSON.parse(h.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]).citation,doi);
  assert.deepEqual((await(await read(TRIPP_DATA_PATH)).json()).archived_report,d.archived_report);
});
