import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync,execFileSync} from "node:child_process";
import {assertProofDispatch,assertPinnedInputs,checkModuleResponse,runProof} from "../scripts/corridor-stage-byte-proof.js";

const file=new URL("../scripts/corridor-stage-byte-proof.js",import.meta.url);
const hash=x=>createHash("sha256").update(x).digest("hex");
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"TOKEN_CANARY"};
const code=await readFile(file,"utf8"),accountHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const referenceHash="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const fixtureBytes=Buffer.from("SYNTHETIC_MODULE_CANARY");
for(const literal of [accountHash,referenceHash,"EXPECTED_BYTES=9183314"])assert.equal(code.split(literal).length,2);
const fixtureCode=code.replace(accountHash,hash(account)).replace(referenceHash,hash(fixtureBytes))
  .replace("EXPECTED_BYTES=9183314","EXPECTED_BYTES="+fixtureBytes.length);
const {runProof:mockRun,checkModuleResponse:check}=await import("data:text/javascript;base64,"+Buffer.from(fixtureCode).toString("base64"));
const ACTIVE="adf69f83-1111-4111-8111-111111111111",STAGED="c1ac4373-2222-4222-8222-222222222222";
const SCRIPT="/scripts/corridor-sanctions-assistant-a2a",MODULE_PATH="/workers/corridor-sanctions-assistant-a2a/versions/"+STAGED+"?include=modules";
const DEPLOY=SCRIPT+"/deployments?per_page=1&page=1",LATEST=SCRIPT+"/versions?per_page=1&page=1";
const config={fingerprint:"9".repeat(64),secretHash:hash(JSON.stringify(["SECRET_A_CANARY","SECRET_B_CANARY"]))};
const routes=[
  "/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
  "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
  "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
];
function bindingFixture(){
  return [
    {name:"SECRET_A_CANARY",type:"secret_text"},{name:"SECRET_B_CANARY",type:"secret_text"},
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},{name:"CF_VERSION_METADATA",type:"version_metadata"},
    ...["AGENT_PROFILE","TASK_SCOPE_AUTH_REQUIRED","BILLING_MODE","X402_STANDARD","WORKER_FREE_TRIAL",
      "VIZIER_BASE_URL","RATE_LIMIT_PER_HOUR","AGENSTRY_VERIFY_TOKEN"].map(name=>({name,type:"plain_text",text:name==="AGENT_PROFILE"?"corridor_sanctions_assistant":"VAR_CANARY"}))
  ];
}
const mapFrom=bindings=>Object.fromEntries(bindings.map(({name,...rest})=>[name,rest]));
function result(){
  const bindings=bindingFixture();
  return {id:STAGED,main_module:"index.js",bindings,env:mapFrom(bindings),modules:[{name:"index.js",content_type:"application/javascript+module",content_base64:fixtureBytes.toString("base64")}]};
}
function detail(id){
  const stage=id===STAGED;
  return {id,metadata:{created_on:stage?"2026-12-29T12:54:16.123Z":"2026-12-25T05:47:34Z",source:stage?"api":"wrangler"},
    annotations:{"workers/message":stage?"Vizier ALLOW receipt vrf_834e480e-77ac-44e8-83e1-5f7f47a8a6c2 src 45b86f3aa1b8":"Vizier ALLOW receipt vrf_2998dc09-db89-4ad2-8e57-bc278b791ad7 src a4059f8196ed"},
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
  assert.equal(p.status,1);assert.equal(p.stdout,"");assert.equal(p.stderr,"Corridor executable proof stopped; no verified redacted report.\n");
});
test("dispatch pins and git source trees",()=>{
  const sha="1".repeat(40),e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/corridor-stage-byte-proof.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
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
  for(const change of [d=>{d.annotations["workers/message"]="WRONG_CANARY";},d=>{d.metadata.created_on="2026-12-29T12:54:15Z";},d=>{d.metadata.source="dash";}]){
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
