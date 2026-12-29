// Four reviewed Workers: inactive staging ONLY. No activation capability.
// Inactive means no active traffic change, not private: version previews may be reachable.
// Separate owner approval, version-specific byte proof and stage-specific
// authorization must be reviewed before any activation adapter is developed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { bundleDigest, DIGEST_PREFIX } from "./deploy-all.js";
import { canonicalize, readDeploymentGrant, readVizierCredential,
  runGatedDeploy, workerTargetFor } from "./vizier-gated-deploy.js";

export const TARGETS = Object.freeze({
  "corridor-sanctions-assistant":{prefix:"adf69f83",secrets:2},
  "critical-minerals-due-diligence":{prefix:"f33057e8",secrets:3},
  "dual-use-technology-export":{prefix:"9f174fb3",secrets:3},
  "m2m-escrow-arbiter":{prefix:"0340aabd",secrets:2}
});
const EXPECTED_BUNDLE_DIGEST="45b86f3aa1b8";
const EXPECTED_LOCK_HASH="4c41549ca5484d567ecea92b8edc23f6d76e2007f71640c8341d06a87486d828";
const EXPECTED_MODULE_BYTES=9183314;
const EXPECTED_MODULE_SHA256="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const ADDED_ROUTE="/v1/middle-corridor/deal-risk";
const EXACT_OLD_ROUTES=[
  "/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
  "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
  "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
].sort();
export function exactReviewedDelta(before,after){
  if(canonicalize(before)===canonicalize(after))return "exact_equal";
  const next=structuredClone(before), row=next.named_handlers.find(x=>x.name==="DIRECT_V1_ROUTES");
  if(!row||canonicalize(row.handlers)!==canonicalize(EXACT_OLD_ROUTES))throw Error("Four Worker unexpected named handler delta.");
  row.handlers=[...row.handlers,ADDED_ROUTE].sort();
  if(canonicalize(next)!==canonicalize(after))throw Error("Four Worker unexpected named handler delta.");
  return "exact_reviewed_route_addition";
}
function buildAdapter(TARGET){
 if(!Object.hasOwn(TARGETS,TARGET))throw Error("Four Worker target unreviewed.");
 const WORKER=TARGET+"-a2a", HOST=TARGET+".agendamcp.dpdns.org", SECRET_COUNT=TARGETS[TARGET].secrets;
const ZONE = "agendamcp.dpdns.org";
const CRON = "17 * * * *";
const ACCOUNT_HASH = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const COMPATIBILITY_DATE = "2026-05-22";
const CONFIG_HASH = "ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87";
const DB = "fb2d998c-007e-4c16-abb0-207727da1589";
const KV = "d2228183999246ccbec8aa2d5f130bfc";

// The live source config is pinned to the exact reviewed observation. Generate
// only the one environment rather than carrying any sibling deploy settings.
function strictConfig(source) {
  if (createHash("sha256").update(source).digest("hex")!==CONFIG_HASH)
    throw Error("Four Worker source configuration differs from reviewed template.");
  const vars=plainVars(source);
  const env="env."+TARGET;
  return [
    'name = "agenda-intelligence-a2a"',
    'compatibility_date = "'+COMPATIBILITY_DATE+'"',
    '', '['+env+']', 'name = "'+WORKER+'"',
    'main = "src/index.js"', 'workers_dev = true', 'preview_urls = true',
    '', '[['+env+'.routes]]', 'pattern = "'+HOST+'"', 'zone_name = "'+ZONE+'"',
    'custom_domain = true', 'enabled = true', 'previews_enabled = false',
    '', '['+env+'.observability]', 'enabled = true', 'redact_query_string = false',
    '', '['+env+'.vars]', ...Object.entries(vars).map(([k,v])=>k+' = '+JSON.stringify(v)),
    '', '[['+env+'.services]]', 'binding = "VIZIER"', 'service = "vizier"', 'environment = "production"',
    '', '[['+env+'.kv_namespaces]]', 'binding = "AGENDA_USAGE"', 'id = "'+KV+'"',
    '', '['+env+'.version_metadata]', 'binding = "CF_VERSION_METADATA"',
    '', '[['+env+'.d1_databases]]', 'binding = "PAYMENT_LEDGER"', 'database_id = "'+DB+'"',
    // Only for strict version-upload comparison, never triggers deploy.
    '', '['+env+'.triggers]', 'crons = ["'+CRON+'"]', ''
  ].join("\n");
}

function plainVars(source) {
  const match = source.split("[env."+TARGET+".vars]\n");
  if (match.length!==2) throw Error("Four Worker variables are unreviewed.");
  const vars = {};
  for (const line of match[1].split("\n[")[0].split("\n").map(s => s.trim())) {
    if (!line || line.startsWith("#")) continue;
    const row = /^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if (!row || Object.hasOwn(vars, row[1])) throw Error("Four Worker variable format is unreviewed.");
    vars[row[1]] = JSON.parse(row[2]);
  }
  if (!Object.hasOwn(vars, "AGENT_PROFILE") || vars.AGENT_PROFILE !== TARGET.replaceAll("-","_") || Object.keys(vars).length!==8)
    throw Error("Wrong Four Worker profile.");
  return vars;
}
function exactBinding(item, expected) {
  return Object.keys(item).length === Object.keys(expected).length &&
    Object.entries(expected).every(([k, v]) => item[k] === v);
}
// The strict failure preserved the Worker, but did not establish its current
// secret names. Observe descriptor-only names, never values, from the
// authenticated settings baseline; demand the identical nonempty set from
// the active and staged version before activation. Never guess or create keys.
function secretDescriptorHash(items) {
  if (!Array.isArray(items)) return null;
  const secrets=items.filter(item=>item?.type==="secret_text");
  if (secrets.length!==SECRET_COUNT||
      secrets.some(item=>Object.keys(item).length!==2||
        !/^[A-Z][A-Z0-9_]{0,127}$/.test(item.name??"")||!Object.hasOwn(item,"name")||!Object.hasOwn(item,"type"))||
      new Set(secrets.map(item=>item.name)).size!==secrets.length) return null;
  return createHash("sha256").update(canonicalize(secrets.map(item=>item.name).sort())).digest("hex");
}
function bindingsMatch(settings, source, versionDetail=false, expectedSecretHash=null) {
  const items = settings?.bindings;
  if (!Array.isArray(items)) return false;
  const expected = new Map([
    ["PAYMENT_LEDGER", {name:"PAYMENT_LEDGER",type:"d1",database_id:DB}],
    ["AGENDA_USAGE", {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:KV}],
    ["CF_VERSION_METADATA", {name:"CF_VERSION_METADATA",type:"version_metadata"}],
    ["VIZIER", {name:"VIZIER",type:"service",service:"vizier",environment:"production"}],
    ...Object.entries(plainVars(source)).map(([name,text])=>[name,{name,type:"plain_text",text}])
  ]);
  const names=new Set();
  if(expectedSecretHash!==null && secretDescriptorHash(items)!==expectedSecretHash) return false;
  for (let item of items) {
    if (!item || typeof item !== "object" || typeof item.name!=="string" || names.has(item.name)) return false;
    names.add(item.name);
    if(item.type==="secret_text") {
      // The package must not carry any secret descriptors or data; live versions
      // may carry only the exact descriptor set already observed and reviewed.
      if(expectedSecretHash===null||expected.has(item.name)) return false;
      continue;
    }
    if(!expected.has(item.name)) return false;
    if (versionDetail && item.type === "service" && !Object.hasOwn(item,"environment")) item={...item,environment:"production"};
    if (item.type === "d1" && Object.hasOwn(item,"id")) {
      if (Object.hasOwn(item,"database_id") && item.id !== item.database_id) return false;
      const {id,...rest} = item; item = {...rest,database_id:id};
    }
    if (!exactBinding(item,expected.get(item.name))) return false;
    expected.delete(item.name);
  }
  return expected.size === 0;
}

// Credential-free pinned Wrangler dry-run packet verification. This is a build
// precondition, not a claim that the remote upload has occurred; exact active
// and staged descriptor checks still take place inside the protected rollout.
async function verifyDryRunPackage(bytes,source,expectedMessage=null){
  strictConfig(source);
  if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024)throw Error("Four Worker dry-run package unverified.");
  const end=bytes.indexOf("\r\n");
  const line=bytes.subarray(0,end).toString("ascii");
  if(end<3||end>100||!/^--[A-Za-z0-9-]+$/.test(line))throw Error("Four Worker dry-run package unverified.");
  let form,meta;
  try{
    form=await new Response(bytes,{headers:{"Content-Type":"multipart/form-data; boundary="+line.slice(2)}}).formData();
    const records=form.getAll("metadata");
    if(records.length!==1||typeof records[0]!=="string")throw Error();
    meta=JSON.parse(records[0]);
  }catch{throw Error("Four Worker dry-run package unverified.");}
  const allowed=new Set(["annotations","bindings","compatibility_date","compatibility_flags","keep_bindings","main_module","package_dependencies"]);
  if(!meta||Object.keys(meta).some(k=>!allowed.has(k))||
    (!meta.annotations||Array.isArray(meta.annotations)||typeof meta.annotations!=="object"||
      canonicalize(meta.annotations)!==canonicalize(expectedMessage===null?{}:{"workers/message":expectedMessage}))||
    (meta.package_dependencies!==undefined&&!Array.isArray(meta.package_dependencies))||
    meta.main_module!=="index.js"||form.getAll(meta.main_module).length!==1||typeof form.get(meta.main_module)==="string"||
    !bindingsMatch(meta,source,true)||meta.compatibility_date!==COMPATIBILITY_DATE||
    (meta.compatibility_flags!==undefined&&(!Array.isArray(meta.compatibility_flags)||meta.compatibility_flags.length!==0))||
    !Array.isArray(meta.keep_bindings)||canonicalize(meta.keep_bindings)!==canonicalize(["secret_text","secret_key"])||
    ["assets","migrations","observability","logpush","tail_consumers","streaming_tail_consumers"].some(k=>Object.hasOwn(meta,k)))
    throw Error("Four Worker dry-run package unverified.");
  const keys=[...form.keys()].sort();
  if(canonicalize(keys)!==canonicalize(["index.js","index.js.map","metadata"]))throw Error("Four Worker dry-run modules unverified.");
  const executable=form.get("index.js"), map=form.get("index.js.map");
  if(typeof executable==="string"||executable.name!=="index.js"||executable.type!=="application/javascript+module"||
     typeof map==="string"||map.name!=="index.js.map"||map.type!=="application/source-map")
    throw Error("Four Worker dry-run modules unverified.");
  const moduleSha256=createHash("sha256").update(Buffer.from(await executable.arrayBuffer())).digest("hex");
  if(executable.size!==EXPECTED_MODULE_BYTES||moduleSha256!==EXPECTED_MODULE_SHA256)throw Error("Four Worker executable differs from the reviewed local build.");
  return {moduleBytes:executable.size,moduleSha256,packageSha256:createHash("sha256").update(bytes).digest("hex")};
}

