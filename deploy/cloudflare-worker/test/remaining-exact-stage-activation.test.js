import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {createRemainingActivation} from "../scripts/remaining-exact-stage-activation.js";
import {requestHash} from "../scripts/vizier-gated-deploy.js";

const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const root=new URL("../scripts/",import.meta.url);
const file=new URL("remaining-exact-stage-activation.js",root);
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"CF_TOKEN_CANARY"};
const accountHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const fixtureBytes=Buffer.from("SYNTHETIC_MODULE_CANARY"),fixtureDigest=createHash("sha256").update(fixtureBytes).digest("hex");
const encoded=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
const accountPin=s=>{assert.equal(s.split(accountHash).length,2);return s.replace(accountHash,createHash("sha256").update(account).digest("hex"));};
// In-memory test-only account and byte reference substitutions in the exact
// reviewed diagnostic modules. All remaining logic and transport are real
// code with an injected offline HTTP fixture, no runtime bypass in deployed code.
const stageCode=await readFile(new URL("four-worker-version-stage.js",root),"utf8");
const diagCode=await readFile(new URL("market-version-diagnostics.js",root),"utf8");
const proofCode=await readFile(new URL("remaining-stage-byte-proof.js",root),"utf8");
const realDigest="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const proofFixture=accountPin(proofCode).replace(realDigest,fixtureDigest).replace("EXPECTED_BYTES=9183314","EXPECTED_BYTES="+fixtureBytes.length);
let code=accountPin(await readFile(file,"utf8"));
const stageFixture=stageCode.replaceAll(accountHash,createHash("sha256").update(account).digest("hex"))
  .replace('"./deploy-all.js"',JSON.stringify(new URL("deploy-all.js",root).href))
  .replace('"./vizier-gated-deploy.js"',JSON.stringify(new URL("vizier-gated-deploy.js",root).href));
code=code.replace('"./four-worker-version-stage.js"',JSON.stringify(encoded(stageFixture)))
  .replace('"./remaining-stage-byte-proof.js"',JSON.stringify(encoded(proofFixture)))
  .replace('"./vizier-gated-deploy.js"',JSON.stringify(new URL("vizier-gated-deploy.js",root).href));
