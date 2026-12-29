// One incident-scoped inventory of four already observed Workers. No rollout
// authority, mutation, arbitrary target, raw metadata, or secret-name output.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const TARGETS = Object.freeze([
  ["corridor-sanctions-assistant","adf69f83","2026-12-25T05:47:34","a4059f8196ed"],
  ["critical-minerals-due-diligence","f33057e8","2026-12-25T17:21:50",null],
  ["dual-use-technology-export","9f174fb3","2026-12-25T17:26:34",null],
  ["m2m-escrow-arbiter","0340aabd","2026-12-25T17:31:06",null]
]);
const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const CONFIG_HASH="ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87";
const DATE="2026-05-22", ZONE="agendamcp.dpdns.org", KNOWN_CRON="17 * * * *";
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const CATEGORIES=["d1","kv_namespace","version_metadata","service","plain_text","secret_text"];
const RUNTIME_FIELDS=["compatibility_date","compatibility_flags","exports","limits","migration_tag","usage_model"];
const CONFIG_FIELDS=["limits","usage_model","placement","cache_options","migrations","logpush","tail_consumers","streaming_tail_consumers"];
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const size=x=>Array.isArray(x)?x.length:null;
const sha=x=>createHash("sha256").update(x).digest("hex");
const stable=x=>Array.isArray(x)?"["+x.map(stable).join(",")+"]":record(x)?"{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stable(x[k])).join(",")+"}":JSON.stringify(x);
const equal=(a,b)=>stable(a)===stable(b);
const unknown=(x,keys)=>record(x)?Object.keys(x).filter(k=>!keys.includes(k)).length:null;
const failed=()=>Error("Remaining Worker inventory stopped; metadata unavailable or unverified.");
const flag=(v,expected)=>v===undefined?"absent":v===expected?"matches":typeof v===typeof expected?"differs":"unverified";
const shape=x=>x===undefined?"absent":x===null?"null":Array.isArray(x)?"array":record(x)?"object":typeof x;
function arrayShape(x){return {shape:shape(x),count:size(x)};}
function descriptorShape(x){return {shape:shape(x),fieldCount:record(x)?Object.keys(x).length:null,arrayCount:size(x)};}
function expectedBindings(source,slug){
  const marker="[env."+slug+".vars]\n", tail=source.split(marker);
  if(tail.length!==2)throw failed();
  const block=tail[1].split("\n[")[0], expected=new Map([
    ["PAYMENT_LEDGER",{name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"}],
    ["AGENDA_USAGE",{name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"}],
    ["CF_VERSION_METADATA",{name:"CF_VERSION_METADATA",type:"version_metadata"}],
    ["VIZIER",{name:"VIZIER",type:"service",service:"vizier",environment:"production"}]
  ]);
  for(const line of block.split("\n").map(s=>s.trim())){
    if(!line||line.startsWith("#"))continue;
    const row=/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if(!row||expected.has(row[1]))throw failed();
    expected.set(row[1],{name:row[1],type:"plain_text",text:JSON.parse(row[2])});
  }
  if(expected.get("AGENT_PROFILE")?.text!==slug.replaceAll("-","_")||expected.size!==12||
    !source.includes("[env."+slug+".triggers]\ncrons = []"))throw failed();
  return expected;
}
function bindingReport(items,expected){
  const counts=Object.fromEntries(CATEGORIES.map(k=>[k,0]));
  const mismatches=Object.fromEntries(CATEGORIES.filter(k=>k!=="secret_text").map(k=>[k,0]));
  const shapeMismatches={...mismatches}, valueMismatches={...mismatches};
  const found=new Set(),names=new Set(),secrets=new Set();
  let malformed=0,duplicateNames=0,unexpected=0,otherType=0,invalidSecret=0;
  let d1IdAlias=0,d1DatabaseId=0,serviceEnvOmitted=0,serviceEnvProduction=0,serviceEnvOther=0;
  for(let item of Array.isArray(items)?items:[]){
    if(!record(item)||typeof item.name!=="string"){malformed++;continue;}
    if(names.has(item.name))duplicateNames++;
    names.add(item.name);
    if(CATEGORIES.includes(item.type))counts[item.type]++;else otherType++;
    if(item.type==="secret_text"){
      if(Object.keys(item).length!==2||!own(item,"name")||!own(item,"type")||
        !/^[A-Z][A-Z0-9_]{0,127}$/.test(item.name)||expected.has(item.name))invalidSecret++;
      secrets.add(item.name);continue;
    }
    const target=expected.get(item.name);
    if(!target){unexpected++;continue;}
    found.add(item.name);
    if(item.type==="service"){
      if(!own(item,"environment")){serviceEnvOmitted++;item={...item,environment:"production"};}
      else if(item.environment==="production")serviceEnvProduction++;
      else serviceEnvOther++;
    }
    if(item.type==="d1"){
      if(own(item,"database_id"))d1DatabaseId++;
      if(own(item,"id")){
        d1IdAlias++;
        if(own(item,"database_id")&&item.id!==item.database_id){mismatches[target.type]++;valueMismatches[target.type]++;continue;}
        const {id,...rest}=item;item={...rest,database_id:id};
      }
    }
    const shapeOk=Object.keys(item).length===Object.keys(target).length&&Object.keys(target).every(k=>own(item,k));
    const valueOk=Object.entries(target).every(([k,v])=>item[k]===v);
    if(!shapeOk)shapeMismatches[target.type]++;
    if(!valueOk)valueMismatches[target.type]++;
    if(!shapeOk||!valueOk)mismatches[target.type]++;
  }
  const missing=expected.size-found.size;
  const secretDescriptorSetValid=Array.isArray(items)&&counts.secret_text<=64&&invalidSecret===0&&secrets.size===counts.secret_text;
  const knownNonsecretMatch=Array.isArray(items)&&[malformed,duplicateNames,unexpected,otherType,missing,...Object.values(mismatches)].every(v=>v===0);
  return {secrets,report:{array:Array.isArray(items),totalCount:size(items),counts,expectedNonsecretCount:expected.size,
    malformed,duplicateNames,unexpected,otherType,invalidSecret,missing,mismatches,shapeMismatches,valueMismatches,
    d1IdAlias,d1DatabaseId,serviceEnvOmitted,serviceEnvProduction,serviceEnvOther,secretDescriptorSetValid,knownNonsecretMatch}};
}
function runtimeReport(runtime,script){
  const handlers=script?.handlers,named=script?.named_handlers;
  const handlerShape=Array.isArray(handlers)&&handlers.every(v=>typeof v==="string");
  const namedShape=named===undefined||(Array.isArray(named)&&named.every(v=>record(v)&&typeof v.name==="string"&&Array.isArray(v.handlers)&&v.handlers.every(e=>typeof e==="string")));
  const names=namedShape&&Array.isArray(named)?named.map(v=>v.name):[];
  const usage=runtime?.usage_model;
  return {shape:shape(runtime),unknownFields:unknown(runtime,RUNTIME_FIELDS),
    fieldsPresent:Object.fromEntries(RUNTIME_FIELDS.map(k=>[k,own(runtime,k)])),
    compatibilityDateMatches:flag(runtime?.compatibility_date,DATE),
    compatibilityFlags:{...arrayShape(runtime?.compatibility_flags),emptyOrOmitted:runtime?.compatibility_flags===undefined||(Array.isArray(runtime.compatibility_flags)&&runtime.compatibility_flags.length===0)},
    usageModel:["standard","bundled","unbound"].find(x=>x===usage)??(usage===undefined?"absent":"other_or_unverified"),
    limits:{...descriptorShape(runtime?.limits),cpuMsMatches30k:flag(runtime?.limits?.cpu_ms,30000),cpuMsMatches300k:flag(runtime?.limits?.cpu_ms,300000),unknownFields:unknown(runtime?.limits,["cpu_ms","subrequests"])},
    exports:descriptorShape(runtime?.exports),migrationTag:shape(runtime?.migration_tag),
    scriptShape:shape(script),handlerShape,handlerCount:size(handlers),fetchHandler:handlerShape&&handlers.includes("fetch"),
    scheduledHandler:handlerShape&&handlers.includes("scheduled"),otherHandlerCount:handlerShape?handlers.filter(v=>!["fetch","scheduled"].includes(v)).length:null,
    namedShape,namedCount:size(named),namedDuplicateCount:namedShape?names.length-new Set(names).size:null};
}
function observabilityReport(worker,settings){
  const o=worker?.observability;
  const shapes=Object.fromEntries(CONFIG_FIELDS.map(k=>[k,descriptorShape(settings?.[k])]));
  return {workerShape:shape(worker),observabilityShape:shape(o),enabled:flag(o?.enabled,true),
    headSamplingRateIsOne:flag(o?.head_sampling_rate,1),redactQueryStringFalse:flag(o?.redact_query_string,false),
    logs:{shape:shape(o?.logs),enabled:flag(o?.logs?.enabled,true),invocationLogs:flag(o?.logs?.invocation_logs,true),
      persist:flag(o?.logs?.persist,true),headSamplingRateIsOne:flag(o?.logs?.head_sampling_rate,1),destinations:arrayShape(o?.logs?.destinations)},
    traces:{shape:shape(o?.traces),disabled:flag(o?.traces?.enabled,false),destinations:arrayShape(o?.traces?.destinations)},
    issues:{shape:shape(o?.issues),disabled:flag(o?.issues?.enabled,false)},
    unknownObservabilityFields:unknown(o,["enabled","head_sampling_rate","redact_query_string","logs","traces","issues"]),
    unknownLogFields:unknown(o?.logs,["enabled","invocation_logs","persist","head_sampling_rate","destinations"]),
    unknownTraceFields:unknown(o?.traces,["enabled","head_sampling_rate","persist","destinations"]),
    unknownIssueFields:unknown(o?.issues,["enabled"]),
    workerNonversioned:{logpushFalse:flag(worker?.logpush,false),tailConsumers:arrayShape(worker?.tail_consumers),streamingTailConsumers:arrayShape(worker?.streaming_tail_consumers)},
    settingsNonversioned:shapes,settingsLogpushFalse:flag(settings?.logpush,false),
    settingsObservabilityShape:shape(settings?.observability),
    settingsObservabilityMatchesWorker:settings?.observability===undefined?null:equal(settings.observability,o),
    otherWorkerTopLevelFieldCount:unknown(worker,["name","observability","logpush","tail_consumers","streaming_tail_consumers"])};
}
function domainPageReport(page){
  const items=page?.items,info=page?.pageInfo;
  const serviceCount=own(info,"count")&&Number.isSafeInteger(info.count)&&info.count>=0?info.count:null;
  const firstPageVerified=record(info)&&(info.page===0||info.page===1);
  const requestedPageSizeMatches=record(info)&&info.per_page===5;
  const pageLimitReached=Array.isArray(items)&&items.length>=5;
  const pageCountCompatible=!own(info,"total_pages")||Number.isSafeInteger(info.total_pages)&&info.total_pages>=0&&info.total_pages<=1;
  // Cloudflare documents count as results for the requested service, but
  // total_count is unfiltered account-wide and must not be reported. Demand
  // positive per-service pagination evidence, not just a short array.
  return {observedCount:size(items),paginationInfoShape:shape(info),reportedServiceCount:serviceCount,
    firstPageVerified,requestedPageSizeMatches,pageLimitReached,pageCountCompatible,
    completeWithinRequestedPage:Array.isArray(items)&&!pageLimitReached&&serviceCount===items.length&&firstPageVerified&&requestedPageSizeMatches&&pageCountCompatible};
}
function versionProvenance(version,target){
  const metadata=version?.metadata,annotations=version?.annotations;
  const sources=["unknown","api","wrangler","terraform","dash","dash_template","integration","quick_editor","playground","workersci","cf_cli"];
  const source=metadata?.source,date=metadata?.created_on,message=annotations?.["workers/message"];
  const sourceLabel=sources.find(x=>x===source)??(source===undefined?"absent":typeof source==="string"?"other":"unverified");
  const dateMatches=date===undefined?"absent":typeof date==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(date)&&Number.isFinite(Date.parse(date))?
    (date.slice(0,19)===target.createdSecond?"matches":"differs"):"unverified";
  const match=typeof message==="string"&&/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src ([0-9a-f]{12})$/.exec(message);
  const receiptAnnotation=message===undefined?"absent":typeof message!=="string"?"unverified":match?"known_vizier_allow_format":"other";
  const reviewedSourceDigestMatch=target.sourceDigest===null?"not_reviewed":message===undefined?"absent":match?(match[1]===target.sourceDigest?"matches":"differs"):"unverified";
  return {metadataShape:shape(metadata),sourceLabel,creationTimeMatchesReviewedSecond:dateMatches,annotationShape:shape(annotations),
    receiptAnnotation,reviewedSourceDigestMatch};
}
function structuralChecks(snapshot,version,slug){
  const {schedule,domains,routes,subdomain,settings,worker,service}=snapshot;
  const resources=version?.resources;
  return {scheduleStructure:record(schedule)&&Array.isArray(schedule.schedules),
    domainPage:domainPageReport(domains).completeWithinRequestedPage,routesArray:Array.isArray(routes),
    subdomainObject:record(subdomain),settingsObject:record(settings),settingsBindingsArray:Array.isArray(settings?.bindings),
    workerIdentity:record(worker)&&worker.name===slug+"-a2a",workerObservabilityObject:record(worker?.observability),
    serviceStructure:record(service)&&record(service.default_environment)&&record(service.default_environment.script)&&Array.isArray(service.default_environment.script.tags),
    versionResourcesObject:record(resources),versionBindingsArray:Array.isArray(resources?.bindings),
    versionScriptObject:record(resources?.script),versionRuntimeObject:record(resources?.script_runtime)};
}
function visibleReport(snapshot,version,slug,expected){
  const {schedule,domains:domainPage,routes,subdomain,settings,worker,service}=snapshot;
  const domains=domainPage?.items;
  const cron=schedule?.schedules, knownCron=Array.isArray(cron)?cron.filter(v=>v?.cron===KNOWN_CRON).length:null;
  const host=slug+"."+ZONE;
  const domainItems=Array.isArray(domains)?domains:[];
  const targetDomain=domainItems.filter(d=>d?.hostname===host);
  const resources=version?.resources;
  const s=bindingReport(settings?.bindings,expected),v=bindingReport(resources?.bindings,expected);
  const tags=service?.default_environment?.script?.tags;
  const tagShape=Array.isArray(tags)&&tags.every(x=>typeof x==="string");
  const tagService="cf:service=agenda-intelligence-a2a",tagEnv="cf:environment="+slug;
  const newTags=tagShape?[...tags.filter(x=>!x.startsWith("cf:service=")&&!x.startsWith("cf:environment=")),tagService,tagEnv]:null;
  return {schedule:{shape:shape(cron),count:size(cron),trackedEmptyMatches:Array.isArray(cron)&&cron.length===0,
    knownFleet17HourlyCount:knownCron,unknownOrMalformedCount:knownCron===null?null:cron.length-knownCron},
    customDomain:{shape:shape(domains),count:size(domains),...domainPageReport(domainPage),knownHostnameCount:targetDomain.length,
      expectedZoneCount:targetDomain.filter(x=>x.zone_name===ZONE).length,enabledCount:targetDomain.filter(x=>x.enabled===true).length,
      previewsDisabledCount:targetDomain.filter(x=>x.previews_enabled===false).length,unknownOrMalformedCount:Array.isArray(domains)?domains.length-targetDomain.length:null},
    routes:{...arrayShape(routes),trackedEmptyMatches:Array.isArray(routes)&&routes.length===0},
    subdomain:{enabled:flag(subdomain?.enabled,true),previewsEnabled:flag(subdomain?.previews_enabled,true)},
    workerNameMatches:worker?.name===slug+"-a2a",
    settings:{shape:shape(settings),otherTopLevelFieldCount:unknown(settings,["bindings","compatibility_date","compatibility_flags","observability",...CONFIG_FIELDS]),compatibilityDateMatches:flag(settings?.compatibility_date,DATE),
      compatibilityFlags:{...arrayShape(settings?.compatibility_flags),emptyOrOmitted:settings?.compatibility_flags===undefined||(Array.isArray(settings.compatibility_flags)&&settings.compatibility_flags.length===0)},
      bindings:s.report},
    activeVersion:{resourcesShape:shape(resources),unknownResourceFields:unknown(resources,["bindings","script","script_runtime"]),
      bindings:v.report,runtime:runtimeReport(resources?.script_runtime,resources?.script)},
    secretDescriptorSetsEqual:s.report.secretDescriptorSetValid&&v.report.secretDescriptorSetValid&&s.secrets.size===v.secrets.size&&[...s.secrets].every(x=>v.secrets.has(x)),
    observability:observabilityReport(worker,settings),
    grouping:{productionDefaultEnvironment:flag(service?.default_environment?.environment,"production"),tagShape,tagCount:size(tags),
      expectedServiceTagCount:tagShape?tags.filter(x=>x===tagService).length:null,expectedEnvironmentTagCount:tagShape?tags.filter(x=>x===tagEnv).length:null,
      otherGroupingTagCount:tagShape?tags.filter(x=>x!==tagService&&x!==tagEnv).length:null,
      duplicateTagCount:tagShape?tags.length-new Set(tags).size:null,
      unchangedByKnownTagRewrite:tagShape&&equal(tags,newTags)}};
}
function client(env,fetchImpl){
  if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||sha(env.CLOUDFLARE_ACCOUNT_ID)!==ACCOUNT_HASH||!env.CLOUDFLARE_API_TOKEN)throw failed();
  const origin="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers";
  const scripts=TARGETS.map(([slug,prefix])=>({slug,prefix,worker:slug+"-a2a"}));
  return async(target,path,version=null)=>{
    try{
      if(!scripts.some(t=>t.slug===target.slug&&t.prefix===target.prefix&&t.worker===target.worker))throw failed();
      const s="/scripts/"+target.worker;
      const fixed=[s+"/deployments?per_page=1&page=1",s+"/versions?per_page=1&page=1",s+"/schedules",
        s+"/routes?show_zonename=true",s+"/subdomain",s+"/settings","/workers/"+target.worker,"/services/"+target.worker,
        "/domains/records?page=0&per_page=5&service="+target.worker+"&environment=production"];
      if(!fixed.includes(path)&&!(UUID.test(version??"")&&version.startsWith(target.prefix)&&path===s+"/versions/"+version))throw failed();
      const r=await fetchImpl(origin+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      if(r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))throw failed();
      const reader=r.body?.getReader();if(!reader)throw failed();
      let length=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1048576){await reader.cancel();throw failed();}chunks.push(Buffer.from(value));}
      const p=JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const empty=Array.isArray(p.errors)&&p.errors.length===0&&Array.isArray(p.messages)&&p.messages.length===0;
      const nil=own(p,"errors")&&p.errors===null&&own(p,"messages")&&p.messages===null;
      if(p.success!==true||!own(p,"result")||!(empty||nil))throw failed();
      // Retain pagination metadata only for the fixed custom-domain endpoint.
      // It is checked in memory; only safe counts and shape flags are reported.
      return path.startsWith("/domains/records?")?{items:p.result,pageInfo:p.result_info}:p.result;
    }catch{throw failed();}
  };
}
async function state(get,target){
  const s="/scripts/"+target.worker;
  const d=await get(target,s+"/deployments?per_page=1&page=1"),v=await get(target,s+"/versions?per_page=1&page=1");
  const deployment=Array.isArray(d?.deployments)&&d.deployments.length===1?d.deployments[0]:null;
  const active=deployment?.strategy==="percentage"&&Array.isArray(deployment.versions)&&deployment.versions.length===1&&deployment.versions[0]?.percentage===100?deployment.versions[0].version_id:null;
  const latest=Array.isArray(v?.items)&&v.items.length===1?v.items[0]?.id:null;
  if(!UUID.test(deployment?.id??"")||!UUID.test(active??"")||active!==latest||!active.startsWith(target.prefix))return null;
  return {deployment:deployment.id,version:active};
}
async function metadata(get,target){
  const s="/scripts/"+target.worker;
  return {
    schedule:await get(target,s+"/schedules"),
    domains:await get(target,"/domains/records?page=0&per_page=5&service="+target.worker+"&environment=production"),
    routes:await get(target,s+"/routes?show_zonename=true"),
    subdomain:await get(target,s+"/subdomain"),settings:await get(target,s+"/settings"),
    worker:await get(target,"/workers/"+target.worker),service:await get(target,"/services/"+target.worker)
  };
}
async function inventoryOne(get,target,expected){
  const result={worker:target.worker,reviewedVersionPrefix:target.prefix};
  try{
    const before=await state(get,target);
    if(before===null)return {...result,status:"reviewed_active_latest_pair_unverified",inventoryPerformed:false};
    const snapshot=await metadata(get,target);
    const path="/scripts/"+target.worker+"/versions/"+before.version;
    const version=await get(target,path,before.version);
    if(version?.id!==before.version)return {...result,status:"version_detail_identity_unverified",inventoryPerformed:false};
    const second=await metadata(get,target),after=await state(get,target);
    // Raw snapshots and full IDs remain in memory. Exact equality of both
    // observations is conservative; volatile/unrecognized changes stop the
    // report rather than leaking raw metadata or inventing a baseline.
    if(!equal(before,after)||!equal(snapshot,second))return {...result,status:"metadata_or_version_changed",inventoryPerformed:false};
    const checks=structuralChecks(snapshot,version,target.slug);
    const {domainPage,...nonDomainChecks}=checks, nonDomainComplete=Object.values(nonDomainChecks).every(Boolean);
    if(!nonDomainComplete)return {...result,status:"metadata_structure_unverified",activeAt100Percent:true,
      inventoryPerformed:false,partialInventory:false,sectionCompleteness:{domains:domainPage,nonDomain:false},
      structuralChecks:checks,customDomainPage:domainPageReport(snapshot.domains)};
    const report=visibleReport(snapshot,version,target.slug,expected),provenance=versionProvenance(version,target);
    if(!domainPage){
      // Do not claim domain completeness or disclose detailed unverified domain
      // observations. Other independently shape-valid, stable observations
      // remain useful, prominently marked as partial and never rollout-ready.
      const {customDomain:omitted,...nonDomain}=report;
      return {...result,status:"domain_page_unverified_partial_inventory",activeAt100Percent:true,
        inventoryPerformed:false,partialInventory:true,sectionCompleteness:{domains:false,nonDomain:true},
        structuralChecks:checks,customDomainPage:domainPageReport(snapshot.domains),versionProvenance:provenance,...nonDomain};
    }
    return {...result,status:"reviewed_active_latest_pair_stable",activeAt100Percent:true,inventoryPerformed:true,partialInventory:false,
      sectionCompleteness:{domains:true,nonDomain:true},structuralChecks:checks,versionProvenance:provenance,...report};
  }catch{return {...result,status:"metadata_unavailable_or_unverified",inventoryPerformed:false};}
}
export async function runInventory({source,env,fetchImpl=fetch}){
  if(sha(source)!==CONFIG_HASH)throw failed();
  const targets=TARGETS.map(([slug,prefix,createdSecond,sourceDigest])=>({slug,prefix,createdSecond,sourceDigest,worker:slug+"-a2a",expected:expectedBindings(source,slug)}));
  const get=client(env,fetchImpl),reports=[];
  for(const target of targets)reports.push(await inventoryOne(get,target,target.expected));
  return {inventoryComplete:reports.every(r=>r.inventoryPerformed),reports};
}
export function assertInventoryDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-worker-inventory.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_READ_ONLY!=="true")throw failed();
}
async function main(){
  assertInventoryDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw failed();
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const report=await runInventory({source,env:process.env});
  console.log(JSON.stringify(report));
  return report.inventoryComplete?0:1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Remaining Worker inventory stopped; no verified redacted report.");process.exitCode=1;});
