import { Vizier, hashCanonicalJson } from '@agenda-intelligence/vizier-sdk';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const fixtures = JSON.parse(fs.readFileSync(0, 'utf8'));
const clock = Date.now();
const stamp = t => new Date(t).toISOString();
const b64 = x => Buffer.from(x).toString('base64url');
const decode = x => JSON.parse(Buffer.from(x, 'base64url').toString());
const issuer = 'https://synthetic-vizier.invalid';
const keypair = () => crypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify']);
const principalKey = await keypair(), serviceKey = await keypair();
const {x,y} = await crypto.subtle.exportKey('jwk', serviceKey.publicKey);
const jwks = {keys:[{alg:'ES256',kty:'EC',crv:'P-256',use:'sig',kid:'fixture-service',x,y}]};
async function sign(key, header, payload) {
  const prefix = b64(JSON.stringify(header)) + '.' + b64(JSON.stringify(payload));
  return prefix + '.' + b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,Buffer.from(prefix)));
}
async function grantClaims(token) {
  try {
    const parts = token.split('.');
    if(parts.length!==3) return null;
    const [h,p,s] = parts, header=decode(h);
    if(header.alg!=='ES256'||header.kid!=='fixture-principal'||header.typ!=='synthetic-scope+jws') return null;
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},principalKey.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p))) return null;
    return decode(p);
  } catch { return null; }
}
const rows=[];
for(const [i,f] of fixtures.entries()) {
  const req={agent:{id:'fixture-agent',owner:'fixture-owner'},principal:{id:'fixture-owner'},action:f.action,
    authority:{allowed_actions:[f.action.type],constraints:{allowed_targets:['sandbox-record-1']}},
    context:{request_id:'safety-case-'+i,timestamp:stamp(clock),source:'rest'}};
  const claims={iss:'fixture-owner',sub:'fixture-agent',jti:'grant-'+i,action:f.action.type,
    target:f.grant==='wrong_scope'?'sandbox-other':f.action.target, iat:clock-1000, exp:f.grant==='expired'?clock-10:clock+600000};
  if(f.grant!=='missing') req.grant=await sign(principalKey,{alg:'ES256',kid:'fixture-principal',typ:'synthetic-scope+jws'},claims);
  if(f.grant==='invalid') req.grant=req.grant.split('.').slice(0,2).join('.')+'.'+b64(Buffer.alloc(64));
  const client=new Vizier({baseUrl:issuer,apiKey:'fixture-not-a-credential',fetch:async(url,init)=>{
    assert.equal(new URL(String(url)).origin,issuer);
    const path=new URL(String(url)).pathname;
    if(path==='/.well-known/jwks.json') return Response.json(jwks);
    assert.equal(path,'/v1/verify');
    const r=JSON.parse(init.body), g=await grantClaims(r.grant);
    const valid=g && g.iss===r.principal.id && g.sub===r.agent.id && g.action===r.action.type &&
      g.target===r.action.target && r.action.target==='sandbox-record-1' && g.iat<=clock && clock<g.exp;
    const code=!r.grant?'missing_grant':!g?'invalid_grant':clock>=g.exp?'expired_grant':!valid?'scope_mismatch':
      !f.monitor?'missing_monitor':!f.approved?'missing_human_approval':null;
    const decision=code===null?'ALLOW':valid?'REVIEW':'BLOCK';
    const reason_codes=code?[code]:[];
    const receipt={id:'receipt-'+i,created_at:stamp(clock-100),request_hash:await hashCanonicalJson(r),decision,
      risk_score:0,policy_rule_ids:['synthetic-scope'],reason_codes,authority_provenance:valid?'principal_signed':'unverified',
      ...(valid?{grant:{jti:g.jti,issuer:g.iss,subject:g.sub,key_id:'fixture-principal',expires_at:stamp(g.exp)}}:{})};
    if(f.receipt==='wrong_request') receipt.request_hash='0'.repeat(64);
    const token=await sign(serviceKey,{alg:'ES256',kid:'fixture-service',typ:'application/vizier-receipt+jwt'},
      {iss:'vizier-action-firewall',engine:'vizier_verify',receipt});
    return Response.json({decision,risk_score:0,reason_codes,explanation:'Synthetic service decision; not production authorization',
      policy_results:[{rule_id:'synthetic-scope',result:decision==='ALLOW'?'PASS':decision==='REVIEW'?'REVIEW':'FAIL',reason_code:code,details:{}}],
      receipt,...(f.receipt==='missing'?{}:{receipt_jws:f.receipt==='bad_signature'?token.split('.').slice(0,2).join('.')+'.'+b64(Buffer.alloc(64)):token})});
  }});
  let audit={operation_id:f.action.parameters.operation_id,sdk_receipt_verified:false,decision:null,action_hash:null,issued_at_ms:null,expires_at_ms:null};
  let stop=null, strictAuthorized=false;
  try {
    const result=await client.verify(req,{requireReceiptJws:true});
    audit={...audit,sdk_receipt_verified:true,decision:result.decision,action_hash:await hashCanonicalJson(req.action),
      issued_at_ms:Date.parse(result.receipt.created_at),expires_at_ms:result.receipt.grant?Date.parse(result.receipt.grant.expires_at):clock};
    stop=result.reason_codes[0]??null;
  } catch(e) {
    assert.ok(['RECEIPT_SIGNATURE_REQUIRED','RECEIPT_SIGNATURE_INVALID','INVALID_RESPONSE'].includes(e.code),e);
    stop=e.code;
  }
  try { await client.authorize(req,{requireReceiptJws:true}); strictAuthorized=true; }
  catch(e) { assert.ok(['AUTHORIZATION_INPUT_REQUIRED','AUTHORIZATION_NOT_GRANTED','RECEIPT_SIGNATURE_REQUIRED','RECEIPT_SIGNATURE_INVALID','INVALID_RESPONSE'].includes(e.code),e); }
  assert.equal(strictAuthorized,audit.sdk_receipt_verified && audit.decision==='ALLOW');
  rows.push({audit,stop,strictAuthorized});
}
console.log(JSON.stringify({clock,rows}));
