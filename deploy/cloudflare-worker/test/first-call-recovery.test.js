import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { TRIAL_PROFILES, trialPath } from '../src/trial-profiles.js';
import { memoryD1 } from './helpers/d1.js';

const origin = 'https://example.test';
const environment = profile => ({AGENT_PROFILE:profile, WORKER_FREE_TRIAL:'1', BILLING_MODE:'pay_per_call', VIZIER_DISABLED:'1', PAYMENT_LEDGER:memoryD1()});
const send = (env,path,body,type='application/json') => handleRequest(new Request(origin+path,{
  method:'POST',headers:{'content-type':type,'cf-connecting-ip':'192.0.2.221','x-client-id':'agenda-owner-first-call-recovery'},
  body:typeof body==='string'?body:JSON.stringify(body)
}),env);
const rpc = (env,name,args,path='/mcp/agent') => send(env,path,{jsonrpc:'2.0',id:'test',method:'tools/call',params:{name,arguments:args}});
const count = async env => (await env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS n FROM output_verification_trials').first()).n;
const quiet=async action=>{const old=console.log;console.log=()=>{};try{return await action();}finally{console.log=old;}};

for(const profile of Object.keys(TRIAL_PROFILES)) {
  test(profile+': refused trial supplies a no-charge discovery/preflight path',()=>quiet(async()=>{
    const env=environment(profile);
    for(const [input,type] of [['{','application/json'],['data=PRIVATE_CANARY','application/x-www-form-urlencoded'],[{},'application/json']]){
      const failed=await send(env,trialPath(profile),input,type);
      assert.equal(failed.status,400);
      const body=await failed.json();
      assert.equal(body.code,'invalid_trial_request');
      assert.equal(body.evaluation_performed,false);
      assert.equal(body.attempt_consumed,false);
      assert.equal(body.payment_required,false);
      assert.equal(body.automatic_retry,false);
      const recovery=body.input_recovery;
      assert.equal(recovery.target_tool,'free_trial');
      assert.equal(recovery.schema_inspection.method,'GET');
      assert.equal(recovery.schema_inspection.path,trialPath(profile));
      assert.equal(recovery.preflight.endpoint,'/v1/validate-input');
      assert.equal(recovery.preflight.target_tool,'free_trial');
      const discovery=await handleRequest(new Request(origin+recovery.schema_inspection.path),env);
      assert.equal(discovery.status,200);
      const example=(await discovery.json()).example_request;
      const preflight=await send(env,recovery.preflight.endpoint,{tool:recovery.preflight.target_tool,input:example});
      assert.equal(preflight.status,200);
      assert.equal((await preflight.json()).valid,true);
      assert.ok(!JSON.stringify(body).includes('PRIVATE_CANARY'));
      assert.equal(await count(env),0);
    }
  }));
}

test('Output Verification free-first rejects SDK envelope in arguments with same-tool hints, no attempt',()=>quiet(async()=>{
  const env=environment('agent_output_verification');
  const response=await rpc(env,'agent_output_verification',{jsonrpc:'2.0',method:'tools/call',params:{name:'agent_output_verification',arguments:{private:'PRIVATE_CANARY'}}});
  const body=await response.json();
  assert.equal(body.result.isError,true);
  const error=body.result.structuredContent;
  assert.equal(error.code,'invalid_input');
  assert.equal(error.attempt_consumed,false);
  assert.equal(error.tool_hint.tool,'agent_output_verification');
  assert.ok(error.remediation.issues.length);
  assert.ok(!JSON.stringify(error).includes('PRIVATE_CANARY'));
  assert.equal(await count(env),0);
}));

test('MCP validation refusal is actionable even when a client displays only error.message',()=>quiet(async()=>{
  const env={...environment('agenda'),WORKER_FREE_TRIAL:'0'};
  const response=await rpc(env,'strategic_risk_triage',{text:'  '});
  assert.equal(response.status,400);
  const {error}=await response.json();
  assert.equal(error.code,-32602);
  assert.match(error.message,/params\.arguments/);
  assert.match(error.message,/validate_input/);
  assert.match(error.data.self_correction.expected_location,/params\.arguments/);
  assert.equal(await count(env),0);
}));

test('citation review refusal points to review_answer, not a different paid or trial schema',()=>quiet(async()=>{
  const env=environment('agent_output_verification');
  const response=await rpc(env,'review_answer',{answer:'unpaired source'},'/mcp/output-verification');
  const result=(await response.json()).result;
  assert.equal(result.isError,true);
  const error=JSON.parse(result.content[0].text);
  assert.equal(error.input_recovery.target_tool,'review_answer');
  assert.equal(error.input_recovery.schema_inspection.path,'/mcp/output-verification');
  assert.equal(error.input_recovery.schema_inspection.body.method,'tools/list');
  assert.equal(error.input_recovery.preflight.target_tool,'review_answer');
  const listed=await send(env,error.input_recovery.schema_inspection.path,error.input_recovery.schema_inspection.body);
  const example=(await listed.json()).result.tools.find(t=>t.name==='review_answer')._meta['com.agenda/readiness'].example_arguments;
  const validated=await send(env,error.input_recovery.preflight.endpoint,{tool:'review_answer',input:example});
  assert.equal((await validated.json()).valid,true);
  assert.equal(await count(env),0);
}));

test('oversize and authorization remain fail-closed; recovery is not a retry or payment',()=>quiet(async()=>{
  const env=environment('agent_output_verification');
  const oversize=await send(env,trialPath('agent_output_verification'),'x'.repeat(1048577));
  assert.equal(oversize.status,413);
  const refusal=await oversize.json();
  assert.match(refusal.input_recovery.instruction,/1048576/);
  assert.equal(refusal.automatic_payment,false);
  const secured={...env,PRODUCTION_AUTH_KEY:'not-a-real-key'};
  const req=new Request(origin+trialPath('agent_output_verification'),{method:'POST',headers:{'content-type':'application/json','x-payment-signature':'synthetic'},body:'{}'});
  const withPayment=await handleRequest(req,secured);
  assert.ok([400,401].includes(withPayment.status));
  assert.equal(await count(env),0);
}));
