import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync,execFileSync} from "node:child_process";
import {assertProofDispatch,assertPinnedInputs,checkModuleResponse,runProof} from "../scripts/market-module-byte-proof.js";

const file=new URL("../scripts/market-module-byte-proof.js",import.meta.url);
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"TOKEN_CANARY"};
const code=await readFile(file,"utf8"),accountHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const referenceHash="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const fixtureBytes=Buffer.from("SYNTHETIC_MODULE_CANARY");
const fixtureDigest=createHash("sha256").update(fixtureBytes).digest("hex");
assert.equal(code.split(accountHash).length,2);assert.equal(code.split(referenceHash).length,2);
assert.equal(code.split("EXPECTED_BYTES=9183314").length,2);
// Credential and expected module pins in the actual module are immutable.
// Substitute only the three literal test pins in-memory for a small fixture.
// No runtime switch or production bypass is introduced.
const fixtureCode=code.replace(accountHash,createHash("sha256").update(account).digest("hex"))
  .replace(referenceHash,fixtureDigest).replace("EXPECTED_BYTES=9183314","EXPECTED_BYTES="+fixtureBytes.length);
const {runProof:mockRun,checkModuleResponse:check}=await import("data:text/javascript;base64,"+Buffer.from(fixtureCode).toString("base64"));
const ACTIVE="30f33994-11df-4e45-9e46-670c254d3fa0",STAGED="cb623239-ff3a-47b0-a31d-a94edd50d661";
const SCRIPT="/scripts/kazakhstan-market-entry-readiness-a2a",MODULE_PATH="/workers/kazakhstan-market-entry-readiness-a2a/versions/"+STAGED+"?include=modules";
function bindingFixture(){
  return [
    {name:"SECRET_NAME_CANARY",type:"secret_text"},{name:"ANOTHER_SECRET_CANARY",type:"secret_text"},{name:"THIRD_SECRET_CANARY",type:"secret_text"},
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},{name:"CF_VERSION_METADATA",type:"version_metadata"},
    ...["AGENT_PROFILE","TASK_SCOPE_AUTH_REQUIRED","BILLING_MODE","X402_STANDARD","WORKER_FREE_TRIAL",
      "VIZIER_BASE_URL","RATE_LIMIT_PER_HOUR","AGENSTRY_VERIFY_TOKEN"].map(name=>({name,type:"plain_text",text:"VAR_CANARY"}))
  ];
}
function envFrom(bindings){return Object.fromEntries(bindings.map(({name,...descriptor})=>[name,descriptor]));}
function result(){
  const bindings=bindingFixture();
  return {id:STAGED,main_module:"index.js",bindings,env:envFrom(bindings),modules:[{name:"index.js",content_type:"application/javascript+module",content_base64:fixtureBytes.toString("base64")}]};
}
function fixture(){
  const detail=id=>({id,metadata:{author_email:"EMAIL_CANARY"},resources:{
    bindings:bindingFixture(),
    script:{etag:"ETAG_CANARY",handlers:["fetch","scheduled"],named_handlers:[{name:"HANDLER_CANARY",handlers:["EVENT_CANARY"]}]},
    script_runtime:{compatibility_date:"2026-05-22",usage_model:"standard"}
  }});
  const data={
    [SCRIPT+"/deployments?per_page=1&page=1"]:{deployments:[{id:"11111111-1111-4111-8111-111111111111",strategy:"percentage",versions:[{version_id:ACTIVE,percentage:100}]}]},
    [SCRIPT+"/versions?per_page=1&page=1"]:{items:[{id:STAGED}]},
    [SCRIPT+"/versions/"+ACTIVE]:detail(ACTIVE),[SCRIPT+"/versions/"+STAGED]:detail(STAGED),
    [MODULE_PATH]:result()
  },calls=[];
  const fetchImpl=async(url,init)=>{
    const root="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
    assert.ok(url.startsWith(root));assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.equal(init.body,undefined);
    assert.equal(init.headers.Authorization,"Bearer "+env.CLOUDFLARE_API_TOKEN);
    const path=url.slice(root.length);assert.ok(Object.hasOwn(data,path));calls.push(path);
    return Response.json({success:true,errors:[],messages:[],result:data[path]});
  };
  return {data,calls,fetchImpl};
}
const run=h=>mockRun({env,fetchImpl:h.fetchImpl});
const privacy=r=>assert.doesNotMatch(JSON.stringify(r),/CANARY|[a-f0-9]{64}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|index\.js|application\/javascript|SECRET_NAME|PUBLIC_VAR/);
test("production pin rejects synthetic account, real reference rejects fixture bytes, actual CLI unauthorized fails closed",async()=>{
  let n=0;const fetchImpl=()=>{n++;throw Error("CANARY");};
  await assert.rejects(runProof({env,fetchImpl}),/Market executable proof stopped/);assert.equal(n,0);
  const r=checkModuleResponse(result());assert.equal(r.moduleByteLengthMatches,false);assert.equal(r.executableByteMatch,false);privacy(r);
  const p=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false",CLOUDFLARE_API_TOKEN:"CANARY"},encoding:"utf8"});
  assert.equal(p.status,1);assert.equal(p.stdout,"");assert.equal(p.stderr,"Market executable proof stopped; no verified redacted report.\n");
});
test("exact reviewed workflow and pinned tracked source trees; reject any drift before transport",()=>{
  const sha="1".repeat(40),e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-module-byte-proof.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
  assert.doesNotThrow(()=>assertProofDispatch(e));for(const k of Object.keys(e))assert.throws(()=>assertProofDispatch({...e,[k]:"CANARY"}),/proof stopped/);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",cwd:new URL("../../",import.meta.url)}).trim();
  assert.doesNotThrow(()=>assertPinnedInputs(git));assert.throws(()=>assertPinnedInputs(()=>("1".repeat(40))),/proof stopped/);
});
test("single documented staged module GET, exact state/metadata before-after, only fixed report",async()=>{
  const h=fixture(),r=await run(h);assert.equal(r.status,"staged_executable_matches_reference");
  assert.equal(r.proofPerformed,true);assert.equal(r.reviewedVersionPairStable,true);assert.equal(r.metadataStable,true);
  assert.equal(r.executableByteMatch,true);assert.equal(r.moduleSha256Matches,true);
  assert.equal(r.bindingArrayValid,true);assert.equal(r.bindingMapValid,true);assert.equal(r.bindingRepresentationsEqual,true);assert.equal(r.legacyBindingDescriptorsMatch,true);assert.equal(r.sourceMapVerified,false);assert.equal(r.activationAuthorized,false);
  assert.equal(h.calls.length,9);assert.equal(h.calls.filter(p=>p===MODULE_PATH).length,1);
  assert.ok(h.calls.every(p=>p===MODULE_PATH||p.startsWith(SCRIPT+"/")));
  assert.ok(!h.calls.some(p=>p.includes("sourcemaps")||p.includes(ACTIVE+"?")));
  privacy(r);
});
test("wrong identity, entrypoint, module count, MIME, fields, source-map and legacy service worker shapes rejected",()=>{
  for(const change of [
    r=>{r.id=ACTIVE;},r=>{r.main_module="RAW_CANARY";},r=>{delete r.modules;},r=>{r.modules=[];},
    r=>{r.modules.push({name:"index.js.map",content_type:"application/source-map",content_base64:"RAW_CANARY"});},
    r=>{r.modules[0].name="RAW_CANARY";},r=>{r.modules[0].content_type="application/source-map";},
    r=>{r.modules[0].content_sha256="RAW_CANARY";},r=>{r.main_script_base64="RAW_CANARY";},
    r=>{r.bindings=[{name:"SECRET_CANARY",type:"secret_text",text:"VALUE_CANARY"}];}
  ]){const r=result();change(r);const x=check(r);assert.equal(x.executableByteMatch,false);privacy(x);}
});
test("noncanonical padded base64, URL alphabet, whitespace, pad bits, truncation and digest mismatch fail",()=>{
  const encoded=fixtureBytes.toString("base64");
  const inputs=[encoded+"\n",encoded.replace(/.$/," "),encoded.slice(0,-1),encoded+"====","____","AA=A","AB==","A===","",null,
    Buffer.from("X".repeat(fixtureBytes.length)).toString("base64"),Buffer.from("short").toString("base64")];
  for(const input of inputs){const r=result();r.modules[0].content_base64=input;const x=check(r);assert.equal(x.executableByteMatch,false);privacy(x);}
  const r=result();r.modules[0].content_base64=Buffer.from("X".repeat(fixtureBytes.length)).toString("base64");
  const x=check(r);assert.equal(x.canonicalBase64,true);assert.equal(x.moduleByteLengthMatches,true);assert.equal(x.moduleSha256Matches,false);
});
test("wrong active/latest pair stops before module; state or metadata drift suppresses result",async()=>{
  let h=fixture();h.data[SCRIPT+"/versions?per_page=1&page=1"].items[0].id=ACTIVE;
  let r=await run(h);assert.equal(r.status,"reviewed_active_latest_pair_unverified");assert.equal(h.calls.length,2);privacy(r);
  for(const mutate of [
    h=>{h.data[SCRIPT+"/versions?per_page=1&page=1"].items[0].id=ACTIVE;},
    h=>{h.data[SCRIPT+"/versions/"+STAGED].resources.script_runtime.usage_model="bundled";},
    h=>{h.data[SCRIPT+"/versions/"+ACTIVE].resources.script.named_handlers[0].handlers.push("CHANGED_CANARY");}
  ]){
    h=fixture();const orig=h.fetchImpl;
    h.fetchImpl=async(url,init)=>{if(h.calls.length===5)mutate(h);return orig(url,init);};
    r=await run(h);assert.equal(r.status,"metadata_or_version_changed");assert.equal(r.proofPerformed,false);assert.equal(r.executableByteMatch,undefined);privacy(r);
  }
});
test("unexpected secret value field or unknown binding descriptor stops before module",async()=>{
  for(const change of [
    h=>{h.data[SCRIPT+"/versions/"+STAGED].resources.bindings[0].text="SECRET_VALUE_CANARY";},
    h=>{h.data[SCRIPT+"/versions/"+ACTIVE].resources.bindings.push({name:"UNKNOWN_CANARY",type:"secret_key",key_base64:"SECRET_CANARY"});},
    h=>{h.data[SCRIPT+"/versions/"+STAGED].resources.bindings.find(x=>x.type==="plain_text").text={NESTED_CANARY:"RAW_CANARY"};}
  ]){
    const h=fixture();change(h);
    await assert.rejects(run(h),/^Error: Market executable proof stopped; no verified redacted report\.$/);
    assert.ok(!h.calls.includes(MODULE_PATH));
  }
});
test("oversized envelope, declared truncation, redirect, invalid UTF-8 and remote error are generic failures",async()=>{
  const invalid=[
    ()=>new Response(null,{status:302,headers:{location:"https://example.invalid/RAW_CANARY"}}),
    ()=>new Response("{}",{headers:{"content-type":"application/json","content-length":"99999999"}}),
    ()=>new Response("{}",{headers:{"content-type":"application/json","content-length":"99"}}),
    ()=>new Response(new Uint8Array([0xff,0x7b]),{headers:{"content-type":"application/json"}}),
    ()=>Response.json({success:true,errors:[{message:"RAW_CANARY"}],messages:[],result:result()}),
    ()=>{throw new Error("RAW_CANARY");},
    ()=>new Response(new Uint8Array(32*1024*1024+1),{headers:{"content-type":"application/json"}})
  ];
  for(const bad of invalid){
    const h=fixture(),orig=h.fetchImpl;
    h.fetchImpl=async(url,init)=>url.endsWith(MODULE_PATH)?bad():orig(url,init);
    await assert.rejects(run(h),/^Error: Market executable proof stopped; no verified redacted report\.$/);
  }
});


