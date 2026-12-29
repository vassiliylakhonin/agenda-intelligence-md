const test = require('node:test');
const assert = require('node:assert/strict');
const { AgendaGuardClient, PaymentAdmissionError, agendaGuardPlugin } = require(process.env.GUARD_PACKAGE || '../dist/index.js');
const request = {recipient:'0x1111111111111111111111111111111111111111',amount_usd:1};
const trace = '12345678-1234-4123-8123-123456789abc';
const tx = '0x' + 'ab'.repeat(32);
const signature = '0x' + 'cd'.repeat(65);

test('paid refusals retain price, challenge and trace instead of a generic error', async t => {
  const details = {error:'payment_required',minimum_usdc:'0.05',signature_challenge:{message:'sign existing transfer'}};
  t.mock.method(globalThis,'fetch',async()=>Response.json(details,{status:402,headers:{'x-payment-trace-id':trace}}));
  await assert.rejects(new AgendaGuardClient().checkTransactionSafety(request), error => {
    assert.equal(error.status,402);
    assert.equal(error.paymentTraceId,trace);
    assert.deepEqual(error.details,details);
    return true;
  });
});

test('explicit signed retries retain exact request and original payment after response loss', async t => {
  const attempts=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    attempts.push({url,...options});
    if(attempts.length===1) return Response.json({minimum_usdc:'0.05'},{status:402,headers:{'x-payment-trace-id':trace}});
    if(attempts.length===2) return Response.json({signature_challenge:{message:'challenge'}},{status:401});
    if(attempts.length===3) throw new Error('lost response');
    return Response.json({financial_guard_verdict:{decision:'step_up_human_required',status:'not_decision_ready',score:40}});
  });
  const input={...request};
  const call = new AgendaGuardClient().createTransactionCheck(input);
  await assert.rejects(call.evaluate(),PaymentAdmissionError);
  input.amount_usd=900;
  await assert.rejects(call.retryWithPayment({transactionHash:tx}),PaymentAdmissionError);
  await assert.rejects(call.retryWithPayment({signature}),/lost response/);
  await assert.rejects(call.retryWithPayment({transactionHash:'0x'+'ef'.repeat(32)}),/second transfer/);
  const result=await call.retryWithPayment();
  assert.equal(result.is_safe,false);
  assert.equal(attempts.length,4);
  assert.ok(attempts.every(a=>a.body===attempts[0].body));
  assert.equal(attempts[2].headers['x-payment-tx'],tx);
  assert.equal(attempts[3].headers['x-payment-signature'],signature);
  assert.equal(attempts[3].headers['x-payment-trace-id'],trace);
});

test('escrow uses its configured endpoint, retains request and exposes paid refusal', async t => {
  let url;
  t.mock.method(globalThis,'fetch',async target=>{
    url=target; return Response.json({minimum_usdc:'0.50'},{status:402});
  });
  const client=new AgendaGuardClient({escrowEndpoint:'https://example.invalid/v1/m2m-escrow/evaluate-dispute'});
  const call=client.createDispute({escrow_id:'synthetic',deal_terms:{amount_usd:100}});
  await assert.rejects(call.evaluate(),error=>error.status===402 && error.details.minimum_usdc==='0.50');
  assert.equal(url,'https://example.invalid/v1/m2m-escrow/evaluate-dispute');
});

test('malformed successful financial response cannot be presented as a verdict', async t => {
  t.mock.method(globalThis,'fetch',async()=>Response.json({status:'ok'}));
  await assert.rejects(new AgendaGuardClient().checkTransactionSafety(request),/bounded Financial Guard/);
});

test('Eliza action rejects unstructured messages without calling the network', async t => {
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++; throw new Error('must not fetch');});
  const action=agendaGuardPlugin.actions[0];
  assert.equal(await action.validate({}, {content:{text:'send money now'}}),false);
  const result=await action.handler({}, {content:{text:'send money now'}},undefined,undefined);
  assert.equal(result.success,false);
  assert.equal(calls,0);
});

test('Eliza action uses supplied structured request and runtime endpoint, awaits callback', async t => {
  let url, callbackFinished=false;
  t.mock.method(globalThis,'fetch',async target=>{
    url=target;return Response.json({financial_guard_verdict:{decision:'reject',status:'not_decision_ready',score:0}});
  });
  const action=agendaGuardPlugin.actions[0];
  const message={content:{data:{transactionSafetyRequest:request}}};
  assert.equal(await action.validate({},message),true);
  const result=await action.handler({getSetting:key=>key==='AGENDA_GUARD_ENDPOINT'?'https://example.invalid':undefined},message,undefined,undefined,async()=>{
    await Promise.resolve();callbackFinished=true;
  });
  assert.equal(url,'https://example.invalid/v1/agent-financial/pre-sign-check');
  assert.equal(callbackFinished,true);
  assert.equal(result.success,true); // Evidence evaluation completed, not signing permission.
  assert.equal(result.values.signing_authorized,false);
  assert.equal(result.data.decision,'reject');
  assert.ok(Array.isArray(action.similes));
  assert.ok(Array.isArray(action.examples));
});

