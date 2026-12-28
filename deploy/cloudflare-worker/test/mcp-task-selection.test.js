import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {handleResearch} from '../src/research-http.js';

const origin='https://discovery.example.workers.dev';
const req=(path,method,params={})=>new Request(origin+path,{method:'POST',headers:{
  'content-type':'application/json',accept:'application/json, text/event-stream',
  'user-agent':'mcp-task-selection-test'
},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});

async function list(profile,env={},path='/mcp/agent') {
  const response=await handleRequest(req(path,'tools/list'),{AGENT_PROFILE:profile,...env},{waitUntil(){}});
  assert.equal(response.status,200);
  const result=await response.json();
  return Object.fromEntries(result.result.tools.map(tool=>[tool.name,tool]));
}

test('routing chooses the specialist, while the directory discovers exact interfaces, not evaluation',async()=>{
  const t=await list('agenda',{BILLING_MODE:'pay_per_call'});
  assert.match(t.strategic_risk_triage.description,/keyword-selected gate suggestion/);
  assert.match(t.strategic_risk_triage.description,/Does not assess the evidence/);
  assert.match(t.strategic_risk_triage.description,/Base call: free/);
  assert.match(t.fleet_directory.description,/current fleet directory/);
  assert.doesNotMatch(t.fleet_directory.description,/all 11/);
  assert.match(t.fleet_directory.description,/No arguments or evaluation/);
  assert.match(t.corridor_bankability_screen.description,/bankability_status/);
  assert.match(t.corridor_bankability_screen.description,/Paid admission:/);
  const result=await handleRequest(req('/mcp/agent','tools/call',{name:'fleet_directory',arguments:{}}),{AGENT_PROFILE:'agenda',BILLING_MODE:'pay_per_call'},{waitUntil(){}});
  const body=await result.json();
  assert.ok(body.result.structuredContent.total_gates>11);
  assert.equal(body.result.isError,false);
});

test('structured claim, raw citation, unsigned action, signed receipt and validation are distinct',async()=>{
  const env={BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1'};
  const t=await list('agent_output_verification',env);
  assert.match(t.agent_output_verification.description,/structured claim\/evidence packet/);
  assert.match(t.agent_output_verification.description,/review_answer if listed/);
  assert.match(t.agent_output_verification.description,/never permission to relay/);
  assert.match(t.review_answer.description,/raw AI answer text and source excerpts/);
  assert.match(t.review_answer.description,/evaluation.route \(revise or human_review\)/);
  assert.match(t.pre_action_check.description,/unsigned readiness check/);
  assert.match(t.pre_action_check.description,/does not authenticate, authorize, enforce or perform/i);
  assert.match(t.decision_check.description,/Require decision_verify .*gate_passed before using this result in an enforcement path/);
  assert.match(t.decision_verify.description,/independently computed expected_request_hash and expected_action_hash/);
  assert.match(t.free_trial.description,/single fixed tool agent_output_verification/);
  assert.match(t.free_trial.description,/not a raw answer citation check/);
  assert.match(t.free_trial.description,/exhaustion never triggers payment/);
  assert.match(t.validate_input.description,/missing_fields/);
  assert.match(t.validate_input.description,/No evaluation, payment, receipt or trial consumption/);
  for(const name of ['pre_action_check','decision_check','decision_verify']) {
    assert.match(t[name].description,/not included in a free evaluation campaign/);
    assert.doesNotMatch(t[name].description,/explicitly call free_trial for this tool/);
  }
  const plugin=await list('agent_output_verification',env,'/mcp/output-verification');
  assert.ok(!plugin.pre_action_check&&!plugin.decision_check&&!plugin.decision_verify);
  assert.match(plugin.agent_output_verification.description,/on a catalog that lists them/);
  const noTrial=await list('agent_output_verification',{BILLING_MODE:'pay_per_call'});
  assert.ok(!noTrial.free_trial&&!noTrial.review_answer);
  assert.match(noTrial.agent_output_verification.description,/Free trial is not enabled/);
});

test('only the named specialist is advertised as an eligible free trial',async()=>{
  const env={BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1'};
  const t=await list('cis_secondary_sanctions',env);
  assert.match(t.cis_secondary_sanctions_exposure.description,/one CIS-domiciled counterparty/);
  assert.match(t.cis_secondary_sanctions_exposure.description,/explicitly call free_trial for this tool/);
  assert.match(t.cis_secondary_sanctions_batch.description,/up to 10 individual counterparty files/);
  assert.match(t.cis_secondary_sanctions_batch.description,/not included in a free evaluation campaign/);
  assert.match(t.free_trial.description,/single fixed tool cis_secondary_sanctions_exposure/);
  const corridor=await list('corridor_sanctions_assistant',env);
  assert.match(corridor.corridor_sanctions_assistant.description,/free orientation/);
  assert.match(corridor.screen_dual_use_hs_code.description,/dated Common High Priority Items List/);
  assert.match(corridor.screen_dual_use_hs_code.description,/not included in a free evaluation campaign/);
  const lookup=await list('kazakhstan',{CORRIDOR_SANCTIONS_LOOKUP:'test-only'});
  assert.match(lookup.middle_corridor_counterparty_lookup.description,/name-only screening/);
  assert.match(lookup.middle_corridor_counterparty_lookup.description,/Zero candidates or an unavailable source is not clearance/);
  assert.match(lookup.middle_corridor_deal_risk.description,/Deal-file review/);
});

test('research initiation is distinct from read-only polling and exposes the same schema',async()=>{
  const response=await handleResearch(req('/v1/research/mcp','tools/list'),{RESEARCH_ENABLED:'1'});
  const tools=(await response.json()).result.tools;
  assert.match(tools[0].description,/Poll get_research instead of starting new jobs/);
  assert.deepEqual(tools[0].inputSchema.required,['question','request_id']);
  assert.match(tools[1].description,/Polling never invokes a model or starts another evaluation/);
  assert.deepEqual(tools[1].inputSchema.required,['research_id']);
});