// All metadata requests are GETs to an immutable account/Worker path. Never print a
// remote response, token, binding inventory, or secret value. Strict equality
// for the observed domain and schedule catches the absent-resource blind spot
// of Wrangler's dashboard diff. The existing token must already allow reads.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SCRIPT="/scripts/"+WORKER;
function metadataClient(fetchImpl,env){
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account??"") || createHash("sha256").update(account).digest("hex")!==ACCOUNT_HASH || !token) throw Error("Four Worker read credentials unavailable.");
  const base="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
  async function get(path) {
    try {
      if(!([SCRIPT+"/schedules",SCRIPT+"/routes?show_zonename=true",SCRIPT+"/subdomain",SCRIPT+"/settings",SCRIPT+"/deployments?per_page=1&page=1",SCRIPT+"/versions?per_page=1&page=1","/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production","/workers/"+WORKER,"/services/"+WORKER].includes(path)|| (path.startsWith(SCRIPT+"/versions/")&&UUID.test(path.slice((SCRIPT+"/versions/").length)))))throw Error();
      const r=await fetchImpl(base+path,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      if (r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??"")) throw Error();
      const reader=r.body?.getReader();if(!reader)throw Error();
      const chunks=[];let length=0;
      for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1048576){await reader.cancel();throw Error();}chunks.push(Buffer.from(value));}
      const parsed=JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const empty=Array.isArray(parsed.errors)&&parsed.errors.length===0&&Array.isArray(parsed.messages)&&parsed.messages.length===0;
      const nil=Object.hasOwn(parsed,"errors")&&parsed.errors===null&&Object.hasOwn(parsed,"messages")&&parsed.messages===null;
      if(parsed.success!==true || !Object.hasOwn(parsed,"result") || !(empty||nil)) throw Error();
      return path.startsWith("/domains/records?")?{items:parsed.result,pageInfo:parsed.result_info}:parsed.result;
    } catch { throw Error("Four Worker metadata read failed; no rollout authorized."); }
  }
  return {get};
}
function optionalEmptyArray(object,key){
  return !Object.hasOwn(object,key)||(Array.isArray(object[key])&&object[key].length===0);
}
function nonVersionedTailConfig(object){
  return Object.fromEntries(["logpush","tail_consumers","streaming_tail_consumers"]
    .filter(key=>Object.hasOwn(object,key)).map(key=>[key,object[key]]));
}
async function verifyMetadata(source, fetchImpl=fetch, env=process.env) {
  const {get}=metadataClient(fetchImpl,env);
  const script=SCRIPT;
  const schedule=await get(script+"/schedules");
  if(!Array.isArray(schedule?.schedules)||schedule.schedules.length!==1||schedule.schedules[0]?.cron!==CRON)
    throw Error("Four Worker schedule differs from reviewed production.");
  const domainPage=await get("/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production");
  const domains=domainPage?.items,pi=domainPage?.pageInfo;
  if(!pi||!Number.isSafeInteger(pi.count)||pi.count!==1||![0,1].includes(pi.page)||pi.per_page!==5||
    (Object.hasOwn(pi,"total_pages")&&(!Number.isSafeInteger(pi.total_pages)||pi.total_pages<0||pi.total_pages>1))||
    !Array.isArray(domains)||domains.length!==1||domains[0]?.hostname!==HOST||
    domains[0]?.zone_name!==ZONE||domains[0]?.enabled!==true||domains[0]?.previews_enabled!==false)
    throw Error("Four Worker custom domain differs from reviewed production.");
  const routes=await get(script+"/routes?show_zonename=true");
  if(!Array.isArray(routes)||routes.length!==0) throw Error("Four Worker routes differ from reviewed production.");
  const subdomain=await get(script+"/subdomain");
  if(subdomain?.enabled!==true||subdomain.previews_enabled!==true) throw Error("Four Worker Worker preview configuration differs.");
  const settings=await get(script+"/settings");
  const secretHash=secretDescriptorHash(settings?.bindings);
  if(!secretHash||!bindingsMatch(settings,source,false,secretHash)) throw Error("Four Worker binding descriptors differ from reviewed production.");
  if(settings.compatibility_date!==COMPATIBILITY_DATE||!Array.isArray(settings.compatibility_flags)||settings.compatibility_flags.length!==0)
    throw Error("Four Worker compatibility settings differ from reviewed production.");
  const worker=await get("/workers/"+WORKER);
  const ob=worker?.observability;
  if(worker?.name!==WORKER||ob?.enabled!==true||ob.head_sampling_rate!==1||
    ob.redact_query_string!==false||ob.logs?.enabled!==true||ob.logs.invocation_logs!==true||
    ob.logs.persist!==true||ob.logs.head_sampling_rate!==1||ob.traces?.enabled!==false||
    (ob.issues!==undefined&&ob.issues?.enabled!==false)||
    (ob.logs.destinations!==undefined&&(!Array.isArray(ob.logs.destinations)||ob.logs.destinations.length!==0))||
    (ob.traces.destinations!==undefined&&(!Array.isArray(ob.traces.destinations)||ob.traces.destinations.length!==0))||
    worker.logpush!==false||!Array.isArray(worker.tail_consumers)||worker.tail_consumers.length!==0||
    !optionalEmptyArray(worker,"streaming_tail_consumers")||
    (Object.hasOwn(settings,"logpush")&&settings.logpush!==false)||
    !optionalEmptyArray(settings,"tail_consumers")||!optionalEmptyArray(settings,"streaming_tail_consumers"))
    throw Error("Four Worker observability differs from reviewed production.");
  const service=await get("/services/"+WORKER);
  const tags=service?.default_environment?.script?.tags;
  if(service?.default_environment?.environment!=="production"||!Array.isArray(tags)||!tags.every(x=>typeof x==="string"))
    throw Error("Four Worker grouping tags differ from reviewed production.");
  const nextTags=tags.filter(x=>!x.startsWith("cf:service=")&&!x.startsWith("cf:environment="));
  nextTags.push("cf:service=agenda-intelligence-a2a","cf:environment="+TARGET);
  if(tags.length!==nextTags.length||tags.some((x,i)=>x!==nextTags[i]))
    throw Error("Four Worker grouping tags differ from reviewed production.");
  // Require exact equality of selected stable metadata pre/post, including tag
  // order, full measured observability, route/domain/schedule and descriptors.
  // Raw metadata and fingerprints never leave this process.
  // Require exact equality of the observed observability shape pre/post.
  // Missing optional API fields remain unknown, not fabricated defaults.
  // Version-level and dashboard config exposed by the settings API must also
  // remain stable. Exclude volatile deployment timestamps and identifiers.
  const configuration={...settings,bindings:[...settings.bindings].sort((a,b)=>a.name.localeCompare(b.name))};
  return {fingerprint:createHash("sha256").update(canonicalize({schedule,domains,domainPage:{count:pi.count,page:pi.page,per_page:pi.per_page,total_pages:pi.total_pages??null},routes,subdomain,bindings:[...settings.bindings].sort((a,b)=>a.name.localeCompare(b.name)),compatibility_date:settings.compatibility_date,compatibility_flags:settings.compatibility_flags,configuration,tags,observability:ob,nonVersionedWorker:nonVersionedTailConfig(worker),nonVersionedSettings:nonVersionedTailConfig(settings)})).digest("hex"),secretHash};
}

