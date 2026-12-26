import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { reviewAnswer } from '../src/answer-review.js';
import { DONOR_EVIDENCE_PATH, donorEvidenceReplay, donorEvidenceCsv } from '../src/donor-report-evidence-case.js';

const origin='https://agendamcp.dpdns.org';
const output='https://output-verification.agendamcp.dpdns.org';
const req=(path,method='GET',env={AGENT_PROFILE:'agenda'},base=origin)=>handleRequest(new Request(base+path,{method}),env);
test('recorded donor evidence results reproduce on the existing deterministic checker',()=>{
  const replay=donorEvidenceReplay();
  assert.equal(replay.fixture_type,'synthetic');
  assert.equal(replay.report_value-replay.source_value,replay.difference);
  for (const fixture of replay.cases) {
    const actual=reviewAnswer(fixture.input);
    assert.deepEqual({
      route:actual.route,findings:actual.findings.map(f=>f.code),
      numeric_support_status:actual.units[0].support_status,
      unmatched_numbers:actual.units[0].unmatched_numbers,validation_scope:actual.validation_scope,
      factuality:actual.factuality,semantic_support:actual.semantic_support,
      human_review_required:actual.human_review_required,authorization_granted:actual.authorization_granted
    },fixture.recorded);
  }
  assert.deepEqual(replay.cases.map(f=>f.recorded.route),['revise','human_review']);
});
test('canonical public donor page serves actual HTML, recorded JSON and CSV without trial or payment',async()=>{
  const r=await req(DONOR_EVIDENCE_PATH);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^text\/html/);
  const html=await r.text();
  for(const value of ['<link rel="canonical" href="'+origin+DONOR_EVIDENCE_PATH+'"','120 participants','102 participants','18 people','number_absent_from_cited_sources','human_review','No actual donor, beneficiary data or client audit',DONOR_EVIDENCE_PATH+'.json',DONOR_EVIDENCE_PATH+'.csv','/work-with-vassiliy#donor-report-qa','https://output-verification.agendamcp.dpdns.org/#one-claim-review','POST /v1/agent-output/verification','Never pay automatically']) assert.ok(html.includes(value),value);
  assert.doesNotMatch(html,/<(form|input|button)\b/);
  const json=await req(DONOR_EVIDENCE_PATH+'.json');assert.equal(json.status,200);assert.deepEqual(await json.json(),donorEvidenceReplay());
  const csv=await req(DONOR_EVIDENCE_PATH+'.csv');assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/^text\/csv/);
  const text=await csv.text();assert.equal(text,donorEvidenceCsv());assert.equal(text.trim().split('\r\n').length,3);assert.match(text,/"120","102","18","revise"/);assert.match(text,/"102","102","0","human_review"/);
  for(const suffix of ['','.json','.csv']) {
    const head=await req(DONOR_EVIDENCE_PATH+suffix,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
    const bad=await req(DONOR_EVIDENCE_PATH+suffix,'POST');assert.equal(bad.status,405);assert.equal(bad.headers.get('allow'),'GET, HEAD');
    assert.equal((await req(DONOR_EVIDENCE_PATH+suffix,'GET',{AGENT_PROFILE:'agent_output_verification'},output)).status,404);
  }
  const redirect=await req(DONOR_EVIDENCE_PATH+'/?ref=example');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+DONOR_EVIDENCE_PATH+'?ref=example');
});
test('donor example discovery resolves from canonical site only, with truthful next-step links',async()=>{
  for(const path of ['/project-directory','/sitemap.xml','/llms.txt']) {
    const r=await req(path);assert.equal(r.status,200);const text=await r.text();assert.ok(text.includes(DONOR_EVIDENCE_PATH),path);
    if(path==='/llms.txt') for(const s of ['read-only example','Free saved example','Scoped human review','never automatically pay','/v1/agent-output/verification']) assert.ok(text.includes(s),s);
  }
  const catalog=await(await req('/.well-known/ai-catalog.json')).json();
  const entries=catalog.entries.filter(x=>x.url.startsWith(origin+DONOR_EVIDENCE_PATH));
  assert.deepEqual(entries.map(e=>e.type),['text/html','application/json','text/csv']);
  assert.ok(entries.every(x=>x.capabilities.includes('read-public-case')));
  const graph=await(await req('/entitymap.json')).json();const entity=graph.entities.find(x=>x.slug==='donor-report-evidence-review');assert.ok(entity);assert.equal(entity.url,origin+DONOR_EVIDENCE_PATH);
  assert.ok(entity.evidence.includes(origin+'/work-with-vassiliy#donor-report-qa'));
  const specialist={AGENT_PROFILE:'agent_output_verification'};
  const [otherCatalog,otherGraph,otherGuide,otherSitemap]=await Promise.all(['/.well-known/ai-catalog.json','/entitymap.json','/llms.txt','/sitemap.xml'].map(p=>req(p,'GET',specialist,output).then(r=>r.text())));
  for (const other of [otherCatalog,otherGraph,otherGuide,otherSitemap]) assert.ok(!other.includes(DONOR_EVIDENCE_PATH));
});
test('separate structured paid route is the existing profile route, not inferred from the raw-answer sample',async()=>{
  const env={AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1'};
  const schema=await req('/.well-known/schemas/tools/agent_output_verification/input.schema.json','GET',env,output);
  assert.equal(schema.status,200);
  const shape=await schema.json();assert.ok(shape.required.includes('claims'));assert.ok(shape.required.includes('evidence'));
  const post=await handleRequest(new Request(output+'/v1/validate-input',{method:'POST',body:JSON.stringify({tool:'agent_output_verification',input:donorEvidenceReplay().cases[0].input})}),env);
  const validation=await post.json();assert.equal(validation.valid,false);assert.equal(validation.evaluation_performed,false);assert.equal(validation.attempt_consumed,false);
  const saved=await req('/','GET',env,output);assert.equal(saved.status,200);
  const human=await req('/work-with-vassiliy');assert.equal(human.status,200);assert.match(await human.text(),/id="donor-report-qa"/);
});