const {createRemainingActivation:makeFixtureActivation}=await import(encoded(code));
const profiles=[["critical-minerals-due-diligence","f33057e8-0be7-4e89-9382-64c84fe320d8","97b9981f-75e8-4f12-a566-7d689561a83d","2026-12-25T17:21:50","2026-12-29T13:43:26","vrf_df29178a-c4a0-4208-8531-f8391da745e9",3,52533100177],["dual-use-technology-export","9f174fb3-a4f9-43d3-bf1e-ab02d677f110","ccae2550-a17f-4d99-aa92-5389783ccac8","2026-12-25T17:26:34","2026-12-29T13:46:09","vrf_ae57e83a-4729-4d6a-a65e-138257866744",3,52533609191],["m2m-escrow-arbiter","0340aabd-1847-4d0d-a189-0f4969410784","6308a8ae-9490-4490-9848-3df2bba7f7b8","2026-12-25T17:31:06","2026-12-29T13:48:25","vrf_9a3bdda0-a8f1-423c-857f-6911db50063c",2,52534047584]];
for(const [target,ACTIVE,STAGED,activeSecond,stagedSecond,HISTORICAL,count] of profiles){
const {assertActivationDispatch,exactActivationRequest,assertByteProof}=createRemainingActivation(target);
const {runExactActivation:run}=makeFixtureActivation(target);
const names=JSON.parse("["+diagCode.split("const LOCAL_BUNDLE_REFERENCE = new Set([")[1].split("]);")[0]+"]").filter(n=>n!=="verifyMiddleCorridorWithVizier");
assert.equal(names.length,80);
const route="/v1/middle-corridor/deal-risk";
const routes=[route,"/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure","/v1/agentic-interaction/trust",
  "/v1/gulf-maritime/exposure","/v1/market-entry/readiness","/v1/agent-output/verification","/v1/agent-output/pre-action-check",
  "/v1/critical-minerals/due-diligence","/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"];

const OLD_DEPLOY="11111111-1111-4111-8111-111111111111",NEW_DEPLOY="22222222-2222-4222-8222-222222222222";
const RECEIPT="vrf_33333333-3333-4333-8333-333333333333";
const worker=target+"-a2a",script="/scripts/"+worker,origin="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
const MODULE_PATH="/workers/"+worker+"/versions/"+STAGED+"?include=modules",VIZIER="https://vizier.vassiliy-lakhonin.workers.dev/v1/verify";
const COMMIT="a0382fb64c7993cb29e0713b31634873b1ea7578",grant="SYNTHETIC_GRANT_CANARY",apiKey="VIZIER_TOKEN_CANARY";
const dispatch={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-exact-stage-activation.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:COMMIT,REVIEWED_SHA:COMMIT,GITHUB_WORKFLOW_SHA:COMMIT,CONFIRM_ACTIVATION:"true",EXCLUSIVE_CHANGE_WINDOW:"true",CONFIRMED_STAGE:STAGED,CONFIRMED_TARGET:target};
const vars=Object.fromEntries([...source.split("[env."+target+".vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,name,value])=>[name,JSON.parse(value)]));
function fixture(){
  const bindingRows=[
    {name:"SECRET_A_CANARY",type:"secret_text"},{name:"SECRET_B_CANARY",type:"secret_text"},...(count===3?[{name:"SECRET_C_CANARY",type:"secret_text"}]:[]),
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},{name:"CF_VERSION_METADATA",type:"version_metadata"},
    ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
  ];
  const metadata=(id,staged)=>({id,metadata:{created_on:staged?stagedSecond+".100Z":activeSecond+".100Z",source:staged?"api":"dash"},
    annotations:{"workers/message":staged?"Vizier ALLOW receipt "+HISTORICAL+" src 45b86f3aa1b8":"Add secret: BASE_RPC_URL"},
    resources:{bindings:structuredClone(bindingRows),script:{etag:staged?"STAGED_ETAG_CANARY":"ACTIVE_ETAG_CANARY",handlers:["fetch","scheduled"],
      named_handlers:names.map(name=>({name,handlers:name==="DIRECT_V1_ROUTES"?(staged?[...routes]:routes.filter(r=>r!==route)):[]}))},
      script_runtime:{compatibility_date:"2026-05-22",usage_model:"standard",limits:{cpu_ms:30000}}}});
  const dep=(id,version)=>({id,strategy:"percentage",versions:[{version_id:version,percentage:100}]});
  const data={
    [script+"/deployments?per_page=1&page=1"]:{deployments:[dep(OLD_DEPLOY,ACTIVE)]},
    [script+"/versions?per_page=1&page=1"]:{items:[{id:STAGED}]},
    [script+"/versions/"+ACTIVE]:metadata(ACTIVE,false),[script+"/versions/"+STAGED]:metadata(STAGED,true),
    [MODULE_PATH]:{id:STAGED,main_module:"index.js",bindings:structuredClone(bindingRows),env:Object.fromEntries(bindingRows.map(({name,...p})=>[name,p])),
      modules:[{name:"index.js",content_type:"application/javascript+module",content_base64:fixtureBytes.toString("base64")}]},
    [script+"/schedules"]:{schedules:[{cron:"17 * * * *"}]},
    ["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]:[{hostname:target+".agendamcp.dpdns.org",zone_name:"agendamcp.dpdns.org",enabled:true,previews_enabled:false}],
    [script+"/routes?show_zonename=true"]:[],[script+"/subdomain"]:{enabled:true,previews_enabled:true},
    [script+"/settings"]:{compatibility_date:"2026-05-22",compatibility_flags:[],bindings:structuredClone(bindingRows)},
    ["/workers/"+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]},
    ["/services/"+worker]:{default_environment:{environment:"production",script:{tags:["fixture","cf:service=agenda-intelligence-a2a","cf:environment="+target]}}}
  };
  const calls=[],h={data,calls,waits:[],gate:null,post:null,onGate:null,onPost:null};
  h.fetchImpl=async(url,init)=>{
    calls.push({url,method:init.method});
    assert.equal(init.redirect,"error");
    if(url===VIZIER){
      assert.equal(init.method,"POST");assert.equal(init.headers.Authorization,"Bearer "+apiKey);
      h.gate=JSON.parse(init.body);if(h.onGate)h.onGate(h);
      const p=h.gate,now=Date.now();
      const response={decision:"ALLOW",risk_score:0,reason_codes:[],explanation:"fixture",policy_results:[{rule_id:"fixture",result:"PASS",reason_code:null,details:{}}],receipt:{
        id:RECEIPT,created_at:new Date(now).toISOString(),request_hash:requestHash(p),decision:"ALLOW",risk_score:0,
        policy_rule_ids:["fixture"],reason_codes:[],authority_provenance:"principal_signed",grant:{issuer:p.principal.id,subject:p.agent.id,expires_at:new Date(now+300000).toISOString()}
      }};
      return Response.json(h.gateResponse?h.gateResponse(response):response);
    }
    assert.ok(url.startsWith(origin));assert.equal(init.headers.Authorization,"Bearer "+env.CLOUDFLARE_API_TOKEN);
    const path=url.slice(origin.length);
    if(init.method==="POST"){
      assert.equal(path,script+"/deployments");h.post=JSON.parse(init.body);
      if(h.onPost)return h.onPost(h);
      const d=dep(NEW_DEPLOY,STAGED);data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:{"workers/message":h.post.annotations["workers/message"]}};
      // Acknowledgement omits annotations; independent GET must carry them.
      return Response.json({success:true,errors:[],messages:[],result:d});
    }
    assert.equal(init.method,"GET");assert.equal(init.body,undefined);assert.ok(Object.hasOwn(data,path));
    return Response.json({success:true,errors:[],messages:[],result:data[path],...(path.startsWith("/domains/records?")?{result_info:{count:1,page:0,per_page:5,total_count:40,total_pages:1}}:{})});
  };
  return h;
}
const execute=h=>run({source,env:{...env,...dispatch},commit:COMMIT,grant,apiKey,fetchImpl:h.fetchImpl,sleep:async(ms)=>{h.waits.push(ms);if(h.onWait)h.onWait(ms,h);}});
const writes=h=>h.calls.filter(x=>x.method==="POST"&&x.url!==VIZIER);
const postCount=h=>h.calls.filter(x=>x.method==="POST").length;
test("exact immutable workflow/owner confirmation and exact hashed request parameters",()=>{
  const e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-exact-stage-activation.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:COMMIT,REVIEWED_SHA:COMMIT,GITHUB_WORKFLOW_SHA:COMMIT,CONFIRM_ACTIVATION:"true",EXCLUSIVE_CHANGE_WINDOW:"true",CONFIRMED_STAGE:STAGED,CONFIRMED_TARGET:target};
  assert.doesNotThrow(()=>assertActivationDispatch(e));
  for(const k of Object.keys(e))assert.throws(()=>assertActivationDispatch({...e,[k]:"CANARY"}),/stopped before mutation/);
  const p=exactActivationRequest(COMMIT,grant,OLD_DEPLOY);
  assert.equal(p.action.target,"worker:"+worker);assert.equal(p.action.type,"deploy_worker");
  assert.equal(p.action.parameters.staged_version_id,STAGED);assert.equal(p.action.parameters.expected_active_version_id,ACTIVE);
  assert.equal(p.action.parameters.expected_active_deployment_id,OLD_DEPLOY);assert.equal(p.action.parameters.module_sha256,realDigest);
  assert.equal(p.action.parameters.git_commit,COMMIT);assert.equal(p.action.parameters.operation,"activate_reviewed_staged_version");
  assert.notEqual(requestHash(p),requestHash({...p,action:{...p.action,parameters:{...p.action.parameters,staged_version_id:ACTIVE}}}));
  const cli=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false"},encoding:"utf8"});
  assert.equal(cli.status,1);assert.equal(cli.stdout,"");assert.match(cli.stderr,/stopped before mutation/);
});
test("actual combined offline guards permit exactly one direct 100-percent deployment of reviewed stage",async()=>{
  const h=fixture(),r=await execute(h);
  assert.equal(r.status,"exact_reviewed_stage_activated");assert.equal(r.activeAt100Percent,true);assert.equal(r.sourceMapVerified,false);
  assert.equal(r.historicalReceiptReauthenticated,false);assert.equal(r.authorityProvenance,"principal_signed");assert.equal(r.deploymentReceiptAnnotationVerified,true);
  assert.equal(writes(h).length,1);assert.equal(postCount(h),2);
  assert.deepEqual(h.post,{strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],annotations:{"workers/message":"Vizier ALLOW receipt "+RECEIPT+" activate reviewed staged version"}});
  assert.equal(h.gate.action.parameters.staged_version_id,STAGED);assert.equal(h.gate.action.parameters.expected_active_deployment_id,OLD_DEPLOY);
  assert.equal(h.gate.action.parameters.module_sha256,realDigest);
  assert.equal(h.calls.filter(x=>x.url.endsWith(MODULE_PATH)).length,1);
  assert.equal(h.calls.filter(x=>x.method==="GET"&&x.url.endsWith("/deployments/"+NEW_DEPLOY)).length,1);
  assert.ok(h.calls.every(x=>!x.url.includes("force=")&&!x.url.includes("sourcemaps")));
  assert.equal(r.deploymentId,NEW_DEPLOY);assert.equal(r.activeVersion,STAGED);assert.equal(r.createAcknowledgment,"acknowledged");
  assert.doesNotMatch(JSON.stringify(r),/CANARY|[a-f0-9]{64}/);
});
test("wrong route delta, byte digest, secret or historical provenance stops before any POST",async()=>{
  for(const mutate of [
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers.find(n=>n.name==="DIRECT_V1_ROUTES").handlers=routes.filter(r=>r!==route);},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers.find(n=>n.name==="DIRECT_V1_ROUTES").handlers.push("/other");},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers.find(n=>n.name==="handleRequest").handlers.push("fetch");},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers[0].unknown_policy="CANARY";},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers[0].name=h.data[script+"/versions/"+STAGED].resources.script.named_handlers[1].name;},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.named_handlers[0].handlers=["fetch","fetch"];},
    h=>{h.data[MODULE_PATH].modules[0].content_base64=Buffer.from("X".repeat(fixtureBytes.length)).toString("base64");},
    h=>{h.data[script+"/versions/"+STAGED].annotations["workers/message"]="RAW_CANARY";},
    h=>{h.data[script+"/versions/"+STAGED].metadata.created_on="2026-12-29T12:55:16Z";},
    h=>{h.data[script+"/versions/"+ACTIVE].metadata.source="api";},
    h=>{h.data[script+"/versions/"+STAGED].resources.bindings[0].name="DIFFERENT_CANARY";},
    h=>{h.data[script+"/schedules"].schedules=[];},
    h=>{h.data[script+"/versions?per_page=1&page=1"].items[0].id=ACTIVE;}
  ]){
    const h=fixture();mutate(h);await assert.rejects(execute(h));
    assert.equal(postCount(h),0);
  }
});
test("Vizier refusal, stripped parameters/receipt hash, stale receipt, old receipt and expired delegation prevent activation",async()=>{
  for(const mutate of [
    r=>{r.decision="BLOCK";r.receipt.decision="BLOCK";return r;},
    r=>{r.receipt.request_hash="0".repeat(64);return r;},
    r=>{r.receipt.created_at=new Date(Date.now()-180000).toISOString();return r;},
    r=>{r.receipt.id=HISTORICAL;return r;},
    r=>{r.receipt.authority_provenance="legacy";return r;},
    r=>{r.receipt.grant.expires_at=new Date(Date.now()-1000).toISOString();return r;},
    r=>{r.receipt.grant.expires_at=new Date(Date.now()+900000).toISOString();return r;}
  ]){
    const h=fixture();h.gateResponse=mutate;await assert.rejects(execute(h));
    assert.equal(postCount(h),1);assert.equal(writes(h).length,0);
  }
});
test("metadata or predecessor drift during fresh receipt prevents activation",async()=>{
  for(const mutate of [
    h=>{h.data[script+"/schedules"].schedules.push({cron:"0 * * * *"});},
    h=>{h.data[script+"/deployments?per_page=1&page=1"].deployments[0].id=NEW_DEPLOY;},
    h=>{h.data[script+"/versions/"+STAGED].resources.script.etag="CHANGED_CANARY";},
    h=>{h.data[script+"/settings"].bindings[0].name="CHANGED_CANARY";},
    h=>{h.data[script+"/settings"].tags=["CHANGED_CANARY"];},
    h=>{h.data[script+"/settings"].observability={enabled:true};}
  ]){
    const h=fixture();h.onGate=mutate;await assert.rejects(execute(h));assert.equal(postCount(h),1);assert.equal(writes(h).length,0);
  }
});
test("ambiguous activation, unexpected returned version, post-state or metadata drift never retries or rolls back",async()=>{
  for(const mutate of [
    ()=>{throw Error("RAW_CANARY");},
    ()=>Response.json({success:true,errors:[],messages:[],result:{id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:ACTIVE,percentage:100}]}}),
    ()=>Response.json({success:true,errors:[],messages:[],result:{id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]}}),
    h=>{const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};h.data[script+"/schedules"].schedules=[];return Response.json({success:true,errors:[],messages:[],result:d});}
  ]){
    const h=fixture();h.onPost=mutate;
    if(mutate.toString().includes("schedules")){const r=await execute(h);assert.equal(r.status,"activation_receipt_confirmed_post_config_unverified");assert.equal(r.nonVersionedMetadataStable,false);assert.equal(r.activeAt100Percent,undefined);}else await assert.rejects(execute(h),/outcome unconfirmed; inspect read-only deployment history, do not retry/);
    assert.equal(writes(h).length,1);assert.equal(postCount(h),2);
  }
});
test("malformed diagnostic reports or byte proof cannot stand in for actual evidence",()=>{
  assert.throws(()=>assertByteProof({executableByteMatch:true}),/stopped before mutation/);
});

