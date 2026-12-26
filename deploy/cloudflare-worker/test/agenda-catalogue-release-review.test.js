import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { requestHash } from "../scripts/vizier-gated-deploy.js";
import {
  AGENDA_WORKER, CATALOGUE_BASE, CATALOGUE_HEAD, CURRENT_REVIEWED_VERSION, REVIEWED_CHANGES,
  classifyCatalogueSource, reviewSnapshotDigest, reviewVersionDigest, runOfflineCatalogueReview,
  prepareOfflineUploadPlan, runOfflineUploadOnlyReview, sourceMapSemanticDigest
} from "../scripts/agenda-catalogue-release-review.js";

const newVersion = "11111111-1111-4111-8111-111111111111";
const oldDeployment = "22222222-2222-4222-8222-222222222222";
const newDeployment = "33333333-3333-4333-8333-333333333333";
const account = "a".repeat(32), fakeGrant = "fixture-owner-grant";
const code = Buffer.from("export class CorridorResearchWorkflow {}\nexport default {fetch(){return new Response('fixture')}}");
const moduleSet = {
  main_module:"research-entry.js",
  modules:[{name:"research-entry.js",content_type:"application/javascript+module",content_base64:code.toString("base64")}],
  sha256:createHash("sha256").update(code).digest("hex")
};
const plain = name=>({name,type:"plain_text",text:"fixture-"+name});
const bindings = [
  {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"fixture-kv"},
  plain("AGENSTRY_VERIFY_TOKEN"),{name:"AGENT_CARD_SIGNING_KEY",type:"secret_text"},
  plain("AGENT_PROFILE"),plain("BILLING_MODE"),{name:"CF_VERSION_METADATA",type:"version_metadata"},
  {name:"PAYMENT_LEDGER",type:"d1",id:"fixture-ledger-id"},plain("RATE_LIMIT_PER_HOUR"),
  {name:"RESEARCH_AI",type:"ai"},plain("RESEARCH_DAILY_JOB_LIMIT"),
  {name:"RESEARCH_DB",type:"d1",id:"fixture-research-id"},plain("RESEARCH_ENABLED"),
  {name:"RESEARCH_WORKFLOW",type:"workflow",workflow_name:"fixture-workflow",class_name:"CorridorResearchWorkflow"},
  {name:"STATS_TOKEN",type:"secret_text"},plain("TASK_SCOPE_AUTH_REQUIRED"),
  {name:"VIZIER",type:"service",service:"vizier",environment:"production"},
  plain("VIZIER_BASE_URL"),plain("WORKER_FREE_TRIAL"),plain("X402_STANDARD")
];
const version = id=>({id,main_module:"research-entry.js",compatibility_date:"2026-05-22",
  compatibility_flags:[],bindings:structuredClone(bindings)});