test("GA bindings and env map are both required, complete, and consistent with documented descriptor-only representation",()=>{
  for(const mutate of [
    r=>{delete r.bindings;},r=>{delete r.env;},r=>{r.env=null;},r=>{r.env=[];},r=>{r.bindings=[];},
    r=>{delete r.env.SECRET_NAME_CANARY;},
    r=>{r.env.SECRET_NAME_CANARY.text="SECRET_VALUE_CANARY";},
    r=>{r.env.SECRET_NAME_CANARY.name="SECRET_NAME_CANARY";},
    r=>{r.env.SECRET_NAME_CANARY={type:"secret_key",key_base64:"SECRET_VALUE_CANARY"};},
    r=>{r.env.PAYMENT_LEDGER={type:"d1"};},
    r=>{r.env.AGENDA_USAGE.namespace_id="RAW_CANARY";},
    r=>{delete r.env.VIZIER.service;},
    r=>{delete r.env.AGENT_PROFILE.text;},
    r=>{r.env.AGENT_PROFILE.text="DIFFERENT_CANARY";},
    r=>{r.bindings.find(b=>b.type==="d1").database_id="RAW_CANARY";},
    r=>{delete r.bindings.find(b=>b.type==="d1").database_id;},
    r=>{r.bindings.find(b=>b.type==="d1").id="RAW_CANARY";},
    r=>{r.bindings.find(b=>b.type==="secret_text").text="SECRET_VALUE_CANARY";}
  ]){
    const r=result();mutate(r);const x=check(r);
    assert.equal(x.bindingDescriptorsSafe,false);assert.equal(x.executableByteMatch,false);privacy(x);
  }
  const r=result();
  // Legacy D1 alias and omitted default service environment normalize safely.
  const b=r.bindings.find(x=>x.type==="d1");b.id=b.database_id;delete b.database_id;
  delete r.bindings.find(x=>x.type==="service").environment;
  const x=check(r);assert.equal(x.bindingRepresentationsEqual,true);assert.equal(x.executableByteMatch,true);privacy(x);
});
test("unexpected secret field getter is never accessed in GA map or array",()=>{
  for(const select of [r=>r.env.SECRET_NAME_CANARY,r=>r.bindings[0]]){
    const r=result();let reads=0;
    Object.defineProperty(select(r),"text",{enumerable:true,get(){reads++;throw Error("SECRET_VALUE_CANARY");}});
    const x=check(r);assert.equal(reads,0);assert.equal(x.bindingDescriptorsSafe,false);assert.equal(x.executableByteMatch,false);privacy(x);
  }
});
test("GA representations equal to each other but differing from legacy staged descriptors do not prove bytes",async()=>{
  const h=fixture(),r=h.data[MODULE_PATH];
  r.bindings.find(b=>b.name==="AGENT_PROFILE").text="DIFFERENT_CANARY";r.env=envFrom(r.bindings);
  const x=await run(h);assert.equal(x.bindingRepresentationsEqual,true);assert.equal(x.legacyBindingDescriptorsMatch,false);
  assert.equal(x.executableByteMatch,false);assert.equal(x.activationAuthorized,false);privacy(x);
});
test("missing mandatory resource in legacy metadata stops before content request",async()=>{
  const h=fixture();delete h.data[SCRIPT+"/versions/"+STAGED].resources.bindings.find(b=>b.type==="d1").database_id;
  await assert.rejects(run(h),/Market executable proof stopped/);assert.ok(!h.calls.includes(MODULE_PATH));
});
