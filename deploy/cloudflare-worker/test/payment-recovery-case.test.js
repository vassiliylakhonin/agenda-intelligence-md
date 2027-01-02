import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleRequest} from '../src/index.js';
import {PAYMENT_RECOVERY_CASE_PATH,paymentRecoveryEvidence} from '../src/payment-recovery-case.js';

const origin='https://agendamcp.dpdns.org', profile={AGENT_PROFILE:'agenda'};
const req=(path,method='GET',env=profile,base=origin)=>handleRequest(new Request(base+path,{method}),env);
test('payment recovery summary references the actual local synthetic test names and separates the external receipt',()=>{
  const data=paymentRecoveryEvidence();
  const source=readFileSync(new URL('./x402-v2.test.js',import.meta.url),'utf8');
  for(const item of data.synthetic.scenarios) assert.ok(source.includes(item.test),item.test);
  assert.deepEqual(data.synthetic.scenarios.map(r=>r.http),['200 → 200 replay','409','503 → 503 → 200','503']);
  assert.deepEqual(data.synthetic.scenarios.map(r=>r.facilitator_settle_calls),['1','1 total','2','Not asserted']);
  assert.equal(data.independent_paid_delivery.date,'2026-12-26');
  assert.equal(data.independent_paid_delivery.service,'Agentic Interaction Trust');
  assert.equal(data.public_proof_of_independent_503_recovery,'not_established');
  assert.ok(!JSON.stringify(data).includes('biq-vercel'));
});
test('payment recovery page and JSON are canonical read-only and preserve the two separate product options', async()=>{
  const response=await req(PAYMENT_RECOVERY_CASE_PATH);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^text\/html/);
  const html=await response.text();
  for(const text of ['<link rel="canonical" href="'+origin+PAYMENT_RECOVERY_CASE_PATH+'"','Offline synthetic test evidence','Two mocked settlement requests are not two verified transfers','Public independent recovery after HTTP 503 is not established','not a demonstrated 503 recovery','https://settled.tools/e/14272471','https://basescan.org/tx/0x4f169c4a66be114ba44353e8567f0278a8d6d5e1a48c6d34729c317d44bb2420','https://automationworkflows.io/product/agent-payment-evidence-assurance-kit-core','https://automationworkflows.io/product/agent-payment-evidence-assurance-kit-team','Choose Team instead of buying both','No automatic signing, payment, retry or dispatch','/research/agent-effect-acceptance','/research/ai-agent-security-gateway','https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab','x402-v2.test.js']) assert.ok(html.includes(text),text);
  assert.doesNotMatch(html,/<(form|input|button)\b/);
  const json=await req(PAYMENT_RECOVERY_CASE_PATH+'.json');assert.deepEqual(await json.json(),paymentRecoveryEvidence());
  for(const suffix of ['','.json']) {
    const head=await req(PAYMENT_RECOVERY_CASE_PATH+suffix,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
    const post=await req(PAYMENT_RECOVERY_CASE_PATH+suffix,'POST');assert.equal(post.status,405);
    for(const p of ['agent_output_verification','agentic_interaction_trust']) {
      const other=await req(PAYMENT_RECOVERY_CASE_PATH+suffix,'GET',{AGENT_PROFILE:p},'https://output-verification.agendamcp.dpdns.org');
      assert.equal(other.status,404);
    }
  }
});
test('payment case discovery provides one read-only route, not a new payment tool',async()=>{
  for (const path of ['/project-directory','/sitemap.xml','/llms.txt']) {
    const response=await req(path);assert.equal(response.status,200);const html=await response.text();assert.ok(html.includes(PAYMENT_RECOVERY_CASE_PATH),path);
  }
  const catalog=await(await req('/.well-known/ai-catalog.json')).json();
  const entries=catalog.entries.filter(x=>x.url.startsWith(origin+PAYMENT_RECOVERY_CASE_PATH));
  assert.deepEqual(entries.map(e=>e.type),['text/html','application/json']);
  for(const entry of entries) assert.deepEqual(entry.capabilities,['read-public-case']);
  const map=await(await req('/entitymap.json')).json();
  assert.equal(map.entities.find(x=>x.slug==='payment-recovery-evidence').url,origin+PAYMENT_RECOVERY_CASE_PATH);
});

test('existing payment page links the verified preprint and archived study without changing JSON or adding a payment action',async()=>{
 const html=await(await req(PAYMENT_RECOVERY_CASE_PATH)).text();
 const preprint='https://www.alphaxiv.org/abs/2612.x402-payment-reconciliation-http-failures',doi='https://doi.org/10.5281/zenodo.25703944';
 for(const v of [preprint,doi,'21 constructed synthetic cases','four intended positive cases','seventeen intended review cases','not production incident rates'])assert.ok(html.includes(v),v);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);assert.deepEqual(schema.citation,[preprint,doi]);
 assert.equal((await req(PAYMENT_RECOVERY_CASE_PATH,'POST')).status,405);
 assert.equal(paymentRecoveryEvidence().public_proof_of_independent_503_recovery,'not_established');
});

