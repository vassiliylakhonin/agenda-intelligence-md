import test from 'node:test';
import assert from 'node:assert/strict';
import { privateKeyToAccount } from 'viem/accounts';
import { createOutputCheckout, OUTPUT_CHECKOUT_URL as url, OUTPUT_CHECKOUT_ORIGIN as origin } from '../src/output-browser-checkout.js';
import { BASE_USDC_CONTRACT as asset, BASE_USDC_WALLET as payTo } from '../src/profiles.js';
import { x402Requirements, encodeX402, decodeX402, validateX402Payload } from '../src/x402-v2.js';
import { handleRequest } from '../src/index.js';
import { WORKED_EXAMPLES } from '../src/worked-examples.js';
import { memoryD1 } from './helpers/d1.js';

// Public, synthetic test key, never used against a network or funded wallet.
const signer = privateKeyToAccount('0x'+'01'.repeat(32));
const terms = x402Requirements(new Request(url,{method:'POST'}),0.01);
const body=JSON.stringify(WORKED_EXAMPLES.agent_output_verification.request);
const options={method:'POST',body,headers:{'content-type':'application/json'}};
const tx='0x'+'ab'.repeat(32);
const challenge = (req=terms) => Response.json({error:'Payment required'},{status:402,headers:{'PAYMENT-REQUIRED':encodeX402(req)}});
const delivered = (replayed=false) => Response.json({verdict:'review',human_review_required:true},{headers:{'PAYMENT-RESPONSE':encodeX402({success:true,network:'eip155:8453',transaction:tx,payer:signer.address}),'x-payment-replayed':replayed?'1':'0'}});
function harness({quote=terms,chain='0x2105',confirm=true,wallet=true,paidResponses=[delivered()],clock=globalThis.crypto}={}) {
  const requests=[], calls=[], receipts=[], records=[];
  const window={location:{origin},crypto:clock,confirm:()=>confirm};
  if(wallet) window.ethereum={request:async ({method,params})=>{
    calls.push(method);
    if(method==='eth_chainId') return chain;
    if(method==='eth_requestAccounts') return [signer.address];
    if(method==='eth_signTypedData_v4') {
      const typed=JSON.parse(params[1]);
      assert.equal(typed.message.to.toLowerCase(),payTo.toLowerCase());
      assert.equal(typed.message.value,'10000');
      assert.equal(typed.domain.chainId,8453);
      assert.equal(typed.domain.verifyingContract,asset);
      const {EIP712Domain,...types}=typed.types;
      return signer.signTypedData({...typed,types});
    }
    throw Error('Forbidden wallet method: '+method);
  }};
  const fetch=async (target,init)=>{
    assert.equal(target,url); assert.equal(init.redirect,'error');
    requests.push(init);
    if(!init.headers['PAYMENT-SIGNATURE']) return challenge(quote);
    const proof=decodeX402(init.headers['PAYMENT-SIGNATURE']);
    validateX402Payload(proof,terms);
    const next=paidResponses.shift();
    if(next instanceof Error) throw next;
    return next;
  };
  const c=createOutputCheckout({window,fetch,constants:{url,asset,payTo},onPending:r=>records.push(r),onReceipt:(r,replay)=>receipts.push({r,replay})});
  return {...c,window,calls,requests,receipts,records};
}
test('one explicit signature produces official x402 v2 payment, verifies receipt',async()=>{
  const h=harness();
  assert.equal((await h.paidFetch(url,options,.01)).status,200);
  assert.equal(h.calls.filter(x=>x==='eth_signTypedData_v4').length,1);
  assert.equal(h.requests.length,2);
  assert.equal(h.receipts[0].r.transaction,tx);
  assert.equal(h.getPending(),null);
  // Repeat click on an unchanged packet returns the confirmed result locally.
  assert.equal((await h.paidFetch(url,options,.01)).status,200);
  assert.equal(h.requests.length,2);
});
test('503 then exact replay never changes body or signature or gets new quote',async()=>{
  const h=harness({paidResponses:[Response.json({code:'settle_failed'},{status:503}),delivered(true)]});
  await assert.rejects(h.paidFetch(url,options,.01),/Do not pay again/i);
  const original=h.getPending();
  await assert.rejects(h.paidFetch(url,{...options,body:'{"changed":true}'},.01),/input changed/i);
  await h.paidFetch(url,options,.01);
  assert.equal(h.requests.length,3);
  assert.equal(h.requests[1].body,h.requests[2].body);
  assert.equal(h.requests[2].headers['PAYMENT-SIGNATURE'],original.proof);
  assert.equal(h.calls.filter(x=>x==='eth_signTypedData_v4').length,1);
  assert.equal(h.receipts[0].replay,true);
});
test('private recovery file restores exact proof after reload with no wallet prompts',async()=>{
  const h=harness({paidResponses:[new Error('connection lost')]});
  await assert.rejects(h.paidFetch(url,options,.01),/do not pay again/i);
  const original=h.getPending();
  const restored=harness({wallet:false,paidResponses:[delivered(true)]});
  assert.equal(restored.restore({...original,headers:{...original.headers,authorization:'not allowed'}}),body);
  assert.equal(restored.requests.length,0);
  await restored.paidFetch(url,options,.01);
  assert.equal(restored.requests.length,1);
  assert.equal(restored.requests[0].headers['PAYMENT-SIGNATURE'],original.proof);
  assert.equal(restored.requests[0].headers.authorization,undefined);
  assert.equal(restored.calls.length,0);
});
for (const [label,mutate] of [
  ['wrong chain',r=>r.accepts[0].network='eip155:1'],
  ['wrong recipient',r=>r.accepts[0].payTo='0x'+'ab'.repeat(20)],
  ['wrong token',r=>r.accepts[0].asset='0x'+'ab'.repeat(20)],
  ['wrong amount',r=>r.accepts[0].amount='11000'],
  ['wrong resource',r=>r.resource.url='https://other.example/a'],
  ['wrong domain',r=>r.accepts[0].extra.name='Fake coin'],
  ['wrong scheme',r=>r.accepts[0].scheme='upto'],
  ['wrong expiry',r=>r.accepts[0].maxTimeoutSeconds=3600]
]) test('reject '+label+' before wallet interaction',async()=>{
  const quote=structuredClone(terms); mutate(quote);
  const h=harness({quote});
  await assert.rejects(h.paidFetch(url,options,.01),/quote does not match/i);
  assert.equal(h.calls.length,0);
});
test('wallet unavailable, user cancel, and wrong network do not sign',async()=>{
  const missing=harness({wallet:false});
  await assert.rejects(missing.paidFetch(url,options,.01),/browser with an EVM wallet/);
  const canceled=harness({confirm:false});
  assert.equal((await canceled.paidFetch(url,options,.01)).status,402);
  assert.equal(canceled.calls.length,0);
  const wrong=harness({chain:'0x1'});
  await assert.rejects(wrong.paidFetch(url,options,.01),/Select Base/);
  assert.deepEqual(wrong.calls,['eth_chainId']);
});
test('HTTP200 without settlement receipt remains unresolved and no new authorization',async()=>{
  const h=harness({paidResponses:[Response.json({verdict:'review'}),delivered(true)]});
  await assert.rejects(h.paidFetch(url,options,.01),/do not pay again/i);
  await h.paidFetch(url,options,.01);
  assert.equal(h.calls.filter(x=>x==='eth_signTypedData_v4').length,1);
});
test('canonical Output Verification landing and browser script available; others unchanged',async()=>{
  const env={AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1',X402_STANDARD:'1',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
  const page=await handleRequest(new Request(origin,{headers:{accept:'text/html'}}),env);
  assert.equal(page.status,200);
  assert.match(await page.text(),/Check for \$0\.01 USDC with a wallet/);
  const script=await handleRequest(new Request(origin+'/landing-client.js'),env);
  const js=await script.text();
  assert.match(js,/eth_signTypedData_v4/);
  assert.match(js,/agendaOutputPaidFetch\('https:\/\/output-verification\.agendamcp\.dpdns\.org\/v1\/agent-output\/verification'/);
  const actualQuote=await handleRequest(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body}),env);
  assert.equal(actualQuote.status,402);
  const r=decodeX402(actualQuote.headers.get('PAYMENT-REQUIRED'));
  assert.equal(r.accepts[0].amount,'10000');
  assert.equal(r.resource.url,url);
  const other=await handleRequest(new Request('https://interaction-trust.agendamcp.dpdns.org/landing-client.js'),{...env,AGENT_PROFILE:'agentic_interaction_trust'});
  assert.doesNotMatch(await other.text(),/function agendaOutputPaidFetch/);
});

