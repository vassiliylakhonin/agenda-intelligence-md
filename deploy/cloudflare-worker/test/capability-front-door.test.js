import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {handleRequest} from '../src/index.js';

const origin='https://agendamcp.dpdns.org';
const path='/find-capability.json';
const headers={'content-type':'application/json'};
const prohibited = new Proxy({}, {get(){throw Error('Discovery must not touch storage');}});
const env={AGENT_PROFILE:'agenda',BILLING_MODE:'pay_per_call',PAYMENT_LEDGER:prohibited,AGENDA_USAGE:prohibited};
const request=(route,opts={},host=origin,environment=env)=>handleRequest(new Request(host+route,opts),environment);
const post=body=>request(path,{method:'POST',headers,body:JSON.stringify(body)});

test('canonical finder advertises published choices and matches a primary operation without storage or billing',async()=>{
  const r=await request(path);
  assert.equal(r.status,200);
  const contract=await r.json();
  assert.equal(contract.choices.length,12);
  assert.equal(contract.demand_stored,false);
  const lookup=await post({operation:'agent_output_verification'});
  assert.equal(lookup.status,200);
  const result=await lookup.json();
  assert.equal(result.status,'matched');
  assert.deepEqual(result.match,contract.choices.find(c=>c.operation==='agent_output_verification'));
  assert.equal(result.match.pricing.evaluation_price_usdc,0.01);
  assert.equal(result.payment_required,false);
  assert.equal(result.attempt_consumed,false);
  assert.equal(result.evaluation_performed,false);
  assert.equal(result.authorization_granted,false);
  assert.equal(result.demand_stored,false);
  assert.ok(result.match.example_url.endsWith('/agent_output_verification.json'));
  assert.ok(result.match.pricing.confirmation_url.endsWith('/.well-known/x402'));
});

test('known secondary operations lead to contracts, unknown operation does not store or echo arbitrary identifier',async()=>{
  const secondary=await (await post({operation:'cis_secondary_sanctions_batch'})).json();
  assert.equal(secondary.status,'contract_link');
  assert.ok(secondary.matches.some(item=>item.contract_url.startsWith('https://cis-secondary-sanctions.agendamcp.dpdns.org')));
  const missing=await (await post({operation:'not_an_existing_operation_123'})).json();
  assert.equal(missing.status,'no_match');
  assert.equal(missing.demand_stored,false);
  assert.equal(missing.missing_capability.contract_url,origin+'/v1/request-capability');
  assert.ok(!JSON.stringify(missing).includes('not_an_existing_operation_123'));
});

test('matching rejects free text, extra information, payment headers, and oversized input',async()=>{
  for(const body of [{operation:'personal details'},{operation:'agent_output_verification',details:'text'},{operation:22},null,[]]) {
    const r=await post(body);assert.equal(r.status,422);
    assert.equal((await r.json()).demand_stored,false);
  }
  const large=await post({operation:'a'.repeat(1000)});
  assert.equal(large.status,413);
  const paid=await request(path,{method:'POST',headers:{...headers,'payment-signature':'test'},body:'{"operation":"agent_output_verification"}'});
  assert.equal(paid.status,400);
  assert.equal((await paid.json()).code,'payment_not_applicable');
  assert.equal((await request(path,{method:'PUT'})).status,405);
});

test('canonical page and contract link from public discovery; other profiles cannot serve the new routes',async()=>{
  const siteEnv={AGENT_PROFILE:'agenda'};
  const html=await request('/find-capability',{},origin,siteEnv);
  assert.equal(html.status,200);
  assert.match(html.headers.get('content-security-policy'),/form-action 'none'/);
  const page=await html.text();
  assert.match(page,/None of these fit my task/);
  assert.match(page,/up to 90 days/);
  assert.match(page,/type="checkbox" id="missing-consent" required/);
  assert.match(page,/id="missing-submit" disabled/);
  assert.doesNotMatch(page,/name="contact"|name="callback_url"/);
  assert.equal((await request('/find-capability',{method:'HEAD'})).status,200);
  assert.equal(await (await request('/find-capability',{method:'HEAD'})).text(),'');
  for(const route of ['/find-capability',path,'/find-capability.js']) {
    assert.equal((await request(route,{},'https://output-verification.agendamcp.dpdns.org',{AGENT_PROFILE:'agent_output_verification'})).status,404);
    assert.equal((await request(route,{},'https://agenda-intelligence-a2a.example.workers.dev',siteEnv)).status,404);
  }
  const catalog=await (await request('/.well-known/ai-catalog.json',{},origin,siteEnv)).json();
  for(const route of ['/find-capability',path,'/v1/request-capability']) assert.ok(catalog.entries.some(e=>e.url===origin+route));
  for(const route of ['/llms.txt','/sitemap.xml','/overview']) {
    const text=await (await request(route,{},origin,siteEnv)).text();
    assert.ok(text.includes('/find-capability'),route);
  }
});

test('browser only calls existing intake after explicit consent with no contact or payment data',async()=>{
  const script=await (await request('/find-capability.js')).text();
  const controls=new Map();
  function control(id){const e={value:'',checked:false,disabled:true,events:{},textContent:'',addEventListener(name,fn){this.events[name]=fn;},reset(){}};controls.set(id,e);return e;}
  for(const id of ['operation','selection-status','missing-form','missing-capability','missing-details','missing-consent','missing-submit','missing-status'])control(id);
  let calls=[];
  vm.runInNewContext(script,{document:{getElementById:id=>controls.get(id),querySelectorAll:()=>[]},location:{search:'?owner_test=1'},URLSearchParams,
    fetch:async(url,options)=>{calls.push({url,options});return request(url,options);}});
  const form=controls.get('missing-form'),cap=controls.get('missing-capability'),detail=controls.get('missing-details'),consent=controls.get('missing-consent');
  const click=()=>form.events.submit({preventDefault(){}});
  cap.value='A new report comparison';detail.value='CSV results';
  await click();assert.equal(calls.length,0);
  consent.checked=true;
  await click();assert.equal(calls.length,0);
  controls.get('operation').value='missing';
  await click();assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/v1/request-capability?owner_test=1');
  assert.equal(calls[0].options.credentials,'omit');
  assert.deepEqual(JSON.parse(calls[0].options.body),{capability:cap.value,details:detail.value});
  assert.match(controls.get('missing-status').textContent,/not stored/);
});
