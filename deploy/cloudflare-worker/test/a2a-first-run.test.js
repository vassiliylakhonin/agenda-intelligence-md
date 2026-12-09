import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {firstRun} from '../scripts/a2a-first-run.js';
import {memoryD1} from './helpers/d1.js';

const network = '192.0.2.38';
function setup(change, trial = '1') {
  const requests = [];
  const ledger = memoryD1();
  const hosts = {
    'agendamcp.dpdns.org':'agenda',
    'output-verification.agendamcp.dpdns.org':'agent_output_verification',
    'corridor-sanctions-assistant.agendamcp.dpdns.org':'corridor_sanctions_assistant',
  };
  return {requests, transport: async (url, init) => {
    const {hostname, pathname} = new URL(url);
    const headers = new Headers(init.headers);
    assert.equal(init.redirect,'error');
    assert.equal(headers.has('authorization'),false);
    assert.ok([...headers.keys()].every(k => !k.includes('payment')));
    headers.set('cf-connecting-ip',network);
    const msg = init.body ? JSON.parse(init.body).params.message : null;
    const operation = msg?.metadata?.['com.agenda/free-trial']?.operation ?? (msg ? 'requirements' : 'get');
    requests.push({hostname,pathname,operation});
    const response = await handleRequest(new Request(url,{...init,headers}),{
      AGENT_PROFILE:hosts[hostname],WORKER_FREE_TRIAL:trial,BILLING_MODE:'pay_per_call',
      VIZIER_DISABLED:'1',OPENSANCTIONS_DISABLED:'1',PAYMENT_LEDGER:ledger,
    });
    return change?.(operation,response) ?? response;
  }};
}

for (const [topic,draftQuote,sourceExcerpt] of [
  ['rail','Rail dispatches rose by 46% in May.','Rail dispatches rose by 19% in May.'],
  ['maritime','The vessel waited 27 hours.','The vessel waited 12 hours.'],
  ['minerals','The audited lot weighed 81 tonnes.','The audited lot weighed 18 tonnes.'],
]) {
  test(topic+' quote follows the public plan and returns the right mismatch with one attempt',async () => {
    const {transport,requests} = setup();
    const result = await firstRun({intent:'verify_quote',draftQuote,sourceExcerpt,allowFreeAttempt:true,transport,
      clientId:'agenda-owner-first-run-test',journeyId:crypto.randomUUID()});
    assert.equal(result.state,'evaluated');
    assert.equal(result.profile,'agent_output_verification');
    assert.deepEqual(requests.map(r=>r.operation),['get','get','requirements','status','evaluate']);
    assert.equal(requests.slice(1).every(r=>r.hostname==='output-verification.agendamcp.dpdns.org'),true);
    const data = result.evaluation.artifacts.flatMap(a=>a.parts).find(p=>p.data).data;
    const evaluation = data.evaluation ?? data;
    assert.equal(evaluation.verdict,'block_unsafe_claims');
    assert.ok(evaluation.checks.some(c=>c.id==='quote.matched_excerpt'&&c.result==='fail'));
    assert.deepEqual(result.quoteCheck,{status:'mismatch',draftQuote,sourceExcerpt});
    assert.equal(result.evaluation.metadata.trial.payment_required,false);
    const again = await firstRun({intent:'verify_quote',transport});
    assert.equal(again.availability.remaining_attempts,result.availability.remaining_attempts-1);
    assert.equal(requests.filter(r=>r.operation==='evaluate').length,1);
  });
}

test('an actual sanctions question keeps the orientation-only profile',async () => {
  const {transport,requests}=setup();
  const result=await firstRun({intent:'route_corridor_sanctions',transport,allowFreeAttempt:true});
  assert.equal(result.profile,'corridor_sanctions_assistant');
  assert.equal(result.state,'orientation_only');
  assert.deepEqual(requests.map(r=>r.operation),['get','get','requirements']);
});
test('unknown operation stops locally and a known one without opt-in does not consume quota',async () => {
  const {transport,requests}=setup();
  assert.deepEqual(await firstRun({intent:'rail',transport}),{state:'ask_for_intent'});
  assert.equal(requests.length,0);
  assert.equal((await firstRun({intent:'verify_quote',transport})).state,'ready_for_opt_in');
  assert.equal(requests.filter(r=>r.operation==='evaluate').length,0);
});
test('the evaluation is neither paid nor retried after a refusal',async () => {
  const {transport,requests}=setup((operation,response)=>operation==='evaluate'
    ? new Response('{}',{status:402,headers:{'payment-required':'refused'}}) : response);
  await assert.rejects(firstRun({intent:'verify_quote',draftQuote:'x',sourceExcerpt:'y',allowFreeAttempt:true,transport}),/HTTP 402/);
  assert.equal(requests.filter(r=>r.operation==='evaluate').length,1);
});
test('unavailable quota prevents the evaluation even when authorized',async () => {
  const {requests,transport}=setup((operation,response)=>operation==='status'
    ? Response.json({result:{task:{status:{state:'TASK_STATE_COMPLETED'},metadata:{trial_status:{
      availability:{status:'network_allowance_exhausted',remaining_attempts:0,attempt_consumed:false}
    }}}}}) : response);
  const r=await firstRun({intent:'verify_quote',draftQuote:'x',sourceExcerpt:'y',allowFreeAttempt:true,transport});
  assert.equal(r.state,'trial_unavailable');
  assert.deepEqual(requests.map(r=>r.operation),['get','get','requirements','status']);
});

test('missing trial extension stops after setup with no paid fallback',async () => {
  const {requests,transport}=setup(undefined,'0');
  const r=await firstRun({intent:'verify_quote',draftQuote:'x',sourceExcerpt:'y',allowFreeAttempt:true,transport});
  assert.equal(r.state,'trial_unavailable');
  assert.deepEqual(requests.map(r=>r.operation),['get','get','requirements']);
});

test('an exact quote is not labelled a mismatch',async () => {
  const {transport}=setup();
  const text='Rail dispatches rose by 19% in May.';
  const r=await firstRun({intent:'verify_quote',draftQuote:text,sourceExcerpt:text,allowFreeAttempt:true,transport});
  assert.equal(r.quoteCheck.status,'matched');
});