test("imported activation entry point rejects missing explicit dispatch confirmation before GET or POST",async()=>{
  const h=fixture();
  await assert.rejects(run({source,env,commit:COMMIT,grant,apiKey,fetchImpl:h.fetchImpl}),/stopped before mutation/);
  assert.equal(h.calls.length,0);
});

test("fresh receipt annotation must be independently read from exact deployment; absent/conflicting evidence never retries",async()=>{
  for(const mode of ["absent","conflicting","wrong-id","wrong-stage","ack-conflicting"]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      const independent={...structuredClone(d),source:"api",created_on:new Date().toISOString(),annotations:{"workers/message":h.post.annotations["workers/message"]}};
      if(mode==="absent")delete independent.annotations;
      if(mode==="conflicting")independent.annotations["workers/message"]="RAW_CANARY";
      if(mode==="wrong-id")independent.id=OLD_DEPLOY;
      if(mode==="wrong-stage")independent.versions[0].version_id=ACTIVE;
      h.data[script+"/deployments/"+NEW_DEPLOY]=independent;
      if(mode==="ack-conflicting")d.annotations={"workers/message":"RAW_CANARY"};
      return Response.json({success:true,errors:[],messages:[],result:d});
    };
    await assert.rejects(execute(h),/outcome unconfirmed; inspect read-only deployment history, do not retry/);
    assert.equal(writes(h).length,1);
    assert.equal(h.calls.filter(x=>x.method==="GET"&&x.url.endsWith("/deployments/"+NEW_DEPLOY)).length,mode==="ack-conflicting"?0:mode==="absent"?6:1);
  }
});

