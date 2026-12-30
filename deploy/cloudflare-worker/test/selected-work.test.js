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
  const ai=html.match(/<section class="work" id="ai-assurance">[\s\S]*?<\/section>/)?.[0];
  assert.ok(ai);
  const inspect='https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/481eb2d72144848ba62ecef812ec130d65cfb8ce/examples/agent-control-assurance-inspect';
  assert.equal(ai.split('href="'+inspect+'"').length-1,1);
  for(const phrase of ['Native Inspect AI example (pinned GitHub source)','Inspect AI 0.3.298 and Vizier SDK 0.5.19','22 synthetic cases in each of two runs','44/44 matched expected classifications','with no LLM calls','not a model-behavior evaluation, production integration, or Hawk cloud run','human review remains required']) assert.ok(ai.includes(phrase),phrase);
  assert.doesNotMatch(html,/<(form|input|button)\b/);
  const data=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  assert.equal(data['@type'],'CollectionPage');assert.equal(data.about['@id'],origin+'/work-with-vassiliy#person');assert.equal(data.mainEntity.itemListElement.length,3);
  const profile=await(await get('/work-with-vassiliy')).text();
  const person=JSON.parse(profile.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]).mainEntity;
  assert.equal(data.about['@id'],person['@id']);
  const inquiries=html.match(/<section class="work" id="inquiries">[\s\S]*?<\/section>/)?.[0];
  assert.ok(inquiries);
  for(const link of person.sameAs) assert.ok(inquiries.includes('href="'+link+'" rel="me"'),link);
  assert.ok(ai.includes('href="https://github.com/vassiliylakhonin/agenda-intelligence-md">Agenda Intelligence MD</a>'));
  assert.ok(ai.includes('href="https://github.com/vassiliylakhonin/vizier">Vizier</a>'));

  for(const path of ['/work-with-vassiliy','/research/donor-report-evidence-check','/research/donor-report-evidence-check.json','/research/x402-payment-recovery-evidence','/research/ai-agent-security-gateway','/research/agent-effect-acceptance','/research/aktau-port-financing','/research/data-center-power-readiness-kazakhstan-memphis']) {
    assert.ok(html.includes('href="'+path),path);assert.equal((await get(path)).status,200,path);
  }
  const head=await get(SELECTED_WORK_PATH,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
  const redirect=await get(SELECTED_WORK_PATH+'/?from=test');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+SELECTED_WORK_PATH+'?from=test');
  assert.equal((await get(SELECTED_WORK_PATH,'POST')).status,405);
  assert.equal((await get(SELECTED_WORK_PATH,'GET',{AGENT_PROFILE:'agent_output_verification'},'https://output-verification.agendamcp.dpdns.org')).status,404);
});
test('published DOI citations remain bounded and present on the existing related pages',async()=>{
  const effect='https://doi.org/10.5281/zenodo.25661816';
  const vizier='https://doi.org/10.5281/zenodo.25662451';
  const power='https://doi.org/10.5281/zenodo.25662601';
  const read=async(path)=>{const r=await get(path);assert.equal(r.status,200);return r.text();};
  const portfolio=await read(SELECTED_WORK_PATH);
  const payment='https://doi.org/10.5281/zenodo.25703944',agentdojo='https://doi.org/10.5281/zenodo.25705614',effectContracts='https://doi.org/10.5281/zenodo.25737516',tripp='https://doi.org/10.5281/zenodo.25785970';
  for(const doi of [effect,vizier,power,payment,agentdojo,effectContracts,tripp]) assert.ok(portfolio.includes('href="'+doi+'"'),doi);
  assert.deepEqual(JSON.parse(portfolio.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]).citation,[effect,vizier,power,payment,agentdojo,effectContracts,tripp]);
  assert.equal(portfolio.split('href="'+tripp+'"').length-1,1);
  assert.ok(portfolio.includes('href="/research/tripp-commercial-readiness"'));
  assert.ok(portfolio.includes('CC BY 4.0, not peer reviewed'));
  for(const v of ['https://www.alphaxiv.org/abs/2612.x402-payment-reconciliation-http-failures','https://huggingface.co/datasets/vassiliylakhonin/agentdojo-outcome-oracle-audit','not a benchmark-wide estimate','15 synthetic scenarios through pinned Vizier and Agenda source','blocked 12 unsupported premature exactly-one-effect claims','not a CapProof replication, production audit, or factuality certification']) assert.ok(portfolio.includes(v),v);
  for(const [path,doi,phrases] of [
    ['/research/agent-effect-acceptance',effect,['AI-assisted synthetic evidence artifact','not a production audit or certification']],
    ['/research/ai-agent-security-gateway',vizier,['12 of 12 synthetic cases','actual SDK v0.5.18','distinct from this page’s 20-case benchmark','does not certify a live system']],
    ['/research/data-center-power-readiness-kazakhstan-memphis',power,['v1.0','11 source-ledger records','18 regression tests','review_required','not readiness or maturity scores']],
    ['/research/tripp-commercial-readiness',tripp,['v1.0','CC BY 4.0','Not peer reviewed','HOLD FOR EVIDENCE']]
  ]){
    const html=await read(path);assert.ok(html.includes('href="'+doi+'"'));for(const phrase of phrases)assert.ok(html.includes(phrase),phrase);
    assert.ok(html.includes('https://orcid.org/0000-0002-7967-8150'));
    const json=html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s);if(json)assert.equal(JSON.parse(json[1]).citation,doi);
    assert.equal((await get(path,'POST')).status,405);
  }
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

