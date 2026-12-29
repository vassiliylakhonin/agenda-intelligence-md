import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleRequest } from '../src/index.js';

const input = JSON.parse(readFileSync(new URL('../../../examples/output-verification/request.json', import.meta.url)));
const paths = ['/v1/agent-output/verification','/v1/agent-output/pre-action-check',
  '/v1/evidence-packet/check','/v1/evidence-packet/repair-prompt'];
const profiles = ['agenda','kazakhstan','agentic_interaction_trust','cis_secondary_sanctions',
  'gulf_maritime_exposure','market_entry_readiness','critical_minerals_due_diligence','dual_use_technology_export',
  'corridor_sanctions_assistant','agent_financial_guard','m2m_escrow_arbiter','agent_output_verification'];
const origins = ['https://local.invalid','https://agent-output-verification-a2a.example.workers.dev'];
const settings = profile => ({AGENT_PROFILE:profile,BILLING_MODE:'pay_per_call',VIZIER_DISABLED:'1',X402_STANDARD:'0'});
const request = (origin,path,body,headers={}) => new Request(origin+path,body === undefined ? {} : {
  method:'POST', headers:{'content-type':'application/json','cf-connecting-ip':'192.0.2.2',
    'x-client-id':'agenda-owner-local-accounting-test',...headers},body:JSON.stringify(body)
});
const rpc = (tool,args=input) => ({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:args}});
const usage = events => events.filter(e=>e.event==='agenda_intelligence_a2a_usage');

async function withEvents(fn) {
  const saved = console.log; const fetch = globalThis.fetch; const events=[];
  console.log=x=>{if(x && typeof x==='object') events.push(x);};
  globalThis.fetch=()=>{throw Error('Unexpected network in local test');};
  try { await fn(events); } finally { console.log=saved; globalThis.fetch=fetch; }
}
function quotaKv() {
  const map = new Map();
  return {get:async k=>map.get(k),put:async(k,v)=>map.set(k,v),map};
}

test('Output REST surfaces respect explicit paid aliases and reject unrelated free deployments',async()=>withEvents(async events=>{
  for(const profile of profiles.filter(p=>p!=='agent_output_verification')) {
    for(const origin of origins) {
      const env={...settings(profile),BILLING_MODE:'freemium'};
      for(const path of paths) {
        assert.equal((await handleRequest(request(origin,path,input),env)).status,404);
        assert.equal((await handleRequest(request(origin,path),env)).status,404);
      }
      const openapi=await (await handleRequest(request(origin,'/api/openapi.json'),env)).json();
      for(const path of paths) assert.ok(!Object.hasOwn(openapi.paths,path),path);
      // Existing paid aliases are intentionally maintained, not silently free.
      const paid=settings(profile);
      assert.equal((await handleRequest(request(origin,paths[0],input),paid)).status,402);
      assert.equal((await handleRequest(request(origin,paths[2],{packet:input}),paid)).status,402);
      assert.equal((await handleRequest(request(origin,paths[3],input),paid)).status,402);
    }
  }
  for(const origin of origins) {
    const env=settings('agent_output_verification');
    assert.equal((await handleRequest(request(origin,paths[0],input),env)).status,402);
    assert.equal((await handleRequest(request(origin,paths[2],{packet:input}),env)).status,402);
    assert.equal((await handleRequest(request(origin,paths[3],input),env)).status,402);
  }
  assert.equal(usage(events).length,0);
}));