test("Corridor domain completeness and unknown settings are fail-closed before any POST",async()=>{
  for(const change of [
    h=>{h.data[script+"/settings"].UNKNOWN_CANARY="RAW_CANARY";},
    h=>{h.data[script+"/settings"].bindings[0].text="SECRET_CANARY";},
    h=>{h.data[script+"/settings"].observability={UNKNOWN_CANARY:"RAW_CANARY"};},
    h=>{h.data[script+"/settings"].exports={UNKNOWN_CANARY:"RAW_CANARY"};}
  ]){
    const h=fixture();change(h);await assert.rejects(execute(h));assert.equal(postCount(h),0);
  }
  for(const info of [undefined,{count:1,page:0},{count:2,page:0,per_page:5},{count:1,page:2,per_page:5}]){
    const h=fixture(),orig=h.fetchImpl;
    h.fetchImpl=async(url,init)=>{
      const r=await orig(url,init);
      if(url.includes("/domains/records?")){const body=await r.json();return Response.json({...body,result_info:info});}
      return r;
    };
    await assert.rejects(execute(h));assert.equal(postCount(h),0);
  }
});
test("post action settings drift outside old selected fingerprint is ambiguous, not success or retry",async()=>{
  const h=fixture();
  h.onPost=h=>{
    const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
    h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
    h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
    h.data[script+"/settings"].tags=["CHANGED_CANARY"];
    return Response.json({success:true,errors:[],messages:[],result:d});
  };
  assert.equal((await execute(h)).status,"activation_receipt_confirmed_post_config_unverified");
  assert.equal(writes(h).length,1);
});

