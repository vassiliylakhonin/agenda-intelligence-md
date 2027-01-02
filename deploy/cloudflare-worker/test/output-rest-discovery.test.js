import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { cardExtensionParams } from '../src/card-extension.js';
import { OUTPUT_REST_EXAMPLE_PATH, OUTPUT_MCP_EXAMPLE_PATH } from '../src/output-trial.js';
import { memoryD1 } from './helpers/d1.js';

const origin = 'https://output-verification.agendamcp.dpdns.org';
const path = '/v1/agent-output/verification';
const environment = () => ({
  AGENT_PROFILE:'agent_output_verification', BILLING_MODE:'pay_per_call',
  OUTPUT_VERIFICATION_TRIAL:'1', X402_STANDARD:'1', VIZIER_DISABLED:'1',
  PAYMENT_LEDGER:memoryD1(),
});
const req = (route, body, method = body === undefined ? 'GET' : 'POST') =>
  new Request(new URL(route,origin), {method, headers:{
    'content-type':'application/json','cf-connecting-ip':'192.0.2.55',
    'x-client-id':'agenda-owner-output-rest-discovery-test',
  }, ...(body===undefined?{}:{body:JSON.stringify(body)})});
const get = async (env,route) => {
  const result = await handleRequest(req(route),env);
  assert.equal(result.status,200,route);
  return result.json();
};

async function assertNoAdmissions(env) {
  for (const table of ['output_verification_trials','payment_claims','paid_executions','pro_tokens']) {
    assert.equal((await env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS count FROM '+table).first()).count,0,table);
  }
}

test('published Output continuation raw REST example reaches shape preflight and exact unpaid challenge, not execution', async () => {
  const env = environment(), priorFetch=globalThis.fetch, priorLog=console.log;
  globalThis.fetch=()=>{throw new Error('Discovery and unpaid admission must not call upstream');};
  console.log=()=>{};
  try {
    const trial=await get(env,'/v1/agent-output/trial');
    const next=trial.paid_continuation;
    assert.equal(next.example_url, OUTPUT_REST_EXAMPLE_PATH);
    assert.equal(next.example_format,'raw_json_body');
    assert.equal(next.example_is_synthetic,true);
    assert.equal(next.mcp_example_url,OUTPUT_MCP_EXAMPLE_PATH);
    assert.equal(next.endpoint,path);
    assert.equal(next.price_usdc,0.01);
    assert.equal(next.explicit_payment_required,true);
    assert.equal(next.automatic_payment,false);
    assert.equal(next.automatic_retry,false);
    const raw=await get(env,next.example_url);
    const wrapper=await get(env,next.mcp_example_url);
    assert.deepEqual(raw,wrapper.arguments);
    assert.equal(wrapper.tool,'agent_output_verification');
    assert.equal(wrapper.example_is_synthetic,true);
    assert.ok(Array.isArray(raw.claims)&&Array.isArray(raw.evidence));
    assert.equal(raw.arguments,undefined);
    const preflight=async input => (await (await handleRequest(req(next.input_preflight.endpoint,{
      tool:next.input_preflight.target_tool,input,
    }),env)).json());
    const valid=await preflight(raw);
    assert.equal(valid.valid,true);
    assert.equal(valid.evaluation_performed,false);
    assert.equal(valid.attempt_consumed,false);
    assert.equal((await preflight(wrapper)).valid,false);
    const mismatch=await handleRequest(req(path,wrapper),env);
    assert.equal(mismatch.status,400);
    const challenge=await handleRequest(req(path,raw),env);
    assert.equal(challenge.status,402);
    const payment=JSON.parse(Buffer.from(challenge.headers.get('payment-required'),'base64'));
    assert.equal(payment.resource.url,origin+path);
    assert.equal(payment.accepts[0].amount,'10000');
    assert.equal(payment.accepts[0].network,'eip155:8453');
    await assertNoAdmissions(env);
  } finally { globalThis.fetch=priorFetch; console.log=priorLog; }
});

test('machine contract, x402 and A2A card preserve MCP example but describe REST exactly',async()=>{
  const env=environment();
  const contract=await get(env,'/.well-known/agent-contract.json');
  const manifest=await get(env,'/.well-known/x402');
  const card=await get(env,'/.well-known/agent-card.json');
  const x=cardExtensionParams(card).x_agenda_intelligence;
  const offer=contract.offers.find(item=>item.tool==='agent_output_verification');
  assert.equal(offer.example_url,origin+OUTPUT_MCP_EXAMPLE_PATH);
  assert.equal(offer.example_format,'mcp_tool_arguments_envelope');
  assert.deepEqual(offer.rest_request,{
    endpoint:origin+path,method:'POST',body_format:'raw_json_body',
    example_url:origin+OUTPUT_REST_EXAMPLE_PATH,example_is_synthetic:true,
    input_schema_url:offer.input_schema_url,automatic_payment:false,
  });
  assert.deepEqual(manifest.offers.find(item=>item.tool===offer.tool),offer);
  assert.deepEqual(x.onboarding.primary_evaluation.rest_request,offer.rest_request);
  assert.deepEqual(x.x402.offers.find(item=>item.tool===offer.tool),offer);
  assert.equal((await get(env,offer.example_url)).example_available,true);
  const wire=await get(env,'/.well-known/examples/a2a-trial.json');
  assert.equal(wire.method,'SendMessage');
  assert.equal(wire.params.message.metadata['com.agenda/free-trial'].operation,'evaluate');
  const a2a=wire.params.message.parts[0].data;
  const preflight=await (await handleRequest(req('/v1/validate-input',{tool:'free_trial',input:a2a}),env)).json();
  assert.equal(preflight.valid,true);
  assert.equal(preflight.attempt_consumed,false);
  const landing=await handleRequest(new Request(origin+'/',{headers:{accept:'text/html'}}),env);
  const html=await landing.text();
  assert.match(html,/MCP example \(use arguments\)/);
  assert.ok(html.includes('href="'+origin+OUTPUT_REST_EXAMPLE_PATH+'"'));
  assert.match(html,/REST example \(raw JSON body\)/);
  assert.match(html,/A2A free-trial JSON-RPC example/);
  await assertNoAdmissions(env);
});

test('raw REST example remains profile-scoped read-only synthetic discovery',async()=>{
  const env=environment();
  const raw=await handleRequest(req(OUTPUT_REST_EXAMPLE_PATH),env);
  assert.equal(raw.status,200);
  assert.equal(raw.headers.get('x-agenda-example'),'synthetic-raw-json-body');
  const head=await handleRequest(req(OUTPUT_REST_EXAMPLE_PATH,undefined,'HEAD'),env);
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
  assert.equal((await handleRequest(req(OUTPUT_REST_EXAMPLE_PATH,{}),env)).status,405);
  const other={...env,AGENT_PROFILE:'agenda'};
  assert.equal((await handleRequest(req(OUTPUT_REST_EXAMPLE_PATH),other)).status,404);
  const otherContract=await get(other,'/.well-known/agent-contract.json');
  assert.ok(otherContract.offers.every(offer=>offer.rest_request===undefined));
  // A change of trial or billing configuration does not turn the example into a payment instruction.
  const free={...env,BILLING_MODE:'freemium',OUTPUT_VERIFICATION_TRIAL:'0'};
  assert.deepEqual(await get(free,OUTPUT_REST_EXAMPLE_PATH),await raw.json());
  await assertNoAdmissions(env);
});