test('canonical MCP catalog retains free core computation, logs once and refuses exhausted/unavailable quota',async()=>withEvents(async events=>{
  const kv=quotaKv();
  const env={...settings('agent_output_verification'),RATE_LIMIT_PER_HOUR:'1',AGENDA_USAGE:kv};
  const path='/mcp/openai-output-verification';
  const response=await handleRequest(request(origins[0],path,rpc('agent_output_verification')),env);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.result.structuredContent.human_review_required,true);
  assert.equal(body.result.structuredContent.evaluation_receipt,undefined);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(usage(events).length,1);
  assert.equal(usage(events)[0].admission_mode,'free_catalog');
  assert.equal(usage(events)[0].payment.header_present,false);
  const limited=await (await handleRequest(request(origins[0],path,rpc('agent_output_verification')),env)).json();
  assert.equal(limited.result.structuredContent.code,'hourly_limit_reached');
  const unavailable=await (await handleRequest(request(origins[0],path,rpc('agent_output_verification')),
    {...env,AGENDA_USAGE:{get:async()=>{throw Error('storage unavailable');},put:async()=>{}}})).json();
  assert.equal(unavailable.result.structuredContent.code,'quota_unavailable');
  assert.equal(usage(events).length,1);
  assert.ok(!JSON.stringify(usage(events)).includes(input.claims[0].claim));
}));

test('local configured free owner REST and helpers share quota and record computations once',async()=>withEvents(async events=>{
  const kv=quotaKv();
  const env={...settings('agent_output_verification'),BILLING_MODE:'freemium',RATE_LIMIT_PER_HOUR:'2',AGENDA_USAGE:kv};
  const first=await handleRequest(request(origins[0],paths[0],input),env);
  assert.equal(first.status,200);
  assert.equal(first.headers.get('cache-control'),'no-store');
  const second=await handleRequest(request(origins[0],paths[2],{packet:input}),env);
  assert.equal(second.status,200);
  assert.equal(second.headers.get('cache-control'),'no-store');
  const third=await handleRequest(request(origins[0],paths[3],input),env);
  assert.equal(third.status,402);
  assert.deepEqual(usage(events).map(e=>e.admission_mode),['free_hosted','free_hosted']);
  assert.deepEqual(usage(events).map(e=>e.tool_name),['agent_output_verification','evidence_packet_check']);
  const fail=await handleRequest(request(origins[0],paths[2],input),
    {...env,AGENDA_USAGE:{get:async()=>{throw Error('storage unavailable');},put:async()=>{}}});
  assert.equal(fail.status,503);
  assert.equal(usage(events).length,2);
}));

test('normal Output MCP and A2A remain payment-admitted, foreign profile cannot select Output MCP',async()=>withEvents(async events=>{
  for(const path of ['/mcp','/mcp/agent','/mcp/output-verification']) {
    const paid=await handleRequest(request(origins[0],path,rpc('agent_output_verification')),settings('agent_output_verification'));
    const body=await paid.json();
    assert.ok([200,402].includes(paid.status));
    assert.ok(!body.result?.structuredContent?.verdict);
    assert.ok(events.some(e=>e.event==='agenda_intelligence_payment'&&e.stage==='payment_required'&&e.request_path===path));
  }
  const a2a={jsonrpc:'2.0',id:1,method:'message/send',params:{capability:'agent_output_verification',request:input}};
  assert.equal((await handleRequest(request(origins[0],'/message/send',a2a),settings('agent_output_verification'))).status,402);
  const foreign=await handleRequest(request(origins[0],'/mcp/agent',rpc('agent_output_verification')),
    {...settings('agent_financial_guard'),BILLING_MODE:'freemium'});
  const body=await foreign.json();
  assert.ok(body.error || body.result?.isError);
  assert.equal(usage(events).length,0);
}));

