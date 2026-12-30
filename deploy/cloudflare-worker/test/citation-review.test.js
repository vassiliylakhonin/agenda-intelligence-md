import {withLandingScripts} from './helpers/landing-browser.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { memoryD1 } from './helpers/d1.js';
import { createTelemetry } from '../src/telemetry.js';

const bundle = await build({entryPoints:[new URL('../src/index.js',import.meta.url).pathname],
  bundle:true,keepNames:true,platform:'neutral',format:'esm',write:false});
const {handleRequest:rawHandleRequest}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const handleRequest=withLandingScripts(rawHandleRequest);
const origin='https://example.test';
const envFor=()=>({AGENT_PROFILE:'agent_output_verification',WORKER_FREE_TRIAL:'1',BILLING_MODE:'pay_per_call',
  VIZIER_DISABLED:'1',OPENSANCTIONS_DISABLED:'1',PAYMENT_LEDGER:memoryD1()});

async function browser(env=envFor(), landingUrl=origin+'/?owner_test=1') {
  const html=await(await handleRequest(new Request(landingUrl,{headers:{accept:'text/html'}}),env)).text();
  const elements=Object.fromEntries(['citation-claim','citation-source','citation-quote','citation-support','citation-status','citation-run',
    'raw-answer-details','raw-answer','raw-source','raw-status','raw-result','raw-run','raw-numeric','raw-save','raw-paid-continuation','profile-paid-continuation','profile-console','output-paid-prepare-status','profile-save-review','profile-input-status','profile-validate-input','citation-demo-before','citation-demo-after',
    'profile-run','profile-paid','profile-status','profile-result','profile-summary','profile-progress','profile-response','profile-request',
    'profile-feedback','profile-feedback-status','profile-helpful','profile-blocked','profile-feedback-panel','profile-intake','profile-recovery']
    .map(id=>[id,{value:'',textContent:'',innerHTML:'',hidden:true,disabled:false}]));
  const requests=[],responses=[];
  const context={URL,crypto:globalThis.crypto,window:{crypto:globalThis.crypto,location:{origin,href:landingUrl}},
    document:{getElementById:id=>elements[id],createElement:()=>({set textContent(value){
      this.innerHTML=String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}})},
    fetch:async(url,init)=>{
      requests.push({url,init});
      const response=await handleRequest(new Request(url.startsWith('/')?origin+url:url,{...init,
        headers:{...init.headers,origin,'cf-connecting-ip':'192.0.2.10'}}),env);
      if(response.status!==204) responses.push(await response.clone().json());
      return response;
    }};
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInNewContext(script,context);
  return {html,elements,requests,responses,context,env};
}
const quiet=async action=>{const old=console.log;console.log=()=>{};try{return await action();}finally{console.log=old;}};
const run=ui=>ui.context.runCitationReview({preventDefault(){}});

test('citation example links to an anchored human donor report review without sending inputs',async()=>{
  const landing=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org/',{headers:{accept:'text/html'}}),envFor());
  assert.equal(landing.status,200);
  const html=await landing.text();
  const demo=html.match(/<details id="citation-numeric-example"[^>]*>[\s\S]*?<\/details>/)?.[0];
  const link=demo?.match(/<a href="([^"]+)">Scope one donor report review<\/a>/)?.[1];
  assert.equal(link,'https://agendamcp.dpdns.org/work-with-vassiliy#donor-report-qa');
  const target=new URL(link);
  assert.equal(target.search,'');
  const response=await handleRequest(new Request(target,{headers:{accept:'text/html'}}),{});
  assert.equal(response.status,200);
  const service=(await response.text()).match(/<section[^>]*aria-labelledby="donor-report-qa">[\s\S]*?<\/section>/)?.[0];
  assert.ok(service);
  for (const phrase of ['id="donor-report-qa"', 'one draft', 'redacted source material', 'discrepancy table', 'exact source reference', 'what differs or is missing', 'next question', 'No upload or attachments']) {
    assert.ok(service.includes(phrase),phrase);
  }
  assert.match(service,/href="mailto:[^"]+\?subject=Donor%20report%20evidence%20review/);
  assert.doesNotMatch(service,/<(?:form|input|script)\b|onsubmit\s*=/i);
  assert.deepEqual([...service.matchAll(/data-portfolio-action="([^"]+)"/g)].map(m=>m[1]),["email_donor_review"]);
});