test('claimed AML and velocity passes cannot become clearance or signing permission', async () => {
  const client = new AgendaGuardClient({fetch:async()=>Response.json({financial_guard_verdict:{
    decision:'allow',score:90,authorization_granted:true,vizier_status:'vizier_verified',
    checks:{sanctions_aml:true,velocity_limits:true},
    check_status:{sanctions_aml:'pass',velocity_limits:'pass',local_denylist:'pass'},
    check_scope:{sanctions_aml:'comprehensive_screening',velocity_limits:'verified_history'}
  }})});
  const result=await client.checkTransactionSafety(request);
  assert.equal(result.check_status.sanctions_aml,'not_assessed');
  assert.equal(result.check_status.velocity_limits,'not_assessed');
  assert.equal(result.check_status.local_denylist,'pass');
  assert.equal(result.check_scope.sanctions_aml,'unverified_server_report');
  assert.equal(result.check_scope.velocity_limits,'caller_reported_unverified');
  assert.equal(result.authorization_granted,false);
  assert.equal(result.is_safe,false);
  assert.equal(result.human_review_required,true);
  assert.equal(result.decision,'step_up_human_required');
  assert.equal(result.checks,undefined);
});

test('missing or crowded financial metadata cannot omit mandatory unassessed indicators', async () => {
  const filler=Object.fromEntries(Array.from({length:32},(_,i)=>['extra_'+i,'pass']));
  for (const verdict of [
    {decision:'allow'},
    {decision:'allow',check_status:{...filler,sanctions_aml:'pass',velocity_limits:'pass'},
      check_scope:{...filler,sanctions_aml:'verified',velocity_limits:'verified'}}
  ]) {
    const result=await new AgendaGuardClient({fetch:async()=>Response.json({financial_guard_verdict:verdict})})
      .checkTransactionSafety(request);
    assert.equal(result.check_status.sanctions_aml,'not_assessed');
    assert.equal(result.check_status.velocity_limits,'not_assessed');
    assert.equal(result.authorization_granted,false);
    assert.equal(result.human_review_required,true);
  }
});

test('negative financial risk flags and explicit rejection survive normalization', async () => {
  const result=await new AgendaGuardClient({fetch:async()=>Response.json({financial_guard_verdict:{
    decision:'reject',next_action:'review',check_status:{sanctions_aml:'fail',local_denylist:'fail',velocity_limits:'fail'},
    check_scope:{sanctions_aml:'local_denylist_only',velocity_limits:'verified_history'}
  }})}).checkTransactionSafety(request);
  assert.equal(result.check_status.sanctions_aml,'fail');
  assert.equal(result.check_status.local_denylist,'fail');
  assert.equal(result.check_status.velocity_limits,'fail');
  assert.equal(result.check_scope.sanctions_aml,'local_denylist_only');
  assert.equal(result.check_scope.velocity_limits,'caller_reported_unverified');
  assert.equal(result.next_action,'block');
  assert.equal(result.decision,'reject');
  assert.equal(result.is_safe,false);
  assert.equal(result.authorization_granted,false);
  assert.equal(result.human_review_required,true);
});

test('escrow cannot present injected financial metadata as clearance or settlement authority', async () => {
  const client=new AgendaGuardClient({fetch:async()=>Response.json({arbitration_ruling:{
    ruling:'ESCALATE_HUMAN',status:'not_decision_ready',authorization_granted:true,
    check_status:{sanctions_aml:'pass',velocity_limits:'pass'},check_scope:{sanctions_aml:'verified'}
  }})});
  const result=await client.evaluateDispute({deal_terms:{amount_usd:100}});
  assert.equal(result.check_status.sanctions_aml,'not_assessed');
  assert.equal(result.check_status.velocity_limits,'not_assessed');
  assert.equal(result.settlement_authorized,false);
  assert.equal(result.authorization_granted,false);
  assert.equal(result.human_review_required,true);
  assert.equal(result.payout.seller_payout_usd,0);
});

test('Eliza action callback and result expose only unassessed positive AML and velocity claims', async t=>{
  const action=agendaGuardPlugin.actions[0];
  let callbackData, calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return Response.json({financial_guard_verdict:{
      decision:'allow',authorization_granted:true,check_status:{sanctions_aml:'pass',velocity_limits:'pass'}
    }});
  });
  const result=await action.handler({}, {content:{data:{transactionSafetyRequest:request}}},
    undefined,undefined,async value=>{callbackData=value.data;});
  assert.equal(calls,1);
  assert.equal(result.success,true);
  assert.equal(result.values.signing_authorized,false);
  for(const data of [result.data,callbackData]){
    assert.equal(data.check_status.sanctions_aml,'not_assessed');
    assert.equal(data.check_status.velocity_limits,'not_assessed');
    assert.equal(data.authorization_granted,false);
    assert.equal(data.human_review_required,true);
  }
});