test('configured worker profile is authoritative for protocol dispatch on mismatched origins',async()=>withEvents(async events=>{
  const foreign={...settings('agent_financial_guard'),BILLING_MODE:'freemium'};
  const outputLike=origins[1];
  for(const path of ['/mcp','/mcp/agent','/mcp/output-verification','/mcp/openai-output-verification']) {
    const response=await handleRequest(request(outputLike,path,rpc('agent_output_verification')),foreign);
    const value=await response.json().catch(()=>({}));
    assert.ok(!value.result?.structuredContent?.verdict);
    assert.ok([200,400,404].includes(response.status));
  }
  for(const path of ['/message/send','/']) {
    for(const method of ['message/send','tasks/send']) {
      const body={jsonrpc:'2.0',id:'alternate',method,params:{capability:'agent_output_verification',request:input}};
      const response=await handleRequest(request(outputLike,path,body),foreign);
      const value=await response.json();
      const result=value.result?.task || value.result || {};
      assert.notEqual(result.metadata?.product_profile,'agent_output_verification');
      assert.ok(!['block_unsafe_claims','verify_before_relay'].includes(result.metadata?.response?.verdict));
    }
  }
  const root={...settings('agenda'),BILLING_MODE:'pay_per_call'};
  const discovery=await (await handleRequest(request(outputLike,'/mcp/agent',{jsonrpc:'2.0',id:1,method:'tools/list'}),root)).json();
  assert.ok(discovery.result.tools.some(tool=>tool.name==='fleet_directory'));
  assert.ok(!discovery.result.tools.some(tool=>tool.name==='agent_output_verification'));
  const canonical=await (await handleRequest(request('https://agent-financial-guard-a2a.example.workers.dev','/mcp/agent',
    {jsonrpc:'2.0',id:2,method:'tools/list'}),settings('agent_output_verification'))).json();
  assert.ok(canonical.result.tools.some(tool=>tool.name==='agent_output_verification'));
  assert.ok(!canonical.result.tools.some(tool=>tool.name==='agent_financial_guard'));
  assert.ok(!usage(events).some(event=>event.agent_profile==='agent_output_verification'));
}));

test('unsigned diagnostic is not recorded as a completed evaluation',async()=>withEvents(async events=>{
  const packet=JSON.parse(readFileSync(new URL('../../../examples/pre-action-check/low-risk-continue.request.json',import.meta.url)));
  const env={...settings('agent_output_verification'),BILLING_MODE:'freemium'};
  const response=await handleRequest(request(origins[0],paths[1],packet),env);
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.receipt_status,'unavailable');
  assert.equal(usage(events).length,1);
  assert.equal(usage(events)[0].outcome.status,'diagnostic');
  assert.equal(usage(events)[0].admission_mode,'free_hosted');
}));


test('explicit invalid profile values do not activate hostname inference',async()=>withEvents(async events=>{
  const origin=origins[1];
  for(const profile of ['', ' ', '\t', ' agent_output_verification ', 'unknown', null, undefined]) {
    const env={...settings('agent_financial_guard'),AGENT_PROFILE:profile,BILLING_MODE:'freemium'};
    const listed=await (await handleRequest(request(origin,'/mcp/agent',{jsonrpc:'2.0',id:1,method:'tools/list'}),env)).json();
    assert.ok(listed.result.tools.some(tool=>tool.name==='fleet_directory'));
    assert.ok(!listed.result.tools.some(tool=>tool.name==='agent_output_verification'));
    const called=await (await handleRequest(request(origin,'/mcp/agent',rpc('agent_output_verification')),env)).json();
    assert.ok(!called.result?.structuredContent?.verdict);
    const body={jsonrpc:'2.0',id:'invalid-profile',method:'message/send',params:{capability:'agent_output_verification',request:input}};
    const sent=await (await handleRequest(request(origin,'/message/send',body),env)).json();
    assert.notEqual((sent.result?.task || sent.result)?.metadata?.product_profile,'agent_output_verification');
    assert.equal((await handleRequest(request(origin,paths[0],input),{AGENT_PROFILE:profile})).status,404);
  }
  // With no deployment setting at all, historical local hostname discovery remains.
  const legacy=await (await handleRequest(request(origin,'/mcp/agent',{jsonrpc:'2.0',id:3,method:'tools/list'}),{})).json();
  assert.ok(legacy.result.tools.some(tool=>tool.name==='agent_output_verification'));
  assert.ok(!usage(events).some(event=>event.agent_profile==='agent_output_verification'));
}));
