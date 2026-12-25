import { BASE_USDC_CONTRACT, BASE_USDC_WALLET } from './profiles.js';

export const OUTPUT_CHECKOUT_ORIGIN = 'https://output-verification.agendamcp.dpdns.org';
export const OUTPUT_CHECKOUT_URL = OUTPUT_CHECKOUT_ORIGIN + '/v1/agent-output/verification';

// This client never submits a token transfer or an allowance. The wallet
// authorizes exactly one USDC transfer using the server's x402 v2 contract.
export function createOutputCheckout({ window, fetch, onPending, onReceipt, constants }) {
  const { url, asset, payTo } = constants;
  const address = value => typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value);
  const txHash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value);
  const signatureOK = value => typeof value === 'string' && /^0x[0-9a-f]{130}$/i.test(value);
  const sameAddress = (a,b) => address(a) && address(b) && a.toLowerCase() === b.toLowerCase();
  const decode = value => {
    if (typeof value !== 'string' || value.length > 16384 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw Error('Invalid payment header.');
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value),c=>c.charCodeAt(0))));
  };
  const encode = value => btoa(Array.from(new TextEncoder().encode(JSON.stringify(value)),c=>String.fromCharCode(c)).join(''));
  const validTerms = req => {
    const terms = req?.accepts?.[0];
    if (req?.x402Version !== 2 || req.resource?.url !== url ||
      req.accepts?.length !== 1 || terms?.scheme !== 'exact' || terms.network !== 'eip155:8453' ||
      terms.amount !== '10000' || !sameAddress(terms.asset,asset) || !sameAddress(terms.payTo,payTo) ||
      terms.maxTimeoutSeconds !== 120 || terms.extra?.name !== 'USD Coin' || terms.extra?.version !== '2') {
      throw Error('The live quote does not match the advertised 0.01 USDC on Base. Nothing was signed.');
    }
    return terms;
  };
  let pending = null;
  let busy = false;
  let completed = null;
  // A render failure must not change the payment/recovery state.
  const notifyPending = () => { try { if (onPending) onPending(pending); } catch {} };
  const notifyReceipt = (receipt,replay) => { try { if(onReceipt) onReceipt(receipt,replay); } catch {} };
  const verifyContext = requestedUrl => {
    if (requestedUrl !== url || window.location?.origin !== new URL(url).origin) throw Error('Open the canonical Output Verification site to pay.');
  };
  async function paidFetch(requestedUrl, options, expectedAmount) {
    verifyContext(requestedUrl);
    if (expectedAmount !== 0.01 || options.method !== 'POST' || typeof options.body !== 'string') throw Error('Unexpected paid request.');
    if (busy) throw Error('A checkout is already running.');
    busy = true;
    try {
      if (pending && pending.body !== options.body) throw Error('The input changed. Restore the original request before retrying; do not pay again.');
      if (!pending && completed?.body === options.body) {
        notifyReceipt(completed.receipt,completed.replayed);
        return completed.response.clone();
      }
      if (!pending) {
        const headers = Object.assign({},options.headers,{'content-type':'application/json'});
        // Retain only the actual request, and never follow a redirect carrying a payment signature.
        const quote = await fetch(url,{method:'POST',body:options.body,headers,cache:'no-store',redirect:'error'});
        if (quote.status !== 402) return quote;
        const requirements = decode(quote.headers.get('PAYMENT-REQUIRED'));
        const accepted = validTerms(requirements);
        const trace = quote.headers.get('x-payment-trace-id');
        if (trace && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(trace)) headers['x-payment-trace-id'] = trace;
        if (!window.ethereum?.request) throw Error('Open this site in a browser with an EVM wallet such as Brave Wallet or MetaMask. No payment was made.');
        if (!window.confirm('Authorize one payment of 0.01 USDC on Base to '+payTo+' for the structured evidence packet shown? No approval or allowance. Your wallet will ask you to review the exact authorization.')) return quote;
        const chain = await window.ethereum.request({method:'eth_chainId'});
        if (Number(chain) !== 8453) throw Error('Select Base mainnet in your wallet, then retry. No payment was made.');
        const accounts = await window.ethereum.request({method:'eth_requestAccounts'});
        if (!address(accounts?.[0])) throw Error('No valid wallet account selected.');
        if (Number(await window.ethereum.request({method:'eth_chainId'})) !== 8453) throw Error('Wallet network changed. Nothing was signed.');
        const now = Math.floor(Date.now()/1000);
        const nonce = '0x'+Array.from(window.crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
        const authorization = {from:accounts[0],to:payTo,value:'10000',validAfter:String(now-5),validBefore:String(now+120),nonce};
        const typed = {types:{
          EIP712Domain:[{name:'name',type:'string'},{name:'version',type:'string'},{name:'chainId',type:'uint256'},{name:'verifyingContract',type:'address'}],
          TransferWithAuthorization:[{name:'from',type:'address'},{name:'to',type:'address'},{name:'value',type:'uint256'},{name:'validAfter',type:'uint256'},{name:'validBefore',type:'uint256'},{name:'nonce',type:'bytes32'}]
        },primaryType:'TransferWithAuthorization',domain:{name:'USD Coin',version:'2',chainId:8453,verifyingContract:asset},message:authorization};
        const signature = await window.ethereum.request({method:'eth_signTypedData_v4',params:[accounts[0],JSON.stringify(typed)]});
        if (!signatureOK(signature)) throw Error('This wallet did not provide a supported EOA signature. Nothing was submitted.');
        const proof = {x402Version:2,resource:requirements.resource,accepted,payload:{authorization,signature}};
        pending = {kind:'agenda-output-x402-recovery-v1',url,body:options.body,headers,proof:encode(proof),payer:accounts[0]};
        notifyPending();
      }
      const record = pending;
      // Reuse the exact proof, validated request and original trace. Do not
      // obtain another quote or authorization on error/expiry.
      const response = await fetch(url,{method:'POST',body:record.body,headers:{...record.headers,'PAYMENT-SIGNATURE':record.proof},cache:'no-store',redirect:'error'});
      if (!response.ok) throw Error('Payment/result not confirmed (HTTP '+response.status+'). Click Recover paid result using the same authorization. Do not pay again.');
      const result = await response.clone().json();
      const receipt = decode(response.headers.get('PAYMENT-RESPONSE'));
      if (receipt.success !== true || receipt.network !== 'eip155:8453' || !txHash(receipt.transaction) || !sameAddress(receipt.payer,record.payer) || result.error || result.result?.isError) {
        throw Error('The paid result or settlement receipt could not be confirmed. Recover using the same authorization.');
      }
      completed = {body:record.body,response:response.clone(),receipt,replayed:response.headers.get('x-payment-replayed') === '1'};
      pending = null;
      notifyPending();
      notifyReceipt(receipt,completed.replayed);
      return response;
    } catch(e) {
      if (pending && !String(e.message).includes('Do not pay again')) throw Error('Paid request is unresolved. Recover using the same authorization; do not pay again. '+e.message);
      throw e;
    } finally {busy = false;}
  }
  function restore(record) {
    verifyContext(url);
    if (busy || pending) throw Error('Recover the current request before importing another.');
    if (record?.kind !== 'agenda-output-x402-recovery-v1' || record.url !== url ||
      typeof record.body !== 'string' || record.body.length > 1048576 || !address(record.payer)) throw Error('Invalid recovery file.');
    const body = JSON.parse(record.body);
    if (!body || typeof body !== 'object' || Array.isArray(body) || JSON.stringify(body) !== record.body) throw Error('Invalid original request.');
    const proof = decode(record.proof);
    validTerms({x402Version:proof.x402Version,resource:proof.resource,accepts:[proof.accepted]});
    const a = proof.payload?.authorization;
    if (!sameAddress(a?.from,record.payer) || !sameAddress(a?.to,payTo) || a?.value !== '10000' ||
      !txHash(a?.nonce) || !signatureOK(proof.payload?.signature) ||
      !/^\d{1,20}$/.test(a?.validAfter) || !/^\d{1,20}$/.test(a?.validBefore) ||
      BigInt(a.validBefore)-BigInt(a.validAfter) !== 125n) throw Error('Invalid original authorization.');
    const headers = {'content-type':'application/json'};
    const trace = record.headers?.['x-payment-trace-id'];
    if (typeof trace === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(trace)) headers['x-payment-trace-id'] = trace;
    // No imported credentials, destination or arbitrary headers are used.
    pending = {kind:record.kind,url,body:record.body,headers,proof:record.proof,payer:record.payer};
    notifyPending();
    return pending.body;
  }
  return {paidFetch,restore,getPending:()=>pending};
}