test('pinned synthetic cases remain visible in the relevant buyer-facing sections',async()=>{
  const read=async path=>{const r=await get(path);assert.equal(r.status,200);return r.text();};
  const selected=await read(SELECTED_WORK_PATH);
  const profile=await read('/work-with-vassiliy');
  const ecmr=await read('/research/ecmr-d25a-handoff');
  const scope='https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/d5fd62d0583c3a46c719f1d75a2012916ad63695/examples/output-verification/scope-decoy-audit/README.md';
  const vizier='https://github.com/vassiliylakhonin/vizier/blob/3253990233601b06de1d7d6ce93ada97bf0b1470/examples/authorization-to-effect-evidence/README.md#permission-scope-versus-task-need-and-observed-effect';
  const trade='https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/e53c2a7bd4be2bcca3e5ba29880c0c3db01267a3/examples/ecmr-d25a-handoff/ACCEPTANCE.md';
  const checks=[
    [selected, 'id="programme-evidence"', scope, ['5 of 10','manually mapped','all 10','two valid controls','Nothing was released']],
    [selected, 'id="ai-assurance"', vizier, ['3 ALLOW, 1 BLOCK and 1 REVIEW','1 ALLOW and 4 BLOCK','Separate synthetic observations','no request was dispatched']],
    [selected, 'id="infrastructure-evidence"', trade, ['matching XML segment does not verify onward transfer','archived schema results']],
    [profile, 'aria-labelledby="donor-report-qa"', scope, ['right number for the wrong period','5 of 10','manually mapped','human review']],
    [profile, 'aria-labelledby="freight-handoff-review"', trade, ['field preservation, onward transfer and authority response','not end-to-end acceptance']],
  ];
  for(const [html,marker,link,phrases] of checks){
    const section=html.split(marker)[1]?.split('</section>')[0];
    assert.ok(section,marker);
    assert.equal(html.split('href="'+link+'"').length-1,1,link);
    assert.ok(section.includes('href="'+link+'"'),link);
    for(const phrase of phrases) assert.ok(section.includes(phrase),phrase);
  }
  assert.equal(ecmr.split('href="'+trade+'"').length-1,1);
  for(const phrase of ['Four archived, schema-valid synthetic pairs','does not rerun XSD validation','different synthetic identities','No authority receipt or physical delivery is verified']) assert.ok(ecmr.includes(phrase),phrase);
});