const deployment = (id,versionId)=>({id,strategy:"percentage",versions:[{version_id:versionId,percentage:100}]});
const nonversioned = {
  domains:[{hostname:"agendamcp.dpdns.org",enabled:true,custom_domain:true,previews_enabled:false}],
  schedules:[{cron:"17 * * * *"}],
  script_settings:{observability:{enabled:true,redact_query_string:false},tags:[]},
  subdomain:{enabled:true,previews_enabled:true}
};
function scenario({decision="ALLOW",modify=()=>{},modifyInput=()=>{},receiptMismatch=false}={}) {
  const original = {version:version(CURRENT_REVIEWED_VERSION),
    deployment:deployment(oldDeployment,CURRENT_REVIEWED_VERSION),nonversioned:structuredClone(nonversioned)};
  const updated = {version:version(newVersion),deployment:deployment(newDeployment,newVersion),nonversioned:structuredClone(nonversioned)};
  const calls = []; let promoted=false,readCount=0;
  const args = {
    accountId:account,metadata:{commit:CATALOGUE_HEAD,dirty:false},grant:fakeGrant,apiKey:"fixture-key",
    moduleSet:structuredClone(moduleSet),before:structuredClone(original),sourceChanges:structuredClone(REVIEWED_CHANGES),
    approvedSnapshotDigest:reviewSnapshotDigest(nonversioned),approvedVersionDigest:reviewVersionDigest(original.version),
    approvedBundleDigest:"123456789abc",
    vizierFetch:async (_url,init)=>{
      const request=JSON.parse(init.body);
      calls.push({kind:"vizier"});
      assert.equal(request.action.target,"worker:"+AGENDA_WORKER);
      assert.equal(request.action.parameters.git_commit,CATALOGUE_HEAD);
      assert.deepEqual(request.authority.constraints.allowed_targets,["worker:"+AGENDA_WORKER]);
      assert.equal(request.grant,fakeGrant);
      return Response.json({decision,risk_score:0,reason_codes:[],explanation:"Synthetic review",
        policy_results:[{rule_id:"fixture.policy",result:decision==="ALLOW"?"PASS":"REVIEW",reason_code:null,details:{}}],
        receipt:{id:"vrf_fixture",created_at:new Date().toISOString(),request_hash:receiptMismatch?"f".repeat(64):requestHash(request),
          decision,risk_score:0,policy_rule_ids:["fixture.policy"],reason_codes:[],authority_provenance:"principal_signed",
          grant:{jti:"fixture",key_id:"fixture",issuer:request.principal.id,subject:request.agent.id,
            expires_at:new Date(Date.now()+600_000).toISOString()}}});
    },
    transport:async req=>{
      calls.push(structuredClone(req));
      let response;
      switch(req.kind){
      case "read_snapshot": response=structuredClone(promoted?updated:original);readCount++;break;
      case "create_version": response={id:newVersion};break;
      case "read_version":response=version(newVersion);break;
      case "read_module_hash":response=moduleSet.sha256;break;
      case "promote_version":promoted=true;response=structuredClone(updated.deployment);break;
      default:throw new Error("unexpected transport call");
      }
      return modify(req,response,readCount) ?? response;
    }
  };
  modifyInput(args);
  return {calls,run:()=>runOfflineCatalogueReview(args)};
}
const writes = calls=>calls.filter(c=>c.method==="POST").map(c=>c.kind);

