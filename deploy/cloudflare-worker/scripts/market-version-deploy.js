// Market Entry version-only reconciliation. This adapter has no
// independent deploy authority: the existing principal-signed Vizier gate
// must ALLOW the immutable main commit before the exact Worker can be shipped.
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { open, readFile, rm, mkdtemp } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { bundleDigest, DIGEST_PREFIX } from "./deploy-all.js";
import { tmpdir } from "node:os";
import { canonicalize, readDeploymentGrant, readVizierCredential,
  runGatedDeploy, workerTargetFor } from "./vizier-gated-deploy.js";

export const MARKET_ENV = "kazakhstan-market-entry-readiness";
const WORKER = "kazakhstan-market-entry-readiness-a2a";
const HOST = "kazakhstan-market-entry-readiness.agendamcp.dpdns.org";
const ZONE = "agendamcp.dpdns.org";
const CRON = "17 * * * *";
const VERSION = "4.176.0";
const ACCOUNT_HASH = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const COMPATIBILITY_DATE = "2026-05-22";
const CONFIG_HASH = "ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87";
const DB = "fb2d998c-007e-4c16-abb0-207727da1589";
const KV = "d2228183999246ccbec8aa2d5f130bfc";
const SOURCE = new URL("../wrangler.toml", import.meta.url);

