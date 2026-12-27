import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {assertMiddleDispatch,middleStrictConfig,verifyMiddleDryRunPackage,verifyMiddleMetadata,readMiddleUploadRecord,readMiddleDeployRecord,MIDDLE_ACTIVATION_CONFIG,deployMiddleVersion} from "../scripts/middle-version-deploy.js";
const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const host="middle-corridor-deal-risk-gate.agendamcp.dpdns.org", zone="agendamcp.dpdns.org";
const worker="middle-corridor-deal-risk-gate-a2a";
const cron="17 * * * *";
const fake={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"mock-only"};
const vars=Object.fromEntries([...source.split("[env.middle-corridor-deal-risk-gate.vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,name,value])=>[name,JSON.parse(value)]));
function fixture(){
 return {
  ["/scripts/"+worker+"/schedules"]:{schedules:[{cron}]},
  ["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]:[{hostname:host,zone_name:zone,enabled:true,previews_enabled:false}],
  ["/scripts/"+worker+"/routes?show_zonename=true"]:[],
  ["/scripts/"+worker+"/subdomain"]:{enabled:true,previews_enabled:true},
  ["/scripts/"+worker+"/settings"]:{compatibility_date:"2026-05-22",compatibility_flags:[],bindings:[
    ...["AGENT_CARD_SIGNING_KEY","STATS_TOKEN"].map(name=>({name,type:"secret_text"})),
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"CF_VERSION_METADATA",type:"version_metadata"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},
    {name:"CORRIDOR_SANCTIONS_LOOKUP",type:"service",service:"cis-secondary-sanctions-a2a",entrypoint:"CisSnapshotLookup",environment:"production"},
    ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
  ]},
  ["/services/"+worker]:{default_environment:{environment:"production",script:{tags:["fixture-untouched","cf:service=agenda-intelligence-a2a","cf:environment=middle-corridor-deal-risk-gate"]}}},
  ["/workers/"+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]}
 };
}
function mock(data,seen=[]){return async(url,init)=>{
 assert.equal(init.method,"GET");assert.equal(init.redirect,"error");
 const prefix="https://api.cloudflare.com/client/v4/accounts/"+fake.CLOUDFLARE_ACCOUNT_ID+"/workers";
 assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);seen.push(path);
 assert.ok(Object.hasOwn(data,path));return Response.json({success:true,errors:null,messages:null,result:data[path]});
};}
test("Middle source overlay is scoped, never mutates original, and preserves other Worker settings",()=>{
 const p=middleStrictConfig(source);
 assert.ok(/\[\[env\.middle-corridor-deal-risk-gate\.routes\]\][\s\S]*?pattern = "middle-corridor-deal-risk-gate\.agendamcp\.dpdns\.org"[\s\S]*?previews_enabled = false/.test(p));
 assert.ok(/\[\[env\.middle-corridor-deal-risk-gate\.services\]\][\s\S]*?environment = "production"/.test(p));
 assert.equal([...p.matchAll(/^crons\s*=/gm)].length,1);
 assert.ok(/entrypoint = "CisSnapshotLookup"/.test(p));
 assert.doesNotMatch(p,/\[env\.cis-secondary-sanctions|\[env\.gulf|\[env\.agent-output/);
 assert.ok(/\[env\.middle-corridor-deal-risk-gate\.triggers\]\ncrons = \["17 \* \* \* \*"\]/.test(p));
 const db=p.split("[[env.middle-corridor-deal-risk-gate.d1_databases]]")[1].split("\n[")[0];
 assert.match(db,/database_id = "fb2d998c-007e-4c16-abb0-207727da1589"/);assert.doesNotMatch(db,/database_name|migrations_dir/);
 assert.ok(/\[env\.middle-corridor-deal-risk-gate\.triggers\]\ncrons = \[\]/.test(source));
 assert.throws(()=>middleStrictConfig(source.replace('name = "middle-corridor-deal-risk-gate-a2a"','name = "other"')),/differs/);
});
test("exact observed metadata matches, with no raw data in returned fingerprint",async()=>{
 const seen=[];const f=await verifyMiddleMetadata(source,mock(fixture(),seen),fake);
 assert.match(f,/^[a-f0-9]{64}$/);assert.equal(seen.length,7);
});
test("fail closed if any reviewed resource or secret descriptor changes, including absent route or cron",async()=>{
 const mutations=[
  x=>{x["/scripts/"+worker+"/schedules"].schedules=[];},
  x=>{x["/scripts/"+worker+"/schedules"].schedules.push({cron:"0 * * * *"});},
  x=>{x["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]=[];},
  x=>{x["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"][0].previews_enabled=true;},
  x=>{x["/scripts/"+worker+"/routes?show_zonename=true"]=[{pattern:"unexpected"}];},
  x=>{x["/scripts/"+worker+"/subdomain"].previews_enabled=false;},
  x=>{x["/scripts/"+worker+"/settings"].bindings.push({name:"UNREVIEWED",type:"secret_text"});},
  x=>{x["/scripts/"+worker+"/settings"].bindings.shift();},
  x=>{x["/scripts/"+worker+"/settings"].bindings[1].text="synthetic-sensitive-data";},
  x=>{x["/scripts/"+worker+"/settings"].bindings[3].database_id="mismatch";},
  x=>{x["/scripts/"+worker+"/settings"].compatibility_date="2026-05-21";},
  x=>{x["/workers/"+worker].observability.logs.enabled=false;},
  x=>{x["/workers/"+worker].observability.logs.destinations=["unreviewed"];},
  x=>{x["/workers/"+worker].observability.issues={enabled:true};},
  x=>{x["/services/"+worker].default_environment.script.tags.reverse();},
  x=>{x["/services/"+worker].default_environment.script.tags=[];},
  x=>{x["/scripts/"+worker+"/settings"].bindings.find(b=>b.name==="CORRIDOR_SANCTIONS_LOOKUP").entrypoint="Wrong";},
  x=>{x["/scripts/"+worker+"/settings"].bindings.push({name:"BASE_RPC_URL",type:"secret_text"});}
 ];
 for(const mutate of mutations){const data=fixture();mutate(data);await assert.rejects(verifyMiddleMetadata(source,mock(data),fake),/Middle .* differ/);}
 await assert.rejects(verifyMiddleMetadata(source,async()=>new Response(null,{status:403}),fake),/metadata read failed/);
});

const old="11111111-1111-4111-8111-111111111111",stage="22222222-2222-4222-8222-222222222222";
const oldDeploy="33333333-3333-4333-8333-333333333333",newDeploy="44444444-4444-4444-8444-444444444444";
const msg="Vizier ALLOW receipt vrf_fixture src 123456789abc";
const script="/scripts/"+worker;
const deployInfo=(id,version)=>({id,strategy:"percentage",versions:[{version_id:version,percentage:100}]});
function stagedHarness(){
 const data=fixture(),path=script+"/settings";
 let active=deployInfo(oldDeploy,old),latest=old,activations=0,uploads=0;
 let details={id:stage,resources:{bindings:structuredClone(data[path].bindings),script_runtime:{compatibility_date:"2026-05-22"}}};
 // Version-detail service descriptors may omit environment, documented default production.
 delete details.resources.bindings.find(x=>x.name==="VIZIER").environment;
 const oldDetails={...structuredClone(details),id:old};
 const seen=[];
 const h={data,seen,get activations(){return activations;},get uploads(){return uploads;},
  setLatest:id=>{latest=id;},setActive:version=>{active=deployInfo(newDeploy,version);},
  details, oldDetails, onActivate:null,
  upload:async(config,message)=>{uploads++;assert.equal(message,msg);assert.match(config,/crons = \["17 \* \* \* \*"\]/);latest=stage;return stage;},
  activate:async(version,message)=>{activations++;assert.equal(version,stage);assert.equal(message,msg);if(h.onActivate)return h.onActivate();active=deployInfo(newDeploy,stage);return newDeploy;},
  fetch:async(url,init)=>{
   const prefix="https://api.cloudflare.com/client/v4/accounts/"+fake.CLOUDFLARE_ACCOUNT_ID+"/workers";
   assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);seen.push([init.method,path]);
   assert.equal(init.redirect,"error");
   assert.equal(init.method,"GET");
   if(path===script+"/deployments?per_page=1&page=1")return Response.json({success:true,errors:null,messages:null,result:{deployments:[active]}});
   if(path===script+"/versions?per_page=1&page=1")return Response.json({success:true,errors:null,messages:null,result:{items:[{id:latest}]}});
   if(path===script+"/versions/"+stage)return Response.json({success:true,errors:null,messages:null,result:details});
   if(path===script+"/versions/"+old)return Response.json({success:true,errors:null,messages:null,result:oldDetails});
   return mock(data)(url,init);
  }
 };
 return h;
}
const run=h=>deployMiddleVersion({source,upload:h.upload,activate:h.activate,fetchImpl:h.fetch,env:fake,message:msg});
test("strict version upload record must be the exact new Middle version",()=>{
 const record={type:"version-upload",version:1,worker_name:worker,wrangler_environment:"middle-corridor-deal-risk-gate",worker_name_overridden:false,version_id:stage};
 assert.equal(readMiddleUploadRecord(JSON.stringify(record)+"\n"),stage);
 for(const r of [{...record,worker_name:"other"},{...record,version_id:"bad"},{...record,worker_name_overridden:true},{...record,wrangler_environment:"other"},null])
  assert.throws(()=>readMiddleUploadRecord(JSON.stringify(r)),/unverified/);
 assert.throws(()=>readMiddleUploadRecord(JSON.stringify(record)+"\n"+JSON.stringify(record)),/unverified/);
});
test("only one exact activation command after verified staging, all adapter API calls GET",async()=>{
 const h=stagedHarness();assert.equal(await run(h),stage);assert.equal(h.uploads,1);assert.equal(h.activations,1);
 assert.deepEqual(h.seen.filter(([m])=>m!=="GET"),[]);
 assert.ok(h.seen.find(([m,p])=>m==="GET"&&p===script+"/versions/"+stage));
});
test("active is not latest: stop before upload; inherited secret context uncertain",async()=>{
 const h=stagedHarness();h.setLatest(stage);await assert.rejects(run(h),/not latest/); assert.equal(h.uploads,0);assert.equal(h.activations,0);
});
test("active version detail must be verifiable before upload",async()=>{
 const h=stagedHarness();h.oldDetails.resources.bindings.shift();await assert.rejects(run(h),/staged version descriptors differ/);assert.equal(h.uploads,0);assert.equal(h.activations,0);
});
test("no activation if strict upload fails or reports wrong identity",async()=>{
 for(const bad of [()=>{throw Error("strict rejected");},()=>old,()=>"wrong"]){
  const h=stagedHarness();h.upload=async()=>bad();await assert.rejects(run(h));assert.equal(h.activations,0);
 }
});
test("no activation if staged version lacks secret, binding or compatibility evidence",async()=>{
 for(const change of [h=>h.details.resources.bindings.shift(),h=>h.details.resources.bindings[1].text="fake",h=>h.details.resources.script_runtime.compatibility_date="2026-05-21",h=>h.details.id=old]){
  const h=stagedHarness();change(h);await assert.rejects(run(h),/staged version descriptors differ/);assert.equal(h.activations,0);
 }
});
test("no activation if production routing changes or active version raced after stage",async()=>{
 for(const change of [h=>h.data[script+"/schedules"].schedules=[],h=>h.setActive(stage),h=>h.setLatest(old)]){
  const h=stagedHarness(),orig=h.upload;h.upload=async(...args)=>{const v=await orig(...args);change(h);return v;};
  await assert.rejects(run(h));assert.equal(h.activations,0);
 }
});
test("ambiguous activation response is not retried",async()=>{
 const h=stagedHarness();h.onActivate=()=>{throw Error("Middle activation outcome unconfirmed; inspect deployment history, do not retry.");};await assert.rejects(run(h),/outcome unconfirmed/);assert.equal(h.activations,1);
});
test("no success when metadata changes after activation",async()=>{
 const h=stagedHarness();h.onActivate=()=>{h.data[script+"/schedules"].schedules=[];h.setActive(stage);return newDeploy;};
 await assert.rejects(run(h));assert.equal(h.activations,1);
});
test("activation config has only the exact worker/date; deployment record must match worker",()=>{
 assert.equal(MIDDLE_ACTIVATION_CONFIG,'name = "middle-corridor-deal-risk-gate-a2a"\ncompatibility_date = "2026-05-22"\n');
 const row={type:"version-deploy",version:1,worker_name:worker,deployment_id:newDeploy};
 assert.equal(readMiddleDeployRecord(JSON.stringify(row)),newDeploy);
 assert.throws(()=>readMiddleDeployRecord(JSON.stringify({...row,worker_name:"other"})),/unverified/);
 assert.throws(()=>readMiddleDeployRecord(JSON.stringify({...row,deployment_id:"bad"})),/unconfirmed/);
});
test("only protected individual Middle target with preserve cron, never reapply or signing init",()=>{
 const env={GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:"a".repeat(40),GITHUB_WORKFLOW_SHA:"a".repeat(40),REVIEWED_SHA:"a".repeat(40),EXCLUSIVE_CHANGE_WINDOW:"true",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/middle-corridor-version-deploy.yml@refs/heads/main",GITHUB_ACTIONS:"true",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",DEPLOY_TARGET:"middle-corridor",INITIALIZE_AGENT_CARD_SIGNING:"false",PRESERVE_CRON_TRIGGERS:"true"};
 assert.doesNotThrow(()=>assertMiddleDispatch(env));
 for(const [key,value] of [["EXCLUSIVE_CHANGE_WINDOW","false"],["REVIEWED_SHA","b".repeat(40)],["GITHUB_WORKFLOW_SHA","b".repeat(40)],["GITHUB_RUN_ATTEMPT","2"],["GITHUB_EVENT_NAME","push"],["GITHUB_WORKFLOW_REF","other"],["GITHUB_ACTIONS","false"],["GITHUB_REF","refs/heads/dev"],["DEPLOY_TARGET","all"],["INITIALIZE_AGENT_CARD_SIGNING","true"],["PRESERVE_CRON_TRIGGERS","false"]])assert.throws(()=>assertMiddleDispatch({...env,[key]:value}),/protected Middle preserve-cron dispatch required/);
});

test("tag drift stops before staging and after staging; no activation",async()=>{
 const h=stagedHarness();h.data["/services/"+worker].default_environment.script.tags.reverse();
 await assert.rejects(run(h),/grouping tags differ/);assert.equal(h.uploads,0);assert.equal(h.activations,0);
 const k=stagedHarness(),orig=k.upload;k.upload=async(...args)=>{const version=await orig(...args);k.data["/services/"+worker].default_environment.script.tags.unshift("new-tag");return version;};
 await assert.rejects(run(k),/metadata changed|observed metadata changed/);assert.equal(k.uploads,1);assert.equal(k.activations,0);
});
test("staged Middle must keep exact named lookup and both secret descriptors",async()=>{
 for(const mutate of [h=>{h.details.resources.bindings.find(b=>b.name==="CORRIDOR_SANCTIONS_LOOKUP").entrypoint="Wrong";},h=>{h.details.resources.bindings.find(b=>b.name==="AGENT_CARD_SIGNING_KEY").value="fake";}]){
  const h=stagedHarness();mutate(h);await assert.rejects(run(h),/staged version descriptors differ/);assert.equal(h.activations,0);
 }
});
test("strict envelope refuses mixed or nonempty error/notice fields",async()=>{
 for(const envelope of [{errors:null,messages:[]},{errors:[],messages:null},{errors:[{}],messages:[]},{errors:[],messages:[{}]},{errors:false,messages:false}]){
  await assert.rejects(verifyMiddleMetadata(source,async()=>Response.json({success:true,result:{},...envelope}),fake),/metadata read failed/);
 }
});
test("dedicated manual workflow has no migration, signing init, or trigger writes",async()=>{
 const w=await readFile(new URL("../../../.github/workflows/middle-corridor-version-deploy.yml",import.meta.url),"utf8");
 assert.match(w,/workflow_dispatch:/);assert.doesNotMatch(w,/\n  (push|pull_request|schedule):/);
 assert.match(w,/exclusive_change_window/);assert.match(w,/existing-worker-fleet-production/);
 assert.match(w,/mint-deploy-grant\.js[^\n]*--env middle-corridor-deal-risk-gate/);
 assert.match(w,/node scripts\/middle-version-deploy\.js/);assert.doesNotMatch(w,/d1 migrations|triggers deploy|secret put|deploy-all\.js/);
 assert.equal((w.match(/persist-credentials: false/g)||[]).length,2);
});

test("dry-run multipart gate requires exact Middle module, bindings and secret inheritance without non-versioned fields",async()=>{
 const base={main_module:"middle-corridor-entry.js",compatibility_date:"2026-05-22",compatibility_flags:[],keep_bindings:["secret_text","secret_key"],bindings:fixture()[script+"/settings"].bindings.filter(x=>x.type!=="secret_text")};
 async function packageBytes(metadata){const form=new FormData();form.set("metadata",JSON.stringify(metadata));form.set("middle-corridor-entry.js",new Blob(["export default {}"],{type:"application/javascript"}),"middle-corridor-entry.js");return Buffer.from(await new Response(form).arrayBuffer());}
 assert.equal(await verifyMiddleDryRunPackage(await packageBytes(base),source),true);
 for(const changed of [{...base,main_module:"wrong.js"},{...base,keep_bindings:["plain_text"]},{...base,migrations:{}},{...base,assets:{}},{...base,logpush:false},{...base,compatibility_flags:["unknown"]},{...base,bindings:base.bindings.map(b=>b.name==="CORRIDOR_SANCTIONS_LOOKUP"?{...b,entrypoint:"Wrong"}:b)}]){
  await assert.rejects(verifyMiddleDryRunPackage(await packageBytes(changed),source),/dry-run package unverified/);
 }
});