function activeDeployment(deployment){
  if(!UUID.test(deployment?.id??"")||deployment.strategy!=="percentage"||
    !Array.isArray(deployment.versions)||deployment.versions.length!==1||
    deployment.versions[0]?.percentage!==100||!UUID.test(deployment.versions[0]?.version_id??""))
    throw Error("Four Worker deployment is not a single verified version.");
  return {id:deployment.id,version:deployment.versions[0].version_id};
}
async function currentState(client){
  const d=await client.get(SCRIPT+"/deployments?per_page=1&page=1");
  if(!Array.isArray(d?.deployments)||d.deployments.length!==1)throw Error("Four Worker active deployment is unverified.");
  const active=activeDeployment(d.deployments[0]);
  const v=await client.get(SCRIPT+"/versions?per_page=1&page=1");
  if(!Array.isArray(v?.items)||v.items.length!==1||!UUID.test(v.items[0]?.id??""))
    throw Error("Four Worker latest version is unverified.");
  return {active,latest:v.items[0].id};
}
function versionDescriptors(v,version,source,secretHash){
  const resources=v?.resources,runtime=resources?.script_runtime,script=resources?.script;
  // Cloudflare documents absent compatibility_flags as the empty set. All
  // other documented version-runtime descriptors, including limits and usage
  // model, must be exactly unchanged. Code etags intentionally change; handler
  // names do not. Refuse unknown resource shapes rather than infer defaults.
  const runtimeKeys=new Set(["compatibility_date","compatibility_flags","exports","limits","migration_tag","usage_model"]);
  if(v?.id!==version||!resources||Object.keys(resources).some(k=>!["bindings","script","script_runtime"].includes(k))||
     !bindingsMatch(resources,source,true,secretHash)||!runtime||
     Object.keys(runtime).some(k=>!runtimeKeys.has(k))||runtime.compatibility_date!==COMPATIBILITY_DATE||
     (runtime.compatibility_flags!==undefined&&(!Array.isArray(runtime.compatibility_flags)||runtime.compatibility_flags.length!==0))||
     !script||typeof script!=="object"||Array.isArray(script)||
     Object.keys(script).some(k=>!["etag","handlers","last_deployed_from","named_handlers"].includes(k))||
     (script.etag!==undefined&&typeof script.etag!=="string")||
     (script.last_deployed_from!==undefined&&typeof script.last_deployed_from!=="string")||
     !Array.isArray(script?.handlers)||!script.handlers.length||!script.handlers.every(name=>typeof name==="string")||
     script.handlers.length!==2||!script.handlers.includes("fetch")||!script.handlers.includes("scheduled")||runtime.usage_model!=="standard"||
     (script.named_handlers!==undefined&&(!Array.isArray(script.named_handlers)||script.named_handlers.some(item=>
       !item||typeof item!=="object"||Array.isArray(item)||Object.keys(item).length!==2||!Object.hasOwn(item,"name")||!Object.hasOwn(item,"handlers")||typeof item.name!=="string"||!Array.isArray(item.handlers)||!item.handlers.every(name=>typeof name==="string")))))
    throw Error("Four Worker staged version descriptors differ from reviewed configuration.");
  const descriptor={
    runtime:{...runtime,compatibility_flags:runtime.compatibility_flags??[]},
    handlers:[...script.handlers].sort(),
    named_handlers:(script.named_handlers??[]).map(item=>({name:item.name,handlers:[...item.handlers].sort()})).sort((a,b)=>a.name.localeCompare(b.name))
  };
  if(descriptor.named_handlers.length!==80||new Set(descriptor.named_handlers.map(x=>x.name)).size!==80||descriptor.named_handlers.some(x=>new Set(x.handlers).size!==x.handlers.length))throw Error("Four Worker named descriptor shape differs from reviewed inventory.");
  if(runtime.exports!==undefined&&(!runtime.exports||typeof runtime.exports!=="object"||Array.isArray(runtime.exports)||Object.keys(runtime.exports).length!==0))
    throw Error("Four Worker declarative export lifecycle unreviewed.");
  if(runtime.migration_tag!==undefined&&runtime.migration_tag!==null&&runtime.migration_tag!=="")
    throw Error("Four Worker migration tag unreviewed.");
  return descriptor;
}

