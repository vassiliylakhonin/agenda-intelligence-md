import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {PUBLIC_SCHEMAS} from '../src/public-schemas.js';
import {memoryD1} from './helpers/d1.js';

const origin='https://example.test';
const env={AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'pay_per_call',OUTPUT_VERIFICATION_TRIAL:'1',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
const sourcePath='schemas/v1/evidence-audit.schema.json';
const source=PUBLIC_SCHEMAS[sourcePath];
const request=(path,body)=>new Request(origin+path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json','x-client-id':'agenda-owner-schema-guidance-test'},body:JSON.stringify(body)});
const list=async(path,environment=env)=>(await(await handleRequest(request(path,{jsonrpc:'2.0',id:1,method:'tools/list'}),environment)).json()).result.tools;
const get=async path=>(await(await handleRequest(request(path),env)).json());
function check(schema,target,publicTool=false) {
  assert.match(schema.description,/validate_input/);
  assert.match(schema.description,/\/v1\/validate-input/);
  assert.ok(schema.description.includes(target));
  assert.doesNotMatch(schema.description,/audit_claims|audit-claims/);
  const {description,$id,examples,...rest}=schema;
  const {description:sourceDescription,$id:sourceId,examples:sourceExamples,...expected}=source;
  assert.deepEqual(rest,expected,'all schema validation constraints remain unchanged');
  if (!publicTool) assert.equal($id,sourceId);
}
test('all hosted Output MCP variants direct to an available preflight and preserve schema constraints',async()=>{
  for(const path of ['/mcp/agent','/mcp/output-verification','/mcp/openai-output-verification']) {
    const tools=await list(path);
    const canonical=tools.find(t=>t.name==='agent_output_verification');
    check(canonical.inputSchema,'agent_output_verification');
    if(canonical._meta) assert.deepEqual(canonical.inputSchema.examples[0],canonical._meta['com.agenda/readiness'].example_arguments);
    const free=tools.find(t=>t.name==='free_trial');
    if(free)check(free.inputSchema,'free_trial');
    if(!tools.some(t=>t.name==='validate_input')) assert.match(canonical.inputSchema.description,/if .*lists validate_input/i);
  }
  assert.match(source.description,/audit_claims/, 'the packaged stdio schema is not mutated');
});
test('hosted public schema and trial GET agree with the chosen tool; configured trial count is accurate',async()=>{
  check(await get('/.well-known/schemas/tools/agent_output_verification/input.schema.json'),'agent_output_verification',true);
  check(await get('/.well-known/schemas/tools/free_trial/input.schema.json'),'free_trial',true);
  check(await get('/.well-known/'+sourcePath),'agent_output_verification');
  const trial=await get('/v1/agent-output/trial');
  check(trial.input_schema,'free_trial');
  const tools=await list('/mcp/agent');
  const desc=tools.find(t=>t.name==='agent_output_verification').description;
  assert.match(desc,new RegExp(trial.attempts_per_network+'-attempt'));
  assert.doesNotMatch(desc,/5-attempt/);
  const disabled=(await list('/mcp/agent',{...env,OUTPUT_VERIFICATION_TRIAL:'0'})).find(t=>t.name==='agent_output_verification');
  assert.doesNotMatch(disabled.description,/\d+-attempt campaign/);
});
test('published synthetic examples validate on the named free preflight without trial reservation',async()=>{
  for(const tool of (await list('/mcp/agent')).filter(t=>['agent_output_verification','free_trial'].includes(t.name))) {
    const response=await handleRequest(request('/v1/validate-input',{tool:tool.name,input:tool._meta['com.agenda/readiness'].example_arguments}),env);
    const payload=await response.json();
    assert.equal(payload.valid,true);
    assert.equal(payload.evaluation_performed,false);
    assert.equal(payload.payment_required,false);
    assert.equal(payload.attempt_consumed,false);
  }
  assert.equal((await env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS n FROM output_verification_trials').first()).n,0);
});