test('actual Wrangler keepNames browser script initializes on canonical paid page and sends only unsigned quote without wallet',async()=>{
  const {build}=await import('esbuild');
  const vm=await import('node:vm');
  const bundle=await build({entryPoints:[new URL('../src/index.js',import.meta.url).pathname],bundle:true,keepNames:true,platform:'neutral',format:'esm',write:false});
  const {handleRequest:bundled}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
  const env={AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1',X402_STANDARD:'1',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
  const response=await bundled(new Request(origin+'/landing-client.js'),env);
  assert.equal(response.status,200);
  const source=await response.text();
  const elements=Object.fromEntries(['profile-run','profile-paid','profile-status','profile-result','profile-summary','profile-progress','profile-response','profile-request','profile-intake','profile-feedback','profile-recovery'].map(id=>[id,{value:'',textContent:'',innerHTML:'',hidden:false,disabled:false}]));
  elements['profile-request'].value=body;
  const requests=[];
  const context={URL,TextEncoder,TextDecoder,atob,btoa,crypto:globalThis.crypto,window:{location:{origin,href:origin+'/'},crypto:globalThis.crypto},
    document:{getElementById:id=>elements[id]||null,createElement:()=>({set textContent(v){this.innerHTML=String(v);}})},
    fetch:async(target,init)=>{requests.push({target,init});return bundled(new Request(target,init),env);}};
  vm.runInNewContext(source,context);
  assert.equal(typeof context.outputCheckout.paidFetch,'function');
  await context.runProfileExample({preventDefault(){}},true);
  assert.equal(requests.length,1);
  assert.equal(requests[0].target,url);
  assert.equal(requests[0].init.headers['PAYMENT-SIGNATURE'],undefined);
  assert.match(elements['profile-status'].textContent,/EVM wallet/);
});

// Independent receipts are historical REST observations, never a fleet-wide or browser-payment claim.
test('independent paid test evidence is visible only on canonical Output Verification HTML', async () => {
  const env = {AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'pay_per_call',WORKER_FREE_TRIAL:'1',X402_STANDARD:'1',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()};
  const page = await handleRequest(new Request(origin,{headers:{accept:'text/html'}}),env);
  const html = await page.text();
  assert.equal(page.status,200);
  assert.match(html,/id="independent-paid-verification"/);
  assert.match(html,/ResolveBots: 86\/100, paid output observed/);
  assert.match(html,/Vet402: latest test delivered, HTTP 200/);
  assert.match(html,/https:\/\/basescan\.org\/tx\/0xb65484032cb00183d3bbb87d52751affe857647d8313c99d28e6b785ae111f2d/);
  assert.match(html,/https:\/\/basescan\.org\/tx\/0x663466923aa26e2642a1aeda3c71ba5ebe21fd7ee3b8e9d7066809e25e49a4fe/);
  assert.match(html,/not the browser wallet flow or other Agenda APIs/);
  assert.match(html,/not endorsements or proof of organic demand/);
  const other = await handleRequest(new Request('https://interaction-trust.agendamcp.dpdns.org/',{headers:{accept:'text/html'}}),{...env,AGENT_PROFILE:'agentic_interaction_trust'});
  assert.equal(other.status,200);
  assert.doesNotMatch(await other.text(),/id="independent-paid-verification"/);
  const json = await handleRequest(new Request(origin,{headers:{accept:'application/json'}}),env);
  assert.equal(json.status,200);
  assert.doesNotMatch(await json.text(),/independent-paid-verification/);
});