test("source review exactly matches seven recorded blobs, no skip for ordinary/manual release",()=>{
  const input={event:"push",intent:true,base:CATALOGUE_BASE,changes:structuredClone(REVIEWED_CHANGES)};
  assert.equal(classifyCatalogueSource(input),"exact_catalogue_candidate");
  assert.equal(classifyCatalogueSource({...input,event:"workflow_dispatch"}),"normal_output");
  assert.equal(classifyCatalogueSource({...input,intent:false}),"normal_output");
  for(const invalid of [
    {...input,base:"0".repeat(40)}, {...input,changes:null}, {...input,event:"pull_request"},
    {...input,changes:{...input.changes,"deploy/cloudflare-worker/src/payment-ledger.js":["M","wrong"]}},
    {...input,changes:{...input.changes,"deploy/cloudflare-worker/src/index.js":["M","wrong"]}}
  ])assert.equal(classifyCatalogueSource(invalid),"halt");
});
test("existing Vizier ALLOW gates only fixed new version and exact 100% promotion",async()=>{
  const s=scenario(); const result=await s.run();
  assert.equal(result.status,"simulated_deployed");assert.equal(result.production_enabled,false);
  assert.equal(s.calls[0].kind,"vizier");assert.deepEqual(writes(s.calls),["create_version","promote_version"]);
  const [upload,promote]=s.calls.filter(c=>c.method==="POST");
  assert.equal(upload.path,"/accounts/"+account+"/workers/workers/"+AGENDA_WORKER+"/versions?deploy=false");
  assert.equal(upload.body.deploy,false);assert.equal(upload.body.bindings.length,19);
  for(const entry of upload.body.bindings){
    assert.deepEqual(entry,{name:entry.name,type:"inherit",version_id:CURRENT_REVIEWED_VERSION});
  }
  assert.equal(upload.body.env,undefined);
  assert.equal(upload.body.annotations["workers/message"],"Vizier ALLOW receipt vrf_fixture src 123456789abc");
  assert.equal(promote.path,"/accounts/"+account+"/workers/scripts/"+AGENDA_WORKER+"/deployments");
  assert.deepEqual(promote.body.versions,[{version_id:newVersion,percentage:100}]);
  assert.ok(s.calls.every(c=>!["PATCH","PUT","DELETE"].includes(c.method)));
});
for(const decision of ["REVIEW","BLOCK"]){
  test("unchanged Vizier gate stops "+decision,async()=>{
    const s=scenario({decision});const result=await s.run();
    assert.equal(result.status,"stopped");assert.deepEqual(writes(s.calls),[]);
  });
}
test("bad receipt hash, missing grant, wrong commit and dirty source fail before writes",async()=>{
  for(const options of [
    {receiptMismatch:true},{modifyInput:a=>a.grant=""},{modifyInput:a=>a.metadata.commit="b".repeat(40)},
    {modifyInput:a=>a.metadata.dirty=true},{modifyInput:a=>a.sourceChanges={}},
    {modifyInput:a=>a.moduleSet.sha256="0".repeat(64)}
  ]){
    const s=scenario(options);await assert.rejects(s.run());assert.deepEqual(writes(s.calls),[]);
  }
});
test("versioned and nonversioned preconditions refuse unknown or changed configuration",async()=>{
  for(const mutate of [
    (s)=>s.nonversioned.schedules[0].cron="18 * * * *",
    (s)=>s.nonversioned.domains[0].enabled=false,
    (s)=>s.nonversioned.script_settings.tags=["cf:service=changed"],
    (s)=>s.nonversioned.script_settings.observability.redact_query_string=true,
    (s)=>delete s.nonversioned.domains,
    (s)=>s.deployment.versions[0].percentage=50,
    (s)=>s.version.bindings[0].namespace_id="wrong",
    (s)=>s.version.bindings.pop(),
    (s)=>s.version.bindings.find(b=>b.name==="VIZIER").environment="preview",
    (s)=>s.version.bindings.find(b=>b.type==="secret_text").text="fixture-must-not-be-read",
    (s)=>s.version.unknown_configuration=true,
    (s)=>s.version.exports={Something:{type:"durable-object"}}
  ]){
    const s=scenario({modify:(req,response)=>{if(req.kind==="read_snapshot")mutate(response);}});
    await assert.rejects(s.run());assert.deepEqual(writes(s.calls),[]);
  }
});
test("invalid upload response, changed binding, mismatched module and concurrent drift halt before promotion",async()=>{
  const mutations=[
    (req,r)=>req.kind==="create_version"?{id:"bad"}:r,
    (req,r)=>req.kind==="create_version"?{id:CURRENT_REVIEWED_VERSION}:r,
    (req,r)=>{if(req.kind==="read_version")r.bindings[0].namespace_id="wrong";return r;},
    (req,r)=>req.kind==="read_module_hash"?"wrong":r,
    (req,r,n)=>{if(req.kind==="read_snapshot"&&n===2)r.nonversioned.schedules[0].cron="18 * * * *";return r;},
    (req,r,n)=>{if(req.kind==="read_snapshot"&&n===2)r.deployment.id=newDeployment;return r;}
  ];
  for(const modify of mutations){
    const s=scenario({modify});await assert.rejects(s.run());assert.deepEqual(writes(s.calls),["create_version"]);
  }
});
test("observed additional source-map module is a hard blocker, not silently dropped",async()=>{
  const s=scenario({modifyInput:a=>a.moduleSet.modules.push({
    name:"research-entry.js.map",content_type:"application/source-map",
    content_base64:Buffer.from('{"version":3}').toString("base64")
  })});
  await assert.rejects(s.run());
  assert.deepEqual(writes(s.calls),[]);
});
test("wrong or changed final promotion result never reports success or retries",async()=>{
  for(const modify of [
    (req,r)=>{if(req.kind==="promote_version")r.versions[0].percentage=50;return r;},
    (req,r,n)=>{if(req.kind==="read_snapshot"&&n===3)r.nonversioned.script_settings.tags=["changed"];return r;}
  ]){
    const s=scenario({modify});await assert.rejects(s.run());assert.deepEqual(writes(s.calls),["create_version","promote_version"]);
  }
});
test("actual CLI and review workflow cannot reach live transport",()=>{
  const command=new URL("../scripts/agenda-catalogue-release-review.js",import.meta.url);
  const p=spawnSync(process.execPath,[command.pathname,"--deploy"],{env:{...process.env,CLOUDFLARE_API_TOKEN:"fixture",VIZIER_API_KEY:"fixture"},encoding:"utf8"});
  assert.equal(p.status,2);assert.match(p.stderr,/REVIEW_ONLY/);
  const workflow=readFileSync(new URL("../../../.github/workflows/agenda-catalogue-release-review.yml",import.meta.url),"utf8");
  assert.match(workflow,/pull_request:/);
  assert.doesNotMatch(workflow,/^\s*(push|workflow_dispatch|environment|secrets):/m);
  const output=readFileSync(new URL("../../../.github/workflows/deploy-agent-output-verification.yml",import.meta.url),"utf8");
  assert.match(output,/deploy\/cloudflare-worker\/src\/\*\*/);
  assert.doesNotMatch(output,/agenda-catalogue-release-review/);
});

