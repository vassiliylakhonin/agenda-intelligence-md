import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync,execFileSync} from "node:child_process";
import {assertProofDispatch,assertPinnedInputs,createRemainingProof} from "../scripts/remaining-stage-byte-proof.js";

const file=new URL("../scripts/remaining-stage-byte-proof.js",import.meta.url);
const hash=x=>createHash("sha256").update(x).digest("hex");
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"TOKEN_CANARY"};
const code=await readFile(file,"utf8"),accountHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const referenceHash="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const fixtureBytes=Buffer.from("SYNTHETIC_MODULE_CANARY");
for(const literal of [accountHash,referenceHash,"EXPECTED_BYTES=9183314"])assert.equal(code.split(literal).length,2);
const fixtureCode=code.replace(accountHash,hash(account)).replace(referenceHash,hash(fixtureBytes))
  .replace("EXPECTED_BYTES=9183314","EXPECTED_BYTES="+fixtureBytes.length);
const {createRemainingProof:mockCreate,runAllProofs:mockAll}=await import("data:text/javascript;base64,"+Buffer.from(fixtureCode).toString("base64"));
const {runProof:mockRun,checkModuleResponse:check}=mockCreate("critical-minerals-due-diligence");
const {runProof,checkModuleResponse}=createRemainingProof("critical-minerals-due-diligence");
const ACTIVE="f33057e8-1111-4111-8111-111111111111",STAGED="97b9981f-2222-4222-8222-222222222222";
const SCRIPT="/scripts/critical-minerals-due-diligence-a2a",MODULE_PATH="/workers/critical-minerals-due-diligence-a2a/versions/"+STAGED+"?include=modules";
const DEPLOY=SCRIPT+"/deployments?per_page=1&page=1",LATEST=SCRIPT+"/versions?per_page=1&page=1";
const config={fingerprint:"9".repeat(64),secretHash:hash(JSON.stringify(["SECRET_A_CANARY","SECRET_B_CANARY","SECRET_C_CANARY"]))};
const routes=[
  "/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
  "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
  "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
];
function bindingFixture(){
  return [
    {name:"SECRET_A_CANARY",type:"secret_text"},{name:"SECRET_B_CANARY",type:"secret_text"},{name:"SECRET_C_CANARY",type:"secret_text"},
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},{name:"CF_VERSION_METADATA",type:"version_metadata"},
    ...["AGENT_PROFILE","TASK_SCOPE_AUTH_REQUIRED","BILLING_MODE","X402_STANDARD","WORKER_FREE_TRIAL",
      "VIZIER_BASE_URL","RATE_LIMIT_PER_HOUR","AGENSTRY_VERIFY_TOKEN"].map(name=>({name,type:"plain_text",text:name==="AGENT_PROFILE"?"critical_minerals_due_diligence":"VAR_CANARY"}))
  ];
}
const mapFrom=bindings=>Object.fromEntries(bindings.map(({name,...rest})=>[name,rest]));
function result(){
  const bindings=bindingFixture();
  return {id:STAGED,main_module:"index.js",bindings,env:mapFrom(bindings),modules:[{name:"index.js",content_type:"application/javascript+module",content_base64:fixtureBytes.toString("base64")}]};
}
function detail(id){
  const stage=id===STAGED;
  return {id,metadata:{created_on:stage?"2026-12-29T13:43:26.123Z":"2026-12-25T17:21:50Z",source:stage?"api":"dash"},
    annotations:{"workers/message":stage?"Vizier ALLOW receipt vrf_df29178a-c4a0-4208-8531-f8391da745e9 src 45b86f3aa1b8":"Add secret: BASE_RPC_URL"},
    resources:{bindings:bindingFixture(),
      script:{handlers:["fetch","scheduled"],named_handlers:[...Array.from({length:79},(_,i)=>({name:"H"+i,handlers:["E"]})),{name:"DIRECT_V1_ROUTES",handlers:stage?[...routes,"/v1/middle-corridor/deal-risk"]:[...routes]}]},
      script_runtime:{compatibility_date:"2026-05-22",usage_model:"standard"}}};
}
function fixture(){
  const data={
    [DEPLOY]:{deployments:[{id:"11111111-1111-4111-8111-111111111111",strategy:"percentage",versions:[{version_id:ACTIVE,percentage:100}]}]},
    [LATEST]:{items:[{id:STAGED}]},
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
  return {data,calls,fetchImpl,verifyConfig:async()=>config};
}
const run=h=>mockRun({env,fetchImpl:h.fetchImpl,verifyConfig:h.verifyConfig});
const privacy=r=>assert.doesNotMatch(JSON.stringify(r),/CANARY|[a-f0-9]{64}|index\.js|application\/javascript|SECRET_[AB]/);
test("real pins reject synthetic account/module and unauthorized CLI",async()=>{
  let n=0;await assert.rejects(runProof({env,verifyConfig:async()=>config,fetchImpl:()=>{n++;throw Error();}}),/proof stopped/);assert.equal(n,0);
  assert.equal(checkModuleResponse(result(),STAGED).executableByteMatch,false);
  const p=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false",CLOUDFLARE_API_TOKEN:"CANARY"},encoding:"utf8"});
  assert.equal(p.status,1);assert.equal(p.stdout,"");assert.equal(p.stderr,"Remaining stage executable proof stopped; no verified redacted report.\n");
});
test("dispatch pins and git source trees",()=>{
  const sha="1".repeat(40),e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-stage-byte-proof.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
  assert.doesNotThrow(()=>assertProofDispatch(e));for(const k of Object.keys(e))assert.throws(()=>assertProofDispatch({...e,[k]:"CANARY"}),/proof stopped/);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",cwd:new URL("../../",import.meta.url)}).trim();
  assert.doesNotThrow(()=>assertPinnedInputs(git));assert.throws(()=>assertPinnedInputs(()=>("1".repeat(40))),/proof stopped/);
});
test("exact observed UUIDs, receipt, metadata, config and executable verified by one GA GET",async()=>{
  const h=fixture(),r=await run(h);
  assert.equal(r.status,"staged_executable_matches_reference");
  for(const k of ["executableByteMatch","proofPerformed","reviewedVersionPairStable","metadataStable","configurationStable","bindingRepresentationsEqual","legacyBindingDescriptorsMatch"])assert.equal(r[k],true);
  assert.equal(r.activeVersion,ACTIVE);assert.equal(r.stagedVersion,STAGED);
  assert.equal(r.descriptorComparison,"exact_reviewed_route_addition");assert.equal(r.sourceMapVerified,false);assert.equal(r.activationAuthorized,false);
  assert.equal(h.calls.length,9);assert.equal(h.calls.filter(x=>x===MODULE_PATH).length,1);privacy(r);
});
test("unexpected target, active traffic, latest identity reject before content",async()=>{
  for(const mutate of [h=>{h.data[LATEST].items[0].id=ACTIVE;},h=>{h.data[DEPLOY].deployments[0].versions[0].percentage=50;},h=>{h.data[LATEST].items[0].id="cccccccc-2222-4222-8222-222222222222";}]){
    const h=fixture();mutate(h);const r=await run(h);assert.equal(r.proofPerformed,false);assert.equal(h.calls.length,2);privacy(r);
  }
});
test("same prefix with wrong receipt, source, or creation second is rejected before code access",async()=>{
  for(const change of [d=>{d.annotations["workers/message"]="WRONG_CANARY";},d=>{d.metadata.created_on="2026-12-29T13:43:25Z";},d=>{d.metadata.source="dash";}]){
    const h=fixture();change(h.data[SCRIPT+"/versions/"+STAGED]);
    await assert.rejects(run(h),/proof stopped/);assert.ok(!h.calls.includes(MODULE_PATH));
  }
});
test("wrong binding, secret payload, handler or runtime change blocks proof",async()=>{
  for(const change of [
    d=>{d.resources.bindings[0].text="SECRET_CANARY";},
    d=>{d.resources.bindings[0].name="CHANGED_CANARY";},
    d=>{d.resources.bindings.find(b=>b.name==="AGENT_PROFILE").text="market";},
    d=>{d.resources.bindings.find(b=>b.name==="RATE_LIMIT_PER_HOUR").text="CHANGED_CANARY";},
    d=>{d.resources.script.named_handlers[0].handlers.push("BAD_CANARY");},
    d=>{d.resources.script_runtime.limits={cpu_ms:999};}
  ]){const h=fixture();change(h.data[SCRIPT+"/versions/"+STAGED]);await assert.rejects(run(h),/proof stopped/);assert.ok(!h.calls.includes(MODULE_PATH));}
});
test("wrong bytes or GA payload rejected with redacted report",()=>{
  for(const change of [
    r=>{r.id=ACTIVE;},r=>{r.modules[0].content_base64+="\n";},r=>{r.modules[0].content_base64=Buffer.from("X".repeat(fixtureBytes.length)).toString("base64");},
    r=>{r.modules.push({name:"index.js.map"});},r=>{delete r.env;},r=>{r.env.SECRET_A_CANARY.text="SECRET_CANARY";},
    r=>{r.env.AGENT_PROFILE.text="market";},r=>{r.main_script_base64="RAW_CANARY";}
  ]){const r=result();change(r);const x=check(r,STAGED);assert.equal(x.executableByteMatch,false);privacy(x);}
});
test("GA binding pair diverging from legacy metadata cannot prove bytes",async()=>{
  const h=fixture(),r=h.data[MODULE_PATH];r.bindings.find(x=>x.name==="RATE_LIMIT_PER_HOUR").text="OTHER_CANARY";r.env=mapFrom(r.bindings);
  const x=await run(h);assert.equal(x.legacyBindingDescriptorsMatch,false);assert.equal(x.executableByteMatch,false);privacy(x);
});
test("configuration or deployment drift after module read suppresses success",async()=>{
  let h=fixture(),n=0;h.verifyConfig=async()=>n++===0?config:{...config,fingerprint:"8".repeat(64)};
  let r=await run(h);assert.equal(r.status,"metadata_or_version_changed");assert.equal(r.proofPerformed,false);
  h=fixture();const orig=h.fetchImpl;h.fetchImpl=async(url,init)=>{if(h.calls.length===5)h.data[LATEST].items[0].id=ACTIVE;return orig(url,init);};
  r=await run(h);assert.equal(r.status,"metadata_or_version_changed");assert.equal(r.executableByteMatch,undefined);privacy(r);
});
test("oversized data, invalid UTF8, redirect, bad length, errors and malformed module responses fail closed",async()=>{
  for(const resp of [()=>new Response(null,{status:302,headers:{location:"https://example.invalid"}}),
    ()=>new Response("{}",{headers:{"content-type":"application/json","content-length":"99999999"}}),
    ()=>new Response("{}",{headers:{"content-type":"application/json","content-length":"99"}}),
    ()=>new Response(new Uint8Array([0xff,0x7b]),{headers:{"content-type":"application/json"}}),
    ()=>Response.json({success:true,errors:[{message:"CANARY"}],messages:[],result:result()})]){
    const h=fixture(),o=h.fetchImpl;h.fetchImpl=(url,init)=>url.endsWith(MODULE_PATH)?resp():o(url,init);
    await assert.rejects(run(h),/proof stopped/);
  }
});

const cases=[
  {target:"critical-minerals-due-diligence",active:"f33057e8",staged:"97b9981f",activeSecond:"2026-12-25T17:21:50Z",stagedSecond:"2026-12-29T13:43:26Z",receipt:"vrf_df29178a-c4a0-4208-8531-f8391da745e9",count:3},
  {target:"dual-use-technology-export",active:"9f174fb3",staged:"ccae2550",activeSecond:"2026-12-25T17:26:34Z",stagedSecond:"2026-12-29T13:46:09Z",receipt:"vrf_ae57e83a-4729-4d6a-a65e-138257866744",count:3},
  {target:"m2m-escrow-arbiter",active:"0340aabd",staged:"6308a8ae",activeSecond:"2026-12-25T17:31:06Z",stagedSecond:"2026-12-29T13:48:25Z",receipt:"vrf_9a3bdda0-a8f1-423c-857f-6911db50063c",count:2}
];
function allFixture(){
 const entries=[],configs={};
 for(const p of cases){
  const h=fixture(),active=p.active+ACTIVE.slice(8),staged=p.staged+STAGED.slice(8);
  const old=h.data[SCRIPT+"/versions/"+ACTIVE],next=h.data[SCRIPT+"/versions/"+STAGED];
  old.id=active;next.id=staged;old.metadata.created_on=p.activeSecond;next.metadata.created_on=p.stagedSecond;
  next.annotations["workers/message"]="Vizier ALLOW receipt "+p.receipt+" src 45b86f3aa1b8";
  h.data[DEPLOY].deployments[0].versions[0].version_id=active;h.data[LATEST].items[0].id=staged;
  const ga=h.data[MODULE_PATH];ga.id=staged;
  for(const r of [old.resources,next.resources,ga]){
    r.bindings.find(x=>x.name==="AGENT_PROFILE").text=p.target.replaceAll("-","_");
    if(p.count===2)r.bindings=r.bindings.filter(x=>x.name!=="SECRET_C_CANARY");
  }
  ga.env=mapFrom(ga.bindings);
  configs[p.target]={fingerprint:"9".repeat(64),secretHash:hash(JSON.stringify(ga.bindings.filter(x=>x.type==="secret_text").map(x=>x.name).sort()))};
  for(const [path,data] of Object.entries(h.data))entries.push([path.replace("critical-minerals-due-diligence",p.target).replace(ACTIVE,active).replace(STAGED,staged),data]);
 }
 const data=Object.fromEntries(entries),calls=[];
 const fetchImpl=async(url,init)=>{
  const root="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
  assert.ok(url.startsWith(root));assert.equal(init.method,"GET");assert.equal(init.body,undefined);
  const path=url.slice(root.length);assert.ok(Object.hasOwn(data,path));calls.push(path);
  return Response.json({success:true,errors:[],messages:[],result:data[path]});
 };
 return {data,calls,fetchImpl,verifyConfigFor:async target=>configs[target]};
}
test("all three immutable targets use independent exact receipt, profile binding count and GA GET",async()=>{
  const h=allFixture(),r=await mockAll({env,fetchImpl:h.fetchImpl,verifyConfigFor:h.verifyConfigFor});
  assert.equal(r.status,"all_three_staged_executables_match");assert.equal(r.reports.length,3);
  assert.ok(r.reports.every(x=>x.executableByteMatch&&x.configurationStable&&x.activationAuthorized===false));
  assert.equal(h.calls.length,27);assert.equal(h.calls.filter(x=>x.includes("?include=modules")).length,3);privacy(r);
  for(const p of cases){assert.equal(r.reports.find(x=>x.target===p.target).stagedVersion,p.staged+STAGED.slice(8));}
  assert.throws(()=>createRemainingProof("cis-secondary-sanctions"),/proof stopped/);
  assert.throws(()=>createRemainingProof("corridor-sanctions-assistant"),/proof stopped/);
});
test("wrong-target receipt and binding count never yield all-three proof but other read-only checks continue",async()=>{
 const h=allFixture(),p=cases[1],stage=p.staged+STAGED.slice(8);const script="/scripts/"+p.target+"-a2a";
 h.data[script+"/versions/"+stage].annotations["workers/message"]="Vizier ALLOW receipt "+cases[0].receipt+" src 45b86f3aa1b8";
 let r=await mockAll({env,fetchImpl:h.fetchImpl,verifyConfigFor:h.verifyConfigFor});
 assert.equal(r.status,"one_or_more_unverified");
 assert.equal(r.reports.find(x=>x.target===p.target).proofPerformed,false);
 assert.equal(r.reports.filter(x=>x.executableByteMatch).length,2);
 assert.ok(!h.calls.includes("/workers/"+p.target+"-a2a/versions/"+stage+"?include=modules"));privacy(r);
});