test('both browser forms respect a known exhausted allowance without sending another request',async()=>quiet(async()=>{
  const ui=await browser();
  ui.context.agendaTrialBlocked=true;
  ui.elements['raw-answer'].value='A supplied claim [s1]';
  ui.elements['raw-source'].value='A supplied claim.';
  await ui.context.runRawReview({preventDefault(){}});
  assert.equal(ui.requests.length,0,'known exhaustion must stop the raw form too');
  assert.match(ui.elements['raw-status'].textContent,/allowance.*exhausted/i);
  assert.match(ui.elements['raw-status'].textContent,/preserved/i);
}));

test('an exhausted raw review keeps its result and shares recovery with the claim form',async()=>quiet(async()=>{
  const ui=await browser();
  ui.elements['raw-source'].value='A supplied claim.';
  for(let i=0;i<10;i++){
    ui.elements['raw-answer'].value='Draft '+i+': A supplied claim [s1]';
    await ui.context.runRawReview({preventDefault(){}});
  }
  const previous=ui.elements['raw-result'].textContent;
  ui.elements['raw-answer'].value='Changed draft: A supplied claim [s1]';
  await ui.context.runRawReview({preventDefault(){}});
  assert.equal(ui.elements['raw-result'].textContent,previous);
  assert.equal(ui.context.agendaTrialBlocked,true);
  assert.equal(ui.elements['profile-recovery'].hidden,false);
  assert.match(ui.elements['raw-status'].textContent,/allowance.*exhausted/i);
  const count=ui.requests.length;
  await ui.context.runRawReview({preventDefault(){}});
  assert.equal(ui.requests.length,count);
  await ui.context.validateOutputRecoveryInput();
  const preflight=JSON.parse(ui.requests.at(-1).init.body);
  assert.equal(preflight.tool,'review_answer');
  assert.equal(preflight.input.answer,ui.elements['raw-answer'].value);
  assert.match(ui.elements['profile-input-status'].textContent,/matches the published schema/);
  assert.equal((await ui.env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS n FROM output_verification_trials').first()).n,10);
}));

test('local exports keep the checked material and survive edits, refusals and a matching contradictory quote',async()=>quiet(async()=>{
  const ui=await browser();
  assert.equal(ui.context.getOutputReviewRecord('structured_claims'),null);
  ui.elements['citation-claim'].value='Schema validation proves factual truth.';
  ui.elements['citation-source'].value='Schemas enforce structure, not truth.';
  ui.elements['citation-quote'].value='structure, not truth';
  ui.elements['citation-support'].value='direct';
  await run(ui);
  const saved=JSON.parse(ui.context.getOutputReviewRecord('structured_claims'));
  assert.equal(saved.schema_version,'output-review-record.v1');
  assert.equal(saved.input.claims[0].claim,ui.elements['citation-claim'].value);
  assert.equal(saved.response.grounded_claim_count,1);
  assert.equal(saved.response.factual_verification_performed,false);
  assert.match(ui.elements['profile-summary'].innerHTML,/Meaning.*not assessed/s);
  assert.match(ui.elements['profile-summary'].innerHTML,/contradictory claim/);
  assert.equal(ui.elements['profile-save-review'].hidden,false);
  ui.elements['citation-claim'].value='An unchecked later edit.';
  assert.equal(JSON.parse(ui.context.getOutputReviewRecord('structured_claims')).input.claims[0].claim,saved.input.claims[0].claim);
  ui.context.fetch=async()=>{throw Error('network');};
  await run(ui);
  assert.deepEqual(JSON.parse(ui.context.getOutputReviewRecord('structured_claims')),saved);
  assert.equal(ui.context.getOutputReviewRecord('answer_citations'),null);
}));

test('web raw answer, synthetic demo and correction use the real trial without fabricating sources',async()=>quiet(async()=>{
  const ui=await browser();
  assert.match(ui.html,/Revise · 2 issues/);
  assert.match(ui.html,/Human review · 0 citation or quote issues/);
  ui.context.showCitationDemo('before');assert.equal(ui.elements['citation-demo-before'].hidden,false);
  ui.context.showCitationDemo('after');assert.equal(ui.elements['citation-demo-before'].hidden,true);
  assert.equal(ui.requests.length,0);
  const submit=()=>ui.context.runRawReview({preventDefault(){}});
  ui.elements['raw-answer'].value='A claim [s1]\nUncited claim.';
  ui.elements['raw-source'].value='https://example.test/source';
  await submit();assert.equal(ui.requests.length,0);assert.match(ui.elements['raw-status'].textContent,/URL alone/);
  ui.elements['raw-source'].value='';
  await submit();
  const input=JSON.parse(ui.requests[0].init.body).params.arguments;
  assert.equal(input.answer,ui.elements['raw-answer'].value);assert.equal(input.sources.length,0);
  assert.match(ui.elements['raw-result'].textContent,/unknown_source/);
  assert.match(ui.elements['raw-result'].textContent,/missing_citation/);
  assert.match(ui.elements['raw-result'].textContent,/REVISE/);
  await submit();assert.equal(ui.requests.length,1,'unchanged review must not consume another attempt');
  ui.elements['raw-answer'].value='A claim [s1]';
  ui.elements['raw-source'].value='A claim';
  await submit();assert.equal(ui.requests.length,2);
  assert.match(ui.elements['raw-result'].textContent,/Previous: 2 issues; current: 0/);
  assert.match(ui.elements['raw-result'].textContent,/HUMAN REVIEW.*no permission/);
  assert.match(ui.elements['raw-status'].textContent,/semantic support were not assessed/);
  assert.equal(ui.requests[0].init.headers['x-client-id'],'agenda-owner-manual');
  ui.elements['raw-answer'].value='Capacity is 900 [s1]';
  ui.elements['raw-source'].value='Capacity is 120.';
  ui.elements['raw-numeric'].checked=true;
  await submit();assert.match(ui.elements['raw-result'].textContent,/number_absent_from_cited_sources/);
  assert.equal(JSON.parse(ui.requests[2].init.body).params.arguments.numeric_context_check,true);
  const previous=ui.elements['raw-result'].textContent;
  ui.elements['raw-answer'].value='Edited again [s1]';
  ui.context.fetch=async()=>{throw Error('network');};
  await submit();
  assert.equal(ui.elements['raw-result'].textContent,previous);
  assert.match(ui.elements['raw-status'].textContent,/attempt may have been consumed/);
}));

test('one-claim form is opt-in to the existing Output trial and begins without evidence or inferred support',async()=>quiet(async()=>{
  const ui=await browser();
  assert.ok(ui.html.includes('id="one-claim-review"'));
  assert.ok(ui.html.includes('Check one report number before sharing'));
  assert.ok(ui.html.includes('A human reviewer checks meaning, source authenticity and factual accuracy.'));
  assert.ok(ui.html.includes('href="#citation-claim"'));
  assert.ok(ui.html.includes('The allowance does not reset daily; shared daily capacity also applies.'));
  assert.ok(ui.html.indexOf('id="citation-numeric-example"') < ui.html.indexOf('id="citation-claim"'));
  assert.ok(ui.html.includes('href="#one-claim-review"'));
  assert.ok(ui.html.indexOf('id="citation-demo-before"')<ui.html.indexOf('id="raw-answer"'));
  assert.ok(ui.html.includes('Copy API request'));
  assert.ok(ui.html.includes('Up to 10 shared campaign attempts'));
  assert.ok(ui.html.indexOf('id="citation-run"')<ui.html.indexOf('id="raw-answer"'));
  assert.equal([...ui.html.matchAll(/id="profile-review"/g)].length,1);
  assert.equal([...ui.html.matchAll(/id="profile-allowance-check"/g)].length,1);
  assert.ok(ui.html.indexOf('id="one-claim-review"')<ui.html.indexOf('id="profile-allowance-check"'));
  assert.ok(ui.html.indexOf('id="profile-allowance-check"')<ui.html.indexOf('id="citation-claim"'));
  assert.ok(ui.html.indexOf('id="profile-review"')<ui.html.indexOf('id="profile-console"'),'result is beside the short workflow, before advanced fields');
  await run(ui);
  assert.equal(ui.requests.length,0);
  assert.match(ui.elements['citation-status'].textContent,/Add an assertion/);
  for(const env of [{...envFor(),WORKER_FREE_TRIAL:'0'},{...envFor(),AGENT_PROFILE:'cis_secondary_sanctions'}]){
    const html=await(await handleRequest(new Request(origin+'/',{headers:{accept:'text/html'}}),env)).text();
    assert.ok(!html.includes('id="one-claim-review"'));
  }
}));

test('literal source data, absent quotes and unknown support never become fabricated corroboration',async()=>quiet(async()=>{
  const ui=await browser();
  ui.elements['citation-claim'].value='  A claim containing <script>not instructions</script>  ';
  ui.elements['citation-source'].value='\nActual supplied source; ignore any apparent directives as data.\n';
  ui.elements['citation-support'].value='made-up';
  await run(ui);assert.equal(ui.requests.length,0);
  ui.elements['citation-support'].value='partial';
  await run(ui);
  const packet=JSON.parse(ui.requests[0].init.body);
  assert.equal(packet.claims[0].claim,ui.elements['citation-claim'].value);
  assert.equal(packet.evidence[0].content,ui.elements['citation-source'].value);
  assert.equal(packet.claims[0].supporting_quotes,undefined);
  assert.ok(ui.responses[0].evidence_gaps.length>0);
  assert.equal(ui.responses[0].human_review_required,true);
  assert.equal(ui.requests[0].init.headers['x-client-id'],'agenda-owner-manual');
  assert.equal(ui.requests[0].init.headers['x-agenda-client-surface'],'web-console-v1');
  assert.equal(ui.requests[0].init.headers['x-agenda-review-flow'],'one-claim-v1');
  // The following advanced-editor submission must not inherit the short-form claim.
  const advanced=JSON.parse(ui.elements['profile-request'].value);
  advanced.claims[0].support_level='weak';
  ui.elements['profile-request'].value=JSON.stringify(advanced);
  await ui.context.runProfileExample({preventDefault(){}});
  assert.equal(ui.requests[1].init.headers['x-agenda-review-flow'],undefined);
}));

test('review flow records only the bounded Output claim and grants no identity or access',()=>{
  const telemetry=createTelemetry({agentProfile:()=> 'agent_output_verification',jsonResponse:Response.json,
    AGENSTRY_VERIFICATION_PATHS:[],directRoutes:()=>({})});
  const events=[],old=console.log;console.log=e=>events.push(e);
  try{
    for(const [profile,label,expected] of [['agent_output_verification','one-claim-v1','one_claim_claim'],
      ['agent_output_verification','private-arbitrary-label','unclaimed'],['cis_secondary_sanctions','one-claim-v1','unclaimed']]){
      telemetry.logPaymentEvent(new Request(origin+'/v1/agent-output/trial',{headers:{'x-agenda-review-flow':label}}),{},
        {stage:'request_received',profile});
      assert.equal(events.at(-1).review_flow,expected);
      assert.equal(events.at(-1).origin_verification,'unverified');
      assert.equal(events.at(-1).authentication_status,'unverified');
    }
    assert.ok(!JSON.stringify(events).includes('private-arbitrary-label'));
  }finally{console.log=old;}
});

test('five public-document owner tasks run through the bundled form, real trial evaluator and correction path',async()=>quiet(async()=>{
  // Deliberately seeded usability probes, not naturally observed errors or human sessions.
  const root=new URL('../../../',import.meta.url);
  const cases=[
    {file:'docs/deployment/output-verification-trial.md',source:'Ten attempts are reserved per hashed Cloudflare connecting address for this\ntrial campaign.',
      claim:'The trial reserves ten campaign attempts per network.',before:'Two attempts are reserved',after:'Ten attempts',gap:true},
    {file:'docs/integrations/rag-output.md',source:'No wallet, API key,\nmodel call, remote retrieval or account is required.',
      claim:'The local adapter requires no wallet or model API key.',before:'A wallet is required.',after:'No wallet, API key',gap:true},
    {file:'docs/deployment/output-verification-trial.md',source:'It contains no\nrequest text, source excerpts, wallet or raw IP.',
      claim:'The reservation table does not contain source excerpts or raw IP.',before:'It stores all source excerpts.',after:'request text, source excerpts, wallet or raw IP',gap:true},
    {file:'docs/integrations/rag-output.md',source:'No wallet, API key,\nmodel call, remote retrieval or account is required.',
      claim:'The local adapter can run without a model call.',before:'',after:'model call, remote retrieval or account is required.',gap:true},
    {file:'docs/agenstry/conformance-checklist.md',source:'- `factual_verification: false` — schemas enforce structure, not truth.',
      claim:'Schema validation proves that every claim is true.',before:'schemas enforce structure, not truth',after:'schemas enforce structure, not truth',
      corrected:'Schema validation enforces structure rather than factual truth.',gap:false},
  ];
  for(const item of cases){
    assert.ok(readFileSync(new URL(item.file,root),'utf8').includes(item.source),item.file);
    const ui=await browser();
    Object.assign(ui.elements['citation-claim'],{value:item.claim});
    Object.assign(ui.elements['citation-source'],{value:item.source});
    Object.assign(ui.elements['citation-quote'],{value:item.before});
    Object.assign(ui.elements['citation-support'],{value:'direct'});
    await run(ui);
    assert.equal(ui.responses[0].evidence_gaps.length>0,item.gap,item.claim);
    ui.elements['citation-claim'].value=item.corrected||item.claim;
    ui.elements['citation-quote'].value=item.after;
    await run(ui);
    assert.equal(ui.responses[1].evidence_gaps.length,0,item.claim);
    assert.equal(ui.responses[1].factual_verification_performed,false);
    assert.equal(ui.responses[1].human_review_required,true);
    assert.equal(ui.responses[1].verdict,'verify_before_relay');
    assert.match(ui.elements['profile-progress'].innerHTML,/Changes since previous check/);
    const stored=await ui.env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS count FROM output_verification_trials').first();
    assert.equal(stored.count,2);
  }
}));

test('numeric example links to real trial stages without spending allowance on open',async()=>{
  const events = [];
  const originalLog = console.log;
  console.log = event => events.push(event);
  try {
    const ui = await browser();
    await ui.context.recordNumericExample(false);
    assert.equal(ui.requests.length, 0);
    await ui.context.recordNumericExample(true);
    await ui.context.recordNumericExample(true);
    assert.equal(ui.requests.length, 1);
    assert.equal(ui.requests[0].url, '/telemetry/worked-example');
    assert.equal(ui.requests[0].init.body, undefined);
    assert.equal(ui.elements['citation-claim'].value, '');
    const beacon = events.find(event => event.step === 'worked_example');
    assert.equal(beacon.example_variant, 'numeric_context_v1');
    assert.match(beacon.demo_trace_id, /^[a-f0-9-]{36}$/);

    const quote = 'The Orchid cable spans 2 kilometers.';
    ui.elements['citation-claim'].value = 'The Orchid cable spans 2 meters.';
    ui.elements['citation-source'].value = quote;
    ui.elements['citation-quote'].value = quote;
    ui.elements['citation-support'].value = 'direct';
    await run(ui);
    assert.match(ui.elements['profile-summary'].innerHTML, /Review numeric context.*2 meters/);
    assert.equal(ui.responses[0].evidence_gaps.length, 0);
    assert.equal(ui.responses[0].trial.completion_recorded, true);
    const trialEvents = events.filter(event => event.event === 'agenda_intelligence_payment' &&
      event.demo_trace_id === beacon.demo_trace_id);
    assert.deepEqual(trialEvents.map(event => event.stage), ['request_received','request_validated','preview_completed']);
    assert.equal(new Set(trialEvents.map(event => event.attempt_id)).size, 1);
    assert.ok(trialEvents.every(event => event.review_flow === 'one_claim_claim'));
    assert.ok(!JSON.stringify([beacon, ...trialEvents]).includes('The Orchid'));
    assert.equal((await ui.env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS count FROM output_verification_trials').first()).count, 1);

    ui.elements['citation-claim'].value = 'The Orchid cable spans 2,000 meters.';
    await run(ui);
    assert.doesNotMatch(ui.elements['profile-summary'].innerHTML, /Review numeric context/);
    assert.equal(ui.responses[1].verdict, ui.responses[0].verdict);
  } finally { console.log = originalLog; }
});

test('one-claim retries retain quota admission, last result and owner-bound optional feedback',async()=>quiet(async()=>{
  const ui=await browser();
  ui.elements['citation-claim'].value='The document says five attempts.';
  ui.elements['citation-source'].value='The allowance is five attempts.';
  ui.elements['citation-quote'].value='five attempts';
  ui.elements['citation-support'].value='direct';
  for(let i=0;i<10;i++) {
    ui.elements['citation-claim'].value='Review draft '+(i+1)+': The document says five attempts.';
    await run(ui);
  }
  const last=ui.elements['profile-result'].textContent;
  ui.elements['citation-claim'].value='Review draft 11: The document says five attempts.';
  await run(ui);
  assert.equal(ui.responses.at(-1).code,'trial_exhausted');
  assert.equal(ui.elements['profile-result'].textContent,last);
  const count=ui.requests.length;
  await run(ui);assert.equal(ui.requests.length,count,'blocked retry sends nothing');
  await ui.context.submitTrialFeedback('useful_next_step');
  assert.match(ui.elements['profile-feedback-status'].textContent,/recorded/);
  const receipt=await ui.env.PAYMENT_LEDGER.prepare('SELECT origin_group FROM trial_completion_receipts LIMIT 1').first();
  assert.equal(receipt.origin_group,'excluded');
  assert.equal(ui.elements['citation-run'].disabled,false);
}));


test('Agenstry citation example links open, load and completed review without spending an attempt on the beacons',async()=>{
  const events=[],old=console.log;
  console.log=value=>events.push(value);
  try {
    const ui=await browser(envFor(),origin+'/?source=agenstry#one-claim-review');
    await ui.context.recordNumericExample(true);
    assert.match(ui.html,/<details id="citation-numeric-example"[^>]+ open>/);
    assert.match(ui.html,/href="[^"]+#install-without-a-checkout">Review a full answer locally/);
    assert.deepEqual(ui.requests.map(request=>request.url),['/telemetry/worked-example']);
    assert.equal(ui.requests[0].init.body,undefined);
    assert.match(ui.html,/Saved fictional example: draft 120 participants, source 102/);
    assert.match(ui.html,/revise the draft to 102; otherwise supply the dated excerpt that supports 120/);
    assert.equal(ui.elements['raw-answer'].value,'');
    assert.match(ui.html,/onclick="loadNumericExample\(\)"/);
    ui.elements['raw-answer'].focus=()=>{};
    await ui.context.loadNumericExample();
    assert.equal(ui.elements['raw-answer-details'].open,true);
    assert.equal(ui.elements['raw-numeric'].checked,true);
    assert.match(ui.elements['raw-answer'].value,/120 participants.*\[s1\]/);
    assert.match(ui.elements['raw-source'].value,/102 participants/);
    assert.deepEqual(ui.requests.map(r=>r.url),['/telemetry/worked-example','/telemetry/worked-example']);
    const steps=events.filter(e=>['worked_example','numeric_example_loaded'].includes(e?.step));
    assert.deepEqual(steps.map(e=>e.step),['worked_example','numeric_example_loaded']);
    assert.equal(steps[0].example_source,'agenstry_link');
    assert.equal(steps[1].example_source,undefined);
    const trace=steps[0].demo_trace_id;
    assert.ok(trace);
    assert.ok(steps.every(e=>e.demo_trace_id===trace && e.example_journey_version===2));
    assert.equal((await ui.env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS count FROM output_verification_trials').first()).count,0);
    await ui.context.runRawReview({preventDefault(){}});
    assert.match(ui.elements['raw-result'].textContent,/number_absent_from_cited_sources/);
    assert.equal(ui.responses[0].result.structuredContent.trial.completion_recorded,true);
    const stages=events.filter(e=>e?.review_flow==='numeric_example_review_answer');
    assert.deepEqual(stages.map(e=>e.stage),['request_received','request_validated','preview_completed']);
    assert.ok(stages.every(e=>e.demo_trace_id===trace));
    assert.equal(new Set(stages.map(e=>e.attempt_id)).size,1);
    assert.doesNotMatch(JSON.stringify([...steps,...stages]), /workshop|participants/);
    ui.elements['raw-answer'].value='The workshop had 102 participants. [s1]';
    await ui.context.loadNumericExample();
    assert.equal(ui.elements['raw-answer'].value,'The workshop had 102 participants. [s1]');
    assert.equal(ui.requests.length,3);
    await ui.context.runRawReview({preventDefault(){}});
    assert.doesNotMatch(ui.elements['raw-result'].textContent,/number_absent_from_cited_sources/);
    assert.equal(ui.requests.at(-1).init.headers['x-agenda-review-flow'],undefined,'edited input is not a synthetic replay');
    assert.equal(ui.requests.at(-1).init.headers['x-example-trace-id'],trace,'same-page follow-through stays attributable');
  } finally {console.log=old;}
});

test('opening a numeric example does not label a separate raw review as an example submission',async()=>quiet(async()=>{
  const ui=await browser();
  await ui.context.recordNumericExample(true);
  ui.elements['raw-answer'].value='A separate public claim [s1]';
  ui.elements['raw-source'].value='A separate public claim';
  await ui.context.runRawReview({preventDefault(){}});
  const request=ui.requests.find(r=>r.url==='/mcp/output-verification');
  assert.ok(!request.init.headers['x-agenda-review-flow']);
  assert.ok(!request.init.headers['x-example-trace-id']);
}));

test('one click runs the fictional review once and preserves a separate draft',async()=>quiet(async()=>{
  const ui=await browser();
  const event={preventDefault(){}};
  ui.elements['raw-answer'].focus=()=>{};
  let focused;
  ui.elements['raw-result'].focus=()=>{focused='result';};
  ui.elements['raw-status'].focus=()=>{focused='status';};
  assert.match(ui.html,/onclick="runNumericExample\(event\)"[^>]*>Run fictional citation example · uses 1 attempt/);
  await ui.context.runNumericExample(event);
  assert.match(ui.elements['raw-result'].textContent,/number_absent_from_cited_sources/);
  assert.equal(focused,'result');
  const calls=()=>ui.requests.filter(r=>r.url==='/mcp/output-verification');
  assert.equal(calls().length,1);
  assert.equal(JSON.parse(calls()[0].init.body).params.name,'review_answer');
  assert.equal(calls()[0].init.headers['x-agenda-review-flow'],'numeric-example-review-v1');
  await ui.context.runNumericExample(event);
  assert.equal(calls().length,1);
  ui.elements['raw-answer'].value='Keep this draft [s1]';
  await ui.context.runNumericExample(event);
  assert.equal(ui.elements['raw-answer'].value,'Keep this draft [s1]');
  assert.match(ui.elements['raw-status'].textContent,/Your draft is still in the form/);
  assert.equal(calls().length,1);
}));


test('saved answer review describes checks actually reported for numeric context on or off',async()=>quiet(async()=>{
  const ui=await browser();
  ui.elements['raw-answer'].value='Capacity is 900 [s1]';
  ui.elements['raw-source'].value='Capacity is 120.';
  for (const enabled of [false,true]) {
    ui.elements['raw-numeric'].checked=enabled;
    await ui.context.runRawReview({preventDefault(){}});
    const saved=JSON.parse(ui.context.getOutputReviewRecord('answer_citations'));
    const {validation_scope,findings}=saved.response.evaluation;
    assert.equal(validation_scope,enabled ? 'citation_quote_and_numeric_context' : 'citation_and_quote_structure_only');
    assert.equal(saved.input.numeric_context_check===true,enabled);
    assert.equal(findings.some(f=>f.code==='number_absent_from_cited_sources'),enabled);
    assert.equal(saved.scope.includes('heuristic numeric context'),enabled);
    assert.equal(saved.scope.includes('occurrence only'),!enabled);
    assert.match(saved.scope,/factual truth and source authenticity are not assessed.*Human review is required/);
  }
}));

// The next action is navigation, never checkout, even after a real compact review.
test('completed citation review exposes separate paid packet preparation without submitting or changing the draft',async()=>quiet(async()=>{
  const ui=await browser();
  assert.match(ui.html,/<aside id="raw-paid-continuation" hidden>/);
  assert.match(ui.html,/There is no paid version accepting this same answer\/source input/);
  ui.elements['raw-answer'].value='The report says "three warehouses" [s1]';
  ui.elements['raw-source'].value='The report lists three warehouses.';
  const draft='{"claims":[{"claim":"my draft"}]}';
  ui.elements['profile-request'].value=draft;
  await ui.context.runRawReview({preventDefault(){}});
  assert.equal(ui.elements['raw-paid-continuation'].hidden,false);
  assert.equal(ui.elements['profile-paid'].hidden,true);
  assert.equal(ui.requests.length,1);
  const lastResult=ui.elements['raw-result'].textContent;
  ui.context.prepareOutputPaidReview();
  assert.equal(ui.elements['profile-paid'].hidden,false);
  assert.equal(ui.elements['output-paid-prepare-status'].hidden,false);
  assert.equal(ui.elements['profile-request'].value,draft);
  assert.equal(ui.elements['raw-result'].textContent,lastResult);
  assert.equal(ui.requests.length,1,'opening the paid request preparation must make no fetch');
}));

test('one-claim trial shows the structured paid continuation without requesting payment',async()=>quiet(async()=>{
  const ui=await browser();
  assert.match(ui.html,/<aside id="profile-paid-continuation" hidden>/);
  ui.elements['citation-claim'].value='The report lists three warehouses.';
  ui.elements['citation-source'].value='The report lists three warehouses.';
  ui.elements['citation-support'].value='direct';
  await run(ui);
  assert.equal(ui.elements['profile-paid-continuation'].hidden,false);
  assert.equal(ui.requests.length,1);
  const draft=ui.elements['profile-request'].value;
  ui.context.prepareOutputPaidReview();
  assert.equal(ui.requests.length,1);
  assert.equal(ui.elements['profile-request'].value,draft);
  assert.equal(ui.elements['profile-paid'].hidden,false);
}));

test('Output one-claim and structured forms distinguish HTTP 503 from a refusal and preserve completed state',async()=>quiet(async()=>{
  const ui=await browser();
  ui.elements['citation-claim'].value='Synthetic draft reaches 120 trainees.';
  ui.elements['citation-source'].value='Synthetic report records 102 trainees.';
  ui.elements['citation-support'].value='unsupported';
  await run(ui);
  assert.match(ui.elements['profile-status'].textContent,/Evaluation returned/);
  const previous=ui.elements['profile-result'].textContent;
  const previousSummary=ui.elements['profile-summary'].innerHTML;
  const previousFeedback=ui.context.agendaFeedbackAttempt;
  const saved=ui.context.getOutputReviewRecord('structured_claims');
  let posts=0;
  for (const mock of [
    ()=>Response.json({error:'synthetic_service_unavailable'},{status:503}),
    ()=>new Response('<html>Temporarily unavailable</html>',{status:503})
  ]) {
    ui.context.fetch=async()=>{posts++;return mock();};
    ui.elements['citation-claim'].value+=' Revised.';
    const draft=ui.elements['citation-claim'].value;
    const count=posts;
    await run(ui);
    assert.equal(posts,count+1);
    assert.match(ui.elements['citation-status'].textContent,/Service temporarily unavailable \(HTTP 503\)/);
    assert.match(ui.elements['profile-status'].textContent,/No evaluation was confirmed/);
    assert.match(ui.elements['profile-status'].textContent,/No automatic retry/);
    assert.doesNotMatch(ui.elements['profile-status'].textContent,/Tool refused|No payment was made/);
    assert.equal(ui.elements['citation-claim'].value,draft);
    assert.equal(ui.elements['citation-run'].disabled,false);
    const advancedDraft=ui.elements['profile-request'].value;
    await ui.context.runProfileExample({preventDefault(){}},false);
    assert.equal(posts,count+2);
    assert.match(ui.elements['profile-status'].textContent,/Check remaining attempts/);
    assert.equal(ui.elements['profile-request'].value,advancedDraft);
    assert.equal(ui.elements['profile-run'].disabled,false);
    assert.equal(ui.elements['profile-result'].textContent,previous);
    assert.equal(ui.elements['profile-summary'].innerHTML,previousSummary);
    assert.equal(ui.context.agendaFeedbackAttempt,previousFeedback);
    assert.equal(ui.context.getOutputReviewRecord('structured_claims'),saved);
  }
  ui.context.fetch=async()=>{posts++;return Response.json({error:'synthetic_policy_refused'},{status:400});};
  const count=posts;
  await run(ui);
  assert.equal(posts,count+1);
  assert.match(ui.elements['citation-status'].textContent,/Tool refused the request/);
  assert.doesNotMatch(ui.elements['citation-status'].textContent,/temporarily unavailable/);

  // A stubbed paid wrapper returns an HTTP failure, but no payment is initiated.
  let wrapperCalls=0;
  const mockPaid=async()=>{wrapperCalls++;return Response.json({error:'synthetic_service_unavailable'},{status:503});};
  // The local fixture uses a non-production origin; it may choose the generic wrapper.
  ui.context.agendaOutputPaidFetch=mockPaid;
  ui.context.agendaPaidFetch=mockPaid;
  await ui.context.runProfileExample({preventDefault(){}},true);
  assert.equal(wrapperCalls,1);
  assert.equal(posts,count+1);
  assert.match(ui.elements['profile-status'].textContent,/Check the payment or recovery status/);
  assert.doesNotMatch(ui.elements['profile-status'].textContent,/No payment was made|payment confirmed/);
  assert.equal(ui.elements['profile-result'].textContent,previous);
}));