// The live source config is pinned to the exact reviewed observation. Generate
// only the one environment rather than carrying any sibling deploy settings.
export function marketStrictConfig(source) {
  if (createHash("sha256").update(source).digest("hex")!==CONFIG_HASH)
    throw Error("Market source configuration differs from reviewed template.");
  const vars=plainVars(source);
  const env="env."+MARKET_ENV;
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
  const match = /\[env\.kazakhstan-market-entry-readiness\.vars\]\n([\s\S]*?)(?=\n\[)/.exec(source);
  if (!match) throw Error("Market variables are unreviewed.");
  const vars = {};
  for (const line of match[1].split("\n").map(s => s.trim())) {
    if (!line || line.startsWith("#")) continue;
    const row = /^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if (!row || Object.hasOwn(vars, row[1])) throw Error("Market variable format is unreviewed.");
    vars[row[1]] = JSON.parse(row[2]);
  }
  if (!Object.hasOwn(vars, "AGENT_PROFILE") || vars.AGENT_PROFILE !== "market_entry_readiness")
    throw Error("Wrong Market profile.");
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
  if (!secrets.length||secrets.length>64||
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
export async function verifyMarketDryRunPackage(bytes,source){
  marketStrictConfig(source);
  if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024)throw Error("Market dry-run package unverified.");
  const end=bytes.indexOf("\r\n");
  const line=bytes.subarray(0,end).toString("ascii");
  if(end<3||end>100||!/^--[A-Za-z0-9-]+$/.test(line))throw Error("Market dry-run package unverified.");
  let form,meta;
  try{
    form=await new Response(bytes,{headers:{"Content-Type":"multipart/form-data; boundary="+line.slice(2)}}).formData();
    const records=form.getAll("metadata");
    if(records.length!==1||typeof records[0]!=="string")throw Error();
    meta=JSON.parse(records[0]);
  }catch{throw Error("Market dry-run package unverified.");}
  const allowed=new Set(["annotations","bindings","compatibility_date","compatibility_flags","keep_bindings","main_module","package_dependencies"]);
  if(!meta||Object.keys(meta).some(k=>!allowed.has(k))||
    (meta.annotations!==undefined&&(!meta.annotations||Array.isArray(meta.annotations)||typeof meta.annotations!=="object"||Object.keys(meta.annotations).length!==0))||
    (meta.package_dependencies!==undefined&&!Array.isArray(meta.package_dependencies))||
    meta.main_module!=="index.js"||form.getAll(meta.main_module).length!==1||typeof form.get(meta.main_module)==="string"||
    !bindingsMatch(meta,source,true)||meta.compatibility_date!==COMPATIBILITY_DATE||
    (meta.compatibility_flags!==undefined&&(!Array.isArray(meta.compatibility_flags)||meta.compatibility_flags.length!==0))||
    !Array.isArray(meta.keep_bindings)||canonicalize(meta.keep_bindings)!==canonicalize(["secret_text","secret_key"])||
    ["assets","migrations","observability","logpush","tail_consumers","streaming_tail_consumers"].some(k=>Object.hasOwn(meta,k)))
    throw Error("Market dry-run package unverified.");
  return true;
}

// All metadata requests are GETs to an immutable account/Worker path. Never print a
// remote response, token, binding inventory, or secret value. Strict equality
// for the observed domain and schedule catches the absent-resource blind spot
// of Wrangler's dashboard diff. The existing token must already allow reads.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SCRIPT="/scripts/"+WORKER;
function marketClient(fetchImpl,env){
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account??"") || !token) throw Error("Market read credentials unavailable.");
  const base="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
  async function get(path) {
    try {
      if(!([SCRIPT+"/schedules",SCRIPT+"/routes?show_zonename=true",SCRIPT+"/subdomain",SCRIPT+"/settings",SCRIPT+"/deployments?per_page=1&page=1",SCRIPT+"/versions?per_page=1&page=1","/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production","/workers/"+WORKER,"/services/"+WORKER].includes(path)|| (path.startsWith(SCRIPT+"/versions/")&&UUID.test(path.slice((SCRIPT+"/versions/").length)))))throw Error();
      const r=await fetchImpl(base+path,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      if (r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??"")) throw Error();
      const raw=await r.arrayBuffer();
      if(raw.byteLength>1048576) throw Error();
      const parsed=JSON.parse(Buffer.from(raw).toString("utf8"));
      const empty=Array.isArray(parsed.errors)&&parsed.errors.length===0&&Array.isArray(parsed.messages)&&parsed.messages.length===0;
      const nil=Object.hasOwn(parsed,"errors")&&parsed.errors===null&&Object.hasOwn(parsed,"messages")&&parsed.messages===null;
      if(parsed.success!==true || !Object.hasOwn(parsed,"result") || !(empty||nil)) throw Error();
      return parsed.result;
    } catch { throw Error("Market metadata read failed; no rollout authorized."); }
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
export async function verifyMarketMetadata(source, fetchImpl=fetch, env=process.env) {
  const {get}=marketClient(fetchImpl,env);
  const script=SCRIPT;
  const schedule=await get(script+"/schedules");
  if(!Array.isArray(schedule?.schedules)||schedule.schedules.length!==1||schedule.schedules[0]?.cron!==CRON)
    throw Error("Market schedule differs from reviewed production.");
  const domains=await get("/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production");
  if(!Array.isArray(domains)||domains.length!==1||domains[0]?.hostname!==HOST||
    domains[0]?.zone_name!==ZONE||domains[0]?.enabled!==true||domains[0]?.previews_enabled!==false)
    throw Error("Market custom domain differs from reviewed production.");
  const routes=await get(script+"/routes?show_zonename=true");
  if(!Array.isArray(routes)||routes.length!==0) throw Error("Market routes differ from reviewed production.");
  const subdomain=await get(script+"/subdomain");
  if(subdomain?.enabled!==true||subdomain.previews_enabled!==true) throw Error("Market Worker preview configuration differs.");
  const settings=await get(script+"/settings");
  const secretHash=secretDescriptorHash(settings?.bindings);
  if(!secretHash||!bindingsMatch(settings,source,false,secretHash)) throw Error("Market binding descriptors differ from reviewed production.");
  if(settings.compatibility_date!==COMPATIBILITY_DATE||!Array.isArray(settings.compatibility_flags)||settings.compatibility_flags.length!==0)
    throw Error("Market compatibility settings differ from reviewed production.");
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
    throw Error("Market observability differs from reviewed production.");
  const service=await get("/services/"+WORKER);
  const tags=service?.default_environment?.script?.tags;
  if(service?.default_environment?.environment!=="production"||!Array.isArray(tags)||!tags.every(x=>typeof x==="string"))
    throw Error("Market grouping tags differ from reviewed production.");
  const nextTags=tags.filter(x=>!x.startsWith("cf:service=")&&!x.startsWith("cf:environment="));
  nextTags.push("cf:service=agenda-intelligence-a2a","cf:environment="+MARKET_ENV);
  if(tags.length!==nextTags.length||tags.some((x,i)=>x!==nextTags[i]))
    throw Error("Market grouping tags differ from reviewed production.");
  // Require exact equality of selected stable metadata pre/post, including tag
  // order, full measured observability, route/domain/schedule and descriptors.
  // Raw metadata and fingerprints never leave this process.
  // Require exact equality of the observed observability shape pre/post.
  // Missing optional API fields remain unknown, not fabricated defaults.
  // Version-level and dashboard config exposed by the settings API must also
  // remain stable. Exclude volatile deployment timestamps and identifiers.
  const configuration=Object.fromEntries(["limits","usage_model","placement","cache_options","migrations"].filter(key=>Object.hasOwn(settings,key)).map(key=>[key,settings[key]]));
  return {fingerprint:createHash("sha256").update(canonicalize({schedule,domains,routes,subdomain,bindings:[...settings.bindings].sort((a,b)=>a.name.localeCompare(b.name)),compatibility_date:settings.compatibility_date,compatibility_flags:settings.compatibility_flags,configuration,tags,observability:ob,nonVersionedWorker:nonVersionedTailConfig(worker),nonVersionedSettings:nonVersionedTailConfig(settings)})).digest("hex"),secretHash};
}

function activeDeployment(deployment){
  if(!UUID.test(deployment?.id??"")||deployment.strategy!=="percentage"||
    !Array.isArray(deployment.versions)||deployment.versions.length!==1||
    deployment.versions[0]?.percentage!==100||!UUID.test(deployment.versions[0]?.version_id??""))
    throw Error("Market deployment is not a single verified version.");
  return {id:deployment.id,version:deployment.versions[0].version_id};
}
async function currentState(client){
  const d=await client.get(SCRIPT+"/deployments?per_page=1&page=1");
  if(!Array.isArray(d?.deployments)||d.deployments.length!==1)throw Error("Market active deployment is unverified.");
  const active=activeDeployment(d.deployments[0]);
  const v=await client.get(SCRIPT+"/versions?per_page=1&page=1");
  if(!Array.isArray(v?.items)||v.items.length!==1||!UUID.test(v.items[0]?.id??""))
    throw Error("Market latest version is unverified.");
  return {active,latest:v.items[0].id};
}
function structuredRecord(raw,type){
  if(typeof raw!=="string"||raw.length>65536)throw Error("Market upload record unverified.");
  let rows;
  try{rows=raw.trim().split("\n").map(JSON.parse).filter(x=>x?.type===type);}
  catch{throw Error("Market upload record unverified.");}
  const r=rows[0];
  if(rows.length!==1||r.version!==1||r.worker_name!==WORKER)throw Error("Market upload record unverified.");
  return r;
}
export function readMarketUploadRecord(raw){
  const r=structuredRecord(raw,"version-upload");
  if(r.wrangler_environment!==MARKET_ENV||r.worker_name_overridden!==false||!UUID.test(r.version_id??""))
    throw Error("Market upload record unverified.");
  return r.version_id;
}
export function readMarketDeployRecord(raw){
  const r=structuredRecord(raw,"version-deploy");
  if(!UUID.test(r.deployment_id??""))throw Error("Market activation outcome unconfirmed; inspect deployment history, do not retry.");
  return r.deployment_id;
}
// versions deploy synchronizes only explicitly defined non-versioned settings.
// This independent activation config contains none of those settings, no
// triggers, routes or bindings. The staged version already contains bindings.
export const MARKET_ACTIVATION_CONFIG='name = "kazakhstan-market-entry-readiness-a2a"\ncompatibility_date = "2026-05-22"\n';
function verifyStagedVersion(v,version,source,secretHash,expectedRuntimeHash=null){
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
     !Array.isArray(script?.handlers)||!script.handlers.length||!script.handlers.every(name=>typeof name==="string")||
     !script.handlers.includes("fetch")||!script.handlers.includes("scheduled")||
     (script.named_handlers!==undefined&&(!Array.isArray(script.named_handlers)||script.named_handlers.some(item=>
       !item||typeof item.name!=="string"||!Array.isArray(item.handlers)||!item.handlers.every(name=>typeof name==="string")))))
    throw Error("Market staged version descriptors differ from reviewed configuration.");
  const runtimeHash=createHash("sha256").update(canonicalize({
    runtime:{...runtime,compatibility_flags:runtime.compatibility_flags??[]},
    handlers:[...script.handlers].sort(),
    named_handlers:(script.named_handlers??[]).map(item=>({name:item.name,handlers:[...item.handlers].sort()})).sort((a,b)=>a.name.localeCompare(b.name))
  })).digest("hex");
  if(expectedRuntimeHash!==null&&runtimeHash!==expectedRuntimeHash)
    throw Error("Market staged version descriptors differ from reviewed configuration.");
  return runtimeHash;
}

// Executed only inside runGatedDeploy's ALLOW callback. The upload remains
// inactive until exact structured output, version metadata and stable live
// routing have been verified. No retry of an ambiguous write.
export async function deployMarketVersion({source,upload,activate,fetchImpl=fetch,env=process.env,message}){
  if(typeof message!=="string"||!/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src [0-9a-f]{12}$/.test(message))throw Error("Market gate receipt message missing.");
  const config=marketStrictConfig(source);
  const client=marketClient(fetchImpl,env), check=()=>verifyMarketMetadata(source,fetchImpl,env);
  const before=await check();
  const stable=async()=>{const observed=await check();return observed.fingerprint===before.fingerprint&&observed.secretHash===before.secretHash;};
  const current=await currentState(client);
  if(current.latest!==current.active.version)throw Error("Market active version is not latest; inherited bindings may differ.");
  // Prove version-detail access and descriptor shape on the active version
  // before creating even an inactive version. Fail closed if unsupported.
  const runtimeHash=verifyStagedVersion(await client.get(SCRIPT+"/versions/"+current.active.version),current.active.version,source,before.secretHash);
  try{
    // Exclusive change window is required at dispatch. This immediate second
    // observation reduces but cannot eliminate the Wrangler internal tag GET
    // race against external dashboard edits. Never claim an absolute no-PATCH
    // guarantee under concurrent external mutations.
    if(!await stable())throw Error("Market metadata changed before staging; upload stopped.");
    const preStage=await currentState(client);
    if(preStage.active.id!==current.active.id||preStage.active.version!==current.active.version||preStage.latest!==current.latest)
      throw Error("Market version or active deployment changed before staging; upload stopped.");
    const stage=await upload(config,message);
    if(!UUID.test(stage??"")||stage===current.active.version)throw Error("Market staged version identity invalid.");
    verifyStagedVersion(await client.get(SCRIPT+"/versions/"+stage),stage,source,before.secretHash,runtimeHash);
    if(!await stable())throw Error("Market metadata changed during staging; activation stopped.");
    const ready=await currentState(client);
    if(ready.latest!==stage||ready.active.id!==current.active.id||ready.active.version!==current.active.version)
      throw Error("Market version or active deployment changed during staging; activation stopped.");
    const deploymentId=await activate(stage,message);
    if(!UUID.test(deploymentId??""))throw Error("Market activation outcome unconfirmed; inspect deployment history, do not retry.");
    const after=await currentState(client);
    if(after.active.id!==deploymentId||after.active.version!==stage||after.latest!==stage)
      throw Error("Market activation outcome unconfirmed; inspect deployment history, do not retry.");
    verifyStagedVersion(await client.get(SCRIPT+"/versions/"+stage),stage,source,before.secretHash,runtimeHash);
    return stage;
  }finally{
    if(!await stable())throw Error("Market observed metadata changed; do not report success.");
  }
}
async function uploadVersion(config,message){
  const path=new URL(".wrangler-market-"+randomUUID()+".toml",SOURCE);
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"market-upload-"));
  const output=join(folder,"wrangler.jsonl");
  let handle;
  try{
    handle=await open(path,"wx",0o600);
    await handle.writeFile(config);
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","upload","--env",MARKET_ENV,"--config",fileURLToPath(path),"--strict","--message",message],{stdio:"ignore",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",()=>no(Error("Market version upload could not start.")));
      child.once("close",(code,signal)=>code===0&&!signal?ok():no(Error("Market strict version upload failed; activation stopped.")));
    });
    return readMarketUploadRecord(await readFile(output,"utf8"));
  }finally{
    if(handle){await handle.close();await rm(path,{force:true});}
    await rm(folder,{recursive:true,force:true});
  }
}
async function activateVersion(version,message){
  if(!UUID.test(version))throw Error("Market staged version identity invalid.");
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"market-activate-"));
  const file=join(folder,"wrangler.toml"),output=join(folder,"wrangler.jsonl");
  try{
    const config=await open(file,"wx",0o600);
    try{await config.writeFile(MARKET_ACTIVATION_CONFIG);}finally{await config.close();}
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const error=()=>no(Error("Market activation outcome unconfirmed; inspect deployment history, do not retry."));
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","deploy",version+"@100%","--yes","--config",file,"--message",message],{stdio:"ignore",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",error);
      child.once("close",(code,signal)=>code===0&&!signal?ok():error());
    });
    return readMarketDeployRecord(await readFile(output,"utf8"));
  }finally{await rm(folder,{recursive:true,force:true});}
}
export function assertMarketDispatch(env) {
  if (env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
     env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-entry-version-deploy.yml@refs/heads/main"||
     !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
     env.EXCLUSIVE_CHANGE_WINDOW!=="true"||env.GITHUB_REF!=="refs/heads/main"||
     env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
     env.DEPLOY_TARGET!=="market-entry"||env.INITIALIZE_AGENT_CARD_SIGNING!=="false"||
     env.PRESERVE_CRON_TRIGGERS!=="true") throw Error("Individual protected Market preserve-cron dispatch required.");
}
async function main(){
  assertMarketDispatch(process.env);
  if(createHash("sha256").update(process.env.CLOUDFLARE_ACCOUNT_ID??"").digest("hex")!==ACCOUNT_HASH)
    throw Error("Market account does not match the reviewed owner account.");
  if(workerTargetFor(MARKET_ENV)!=="worker:"+WORKER)throw Error("Wrong deploy target.");
  const git=(args)=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536}).trim();
  const commit=git(["rev-parse","--verify","HEAD"]);
  if(commit!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw Error("Immutable clean main required.");
  const {digest}=await bundleDigest();
  if(!digest||!process.env.VIZIER_API_KEY)throw Error("Reviewed bundle or gate credentials unavailable.");
  const source=await readFile(SOURCE,"utf8");
  marketStrictConfig(source);
  let activeVersion;
  const result=await runGatedDeploy({metadata:{commit,dirty:false},apiKey:await readVizierCredential(),grant:await readDeploymentGrant(),env:MARKET_ENV,
    execute:async receipt=>{
      activeVersion=await deployMarketVersion({source,upload:uploadVersion,activate:activateVersion,message:"Vizier ALLOW receipt "+receipt+" "+DIGEST_PREFIX+" "+digest});
      return 0;
    }});
  console.log(JSON.stringify({event:"vizier.gated_deploy.completed",target:"worker:"+WORKER,status:result.status,decision:result.decision,receipt_id:result.receiptId,cron_triggers:"preserve",reason_codes:result.reasonCodes,...(activeVersion?{version_id:activeVersion,exit_code:0,authority_provenance:"principal_signed"}:{})}));
  return result.status==="stopped"?2:result.exitCode;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(error=>{
    // All own errors are fixed, with no interpolated remote data. Unexpected
    // errors (including git or CLI errors) receive a generic status.
    const message=error?.message??"";
    const safe=/^Market (?:metadata read failed; no rollout authorized|schedule differs from reviewed production|custom domain differs from reviewed production|routes differ from reviewed production|Worker preview configuration differs|binding descriptors differ from reviewed production|compatibility settings differ from reviewed production|observability differs from reviewed production|grouping tags differ from reviewed production|metadata changed before staging; upload stopped|version or active deployment changed before staging; upload stopped|active version is not latest; inherited bindings may differ|deployment is not a single verified version|active deployment is unverified|latest version is unverified|upload record unverified|staged version identity invalid|staged version descriptors differ from reviewed configuration|metadata changed during staging; activation stopped|version or active deployment changed during staging; activation stopped|strict version upload failed; activation stopped|activation outcome unconfirmed; inspect deployment history, do not retry|observed metadata changed; do not report success)\.$/.test(message);
    console.error(safe?message:"Market protected deployment stopped; inspect redacted workflow status.");
    process.exitCode=1;
  });
