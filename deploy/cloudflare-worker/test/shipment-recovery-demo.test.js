import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {SHIPMENT_RECOVERY_DEMO as name} from '../src/shipment-recovery-demo.js';
import {reviewShipment} from '../../../examples/shipment-recovery/engine.mjs';
import fixture from '../../../examples/shipment-recovery/fixture.json' with {type:'json'};

const origin='https://agenda.example.test';
const env={AGENT_PROFILE:'agenda',BILLING_MODE:'pay_per_call',X402_STANDARD:'1'};
async function rpc(method, params, e=env, headers={}, path='/mcp/agent') {
  const response=await handleRequest(new Request(origin+path,{method:'POST',
    headers:{'content-type':'application/json',...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}), e);
  return {status:response.status,headers:response.headers,body:await response.json()};
}
test('public MCP advertises only an input-free fictional demo, with free admission',async()=>{
  const list=await rpc('tools/list',{});
  const tool=list.body.result.tools.find(t=>t.name===name);
  assert.ok(tool);
  assert.deepEqual(tool._meta['com.agenda/readiness'].example_arguments,{});
  assert.equal(tool._meta['com.agenda/readiness'].access.base_call_price,'free');
  assert.equal(tool.annotations.readOnlyHint,true);
  const pricing=await (await handleRequest(new Request(origin+'/.well-known/x402'),env)).json();
  const offer=pricing.offers.find(o=>o.tool===name);
  assert.equal(offer.payment_required,false);
  assert.equal(offer.price_usdc,0);
  const response=await rpc('tools/call',{name,arguments:{}});
  assert.equal(response.status,200);
  assert.equal(response.body.result.isError,false);
  const actual=response.body.result.structuredContent;
  assert.deepEqual(actual.review,reviewShipment(fixture));
  assert.deepEqual(actual.review.shortlist,['B','E']);
  assert.equal(actual.synthetic,true);
  assert.equal(actual.authorization_granted,false);
  assert.equal(actual.payment_required,false);
  const validation=await rpc('tools/call',{name:'validate_input',arguments:{tool:name,input:{}}});
  assert.equal(validation.body.result.structuredContent.valid,true);
});
test('reject arbitrary shipment data and payment, and do not expose tool on other profiles',async()=>{
  for (const args of [{shipment:{pin:'never-use-real-data'}}, [], null, 'not an object']) {
    const r=await rpc('tools/call',{name,arguments:args});
    assert.equal(r.body.error?.code,-32602);
    assert.ok(!JSON.stringify(r.body).includes('never-use-real-data'));
  }
  const payment=await rpc('tools/call',{name,arguments:{}},env,{'x-payment-signature':'fictional'});
  assert.equal(payment.status,400);
  const other={...env,AGENT_PROFILE:'gulf_maritime_exposure'};
  const listing=await rpc('tools/list',{},other);
  assert.ok(!listing.body.result.tools.some(t=>t.name===name));
  const call=await rpc('tools/call',{name,arguments:{}},other);
  assert.equal(call.body.error?.code,-32602);
});
test('stateless modern MCP demo respects headers and configured quota, never asks for payment',async()=>{
  const values=new Map();
  const e={...env,RATE_LIMIT_PER_HOUR:'1',AGENDA_USAGE:{get:async key=>values.get(key)??null,put:async (key,val)=>values.set(key,val)}};
  const modern='2026-07-28';
  const args={name,arguments:{},_meta:{'io.modelcontextprotocol/protocolVersion':modern}};
  const headers={'mcp-protocol-version':modern,'mcp-method':'tools/call','mcp-name':name};
  const first=await rpc('tools/call',args,e,headers);
  assert.equal(first.status,200);
  assert.equal(first.body.result.structuredContent.synthetic,true);
  const second=await rpc('tools/call',args,e,headers);
  assert.equal(second.status,429);
  assert.equal(second.body.error.data.code,'shipment_recovery_demo_quota_exceeded');
  assert.equal(second.headers.has('payment-required'),false);
});
