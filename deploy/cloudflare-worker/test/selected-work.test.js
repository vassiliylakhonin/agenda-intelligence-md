import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {SELECTED_WORK_PATH} from '../src/selected-work.js';
const origin='https://agendamcp.dpdns.org';
const env={AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'1'};
const get=(path,method='GET',profile=env,base=origin)=>handleRequest(new Request(base+path,{method}),profile);

test('selected work page is crawlable and has three specific evidence-backed works and two inquiry types',async()=>{
  const r=await get(SELECTED_WORK_PATH);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^text\/html/);
  const html=await r.text();
  assert.equal([...html.matchAll(/<section class="work" id="(?:programme-evidence|ai-assurance|infrastructure-evidence)"/g)].length,3);
  for(const phrase of ['Selected research &amp; assurance work','Project Management Specialist','Regional Monitoring and Evaluation Manager','not a DAI, USAID or client record','24 synthetic regression fixtures','not proof of error recovery or repeat-payment prevention','€55 million','€35 million','€10 million','not financial advice','Research%20operations%20or%20programme%20management%20opportunity','Desk%20research%20or%20evidence%20assurance%20inquiry','no client records, credentials or transaction logs','https://www.linkedin.com/in/vassiliy-lakhonin/','https://github.com/vassiliylakhonin','https://orcid.org/0000-0002-7967-8150','https://huggingface.co/vassiliylakhonin']) assert.ok(html.includes(phrase),phrase);
  assert.doesNotMatch(html,/<(form|input|button)\b/);
  const data=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  assert.equal(data['@type'],'CollectionPage');assert.equal(data.about['@id'],origin+'/work-with-vassiliy#person');assert.equal(data.mainEntity.itemListElement.length,3);
  for(const path of ['/work-with-vassiliy','/research/donor-report-evidence-check','/research/donor-report-evidence-check.json','/research/x402-payment-recovery-evidence','/research/ai-agent-security-gateway','/research/agent-effect-acceptance','/research/aktau-port-financing','/research/data-center-power-readiness-kazakhstan-memphis']) {
    assert.ok(html.includes('href="'+path),path);assert.equal((await get(path)).status,200,path);
  }
  const head=await get(SELECTED_WORK_PATH,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
  const redirect=await get(SELECTED_WORK_PATH+'/?from=test');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+SELECTED_WORK_PATH+'?from=test');
  assert.equal((await get(SELECTED_WORK_PATH,'POST')).status,405);
  assert.equal((await get(SELECTED_WORK_PATH,'GET',{AGENT_PROFILE:'agent_output_verification'},'https://output-verification.agendamcp.dpdns.org')).status,404);
});
test('selected work appears in public discovery only as a readable artifact',async()=>{
  for(const path of ['/project-directory','/sitemap.xml','/llms.txt']) {
    const r=await get(path);assert.equal(r.status,200);assert.ok((await r.text()).includes(SELECTED_WORK_PATH),path);
  }
  const catalog=await(await get('/.well-known/ai-catalog.json')).json();
  const entry=catalog.entries.find(x=>x.url===origin+SELECTED_WORK_PATH);
  assert.ok(entry);assert.deepEqual(entry.capabilities,['read-public-case']);assert.equal(entry.type,'text/html');
  const other=await get('/.well-known/ai-catalog.json','GET',{AGENT_PROFILE:'agent_output_verification'},'https://output-verification.agendamcp.dpdns.org');
  assert.ok(!(await other.text()).includes(SELECTED_WORK_PATH));
});