test("known historical stage annotation may appear after activation, unrelated annotation change cannot",async()=>{
  for(const valid of [true,false,"unexpected-tag"]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
      h.data[script+"/settings"].annotations={"workers/message":valid?"Vizier ALLOW receipt "+HISTORICAL+" src 45b86f3aa1b8":"RAW_CANARY"};
      if(valid==="unexpected-tag")h.data[script+"/settings"].annotations["workers/tag"]="RAW_CANARY";
      return Response.json({success:true,errors:[],messages:[],result:d});
    };
    if(valid===true)assert.equal((await execute(h)).status,"exact_reviewed_stage_activated");
    else assert.equal((await execute(h)).status,"activation_receipt_confirmed_post_config_unverified");
    assert.equal(writes(h).length,1);
  }
});

test("lost or malformed POST acknowledgement is independently resolved by one GET of exact new receipt",async()=>{
  for(const response of [()=>{throw Error("RAW_CANARY");},()=>new Response("bad",{status:502}),()=>Response.json({success:true,errors:[],messages:[],result:null})]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
      return response();
    };
    const r=await execute(h);assert.equal(r.status,"exact_reviewed_stage_activated");assert.equal(r.createAcknowledgment,"unconfirmed");
    assert.equal(writes(h).length,1);assert.equal(r.deploymentReceiptAnnotationVerified,true);
  }
});
test("ambiguous POST cannot be accepted on a stale timestamp or different source even with matching receipt",async()=>{
  for(const mode of ["wrong-source","stale-time"]){
    const h=fixture();h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:mode==="wrong-source"?"dash":"api",created_on:mode==="stale-time"?new Date(Date.now()-60000).toISOString():new Date().toISOString(),annotations:h.post.annotations};
      throw Error("RAW_CANARY");
    };
    await assert.rejects(execute(h),/outcome unconfirmed/);assert.equal(writes(h).length,1);
  }
});