test('Business AF comparison preserves the agreed aggregate note and source link, without changing the JSON or action boundary',async()=>{
 const html=await(await req(PAYMENT_RECOVERY_CASE_PATH)).text();
 const note=html.match(/<section id="business-af-comparison"><h2>[^<]+<\/h2>\s*<p>(.*?)<\/p><\/section>/s)?.[1];
 assert.ok(note);
 assert.ok(note.includes('href="https://github.com/businessafservices-sys/business-af-agent-utilities/blob/main/integration-kit/examples/merchant-reconciliation.md"'));
 assert.equal(note.replace(/<[^>]+>/g,''),'ReceiptVerify AF checks finalized Base USDC transfer evidence, while Agenda Output Verification assesses delivery evidence. In an offline comparison using simulated transfer verdicts, Business AF independently reproduced all five expected decisions, with one eligible for human review and four held. Ten repeat/order-invariance checks and four additional negative checks also passed. No real funds, customer data, live paid calls, authenticated delivery evidence or automatic posting were involved. This was a synthetic comparison, not a production integration or commercial partnership.');
 assert.equal(paymentRecoveryEvidence().public_proof_of_independent_503_recovery,'not_established');
 assert.doesNotMatch(JSON.stringify(await(await req(PAYMENT_RECOVERY_CASE_PATH+'.json')).json()),/Business AF|ReceiptVerify AF/);
 assert.equal((await req(PAYMENT_RECOVERY_CASE_PATH,'POST')).status,405);
});

test('source recovery is a pinned, read-only HTML explanation of the local tests',async()=>{
 const html=await(await req(PAYMENT_RECOVERY_CASE_PATH)).text();
 const section=html.match(/<section id="citation-source-recovery">[\s\S]*?<\/section>/)?.[0];
 assert.ok(section);
 assert.equal(html.match(/id="citation-source-recovery"/g)?.length,1);
 for(const phrase of [
  '13/13 new local regression tests passed',
  'df5ce1f0a74de27c013695f4d12e4915a5a7274d/examples/output-verification/source-recovery',
  'https://github.com/vassiliylakhonin/agenda-intelligence-md/pull/822',
  'https://github.com/x402-foundation/x402/issues/3678#issuecomment-8279221750',
  'Only the originally pinned source is restored',
  'matched for human review','then rejected','rejected before and after source restoration',
  'no live payment','ext-delivery conformance claim','independent review of this example is not yet established'
 ]) assert.ok(section.includes(phrase),phrase);
 assert.doesNotMatch(section,/<(?:form|input|button|script|iframe)\b/i);
 assert.doesNotMatch(JSON.stringify(await(await req(PAYMENT_RECOVERY_CASE_PATH+'.json')).json()),/source-recovery|8279221750|13\/13/);
 assert.equal(paymentRecoveryEvidence().public_proof_of_independent_503_recovery,'not_established');
 assert.equal((await req(PAYMENT_RECOVERY_CASE_PATH,'POST')).status,405);
 assert.equal((await req(PAYMENT_RECOVERY_CASE_PATH,'GET',{AGENT_PROFILE:'agent_output_verification'},'https://output-verification.agendamcp.dpdns.org')).status,404);
});

test('worked payment case exposes concrete synthetic decisions on the existing canonical route only', async()=>{
  const html=await(await req(PAYMENT_RECOVERY_CASE_PATH)).text();
  const section=html.match(/<section id="worked-payment-delivery-review">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.equal(html.match(/id="worked-payment-delivery-review"/g)?.length,1);
  for (const phrase of ['8 workshops','inconclusive','preserving all seven','scope_mismatch','tick 5','tick 10',
    'duplicate_effect','single-record control','hold for human review','no release, retry or payment is approved',
    'not a settled transaction','actual finality and authorization are not assessed',
    'node examples/payment-delivery-review/replay.mjs','f315cd8b7a746559d4a7c4362ceaabab538ecb43']) assert.ok(section.includes(phrase),phrase);
  assert.doesNotMatch(section,/<(?:form|input|button|script|iframe)\b/i);
  assert.equal((await req(PAYMENT_RECOVERY_CASE_PATH,'POST')).status,405);
  const selected=await(await req('/selected-work')).text();
  assert.match(selected,/href="\/research\/x402-payment-recovery-evidence#worked-payment-delivery-review"/);
  assert.doesNotMatch(JSON.stringify(paymentRecoveryEvidence()),/worked-payment-delivery-review|scope_mismatch/);
});
