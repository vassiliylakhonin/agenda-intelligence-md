import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {assertGulfDispatch,gulfStrictConfig,verifyGulfMetadata,readGulfUploadRecord,readGulfDeployRecord,GULF_ACTIVATION_CONFIG,deployGulfVersion} from "../scripts/gulf-version-deploy.js";
const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const host="gulf-maritime-exposure.agendamcp.dpdns.org", zone="agendamcp.dpdns.org";
const worker="gulf-maritime-exposure-a2a";
const cron="17 * * * *";
const fake={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"mock-only"};
const vars=Object.fromEntries([...source.split("[env.gulf-maritime-exposure.vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,name,value])=>[name,JSON.parse(value)]));
function fixture(){
 return {
  ["/scripts/"+worker+"/schedules"]:{schedules:[{cron}]},
  ["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]:[{hostname:host,zone_name:zone,enabled:true,previews_enabled:false}],
  ["/scripts/"+worker+"/routes?show_zonename=true"]:[],
  ["/scripts/"+worker+"/subdomain"]:{enabled:true,previews_enabled:true},
  ["/scripts/"+worker+"/settings"]:{compatibility_date:"2026-05-22",compatibility_flags:[],bindings:[
    ...["AGENT_CARD_SIGNING_KEY","BASE_RPC_URL","STATS_TOKEN"].map(name=>({name,type:"secret_text"})),
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"CF_VERSION_METADATA",type:"version_metadata"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},
    ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
  ]},
  ["/workers/"+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]}
 };
}
function mock(data,seen=[]){return async(url,init)=>{
 assert.equal(init.method,"GET");assert.equal(init.redirect,"error");
 const prefix="https://api.cloudflare.com/client/v4/accounts/"+fake.CLOUDFLARE_ACCOUNT_ID+"/workers";
 assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);seen.push(path);
 assert.ok(Object.hasOwn(data,path));return Response.json({success:true,result:data[path]});
};}
test("Gulf source overlay is scoped, never mutates original, and preserves other Worker settings",()=>{
 const p=gulfStrictConfig(source);
 assert.ok(/\[\[env\.gulf-maritime-exposure\.routes\]\][\s\S]*?pattern = "gulf-maritime-exposure\.agendamcp\.dpdns\.org"[\s\S]*?previews_enabled = false/.test(p));
 assert.ok(/\[\[env\.gulf-maritime-exposure\.services\]\][\s\S]*?environment = "production"/.test(p));
 assert.equal([...p.matchAll(/^crons\s*=/gm)].length,1);
 assert.ok(/\[env\.gulf-maritime-exposure\.triggers\]\ncrons = \["17 \* \* \* \*"\]/.test(p));
 const db=p.split("[[env.gulf-maritime-exposure.d1_databases]]")[1].split("\n[")[0];
 assert.match(db,/database_id = "fb2d998c-007e-4c16-abb0-207727da1589"/);assert.doesNotMatch(db,/database_name|migrations_dir/);
 assert.ok(/\[env\.gulf-maritime-exposure\.triggers\]\ncrons = \[\]/.test(source));
 assert.throws(()=>gulfStrictConfig(source.replace('name = "gulf-maritime-exposure-a2a"','name = "other"')),/differs/);
});
test("exact observed metadata matches, with no raw data in returned fingerprint",async()=>{
 const seen=[];const f=await verifyGulfMetadata(source,mock(fixture(),seen),fake);
 assert.match(f,/^[a-f0-9]{64}$/);assert.equal(seen.length,6);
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
  x=>{x["/workers/"+worker].observability.issues={enabled:true};}
 ];
 for(const mutate of mutations){const data=fixture();mutate(data);await assert.rejects(verifyGulfMetadata(source,mock(data),fake),/Gulf .* differ/);}
 await assert.rejects(verifyGulfMetadata(source,async()=>new Response(null,{status:403}),fake),/metadata read failed/);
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
   if(path===script+"/deployments?per_page=1&page=1")return Response.json({success:true,result:{deployments:[active]}});
   if(path===script+"/versions?per_page=1&page=1")return Response.json({success:true,result:{items:[{id:latest}]}});
   if(path===script+"/versions/"+stage)return Response.json({success:true,result:details});
   if(path===script+"/versions/"+old)return Response.json({success:true,result:oldDetails});
   return mock(data)(url,init);
  }
 };
 return h;
}
const run=h=>deployGulfVersion({source,upload:h.upload,activate:h.activate,fetchImpl:h.fetch,env:fake,message:msg});
test("strict version upload record must be the exact new Gulf version",()=>{
 const record={type:"version-upload",version:1,worker_name:worker,wrangler_environment:"gulf-maritime-exposure",worker_name_overridden:false,version_id:stage};
 assert.equal(readGulfUploadRecord(JSON.stringify(record)+"\n"),stage);
 for(const r of [{...record,worker_name:"other"},{...record,version_id:"bad"},{...record,worker_name_overridden:true},{...record,wrangler_environment:"other"},null])
  assert.throws(()=>readGulfUploadRecord(JSON.stringify(r)),/unverified/);
 assert.throws(()=>readGulfUploadRecord(JSON.stringify(record)+"\n"+JSON.stringify(record)),/unverified/);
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
 const h=stagedHarness();h.onActivate=()=>{throw Error("Gulf activation outcome unconfirmed; inspect deployment history, do not retry.");};await assert.rejects(run(h),/outcome unconfirmed/);assert.equal(h.activations,1);
});
test("no success when metadata changes after activation",async()=>{
 const h=stagedHarness();h.onActivate=()=>{h.data[script+"/schedules"].schedules=[];h.setActive(stage);return newDeploy;};
 await assert.rejects(run(h));assert.equal(h.activations,1);
});
test("activation config has only the exact worker/date; deployment record must match worker",()=>{
 assert.equal(GULF_ACTIVATION_CONFIG,'name = "gulf-maritime-exposure-a2a"\ncompatibility_date = "2026-05-22"\n');
 const row={type:"version-deploy",version:1,worker_name:worker,deployment_id:newDeploy};
 assert.equal(readGulfDeployRecord(JSON.stringify(row)),newDeploy);
 assert.throws(()=>readGulfDeployRecord(JSON.stringify({...row,worker_name:"other"})),/unverified/);
 assert.throws(()=>readGulfDeployRecord(JSON.stringify({...row,deployment_id:"bad"})),/unconfirmed/);
});
test("only protected individual Gulf target with preserve cron, never reapply or signing init",()=>{
 const env={GITHUB_ACTIONS:"true",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",DEPLOY_TARGET:"gulf-maritime",INITIALIZE_AGENT_CARD_SIGNING:"false",PRESERVE_CRON_TRIGGERS:"true"};
 assert.doesNotThrow(()=>assertGulfDispatch(env));
 for(const [key,value] of [["GITHUB_ACTIONS","false"],["GITHUB_REF","refs/heads/dev"],["DEPLOY_TARGET","all"],["INITIALIZE_AGENT_CARD_SIGNING","true"],["PRESERVE_CRON_TRIGGERS","false"]])assert.throws(()=>assertGulfDispatch({...env,[key]:value}),/protected Gulf preserve-cron dispatch required/);
});
