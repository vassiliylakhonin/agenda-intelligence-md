import {Vizier, hashCanonicalJson} from '@agenda-intelligence/vizier-sdk';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const issuer='https://synthetic-vizier.invalid';
const now=Date.now();
const stamp=t=>new Date(t).toISOString();
const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const {x,y}=await crypto.subtle.exportKey('jwk',key.publicKey);
const jwks={keys:[{alg:'ES256',crv:'P-256',kid:'fixture',kty:'EC',use:'sig',x,y}]};
const canonical=(v)=>v===null||['string','number','boolean'].includes(typeof v)?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const b64=v=>Buffer.from(v).toString('base64url');
async function signedResponse(req,scenario){
 const decision=scenario==='review'?'REVIEW':scenario==='block'?'BLOCK':'ALLOW';
 const reason_codes=decision==='ALLOW'?[]:[decision==='BLOCK'?'FIXTURE_BLOCK':'FIXTURE_REVIEW'];
 const payload={type:'ACTION_AUTHORIZATION',version:1,id:'synthetic-receipt-'+req.context.request_id,issuer,issued_at:stamp(now-1000),expires_at:stamp(scenario==='expired'?now-10:now+600_000),covenant_id:req.covenant.id,covenant_hash:req.covenant.covenant_hash,request_hash:await hashCanonicalJson(req),action_hash:await hashCanonicalJson(req.action),evidence_hash:await hashCanonicalJson(req.evidence),signals_hash:await hashCanonicalJson(req.signals),decision,risk_score:0.1,policy_rule_ids:['fixture'],reason_codes};
 const prefix=b64(canonical({alg:'ES256',typ:'VIZIER-ACTION-AUTHORIZATION+JWS',kid:'fixture'}))+'.'+b64(canonical(payload));
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,Buffer.from(prefix));
 const token=prefix+'.'+b64(signature);
 if(scenario==='tampered') payload.action_hash='f'.repeat(64);
 return {decision,risk_score:0.1,reason_codes,explanation:'Synthetic signed fixture; no actual authorization',policy_results:[{rule_id:'fixture',result:decision==='ALLOW'?'PASS':decision==='BLOCK'?'FAIL':'REVIEW',reason_code:reason_codes[0]??null,details:{}}],authorization_receipt:{payload,token}};
}
function client(scenario){
 return new Vizier({baseUrl:issuer,apiKey:'synthetic-key',fetch:async(url,init)=>{
  const pathname=new URL(String(url)).pathname;
  if(pathname==='/.well-known/jwks.json')return Response.json(jwks);
  assert.equal(pathname,'/v1/authorizations');
  return Response.json(await signedResponse(JSON.parse(init.body),scenario));
 }});
}

// Each fixture corresponds to an intended action from the separately declared receipt stream.
// Signature checking uses SDK, transport and key are synthetic; there is NO real execution.
const fixtures=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const rows=[];
for (const [i,f] of fixtures.entries()) {
 const req={covenant:{id:'covenant-fixture',covenant_hash:'c'.repeat(64)},action:f.action,evidence:[],signals:[],context:{request_id:'fixture-request-'+i,timestamp:stamp(now),source:'rest'}};
 let audit={operation_id:f.operation_id,sdk_receipt_verified:false,decision:null,action_hash:null,issued_at_ms:null,expires_at_ms:null};
 try {
  const result=await client(f.scenario).authorizeCovenant(req);
  const p=result.authorization_receipt.payload;
  audit={...audit,sdk_receipt_verified:true,decision:result.decision,action_hash:p.action_hash,issued_at_ms:Date.parse(p.issued_at),expires_at_ms:Date.parse(p.expires_at)};
 } catch(error) { assert.equal(error.code,'INVALID_RESPONSE'); }
 rows.push(audit);
}
console.log(JSON.stringify({test_clock_ms:now,rows}));