test("GA probe fixture uses exactly one fixed official GET, emits only bounded assertions", async () => {
  const {reviewGaReadCapability} = await import("../scripts/agenda-catalogue-release-review.js");
  const sentinel = "PRIVATE-FIXTURE-SENTINEL";
  const body = {success:true,errors:[],result:{...version(CURRENT_REVIEWED_VERSION),
    author_email:sentinel,env:{VALUE:sentinel},modules:[...moduleSet.modules,
      {name:"research-entry.js.map",content_type:"application/source-map",
        content_base64:Buffer.from(JSON.stringify({version:3,sources:[sentinel],mappings:"AAAA"})).toString("base64")}]}};
  const calls=[];
  const result=await reviewGaReadCapability({accountId:account,fixtureTransport:async req=>{
    calls.push(req); return {status:200,body};
  }});
  assert.deepEqual(calls,[{method:"GET",url:"https://api.cloudflare.com/client/v4/accounts/"+account+
    "/workers/workers/"+AGENDA_WORKER+"/versions/"+CURRENT_REVIEWED_VERSION+"?include=modules%2Csourcemaps",redirect:"error"}]);
  assert.deepEqual(result,{mode:"offline_fixture",status:"fixture_shape_pass",liveCapabilityVerified:false,
    reviewedVersionMatches:true,bindingNameTypesMatch:true,bindingCount:19,
    mainModuleShapeMatches:true,sourceMapShapeMatches:true,sourceMapSemanticsVerified:false,deploymentReady:false});
  assert.equal(JSON.stringify(result).includes(sentinel),false);
});
test("GA probe fails closed on missing transport, path injections, error bodies and malformed source", async () => {
  const {reviewGaReadCapability} = await import("../scripts/agenda-catalogue-release-review.js");
  const blocked={mode:"offline_fixture",status:"blocked",liveCapabilityVerified:false};
  assert.deepEqual(await reviewGaReadCapability({accountId:account}),blocked);
  let called=false;
  assert.deepEqual(await reviewGaReadCapability({accountId:"/evil",fixtureTransport:async()=>{called=true;}}),blocked);
  assert.equal(called,false);
  const clean = () => ({status:200,body:{success:true,errors:[],result:{...version(CURRENT_REVIEWED_VERSION),
    modules:[...moduleSet.modules,{name:"research-entry.js.map",content_type:"application/source-map",
      content_base64:Buffer.from(JSON.stringify({version:3,sources:["fixture"],mappings:"AAAA"})).toString("base64")}]}}});
  for (const change of [
    r=>{r.status=302;},r=>{r.status=403;},r=>{r.body.success=false;},
    r=>{r.body.errors=[{message:"PRIVATE-FIXTURE-SENTINEL"}];},
    r=>{r.body.result.id=newVersion;},r=>{r.body.result.bindings.pop();},
    r=>{r.body.result.bindings.find(b=>b.type==="secret_text").text="PRIVATE-FIXTURE-SENTINEL";},
    r=>{r.body.result.modules.pop();},r=>{r.body.result.modules.push(r.body.result.modules[1]);},
    r=>{r.body.result.modules[1]={...r.body.result.modules[1],content_base64:"bad"};},
    r=>{r.body.result.modules[1]={...r.body.result.modules[1],content_base64:Buffer.from("invalid").toString("base64")};},
    r=>{r.body.result.compatibility_flags=["changed"];},
  ]) {
    const fixture=clean(); change(fixture);
    assert.deepEqual(await reviewGaReadCapability({accountId:account,fixtureTransport:async()=>fixture}),blocked);
  }
  assert.deepEqual(await reviewGaReadCapability({accountId:account,fixtureTransport:async()=>{throw Error("PRIVATE-FIXTURE-SENTINEL");}}),blocked);
});