test("exact fresh activation settings annotation is accepted, unrelated extra tag is not",async()=>{
  for(const extra of [false,true]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
      h.data[script+"/settings"].annotations={...h.post.annotations,"workers/triggered_by":"deployment",...(extra?{"workers/tag":"RAW_CANARY"}:{})};
      return Response.json({success:true,errors:[],messages:[],result:d});
    };
    if(extra)assert.equal((await execute(h)).status,"activation_receipt_confirmed_post_config_unverified");
    else assert.equal((await execute(h)).status,"exact_reviewed_stage_activated");
    assert.equal(writes(h).length,1);
  }
});


test("fully annotated deployment list is accepted without detail; conflicting list cannot use detail fallback",async()=>{
  for(const conflict of [false,true]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],source:"api",created_on:new Date().toISOString(),annotations:{"workers/message":conflict?"RAW_CANARY":h.post.annotations["workers/message"]}};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      return Response.json({success:true,errors:[],messages:[],result:{id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]}});
    };
    if(conflict)await assert.rejects(execute(h),/outcome unconfirmed/);
    else assert.equal((await execute(h)).status,"exact_reviewed_stage_activated");
    assert.equal(writes(h).length,1);
    assert.equal(h.calls.filter(x=>x.method==="GET"&&x.url.endsWith("/deployments/"+NEW_DEPLOY)).length,0);
  }
});

