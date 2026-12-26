import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { executeX402, x402Requirements, X402_FACILITATOR, X402_READ_RPC_URLS } from '../src/x402-v2.js';
import { BASE_USDC_CONTRACT, BASE_USDC_WALLET, ERC20_TRANSFER_TOPIC, BASE_FALLBACK_RPC_URLS } from '../src/profiles.js';
import { keccak256 } from '../src/ethsig.js';
import { memoryD1 } from '../test/helpers/d1.js';

// Offline comparison to x402 PR #4921 (af9240a9), not a protocol conformance suite.
// No live keys, transactions, wallets or endpoints; synthetic per-run keys never leave process.
// Explicit diagnostic, not auto-discovered CI; reports unsupported extension behavior without locking it.
// Stable safety assertions are limited to credential replay, protected response, and count invariants.
const URL = 'https://example.test/v1/agent-output/verification';
const ORIGINAL = { claims: [{claim_id:'c1', claim:'record active'}], evidence: [] };
const ID = 'pay_local_observation_scope_0001', OTHER_ID = 'pay_local_observation_scope_0002';
const amount = 0.05;
const NETWORK = 'eip155:8453';
const topic = value => '0x' + value.slice(2).toLowerCase().padStart(64, '0');
const used = '0x' + Buffer.from(keccak256(new TextEncoder().encode('AuthorizationUsed(address,bytes32)'))).toString('hex');
const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
function request(body=ORIGINAL, path=URL, method='POST', raw=JSON.stringify(body)) {
  return new Request(path, {method, headers:{'content-type':'application/json'}, body:raw});
}
const extension = id => ({ 'payment-identifier': { info: { required:false, id } } });
async function proof(account, req=request(), id=ID) {
  const accepted = x402Requirements(req, amount).accepts[0];
  const now = BigInt(Math.floor(Date.now()/1000));
  const authorization = { from: account.address, to:accepted.payTo, value:accepted.amount,
    validAfter:(now-1n).toString(), validBefore:(now+100n).toString(),
    nonce:'0x'+randomBytes(32).toString('hex') };
  const signature = await account.signTypedData({
    domain:{name:accepted.extra.name,version:accepted.extra.version,chainId:8453,verifyingContract:accepted.asset},
    types:{TransferWithAuthorization:[
      {name:'from',type:'address'}, {name:'to',type:'address'}, {name:'value',type:'uint256'},
      {name:'validAfter',type:'uint256'}, {name:'validBefore',type:'uint256'}, {name:'nonce',type:'bytes32'}
    ]},
    primaryType:'TransferWithAuthorization',
    message:{...authorization,value:BigInt(authorization.value),validAfter:BigInt(authorization.validAfter),validBefore:BigInt(authorization.validBefore)}
  });
  return {x402Version:2,accepted,payload:{signature,authorization},extensions:extension(id)};
}
function mockTransport() {
  const records = new Map(), authorizationMap = new Map();
  const counts = { verify:0, settleAttempts:0, successfulSettlements:0, rpcReads:0, fetchAttempts:0 };
  let unavailable=false, confirmed=true, head=0x100n;
  const fetch = async (url, init) => {
    counts.fetchAttempts++;
    if(unavailable) throw new Error('isolated transport unavailable');
    const destination=String(url), body=JSON.parse(init.body);
    if (destination === X402_FACILITATOR+'/verify') {
      counts.verify++;
      return Response.json({isValid:true,payer:body.paymentPayload.payload.authorization.from});
    }
    if (destination === X402_FACILITATOR+'/settle') {
      counts.settleAttempts++;
      const a=body.paymentPayload.payload.authorization;
      const key=a.from.toLowerCase()+':'+a.nonce;
      let tx=authorizationMap.get(key);
      if(!tx) {
        counts.successfulSettlements++;
        tx='0x'+counts.successfulSettlements.toString(16).padStart(64,'0');
        records.set(tx,{a:structuredClone(a),block:'0x'+head.toString(16)}); authorizationMap.set(key,tx); head+=0x20n;
      }
      return Response.json({success:true,transaction:tx,network:NETWORK,payer:a.from});
    }
    assert.ok([...X402_READ_RPC_URLS,...BASE_FALLBACK_RPC_URLS].includes(destination),'unexpected egress');
    counts.rpcReads++;
    let result;
    if(body.method==='eth_chainId') result='0x2105';
    else if(body.method==='eth_blockNumber') result='0x'+head.toString(16);
    else if(body.method==='eth_getLogs') result=confirmed?[...records].filter(([,record])=>topic(record.a.from)===body.params[0].topics[1]&&record.a.nonce===body.params[0].topics[2]).map(([transactionHash])=>({transactionHash})):[];
    else if(body.method==='eth_getTransactionReceipt') {
      const tx=body.params[0], record=records.get(tx),a=record?.a;
      result=confirmed && a?{status:'0x1',transactionHash:tx,blockNumber:record.block,logs:[
        {address:BASE_USDC_CONTRACT,topics:[used,topic(a.from),a.nonce],data:'0x'},
        {address:BASE_USDC_CONTRACT,topics:[ERC20_TRANSFER_TOPIC,topic(a.from),topic(BASE_USDC_WALLET)],data:'0x'+BigInt(a.value).toString(16)}]}:null;
    } else throw new Error('unexpected mock RPC method');
    return Response.json({jsonrpc:'2.0',id:1,result});
  };
  return {fetch,counts,offline:(v)=>{unavailable=v;},confirm:(v)=>{confirmed=v;}};
}
function localFixture() {
  const mock=mockTransport();
  const env={AGENT_PROFILE:'agent_output_verification',X402_STANDARD:'1',BILLING_MODE:'pay_per_call',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
  let executions=0, fulfillmentUnavailable=false;
  const invoke=(p,b=ORIGINAL,r=request(b))=>executeX402(r,b,env,amount,p,async()=>{
    executions++;if(fulfillmentUnavailable) throw new Error('isolated fulfillment unavailable');
    return Response.json({result:'synthetic paid artifact',sequence:executions});
  });
  return {mock,env,invoke,disableFulfillment:()=>{fulfillmentUnavailable=true;},counts:()=>({...mock.counts,executions})};
}
async function view(response) {
  const body=await response.text(), receipt=response.headers.get('payment-response');
  let parsed={};try{parsed=JSON.parse(body)}catch{}
  return {httpStatus:response.status,code:parsed.code??null,artifactDigest:response.status===200?digest(body):null,
    receiptDigest:receipt?digest(Buffer.from(receipt,'base64')):null,
    replayed:response.headers.get('x-payment-replayed')==='1',
    challenge:response.headers.has('payment-required'), artifactReleased:response.status===200 && !!parsed.result};
}
const equal=(a,b)=>a.artifactDigest===b.artifactDigest&&a.receiptDigest===b.receiptDigest;
const noRelease = row => {assert.ok(row.httpStatus >= 400);assert.ok(!row.artifactReleased);assert.equal(row.receiptDigest,null);};
const notResettled = (before,after) => {assert.equal(after.successfulSettlements,before.successfulSettlements);assert.equal(after.executions,before.executions);};
// This is a policy observation: a newly signed request could legitimately be a separate purchase
// or a safe conflict/entitled stored answer if the implementation changes to opt in.
function freshDecision(first,next,before,after){
  if(next.httpStatus===200 && !equal(first,next)) {
    assert.equal(after.successfulSettlements,before.successfulSettlements+1);assert.equal(after.executions,before.executions+1);
  } else {
    if(next.httpStatus!==200) noRelease(next);
    notResettled(before,after);
  }
}
const report = (vector, scope, observations) => console.log('RECOVERY_SCOPE '+JSON.stringify({vector,scope,observations}));
const testFixture=(name,fn)=>test(name,async t=>{
  const fixture=localFixture(), previous=globalThis.fetch;
  globalThis.fetch=fixture.mock.fetch;
  try {await fn(fixture,t);} finally {globalThis.fetch=previous;}
});
const accounts=()=>[privateKeyToAccount(generatePrivateKey()),privateKeyToAccount(generatePrivateKey())];
testFixture('V6-01 analog: cached receipt equality under settlement/fulfillment unavailability',async(f)=>{
  const [owner]=accounts(), p=await proof(owner), first=await view(await f.invoke(p)), before=f.counts();
  assert.equal(first.httpStatus,200);assert.equal(before.settleAttempts,1);assert.equal(before.executions,1);
  f.mock.offline(true); f.disableFulfillment();
  const retries=[await view(await f.invoke(p)),await view(await f.invoke(p))];
  for(const it of retries){assert.equal(it.httpStatus,200);assert.ok(it.replayed);assert.ok(equal(first,it));}
  assert.deepEqual(f.counts(),before); // proves no new facilitator/RPC/handler activity
  const invalid=structuredClone(p);invalid.payload.signature='0x'+'00'.repeat(65);
  const denied=await view(await f.invoke(invalid));noRelease(denied);
  assert.deepEqual(f.counts(),before);
  report('V6-01','saved authorization recovery measured with facilitator and fulfillment unavailable; fixture receipt digest comparison separate',{first,retries,denied,counts:f.counts()});
});
testFixture('V6-02 boundary: observe newly signed authorization with same identifier',async f=>{
  const [owner]=accounts(), p=await proof(owner), first=await view(await f.invoke(p));
  const prior=f.counts(), fresh=await proof(owner), second=await view(await f.invoke(fresh)), after=f.counts();
  freshDecision(first,second,prior,after);
  const original=await view(await f.invoke(p));assert.equal(original.httpStatus,200);assert.ok(equal(first,original));notResettled(after,f.counts());
  report('V6-02','fresh authorization with same unsigned client identifier; observe rather than assert exact new-payment policy',{first,second,original,prior,counts:f.counts()});
});
testFixture('V6-03 analog: semantic body binding, not exact raw bytes or user digest',async f=>{
  const [owner]=accounts(), p=await proof(owner), first=await view(await f.invoke(p));
  const amended={...ORIGINAL,note:'different semantic content'};
  const stale=structuredClone(p);stale.extensions['payment-identifier'].info.requestDigest=digest(JSON.stringify(ORIGINAL));
  const changed=await view(await f.invoke(stale,amended));
  noRelease(changed);
  const whitespace=await view(await f.invoke(p,ORIGINAL,request(ORIGINAL,URL,'POST',JSON.stringify(ORIGINAL,null,2))));
  if(whitespace.httpStatus===200)assert.ok(equal(first,whitespace));else noRelease(whitespace);
  const original=await view(await f.invoke(p));assert.ok(equal(first,original));
  assert.equal(f.counts().successfulSettlements,1);assert.equal(f.counts().executions,1);
  const prior=f.counts(), fresh=await proof(owner,request(amended));
  const newPurchase=await view(await f.invoke(fresh,amended));
  if(newPurchase.httpStatus===200) assert.ok(!equal(first,newPurchase),'changed intent cannot receive original artifact');
  freshDecision(first,newPurchase,prior,f.counts());
  report('V6-03','semantic-body conflict; observe formatting-only and changed-body fresh authorization separately',{changed,whitespace,original,newPurchase,prior,counts:f.counts()});
});
testFixture('V6-04 analog: request terms and route controls are enforced; canonical query and profile fields differ',async f=>{
  const [owner]=accounts(), req=request(ORIGINAL,URL+'?a=1&b=2'), p=await proof(owner,req);
  const first=await view(await f.invoke(p,ORIGINAL,req));assert.equal(first.httpStatus,200);
  const mutations={};
  for(const [name,r] of [['path',request(ORIGINAL,URL+'/other?a=1&b=2')],['method',request(ORIGINAL,req.url,'PUT')],['query-value',request(ORIGINAL,URL+'?a=3&b=2')],['query-order',request(ORIGINAL,URL+'?b=2&a=1')]]){
    mutations[name]=await view(await f.invoke(p,ORIGINAL,r));
    if(name==='query-order'&&mutations[name].httpStatus===200)assert.ok(equal(first,mutations[name]));else noRelease(mutations[name]);
  }
  for(const [name,value] of [['scheme','unsupported'],['network','eip155:1'],['asset','0x'+'99'.repeat(20)],['amount','99999'],['payTo','0x'+'99'.repeat(20)]]){
    const mutated=structuredClone(p);mutated.accepted[name]=value;
    mutations[name]=await view(await f.invoke(mutated,ORIGINAL,req));noRelease(mutations[name]);
  }
  const original=await view(await f.invoke(p,ORIGINAL,req));assert.ok(equal(first,original));
  assert.equal(f.counts().successfulSettlements,1);assert.equal(f.counts().executions,1);
  report('V6-04','partial terms/request binding; query order and exact status observed, tenant/merchant/profile fields not measured',{mutations,original,counts:f.counts()});
});
testFixture('V6-05 analog: changed client identifier cannot multiply one settled authorization in pending or complete states',async f=>{
  const [owner]=accounts(), p=await proof(owner), changed=structuredClone(p);changed.extensions=extension(OTHER_ID);
  f.mock.confirm(false);
  const first=await view(await f.invoke(p));noRelease(first);assert.ok(!first.challenge);
  const pending=await view(await f.invoke(changed));assert.ok(!pending.challenge);noRelease(pending);
  assert.equal(f.counts().settleAttempts,1);assert.equal(f.counts().executions,1);
  f.mock.confirm(true);
  const delivered=await view(await f.invoke(p));assert.equal(delivered.httpStatus,200);
  const after=await view(await f.invoke(changed));if(after.httpStatus===200){assert.ok(equal(delivered,after));assert.ok(after.replayed);}else noRelease(after);
  assert.equal(f.counts().successfulSettlements,1);assert.equal(f.counts().executions,1);
  const originalCounts=f.counts();
  const separate=await view(await f.invoke(await proof(owner,request(),'pay_local_observation_scope_0003')));
  freshDecision(delivered,separate,originalCounts,f.counts());
  report('V6-05','partial nonce-bound no-extra-settlement property; response to changed client identifier and separately authorized step observed',{first,pending,delivered,after,originalCounts,separate,counts:f.counts()});
});
testFixture('V6-06 analog: saved credential boundary, no identity-only entitlement interface',async f=>{
  const [owner,stranger]=accounts(), p=await proof(owner), first=await view(await f.invoke(p));
  const wrong=structuredClone(p);wrong.payload.authorization.from=stranger.address;
  const denied=await view(await f.invoke(wrong));noRelease(denied);
  const noCredential=await view(await f.invoke({x402Version:2,accepted:p.accepted,payload:{transaction:'0x'+'01'.repeat(32)},extensions:p.extensions}));
  noRelease(noCredential);
  const original=await view(await f.invoke(p));assert.ok(equal(first,original));
  assert.equal(f.counts().successfulSettlements,1);assert.equal(f.counts().executions,1);
  const beforeNewPurchase=f.counts();
  const strangerPurchase=await view(await f.invoke(await proof(stranger)));
  const originalAfterStranger=await view(await f.invoke(p));
  if(strangerPurchase.httpStatus===200)assert.ok(!equal(first,strangerPurchase),'isolated payer cannot receive original artifact');
  freshDecision(first,strangerPurchase,beforeNewPurchase,f.counts());assert.ok(equal(first,originalAfterStranger));
  report('V6-06','partial proof possession only; independently signed stranger purchase observed; no account-only rediscovery, sponsor/tenant/unknown-order or opaque-404 profile measured',{denied,noCredential,original,beforeNewPurchase,strangerPurchase,originalAfterStranger,counts:f.counts()});
});
testFixture('separate expiry boundary: exact proof is not a perpetual entitlement',async(f,t)=>{
  const [owner]=accounts(), p=await proof(owner), first=await view(await f.invoke(p));
  t.mock.timers.enable({apis:['Date'],now:new Date(Date.now()+25*60*60*1000)});
  const expired=await view(await f.invoke(p));assert.equal(expired.httpStatus,410);noRelease(expired);
  const rows=await f.env.PAYMENT_LEDGER.prepare('SELECT response_ciphertext FROM paid_executions').all();
  assert.equal(rows.results[0].response_ciphertext,null);
  assert.equal(f.counts().successfulSettlements,1);assert.equal(f.counts().executions,1);
  report('separate','retention expiry measured; no receipt-only recovery after deliverable loss claimed',{first,expired,ciphertextCleared:true,counts:f.counts()});
});