const uploadFixtureMap={version:3,sourceRoot:"",sources:["a.js","b.js"],names:["symbol","other"],
  sourcesContent:["fixture a","fixture b"],mappings:"AAAAA,CCAAC;ADAA"};
const uploadFixtureCode=Buffer.from("export class CorridorResearchWorkflow {}\nexport default {fetch(){return new Response('/workflow-catalogue')}}");
function fixtureUploadModules(map=uploadFixtureMap,js=uploadFixtureCode){
  return [{name:"research-entry.js",content_type:"application/javascript+module",content_base64:js.toString("base64")},
    {name:"research-entry.js.map",content_type:"application/source-map",content_base64:Buffer.from(JSON.stringify(map)).toString("base64")}];
}
function uploadFixtureScenario({decision="ALLOW",mutate=()=>{},modifyInput=()=>{},receiptMismatch=false}={}){
  const before={version:version(CURRENT_REVIEWED_VERSION),deployment:deployment(oldDeployment,CURRENT_REVIEWED_VERSION),
    nonversioned:{...structuredClone(nonversioned),subdomain:{enabled:true,previews_enabled:false},
    workflow:{name:"agenda-corridor-research",className:"CorridorResearchWorkflow",worker:AGENDA_WORKER,
      successRetentionSeconds:86400,errorRetentionSeconds:86400,scheduledTriggers:[]}}};
  before.version.bindings.find(b=>b.name==="RESEARCH_WORKFLOW").workflow_name="agenda-corridor-research";
  const calls=[];
  const args={metadata:{commit:CATALOGUE_HEAD,dirty:false},sourceChanges:structuredClone(REVIEWED_CHANGES),
    before:structuredClone(before),modules:fixtureUploadModules(),accountId:account,grant:fakeGrant,
    vizierFixture:async request=>{
      calls.push({kind:"vizier",request:structuredClone(request)});
      return {decision,risk_score:0,reason_codes:[],explanation:"Synthetic upload review",
        policy_results:[{rule_id:"fixture.policy",result:decision==="ALLOW"?"PASS":"REVIEW",reason_code:null,details:{}}],
        receipt:{id:"vrf_fixture",created_at:new Date().toISOString(),request_hash:receiptMismatch?"f".repeat(64):requestHash(request),
          decision,risk_score:0,policy_rule_ids:["fixture.policy"],reason_codes:[],authority_provenance:"principal_signed",
          grant:{issuer:request.principal.id,subject:request.agent.id,expires_at:new Date(Date.now()+600_000).toISOString()}}};
    },
    transport:async req=>{
      calls.push(structuredClone(req));
      let response;
      if(req.kind==="read_snapshot") response=structuredClone(before);
      else if(req.kind==="create_version_fixture")response={id:newVersion};
      else if(req.kind==="read_candidate_fixture"){
        const returnedMap={...uploadFixtureMap};delete returnedMap.sourcesContent;
        response={...structuredClone(before.version),id:newVersion,urls:[],modules:fixtureUploadModules(returnedMap)};
      } else throw new Error("Unexpected call");
      return mutate(req,response,calls)??response;
    }};
  args.approval={mode:"offline_fixture",operation:"upload_version_only_no_promotion",
    planSha256:prepareOfflineUploadPlan(args).planSha256};
  modifyInput(args);
  return {calls,args,run:()=>runOfflineUploadOnlyReview(args)};
}