test("post-read lag resolves exact predecessor then one new deployment, without another POST",async()=>{
  const h=fixture();
  h.onPost=h=>Response.json({success:true,errors:[],messages:[],result:{id:NEW_DEPLOY}});
  h.onWait=(ms,h)=>{
    if(ms===2000){
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
    }
  };
  const r=await execute(h);
  assert.equal(r.status,"exact_reviewed_stage_activated");
  assert.equal(r.createAcknowledgment,"unconfirmed");
  assert.equal(r.readOnlyObservationAttempts,3);
  assert.deepEqual(h.waits,[1000,2000]);assert.equal(writes(h).length,1);
  assert.equal(postCount(h),2);
});
test("single attempted write with prolonged stale predecessor exits with allowlisted reason and bounded GET delays",async()=>{
  const h=fixture();h.onPost=()=>{throw Error("RAW_CANARY");};
  await assert.rejects(execute(h),e=>e.reason==="predecessor_still_visible"&&/outcome unconfirmed/.test(e.message)&&!e.message.includes("CANARY"));
  assert.deepEqual(h.waits,[1000,2000,4000,8000,12000]);
  assert.equal(writes(h).length,1);assert.equal(postCount(h),2);
});
test("partial ACK does not weaken exact receipt or stable configuration",async()=>{
  for(const ack of [null,{}, {id:NEW_DEPLOY}, {strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],annotations:null}]){
    const h=fixture();
    h.onPost=h=>{
      const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
      h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
      return Response.json({success:true,errors:[],messages:[],result:ack});
    };
    const r=await execute(h);assert.equal(r.status,"exact_reviewed_stage_activated");assert.equal(r.createAcknowledgment,"unconfirmed");
    assert.equal(r.readOnlyObservationAttempts,1);assert.equal(writes(h).length,1);assert.deepEqual(h.waits,[]);
  }
});
test("contradictory ACK or provider state stops immediately despite successful later state",async()=>{
 for(const mode of ["ack_wrong_id","ack_wrong_receipt","unexpected_active","latest_changed","receipt_wrong"]){
   const h=fixture(),other="44444444-4444-4444-8444-444444444444";
   h.onPost=h=>{
     const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
     const reply={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
     if(mode==="ack_wrong_id")reply.id=other;
     if(mode==="ack_wrong_receipt")reply.annotations={"workers/message":"RAW_CANARY"};
     if(mode==="unexpected_active")d.versions=[{version_id:other,percentage:100}];
     if(mode==="latest_changed")h.data[script+"/versions?per_page=1&page=1"].items=[{id:other}];
     if(mode==="receipt_wrong")d.annotations={"workers/message":"RAW_CANARY"};
     h.data[script+"/deployments?per_page=1&page=1"]={deployments:[d]};
     return Response.json({success:true,errors:[],messages:[],result:reply});
   };
   await assert.rejects(execute(h),e=>["post_ack_id_conflict","post_ack_conflict","unexpected_active_deployment","latest_version_changed","receipt_conflict"].includes(e.reason));
   assert.equal(writes(h).length,1);assert.deepEqual(h.waits,[]);
 }
});
test("temporary unavailable GET and absent fresh annotation reconcile only once exact evidence arrives",async()=>{
  const h=fixture(),path=script+"/deployments?per_page=1&page=1";
  h.onPost=h=>{
    const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
    h.data[path]={deployments:[d]};
    h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString()};
    return Response.json({success:true,errors:[],messages:[],result:d});
  };
  const orig=h.fetchImpl;let blocked=false;
  h.fetchImpl=async(url,init)=>{
    if(h.post&&!blocked&&init.method==="GET"&&url.endsWith(path)){blocked=true;return new Response("bad",{status:503});}
    return orig(url,init);
  };
  h.onWait=(ms,h)=>{
    if(ms===2000)h.data[script+"/deployments/"+NEW_DEPLOY].annotations=h.post.annotations;
  };
  const r=await execute(h);assert.equal(r.status,"exact_reviewed_stage_activated");assert.equal(r.readOnlyObservationAttempts,3);
  assert.deepEqual(h.waits,[1000,2000]);assert.equal(writes(h).length,1);
});
test("replacement after observing candidate ID fails closed even with same exact receipt",async()=>{
  const h=fixture(),other="44444444-4444-4444-8444-444444444444",path=script+"/deployments?per_page=1&page=1";
  h.onPost=h=>{
    const d={id:NEW_DEPLOY,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}]};
    h.data[path]={deployments:[d]};
    h.data[script+"/deployments/"+NEW_DEPLOY]={...d,source:"api",created_on:new Date().toISOString()};
    return Response.json({success:true,errors:[],messages:[],result:{}});
  };
  h.onWait=(_,h)=>{
    const d={id:other,strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],source:"api",created_on:new Date().toISOString(),annotations:h.post.annotations};
    h.data[path]={deployments:[d]};
  };
  await assert.rejects(execute(h),e=>e.reason==="observed_deployment_changed");
  assert.equal(writes(h).length,1);assert.deepEqual(h.waits,[1000]);
});

}
test("reject unreviewed target",()=>{for(const name of ["cis-secondary-sanctions","market-entry","output",undefined,"__proto__"])assert.throws(()=>createRemainingActivation(name),/stopped before mutation/);});