// Official legacy Upload Version API creates an inactive version only:
// https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/create/
// https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/
// bindings_inherit=strict refuses unresolved inherit bindings; keep_bindings
// retains the reviewed secret descriptor types from latest. The pinned active
// == latest precondition is required. This path makes a single raw POST, not
// Wrangler's retrying upload path or tag reconciliation path. No PATCH,
// migration, config sync, active deployment, or automatic replay is possible.
async function prepareAnnotatedPackage(bytes,source,message){
  if(typeof message!=="string"||message.length>512||!/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src 45b86f3aa1b8$/.test(message))throw Error("Four Worker gate receipt missing.");
  await verifyDryRunPackage(bytes,source);
  const firstEnd=bytes.indexOf("\r\n");
  const line=bytes.subarray(0,firstEnd).toString("ascii");
  const header=Buffer.from(line+'\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n');
  if(!bytes.subarray(0,header.length).equals(header))throw Error("Four Worker pinned multipart layout unverified.");
  const end=bytes.indexOf(Buffer.from("\r\n"+line+"\r\n"),header.length);
  if(end<header.length)throw Error("Four Worker pinned multipart layout unverified.");
  const raw=bytes.subarray(header.length,end).toString("utf8");
  const meta=JSON.parse(raw);
  if(!Buffer.from(raw,"utf8").equals(bytes.subarray(header.length,end))||JSON.stringify(meta)!==raw||
    raw.split('"annotations":{}').length!==2)throw Error("Four Worker original metadata encoding unverified.");
  const modified=raw.replace('"annotations":{}','"annotations":'+JSON.stringify({"workers/message":message}));
  // Splice only the compact metadata JSON, leaving the exact multipart
  // boundary, executable module, source-map and every other byte intact.
  const packet=Buffer.concat([bytes.subarray(0,header.length),Buffer.from(modified),bytes.subarray(end)]);
  const verified=await verifyDryRunPackage(packet,source,message);
  const normalized=JSON.parse(modified); normalized.annotations={};
  if(canonicalize(normalized)!==canonicalize(meta))throw Error("Four Worker annotation altered unrelated metadata.");
  return {packet,contentType:"multipart/form-data; boundary="+line.slice(2),requestSha256:verified.packageSha256};
}
async function uploadVersion(bytes,source,message,{env=process.env,fetchImpl=fetch}={}){
  const account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_API_TOKEN;
  if(!/^[a-f0-9]{32}$/i.test(account??"")||createHash("sha256").update(account).digest("hex")!==ACCOUNT_HASH||!token)
    throw Error("Four Worker upload credentials unreviewed.");
  const {packet,contentType,requestSha256}=await prepareAnnotatedPackage(bytes,source,message);
  const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers"+SCRIPT+"/versions?bindings_inherit=strict";
  try{
    // Exactly one call. No retry of any error, 429, 503, timeout, redirect,
    // connection failure, or lost response; a stage may already have been created.
    const r=await fetchImpl(url,{method:"POST",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":contentType},
      body:packet,redirect:"error",signal:AbortSignal.timeout(120000)});
    if(r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))throw Error();
    const reader=r.body?.getReader();if(!reader)throw Error();
    let length=0;const chunks=[];
    for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1048576){await reader.cancel();throw Error();}chunks.push(Buffer.from(value));}
    const parsed=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const empty=Array.isArray(parsed.errors)&&parsed.errors.length===0&&Array.isArray(parsed.messages)&&parsed.messages.length===0;
    const nil=Object.hasOwn(parsed,"errors")&&parsed.errors===null&&Object.hasOwn(parsed,"messages")&&parsed.messages===null;
    if(parsed.success!==true||!(empty||nil)||Object.keys(parsed).some(k=>!["success","errors","messages","result"].includes(k))||
      !parsed.result||typeof parsed.result!=="object"||Array.isArray(parsed.result)||
      Object.keys(parsed.result).some(k=>!["id","number","resources","annotations","metadata","exports_reconciliation","startup_time_ms"].includes(k))||
      !UUID.test(parsed.result.id??"")||
      (Object.hasOwn(parsed.result,"number")&&(!Number.isSafeInteger(parsed.result.number)||parsed.result.number<1))||
      (Object.hasOwn(parsed.result,"startup_time_ms")&&(!Number.isSafeInteger(parsed.result.startup_time_ms)||parsed.result.startup_time_ms<0))||
      (Object.hasOwn(parsed.result,"annotations")&&parsed.result.annotations?.["workers/message"]!==message))throw Error();
    // The documented POST acknowledgment may omit annotations entirely.
    // stageOnly always requires the exact annotation on the independent
    // version GET before reporting a verified inactive stage.
    const reconciliation=parsed.result.exports_reconciliation;
    if(reconciliation!==undefined&&(!reconciliation||typeof reconciliation!=="object"||Array.isArray(reconciliation)||
       Object.values(reconciliation).some(v=>!Array.isArray(v)||v.length!==0)))throw Error();
    // Persist only a safe structured acknowledgment commitment, not the raw
    // response, secret descriptors or receipt ID. Follow-up GET still checks
    // exact version identity, annotation and descriptors before reporting success.
    const record={worker:WORKER,version:parsed.result.id,requestSha256};
    return {version:record.version,requestSha256,recordSha256:createHash("sha256").update(canonicalize(record)).digest("hex")};
  }catch{throw Error("Four Worker upload outcome ambiguous; inspect read-only state; do not retry.");}
}
async function stageOnly({source,upload,fetchImpl=fetch,env=process.env,message,packageProof}){
 if(typeof message!=="string"||message.length>512||!/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src 45b86f3aa1b8$/.test(message))throw Error("Four Worker gate receipt missing.");
 if(!packageProof||packageProof.moduleBytes!==EXPECTED_MODULE_BYTES||packageProof.moduleSha256!==EXPECTED_MODULE_SHA256)throw Error("Four Worker package proof missing.");
 const config=strictConfig(source),client=metadataClient(fetchImpl,env),check=()=>verifyMetadata(source,fetchImpl,env);
 const before=await check(),current=await currentState(client);
 if(current.latest!==current.active.version||!current.active.version.startsWith(TARGETS[TARGET].prefix))
  throw Error("Four Worker reviewed active/latest pair unverified.");
 const old=versionDescriptors(await client.get(SCRIPT+"/versions/"+current.active.version),current.active.version,source,before.secretHash);
 const stable=async()=>{const x=await check();return x.fingerprint===before.fingerprint&&x.secretHash===before.secretHash;};
 try{
  if(!await stable()||canonicalize(await currentState(client))!==canonicalize(current))throw Error("Four Worker metadata or deployment changed before staging.");
  const uploaded=await upload(config,message);
  if(!uploaded||!UUID.test(uploaded.version??"")||uploaded.version===current.active.version||!(/^[a-f0-9]{64}$/.test(uploaded.recordSha256??""))||!(/^[a-f0-9]{64}$/.test(uploaded.requestSha256??"")))throw Error("Four Worker upload identity unverified; do not retry.");
  const staged=await client.get(SCRIPT+"/versions/"+uploaded.version);
  if(staged?.annotations?.["workers/message"]!==message)throw Error("Four Worker staged upload annotation unverified.");
  const next=versionDescriptors(staged,uploaded.version,source,before.secretHash);
  const descriptorComparison=exactReviewedDelta(old,next);
  if(!await stable())throw Error("Four Worker metadata changed; inspect without retry.");
  const after=await currentState(client);
  if(canonicalize(after.active)!==canonicalize(current.active)||after.latest!==uploaded.version)throw Error("Four Worker active deployment or staged identity changed; inspect without retry.");
  return {worker:WORKER,activeVersion:current.active.version,stagedVersion:uploaded.version,uploadRecordSha256:uploaded.recordSha256,
    uploadRequestSha256:uploaded.requestSha256,localModuleSha256:packageProof.moduleSha256,localModuleBytes:packageProof.moduleBytes,descriptorComparison,
    status:"staged_inactive_pending_remote_byte_proof",activeUnchanged:true,previewMayBeAccessible:true,remoteModuleBytesVerified:false,activationPerformed:false,activationAuthorized:false};
 }finally{if(!await stable())throw Error("Four Worker metadata changed; do not report success.");}
}
return {strictConfig,verifyDryRunPackage,verifyMetadata,prepareAnnotatedPackage,stageOnly,uploadVersion};
}
export function createFourStageAdapter(target){
 const {uploadVersion:omitted,...safe}=buildAdapter(target);
 return safe;
}
export function assertStageDispatch(env){
 if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/four-worker-version-stage.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.EXCLUSIVE_CHANGE_WINDOW!=="true"||env.CONFIRM_STAGE_ONLY!=="true"||!Object.hasOwn(TARGETS,env.DEPLOY_TARGET??""))throw Error("Four Worker protected stage-only dispatch required.");
}
async function main(){
 assertStageDispatch(process.env);
 const target=process.env.DEPLOY_TARGET,adapter=buildAdapter(target);
 if(workerTargetFor(target)!=="worker:"+target+"-a2a")throw Error("Four Worker wrong target.");
 if(createHash("sha256").update(process.env.CLOUDFLARE_ACCOUNT_ID??"").digest("hex")!=="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845"||!process.env.CLOUDFLARE_API_TOKEN)
   throw Error("Four Worker account or credentials unreviewed.");
 const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536}).trim();
 const commit=git(["rev-parse","--verify","HEAD"]);
 if(commit!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw Error("Four Worker immutable clean main required.");
 const {digest}=await bundleDigest();
 if(digest!==EXPECTED_BUNDLE_DIGEST||createHash("sha256").update(await readFile(new URL("../package-lock.json",import.meta.url))).digest("hex")!==EXPECTED_LOCK_HASH)throw Error("Four Worker source drift.");
 const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
 const packageBytes=await readFile(join(process.env.RUNNER_TEMP,"four-stage-dry-run.multipart"));
 const packageProof=await adapter.verifyDryRunPackage(packageBytes,source);
 let result;
 const gate=await runGatedDeploy({metadata:{commit,dirty:false},apiKey:await readVizierCredential(),grant:await readDeploymentGrant(),env:target,
 execute:async receipt=>{result=await adapter.stageOnly({source,upload:(_config,message)=>adapter.uploadVersion(packageBytes,source,message),env:process.env,
 message:"Vizier ALLOW receipt "+receipt+" "+DIGEST_PREFIX+" "+digest,packageProof});return 0;}});
 if(gate.decision!=="ALLOW"||!result)throw Error("Four Worker gate denied or stage unverified.");
 console.log(JSON.stringify({...result,gitCommit:commit,bundleDigest:digest}));
 return 0;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
 main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Four Worker staging stopped; inactive version may exist; inspect read-only state before any further operation. No activation attempted.");process.exitCode=1;});