test("upload-only fixture binds exact owner review, target, commit, code and both map digests to Vizier receipt",async()=>{
  const s=uploadFixtureScenario();const r=await s.run();
  assert.deepEqual(r,{status:"simulated_upload_verified",production_enabled:false,promotion_enabled:false,
    active_version_preserved:true,source_map_semantic_fixture_verified:true});
  assert.deepEqual(writes(s.calls),["create_version_fixture"]);
  const q=s.calls.find(c=>c.kind==="vizier").request;
  const p=q.action.parameters,plan=prepareOfflineUploadPlan(s.args);
  assert.equal(q.action.target,"worker:"+AGENDA_WORKER);
  assert.equal(p.git_commit,CATALOGUE_HEAD);
  for(const key of ["code_sha256","source_map_sha256","source_map_semantic_sha256","active_version_sha256","nonversioned_sha256","active_deployment_sha256","source_changes_sha256"])
    assert.equal(p[key],plan.plan[key]);
  assert.equal(p.upload_plan_sha256,plan.planSha256);
  assert.equal(p.operation,"upload_version_only_no_promotion");assert.equal(p.deploy,false);
  const upload=s.calls.find(c=>c.kind==="create_version_fixture");
  assert.equal(upload.path,"/accounts/"+account+"/workers/workers/"+AGENDA_WORKER+"/versions?deploy=false");
  assert.equal(upload.body.deploy,undefined);assert.equal(upload.body.bindings.length,19);
  for(const b of upload.body.bindings)assert.deepEqual(b,{name:b.name,type:"inherit",version_id:CURRENT_REVIEWED_VERSION});
  assert.deepEqual(Object.keys(upload.body).sort(),["annotations","bindings","compatibility_date","compatibility_flags","main_module","modules"]);
  assert.ok(s.calls.every(c=>!c.path?.includes("/deployments")&&![ "PUT","PATCH","DELETE"].includes(c.method)));
});
test("upload-only fixture rejects actual preview mode, missing approval and source or binding drift before any write",async()=>{
  for(const modifyInput of [
    a=>a.before.nonversioned.subdomain.previews_enabled=true,
    a=>delete a.before.nonversioned.workflow,
    a=>a.before.nonversioned.workflow.errorRetentionSeconds=7,
    a=>a.metadata.dirty=true, a=>a.metadata.commit="a".repeat(40),
    a=>a.approval=null, a=>a.approval.operation="promote",
    a=>a.approval.planSha256="f".repeat(64),
    a=>a.modules[0].content_base64=Buffer.from("changed").toString("base64"),
    a=>a.modules[1].content_base64=Buffer.from(JSON.stringify({...uploadFixtureMap,mappings:"AAAA"})).toString("base64"),
    a=>a.before.version.bindings[0].namespace_id="wrong",
    a=>a.grant=""
  ]){
    const s=uploadFixtureScenario({modifyInput});await assert.rejects(s.run());assert.deepEqual(writes(s.calls),[]);
  }
  const drift=uploadFixtureScenario({mutate:(req,r)=>{if(req.kind==="read_snapshot")r.nonversioned.subdomain.previews_enabled=true;return r;}});
  await assert.rejects(drift.run());assert.deepEqual(writes(drift.calls),[]);
});
test("upload-only fixture rejects wrong receipt / REVIEW / BLOCK before any write",async()=>{
  const mismatch=uploadFixtureScenario({receiptMismatch:true});await assert.rejects(mismatch.run());assert.deepEqual(writes(mismatch.calls),[]);
  for(const decision of ["REVIEW","BLOCK"]){
    const s=uploadFixtureScenario({decision});assert.equal((await s.run()).status,"blocked");assert.deepEqual(writes(s.calls),[]);
  }
});
test("upload-only never promotes even when returned candidate or post-state differs",async()=>{
  for(const mutate of [
    (req,r)=>req.kind==="create_version_fixture"?{id:CURRENT_REVIEWED_VERSION}:r,
    (req,r)=>{if(req.kind==="read_candidate_fixture")r.urls=["https://preview.invalid"];return r;},
    (req,r)=>{if(req.kind==="read_candidate_fixture")r.modules=fixtureUploadModules({...uploadFixtureMap,mappings:"AAAA"});return r;},
    (req,r)=>{if(req.kind==="read_candidate_fixture")r.modules=fixtureUploadModules(uploadFixtureMap,Buffer.from(uploadFixtureCode+" changed"));return r;},
    (req,r)=>{if(req.kind==="read_candidate_fixture")r.bindings[0].namespace_id="wrong";return r;},
    (req,r,calls)=>{if(req.kind==="read_snapshot"&&calls.filter(c=>c.kind==="read_snapshot").length===2)r.deployment.id=newDeployment;return r;},
    (req,r,calls)=>{if(req.kind==="read_snapshot"&&calls.filter(c=>c.kind==="read_snapshot").length===2)r.nonversioned.workflow.successRetentionSeconds=1;return r;}
  ]){
    const s=uploadFixtureScenario({mutate});await assert.rejects(s.run());
    assert.deepEqual(writes(s.calls),["create_version_fixture"]);
    assert.ok(s.calls.every(c=>!c.path?.includes("/deployments")));
  }
});
test("source map semantic digest ignores JSON formatting and sourcesContent, detects mapping and path changes",()=>{
  const digest=m=>sourceMapSemanticDigest(Buffer.from(JSON.stringify(m)));
  const plain={...uploadFixtureMap};delete plain.sourcesContent;
  assert.equal(digest(plain),digest(uploadFixtureMap));
  assert.equal(sourceMapSemanticDigest(Buffer.from(JSON.stringify(plain,null,2))),digest(uploadFixtureMap));
  // Both source and name tables reordered; relative encoded indexes adjusted.
  // Test an independently selected single-segment mapping where reindexing is unambiguous.
  const simple={...plain,mappings:"AAAAA"};
  assert.equal(digest(simple),digest({...simple,sources:[...simple.sources].reverse(),names:[...simple.names].reverse(),mappings:"AC AAC".replace(/ /g,"")}));
  for(const changed of [
    {...plain,mappings:"AACA"}, {...plain,sources:["renamed.js","b.js"]},
    {...plain,names:["changed","other"]},{...plain,sourceRoot:"new-root/"}
  ])assert.notEqual(digest(changed),digest(plain));
  for(const invalid of [{...plain,mappings:"!"},{...plain,mappings:"g"},{...plain,mappings:"AA"},
    {...plain,sections:[]},{...plain,sourcesContent:["one"]}]){
    assert.throws(()=>digest(invalid));
  }
});
