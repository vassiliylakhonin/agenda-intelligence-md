import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {handleRequest} from '../src/index.js';
const origin='https://example.test';
const profiles=[...fs.readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8').matchAll(/^AGENT_PROFILE = "(.*)"/gm)].map(m=>m[1]);
const env=profile=>({AGENT_PROFILE:profile,BILLING_MODE:'pay_per_call',VIZIER_DISABLED:'1'});
async function post(profile,body,headers={}) {
  const log=console.log; console.log=()=>{};
  try {
    const response=await handleRequest(new Request(origin+'/message/send',{method:'POST',headers:{'content-type':'application/json','a2a-version':'1.0',...headers},body:JSON.stringify(body)}),env(profile));
    const json=await response.json(); return {status:response.status,json,data:json.error?.data||json};
  } finally {console.log=log;}
}
const call=(capability,parts)=>({jsonrpc:'2.0',id:'test',method:'SendMessage',params:{capability,message:{messageId:'test',role:'ROLE_USER',parts}}});
for (const profile of profiles) {
  test(`${profile}: public card extension and refused-request examples pass input admission`,async()=>{
    const card=await (await handleRequest(new Request(origin+'/.well-known/agent-card.json'),env(profile))).json();
    const extension=card.capabilities.extensions.find(e=>e.params?.x_tool_contracts);
    assert.ok(extension,'discovery stays in the spec extension, not an extra root field');
    assert.equal(card.x_agenda_intelligence,undefined);
    const tools=extension.params.x_tool_contracts.a2a_examples.map(e=>({name:e.tool,a2a_example:e.request}));
    assert.ok(tools.length);
    for (const tool of tools) {
      const invalid=await post(profile,call(tool.name,[]));
      if (invalid.data.code!=='invalid_paid_request') continue;
      assert.equal(invalid.data.validation.category,'invalid_message');
      assert.equal(invalid.data.free_recheck.payment_required,false);
      assert.match(invalid.data.request_hint.documentation,/agent-contract.json$/);
      assert.equal(invalid.data.request_hint.example_is_synthetic,true);
      assert.deepEqual(invalid.json.self_correction,invalid.data.self_correction,'keep legacy aliases');
      const example=invalid.data.self_correction.minimal_valid_example;
      assert.ok(example);
      for (const body of [example,tool.a2a_example]) {
        const admitted=await post(profile,body,{'x-payment-tx':'0xdeadbeef'});
        assert.notEqual(admitted.data.code,'invalid_paid_request',`${profile}/${tool.name}: ${JSON.stringify(admitted.data.errors)}`);
        assert.ok(['invalid_payment_tx','payment_not_applicable'].includes(admitted.data.code),'synthetic payment grants no access: '+tool.name);
      }
    }
  });
}
test('bankability data and JSON text both use the same admission and execution input',async()=>{
  const input={project_name:'Synthetic Aktau project',corridor_leg:'Aktau-Baku',capex_usd_m:100,ifi_debt_usd_m:60,dscr_min:1.3};
  for (const part of [{data:input,mediaType:'application/json'},{text:JSON.stringify(input)}]) {
    const body=call('corridor_bankability_screen',[part]);
    const result=await post('agenda',body);
    assert.equal(result.status,200,'existing free preview is preserved');
    assert.equal(result.json.result.task.status.state,'TASK_STATE_COMPLETED');
    const refused=await post('agenda',body,{'x-payment-tx':'0xdeadbeef'});
    assert.equal(refused.data.code,'invalid_payment_tx');
  }
});

test('standard x402 A2A quotes preserve the JSON-RPC request ID and HTTP payment headers',async()=>{
  const profile='gulf_maritime_exposure';
  const settings={...env(profile),X402_STANDARD:'1'};
  const card=await (await handleRequest(new Request(origin+'/.well-known/agent-card.json'),settings)).json();
  const sample=card.capabilities.extensions.find(entry=>entry.params?.x_agenda_intelligence).params.x_agenda_intelligence.a2a_send_message_example;
  for (const [path,id] of [['/message/send','quote-1'],['/',0]]) {
    const response=await handleRequest(new Request(origin+path,{method:'POST',
      headers:{...sample.headers,'content-type':'application/json','x-client-id':'agenda-owner-a2a-x402-test'},
      body:JSON.stringify({...sample.request,id})}),settings);
    const body=await response.json();
    assert.equal(response.status,402);
    const offer=JSON.parse(atob(response.headers.get('payment-required')));
    assert.equal(offer.x402Version,2);
    assert.equal(body.jsonrpc,'2.0');
    assert.equal(body.id,id);
    assert.equal(typeof body.error.code,'number');
    assert.ok(body.error.data.x402);
    assert.equal(body.error.data.first_call.payment_continuation.trace.value,response.headers.get('x-payment-trace-id'));
  }
});

for (const [method,capability] of [
  ['message/send',null],
  ['tasks/send','agent_financial_guard'],
]) {
  test(`paid specialist repair keeps the supported A2A 0.3 method ${method}`,async()=>{
    const settings={...env('agent_financial_guard'),X402_STANDARD:'1'};
    const endpoint=origin+'/message/send';
    const headers={'Content-Type':'application/json','A2A-Version':'0.3'};
    const response=await handleRequest(new Request(endpoint,{method:'POST',headers,
      body:JSON.stringify({jsonrpc:'2.0',id:'invalid-specialist-input',method,params:{
        ...(capability ? {capability} : {}),
        message:{role:'user',parts:[{kind:'data',data:{unknown_field:'private-value'}}]},
      }})}),settings);
    const error=(await response.json()).error.data;
    assert.equal(response.status,400);
    assert.equal(error.validation.category,'schema_validation_failed');
    assert.ok(error.self_correction.failed.length);
    const repair=error.self_correction.wire_request;
    assert.equal(repair.headers['A2A-Version'],'0.3');
    assert.equal(JSON.parse(repair.body).method,method);
    assert.equal(JSON.parse(repair.body).params.message.role,'user');
    assert.ok(!repair.body.includes('private-value'));
    const admitted=await handleRequest(new Request(repair.url,{method:repair.method,
      headers:repair.headers,body:repair.body}),settings);
    assert.equal(admitted.status,402);
    assert.equal(JSON.parse(atob(admitted.headers.get('payment-required'))).x402Version,2);
  });
}


for (const [version,method,role] of [['1.0','SendMessage','ROLE_USER'],['0.3','message/send','user']]) {
  test(`Agenda A2A ${version} input_required gives an executable example in the same dialect`,async()=>{
    const events=[],old=console.log;
    console.log=value=>events.push(value);
    const endpoint=origin+'/message/send';
    try{
      for (const billing of ['freemium','pay_per_call']) {
        const settings={...env('agenda'),BILLING_MODE:billing,X402_STANDARD:billing==='pay_per_call'?'1':'0'};
        const received=await handleRequest(new Request(endpoint,{method:'POST',
          headers:{'Content-Type':'application/json','A2A-Version':version},
          body:JSON.stringify({jsonrpc:'2.0',id:'missing-question',method,params:{
            message:{messageId:'missing-question',role,parts:[{text:'  '}]},
          }})}),settings);
        const body=await received.json();
        const task=body.result?.task || body.result;
        const refusal=body.error?.data;
        assert.equal(received.status,billing==='pay_per_call'?400:200);
        if (task) assert.equal(task.status.state,'TASK_STATE_INPUT_REQUIRED');
        else {
          assert.equal(refusal.validation.category,'missing_input');
          assert.match(refusal.self_correction.expected_location,/params\.message\.parts\[0\]\.text/);
          assert.equal(refusal.self_correction.failed[0].field,'/params/message/parts/0/text');
        }
        const hint=task?.metadata.input_recovery || refusal?.input_recovery;
        assert.equal(hint.missing_fields[0].path,'params.message.parts[0].text');
        assert.equal(hint.wire_request.headers['A2A-Version'],version);
        assert.equal(hint.wire_request.url,endpoint);
        const repaired=JSON.parse(hint.wire_request.body);
        assert.equal(repaired.method,method);
        assert.deepEqual(task?.metadata.schema_hint.example_request || refusal.request_hint.example_request,repaired);
        assert.equal(hint.automatic_retry,false);
        assert.equal(hint.payment_required,false);
        assert.equal(hint.attempt_consumed,false);
        if (task) {
          const artifact=task.artifacts[0].parts.find(p=>p.data).data;
          assert.deepEqual(artifact.input_recovery,hint);
        }
        const retried=await handleRequest(new Request(endpoint,{method:hint.wire_request.method,
          headers:hint.wire_request.headers,body:hint.wire_request.body}),settings);
        assert.equal(retried.status,200);
        const resumed=(await retried.json()).result;
        assert.equal((resumed.task || resumed).status.state,'TASK_STATE_COMPLETED');
      }
      assert.equal(events.some(e=>e?.stage==='payment_required'||e?.stage==='preview_completed'),false);
    } finally {console.log=old;}
  });
}

test('Agenda keeps structured field errors and offers free routing to a legacy data-part caller',async()=>{
  const settings={...env('agenda'),X402_STANDARD:'1'};
  const endpoint=origin+'/message/send';
  const old=console.log;
  console.log=()=>{};
  try{
    const response=await handleRequest(new Request(endpoint,{method:'POST',
      headers:{'Content-Type':'application/json','A2A-Version':'0.3'},
      body:JSON.stringify({jsonrpc:'2.0',id:'bad-structured',method:'message/send',params:{
        message:{role:'user',parts:[{data:{unrecognized:'private example value'}},
          {text:'What evidence is needed before shipping machinery via the Middle Corridor?'}]},
      }})}),settings);
    const task=(await response.json()).result;
    assert.equal(task.status.state,'TASK_STATE_INPUT_REQUIRED');
    assert.equal(task.metadata.response.remediation.issues[0].code,'unknown_field');
    assert.equal(task.metadata.response.remediation.issues[0].field,'/unrecognized');
    assert.equal(task.metadata.input_recovery.wire_request.headers['A2A-Version'],'0.3');
    assert.ok(!JSON.stringify(task.metadata.input_recovery).includes('private example value'));
    const hint=task.metadata.input_recovery.wire_request;
    const retried=await handleRequest(new Request(hint.url,{method:hint.method,headers:hint.headers,body:hint.body}),settings);
    assert.equal((await retried.json()).result.status.state,'TASK_STATE_COMPLETED');
  } finally {console.log=old;}
});

for (const version of ['1.0','0.3']) {
  test(`A2A ${version} links the incomplete request and its explicit retry to the server outcome`,async()=>{
    const captures=[],old=console.log;
    console.log=value=>captures.push(value);
    const endpoint=origin+'/message/send';
    const v1=version==='1.0';
    const make=(id,part)=>({jsonrpc:'2.0',id,method:v1?'SendMessage':'message/send',
      params:{message:{messageId:id,role:v1?'ROLE_USER':'user',parts:[part]}}});
    const baseHeaders={'Content-Type':'application/json','A2A-Version':version,'X-Client-Id':'agenda-owner-input-recovery'};
    const post=(settings,body,headers=baseHeaders)=>handleRequest(new Request(endpoint,{
      method:'POST',headers,body:JSON.stringify(body)
    }),settings);
    try {
      for (const profile of ['agenda','agent_financial_guard']) {
        const settings={...env(profile),BILLING_MODE:profile==='agenda'?'pay_per_call':'freemium',
          X402_STANDARD:'1',TASK_SCOPE_AUTH_REQUIRED:'1'};
        const partial={run_id:'caller-retains-this-id',transaction:{network:'base_mainnet',token:'USDC',amount_usd:0}};
        const data=profile==='agenda'?{text:' '}: {data:partial,mediaType:'application/json'};
        const part=v1?data:{kind:profile==='agenda'?'text':'data',...data};
        const initial=await post(settings,make('open',part));
        const received=await initial.json(), task=received.result?.task || received.result;
        const recovery=task?.metadata.input_recovery || received.error?.data?.input_recovery;
        const tracking=recovery.wire_request.headers['X-Agenda-Recovery-Id'];
        assert.match(tracking,/^[a-f0-9-]{36}$/);
        assert.equal(initial.status,profile==='agenda'?400:200);
        assert.equal(recovery.wire_request.headers['A2A-Version'],version);
        assert.equal(recovery.automatic_retry,false);
        assert.ok(!JSON.stringify(recovery).includes(partial.run_id));
        const headers={...baseHeaders,...recovery.wire_request.headers};
        const stillMissing=await post(settings,make('still-missing',part),headers);
        assert.equal(stillMissing.status,initial.status);
        const wire=JSON.parse(recovery.wire_request.body);
        const valid=wire.params.message.parts[0];
        if (profile==='agent_financial_guard') {
          assert.deepEqual(new Set(recovery.missing_fields),new Set(['/transaction/recipient','/intent']));
          valid.data={...partial,transaction:{...partial.transaction,recipient:valid.data.transaction.recipient},intent:valid.data.intent};
        }
        const resumed=await post(settings,make('repaired',valid),headers);
        assert.equal(resumed.status,200);
        assert.equal(resumed.headers.get('payment-required'),null);
        const body=(await resumed.json()).result;
        const stage=profile==='agenda'?'routing':'evaluation_completed';
        assert.equal((body.task || body).metadata.task_progress.stage,stage);
        const events=captures.filter(e=>e?.step==='a2a_input_recovery' && e.agent_profile===profile);
        assert.deepEqual(events.map(e=>e.a2a_recovery_stage),['input_required','retry_input_required',stage]);
        assert.equal(new Set(events.map(e=>e.a2a_recovery_hash)).size,1);
        assert.match(events[0].a2a_recovery_hash,/^sha256:[a-f0-9]{64}$/);
        assert.ok(!JSON.stringify(events).includes(tracking));
        assert.ok(!JSON.stringify(events).includes(partial.run_id));
      }
    } finally {console.log=old;}
  });
}
