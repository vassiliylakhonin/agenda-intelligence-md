import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {assertInventoryDispatch,runInventory} from "../scripts/remaining-worker-inventory.js";
const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const file=new URL("../scripts/remaining-worker-inventory.js",import.meta.url);
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"TOKEN_CANARY"};
const code=await readFile(file,"utf8"),realHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
assert.equal(code.split(realHash).length,2);
// Exact production module rejects synthetic credentials. A test-only in-memory
// digest substitution enables the fixed HTTP mock; no deployed bypass exists.
const {runInventory:mockRun}=await import("data:text/javascript;base64,"+Buffer.from(code.replace(realHash,createHash("sha256").update(account).digest("hex"))).toString("base64"));
const targets=[["corridor-sanctions-assistant","adf69f83"],["critical-minerals-due-diligence","f33057e8"],["dual-use-technology-export","9f174fb3"],["m2m-escrow-arbiter","0340aabd"]];
const uuid=prefix=>prefix+"-1111-4111-8111-111111111111";
function fixture(){
  const data={},calls=[];
  for(const [slug,prefix] of targets){
    const w=slug+"-a2a",s="/scripts/"+w,version=uuid(prefix);
    const vars=Object.fromEntries([...source.split("[env."+slug+".vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,k,v])=>[k,JSON.parse(v)]));
    const bindings=[
      {name:"SECRET_NAME_CANARY",type:"secret_text"},{name:"ANOTHER_SECRET_CANARY",type:"secret_text"},
      {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
      {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
      {name:"CF_VERSION_METADATA",type:"version_metadata"},{name:"VIZIER",type:"service",service:"vizier",environment:"production"},
      ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
    ];
    const versionBindings=structuredClone(bindings);
    const d1=versionBindings.find(b=>b.type==="d1");d1.id=d1.database_id;delete d1.database_id;
    delete versionBindings.find(b=>b.type==="service").environment;
    data[s+"/deployments?per_page=1&page=1"]={deployments:[{id:uuid("12345678"),strategy:"percentage",versions:[{version_id:version,percentage:100}]}]};
    data[s+"/versions?per_page=1&page=1"]={items:[{id:version}]};
    data[s+"/schedules"]={schedules:[{cron:"17 * * * *",created_on:"CRON_METADATA_CANARY"}]};
    data["/domains/records?page=0&per_page=5&service="+w+"&environment=production"]=[{hostname:slug+".agendamcp.dpdns.org",zone_name:"agendamcp.dpdns.org",enabled:true,previews_enabled:false,id:"DOMAIN_CANARY"}];
    data[s+"/routes?show_zonename=true"]=[];
    data[s+"/subdomain"]={enabled:true,previews_enabled:true};
    data[s+"/settings"]={compatibility_date:"2026-05-22",compatibility_flags:[],bindings,otherField:"SETTINGS_CANARY"};
    data["/workers/"+w]={name:w,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[],otherField:"WORKER_CANARY"};
    data["/services/"+w]={default_environment:{environment:"production",script:{tags:["PRIVATE_TAG_CANARY","cf:service=agenda-intelligence-a2a","cf:environment="+slug]}}};
    data[s+"/versions/"+version]={id:version,metadata:{author_email:"AUTHOR_CANARY"},resources:{bindings:versionBindings,script:{handlers:["fetch","scheduled"],named_handlers:[{name:"HANDLER_CANARY",handlers:["EVENT_CANARY"]}]},script_runtime:{compatibility_date:"2026-05-22",limits:{cpu_ms:30000},usage_model:"standard"}}};
  }
  const fetchImpl=async(url,init)=>{
    const root="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
    assert.ok(url.startsWith(root));assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.equal(init.body,undefined);
    assert.equal(init.headers.Authorization,"Bearer "+env.CLOUDFLARE_API_TOKEN);
    const path=url.slice(root.length);assert.ok(Object.hasOwn(data,path));calls.push(path);
    return Response.json({success:true,errors:[],messages:[],result:data[path],...(path.startsWith("/domains/records?")?{result_info:{count:data[path]?.length,page:0,per_page:5,total_count:100,total_pages:1}}:{})});
  };
  return {data,calls,fetchImpl};
}
const run=h=>mockRun({source,env,fetchImpl:h.fetchImpl});
const privacy=r=>assert.doesNotMatch(JSON.stringify(r),/CANARY|SECRET_NAME|ANOTHER_SECRET|[a-f0-9]{64}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|PAYMENT_LEDGER|AGENDA_USAGE|CF_VERSION_METADATA|AGENSTRY_VERIFY_TOKEN|af-verify|vizier\.vassiliy|cis-secondary-sanctions/);
test("real production account pin, source pin and CLI workflow guard fail before any transport",async()=>{
  let n=0;const fetchImpl=()=>{n++;throw Error("CANARY");};
  await assert.rejects(runInventory({source,env,fetchImpl}),/metadata unavailable or unverified/);
  await assert.rejects(mockRun({source:source+"\n",env,fetchImpl}),/metadata unavailable or unverified/);assert.equal(n,0);
  const p=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false",CLOUDFLARE_API_TOKEN:"CANARY"},encoding:"utf8"});
  assert.equal(p.status,1);assert.equal(p.stdout,"");assert.equal(p.stderr,"Remaining Worker inventory stopped; no verified redacted report.\n");
});
test("manual reviewed immutable gate refuses alternates and reattempts",()=>{
  const sha="1".repeat(40),e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-worker-inventory.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
  assert.doesNotThrow(()=>assertInventoryDispatch(e));
  for(const k of Object.keys(e))assert.throws(()=>assertInventoryDispatch({...e,[k]:"CANARY"}),/inventory stopped/);
});
test("exact four-target GET inventory with stable active/latest pair, no arbitrary output",async()=>{
  const h=fixture(),r=await run(h);assert.equal(r.inventoryComplete,true);assert.equal(r.reports.length,4);
  assert.equal(h.calls.length,76);
  for(const [i,x] of r.reports.entries()){
    assert.equal(x.worker,targets[i][0]+"-a2a");assert.equal(x.reviewedVersionPrefix,targets[i][1]);
    assert.equal(x.status,"reviewed_active_latest_pair_stable");assert.equal(x.activeAt100Percent,true);
    assert.equal(x.schedule.trackedEmptyMatches,false);assert.equal(x.schedule.knownFleet17HourlyCount,1);
    assert.equal(x.customDomain.knownHostnameCount,1);assert.equal(x.customDomain.expectedZoneCount,1);
    assert.equal(x.settings.bindings.knownNonsecretMatch,true);assert.equal(x.settings.bindings.counts.plain_text,8);
    assert.equal(x.activeVersion.bindings.knownNonsecretMatch,true);assert.equal(x.activeVersion.bindings.d1IdAlias,1);
    assert.equal(x.activeVersion.bindings.serviceEnvOmitted,1);assert.equal(x.secretDescriptorSetsEqual,true);
    assert.equal(x.activeVersion.runtime.fetchHandler,true);assert.equal(x.activeVersion.runtime.scheduledHandler,true);
    assert.equal(x.activeVersion.runtime.namedCount,1);
    assert.equal(x.observability.logs.enabled,"matches");assert.equal(x.observability.traces.disabled,"matches");
    assert.equal(x.grouping.unchangedByKnownTagRewrite,true);
  }
  assert.equal(h.calls.filter(p=>p.includes("/versions/")).length,4);
  privacy(r);
});
test("foreign latest/active prefix, split deployment and wrong version identity stop that target but not other three",async()=>{
  for(const mutation of [
    (h,s)=>{h.data[s+"/versions?per_page=1&page=1"].items[0].id=uuid("87654321");},
    (h,s)=>{h.data[s+"/deployments?per_page=1&page=1"].deployments[0].versions[0].version_id=uuid("87654321");h.data[s+"/versions?per_page=1&page=1"].items[0].id=uuid("87654321");},
    (h,s)=>{h.data[s+"/deployments?per_page=1&page=1"].deployments[0].versions[0].percentage=50;},
    (h,s)=>{h.data[s+"/deployments?per_page=1&page=1"].deployments[0].versions[0].version_id="RAW_CANARY";},
    (h,s)=>{h.data[s+"/versions/"+uuid(targets[0][1])].id=uuid("87654321");}
  ]){
    const h=fixture(),s="/scripts/"+targets[0][0]+"-a2a";mutation(h,s);
    const r=await run(h);assert.equal(r.inventoryComplete,false);
    assert.equal(r.reports[0].inventoryPerformed,false);assert.equal(r.reports.slice(1).every(x=>x.inventoryPerformed),true);
    assert.ok(h.calls.filter(x=>x.startsWith(s+"/versions/")).length<=1);privacy(r);
  }
});
test("metadata and active/latest changes between observations suppress stale inventory",async()=>{
  for(const mutate of [
    (h,s)=>{h.data[s+"/settings"].otherField="CHANGED_CANARY";},
    (h,s)=>{h.data[s+"/versions?per_page=1&page=1"].items[0].id=uuid("87654321");}
  ]){
    const h=fixture(),s="/scripts/"+targets[0][0]+"-a2a",f=h.fetchImpl;
    h.fetchImpl=async(url,init)=>{if(h.calls.length===10)mutate(h,s);return f(url,init);};
    const r=await run(h);assert.equal(r.reports[0].status,"metadata_or_version_changed");
    assert.equal(r.reports[0].inventoryPerformed,false);assert.equal(r.reports.slice(1).every(x=>x.inventoryPerformed),true);privacy(r);
  }
});
test("unexpected descriptor categories, cron, route, variables, secrets, runtime and tail consumers remain redacted",async()=>{
  const h=fixture(),w=targets[0][0]+"-a2a",s="/scripts/"+w;
  h.data[s+"/schedules"].schedules.push({cron:"UNKNOWN_CRON_CANARY"});
  h.data[s+"/routes?show_zonename=true"].push({pattern:"ROUTE_CANARY"});
  h.data[s+"/settings"].bindings.push({name:"EXTRA_CANARY",type:"secret_key",value:"PRIVATE_CANARY"});
  h.data[s+"/settings"].bindings.find(x=>x.type==="plain_text").text="PRIVATE_CANARY";
  h.data[s+"/settings"].bindings[0].text="SECRET_VALUE_CANARY";
  h.data["/workers/"+w].streaming_tail_consumers=[{worker:"TAIL_CANARY"}];
  h.data["/workers/"+w].observability.logs.destinations=["DESTINATION_CANARY"];
  h.data[s+"/versions/"+uuid(targets[0][1])].resources.script_runtime.UNKNOWN_FIELD_CANARY="RAW_CANARY";
  h.data[s+"/versions/"+uuid(targets[0][1])].resources.script.handlers.push("EVENT_CANARY");
  h.data[s+"/versions/"+uuid(targets[0][1])].resources.bindings[0].name="DIFFERENT_CANARY";
  const r=await run(h),x=r.reports[0];assert.equal(x.inventoryPerformed,true);
  assert.equal(x.schedule.knownFleet17HourlyCount,1);assert.equal(x.schedule.unknownOrMalformedCount,1);
  assert.equal(x.routes.count,1);assert.equal(x.settings.bindings.otherType,1);
  assert.equal(x.settings.bindings.valueMismatches.plain_text,1);assert.equal(x.settings.bindings.invalidSecret,1);
  assert.equal(x.secretDescriptorSetsEqual,false);assert.equal(x.activeVersion.runtime.unknownFields,1);
  assert.equal(x.activeVersion.runtime.otherHandlerCount,1);assert.equal(x.observability.workerNonversioned.streamingTailConsumers.count,1);
  assert.equal(x.observability.logs.destinations.count,1);privacy(r);
});
test("malformed endpoint/redirect/envelope/oversize errors produce only fixed status",async()=>{
  for(const invalid of [
    ()=>{throw Error("RAW_CANARY");},
    ()=>new Response("RAW_CANARY",{status:302,headers:{location:"https://example.invalid/RAW_CANARY"}}),
    ()=>Response.json({success:true,result:{RAW_CANARY:true},errors:[{message:"RAW_CANARY"}],messages:[]}),
    ()=>new Response("RAW_CANARY"),
    ()=>Response.json({success:true,result:{RAW_CANARY:"x".repeat(1048577)},errors:[],messages:[]})
  ]){
    const r=await mockRun({source,env,fetchImpl:invalid});
    assert.equal(r.inventoryComplete,false);
    assert.ok(r.reports.every(x=>x.status==="metadata_unavailable_or_unverified"&&!x.inventoryPerformed));
    privacy(r);
  }
});

test("stable but malformed essential metadata or version containers never claim completed inventory",async()=>{
  const w=targets[0][0]+"-a2a",s="/scripts/"+w;
  for(const mutate of [
    h=>{h.data[s+"/settings"]=null;},
    h=>{h.data[s+"/schedules"]={schedules:"RAW_CANARY"};},
    h=>{h.data[s+"/routes?show_zonename=true"]="RAW_CANARY";},
    h=>{h.data["/workers/"+w].name="RAW_CANARY";},
    h=>{h.data["/workers/"+w].observability=null;},
    h=>{h.data["/services/"+w].default_environment.script.tags=null;},
    h=>{h.data[s+"/versions/"+uuid(targets[0][1])].resources=null;},
    h=>{h.data[s+"/versions/"+uuid(targets[0][1])].resources.script_runtime="RAW_CANARY";},
    h=>{h.data[s+"/settings"].bindings=null;}
  ]){
    const h=fixture();mutate(h);
    const r=await run(h),x=r.reports[0];assert.equal(r.inventoryComplete,false);
    assert.equal(x.inventoryPerformed,false);assert.equal(x.status,"metadata_structure_unverified");assert.equal(x.partialInventory,false);
    assert.ok(Object.values(x.structuralChecks).includes(false));assert.equal(x.settings,undefined);
    assert.ok(r.reports.slice(1).every(v=>v.inventoryPerformed));privacy(r);
  }
});
test("custom-domain capped or inconsistent page is incomplete and reports only safe counts",async()=>{
  const w=targets[0][0]+"-a2a",path="/domains/records?page=0&per_page=5&service="+w+"&environment=production";
  let h=fixture();while(h.data[path].length<5)h.data[path].push({hostname:"DOMAIN_CANARY"});
  let r=await run(h),x=r.reports[0];
  assert.equal(x.inventoryPerformed,false);assert.equal(x.partialInventory,true);assert.equal(r.inventoryComplete,false);
  assert.equal(x.status,"domain_page_unverified_partial_inventory");assert.deepEqual(x.sectionCompleteness,{domains:false,nonDomain:true});
  assert.equal(x.settings.bindings.knownNonsecretMatch,true);assert.equal(x.customDomain,undefined);
  assert.equal(x.customDomainPage.pageLimitReached,true);
  assert.equal(x.customDomainPage.observedCount,5);privacy(r);
  for(const info of [undefined,null,{count:1,page:0},{count:1,page:0,per_page:4},{count:2,page:0,per_page:5},{count:1,page:2,per_page:5},{count:1,page:0,per_page:5,total_pages:2},["RAW_CANARY"]]){
    h=fixture();const orig=h.fetchImpl;
    h.fetchImpl=async(url,init)=>{
      const result=await orig(url,init);
      if(url.endsWith(path)){const body=await result.json();return Response.json({...body,result_info:info});}
      return result;
    };
    r=await run(h);x=r.reports[0];assert.equal(x.inventoryPerformed,false);assert.equal(x.partialInventory,true);
    assert.equal(x.settings.bindings.knownNonsecretMatch,true);assert.equal(x.customDomain,undefined);
    assert.equal(x.customDomainPage.completeWithinRequestedPage,false);
    if(info===undefined)assert.equal(x.customDomainPage.paginationInfoShape,"absent");
    if(info===null)assert.equal(x.customDomainPage.paginationInfoShape,"null");privacy(r);
  }
  h=fixture();const orig=h.fetchImpl;
  h.fetchImpl=async(url,init)=>{
    const result=await orig(url,init);
    if(url.endsWith(path)){const body=await result.json();return Response.json({...body,result_info:{total_count:999,count:1,page:0,per_page:5,total_pages:1}});}
    return result;
  };
  r=await run(h);assert.equal(r.inventoryComplete,true);assert.equal(r.reports[0].customDomain.reportedServiceCount,1);assert.doesNotMatch(JSON.stringify(r),/999|total_count|reportedTotalCount/);privacy(r);
});

test("version provenance distinguishes reviewed annotation format, source, timestamp, absent and malformed without emitting receipt or digest",async()=>{
  const h=fixture(),s="/scripts/"+targets[0][0]+"-a2a",v=h.data[s+"/versions/"+uuid(targets[0][1])];
  v.metadata.source="wrangler";v.metadata.created_on="2026-12-25T05:47:34.123Z";
  v.annotations={"workers/message":"Vizier ALLOW receipt RECEIPT_CANARY src a4059f8196ed"};
  let r=await run(h),p=r.reports[0].versionProvenance;
  assert.equal(p.sourceLabel,"wrangler");assert.equal(p.creationTimeMatchesReviewedSecond,"matches");
  assert.equal(p.receiptAnnotation,"known_vizier_allow_format");assert.equal(p.reviewedSourceDigestMatch,"matches");
  assert.equal(r.reports[1].versionProvenance.sourceLabel,"absent");assert.equal(r.reports[1].versionProvenance.reviewedSourceDigestMatch,"not_reviewed");
  assert.doesNotMatch(JSON.stringify(r),/a4059f8196ed|2026-12-25T05:47:34/);privacy(r);
  v.metadata.source="SOURCE_CANARY";v.metadata.created_on="DATE_CANARY";v.annotations={"workers/message":{RAW_CANARY:true}};
  r=await run(h);p=r.reports[0].versionProvenance;
  assert.equal(p.sourceLabel,"other");assert.equal(p.creationTimeMatchesReviewedSecond,"unverified");
  assert.equal(p.receiptAnnotation,"unverified");assert.equal(p.reviewedSourceDigestMatch,"unverified");privacy(r);
  v.annotations={"workers/message":"Vizier ALLOW receipt RECEIPT_CANARY src 111111111111"};
  r=await run(h);assert.equal(r.reports[0].versionProvenance.reviewedSourceDigestMatch,"differs");
  assert.doesNotMatch(JSON.stringify(r),/111111111111/);privacy(r);
});