export const OUTPUT_BROWSER_CHECKOUT_SCRIPT = `
// Wrangler's keepNames transform adds __name calls inside serialized functions.
 // These calls are naming-only; bind the helper locally across the runtime boundary.
var outputCheckout = (function(__name){return (${createOutputCheckout.toString()})({
  window:window, fetch:function(url,init){return fetch(url,init);},
  constants:${JSON.stringify({url:OUTPUT_CHECKOUT_URL,asset:BASE_USDC_CONTRACT,payTo:BASE_USDC_WALLET})},
  onPending:function(record){
    var button=document.getElementById('profile-paid');
    if(button) button.textContent=record?'Recover paid result — no new payment':'Check for $0.01 USDC';
    if(record) { var receipt=document.getElementById('output-checkout-receipt'); if(receipt) receipt.hidden=true; agendaShowRecovery(record); }
    else {
      var saved=document.getElementById('agenda-payment-recovery');
      if(saved) saved.remove();
    }
  },
  onReceipt:function(receipt,replayed){
    var status=document.getElementById('output-checkout-receipt');
    if(status) {
      status.hidden=false;
      status.textContent=(replayed?'Recovered result; no second charge. ':'Payment confirmed. ')+'Base transaction: '+receipt.transaction;
    }
  }
});})(function(target){return target;});
async function restoreOutputCheckout(event){
  var input=event.target, status=document.getElementById('profile-status');
  try {
    var file=input.files?.[0];
    if(!file || file.size>1100000) throw Error('Select the original private recovery JSON file (maximum 1.1 MB).');
    var body=outputCheckout.restore(JSON.parse(await file.text()));
    document.getElementById('profile-request').value=body;
    document.getElementById('profile-intake')?.updateFromJson?.();
    status.textContent='Original paid request restored. Review it, then click Recover paid result. No payment or request has been sent.';
  } catch(e) {status.textContent=e.message;}
  finally {input.value='';}
}
function agendaOutputPaidFetch(url, options, amount){
  return outputCheckout.paidFetch(url,{...options,headers:agendaTelemetryHeaders(url,options.headers)},amount);
}
`;
