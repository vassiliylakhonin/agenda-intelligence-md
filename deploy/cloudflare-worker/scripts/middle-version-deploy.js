// Middle Corridor version-only reconciliation. This adapter has no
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

export const MIDDLE_ENV = "middle-corridor-deal-risk-gate";
const WORKER = "middle-corridor-deal-risk-gate-a2a";
const HOST = "middle-corridor-deal-risk-gate.agendamcp.dpdns.org";
const ZONE = "agendamcp.dpdns.org";
const CRON = "17 * * * *";
const VERSION = "4.176.0";
const ACCOUNT_HASH = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const COMPATIBILITY_DATE = "2026-05-22";
const KNOWN_SECRETS = ["AGENT_CARD_SIGNING_KEY", "STATS_TOKEN"];
const CONFIG_HASH = "ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87";
const LOOKUP = {name:"CORRIDOR_SANCTIONS_LOOKUP",type:"service",service:"cis-secondary-sanctions-a2a",entrypoint:"CisSnapshotLookup",environment:"production"};
const DB = "fb2d998c-007e-4c16-abb0-207727da1589";
const KV = "d2228183999246ccbec8aa2d5f130bfc";
const SOURCE = new URL("../wrangler.toml", import.meta.url);

// The live source config is pinned to the exact reviewed observation. Generate
// only the one environment rather than carrying any sibling deploy settings.
export function middleStrictConfig(source) {
  if (createHash("sha256").update(source).digest("hex")!==CONFIG_HASH)
    throw Error("Middle source configuration differs from reviewed template.");
  const vars=plainVars(source);
  const env="env."+MIDDLE_ENV;
  return [
    'name = "agenda-intelligence-a2a"',
    'compatibility_date = "'+COMPATIBILITY_DATE+'"',
    '', '['+env+']', 'name = "'+WORKER+'"',
    'main = "src/middle-corridor-entry.js"', 'workers_dev = true', 'preview_urls = true',
    '', '[['+env+'.routes]]', 'pattern = "'+HOST+'"', 'zone_name = "'+ZONE+'"',
    'custom_domain = true', 'enabled = true', 'previews_enabled = false',
    '', '['+env+'.observability]', 'enabled = true', 'redact_query_string = false',
    '', '['+env+'.vars]', ...Object.entries(vars).map(([k,v])=>k+' = '+JSON.stringify(v)),
    '', '[['+env+'.services]]', 'binding = "VIZIER"', 'service = "vizier"', 'environment = "production"',
    '', '[['+env+'.services]]', 'binding = "'+LOOKUP.name+'"', 'service = "'+LOOKUP.service+'"',
    'entrypoint = "'+LOOKUP.entrypoint+'"', 'environment = "production"',
    '', '[['+env+'.kv_namespaces]]', 'binding = "AGENDA_USAGE"', 'id = "'+KV+'"',
    '', '['+env+'.version_metadata]', 'binding = "CF_VERSION_METADATA"',
    '', '[['+env+'.d1_databases]]', 'binding = "PAYMENT_LEDGER"', 'database_id = "'+DB+'"',
    // Only for strict version-upload comparison, never triggers deploy.
    '', '['+env+'.triggers]', 'crons = ["'+CRON+'"]', ''
  ].join("\n");
}

function plainVars(source) {
  const match = /\[env\.middle-corridor-deal-risk-gate\.vars\]\n([\s\S]*?)(?=\n\[)/.exec(source);
  if (!match) throw Error("Middle variables are unreviewed.");
  const vars = {};
  for (const line of match[1].split("\n").map(s => s.trim())) {
    if (!line || line.startsWith("#")) continue;
    const row = /^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if (!row || Object.hasOwn(vars, row[1])) throw Error("Middle variable format is unreviewed.");
    vars[row[1]] = JSON.parse(row[2]);
  }
  if (!Object.hasOwn(vars, "AGENT_PROFILE") || vars.AGENT_PROFILE !== "kazakhstan")
    throw Error("Wrong Middle profile.");
  return vars;
}
function exactBinding(item, expected) {
  return Object.keys(item).length === Object.keys(expected).length &&
    Object.entries(expected).every(([k, v]) => item[k] === v);
}
function bindingsMatch(settings, source, versionDetail=false, includeSecrets=true) {
  const items = settings?.bindings;
  if (!Array.isArray(items)) return false;
  const expected = new Map([
    ["PAYMENT_LEDGER", {name:"PAYMENT_LEDGER",type:"d1",database_id:DB}],
    ["AGENDA_USAGE", {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:KV}],
    ["CF_VERSION_METADATA", {name:"CF_VERSION_METADATA",type:"version_metadata"}],
    ["VIZIER", {name:"VIZIER",type:"service",service:"vizier",environment:"production"}],
    [LOOKUP.name,LOOKUP],
    ...(includeSecrets?KNOWN_SECRETS:[]).map(name => [name,{name,type:"secret_text"}]),
    ...Object.entries(plainVars(source)).map(([name,text]) => [name,{name,type:"plain_text",text}])
  ]);
  if (items.length !== expected.size) return false;
  for (let item of items) {
    if (!item || typeof item !== "object" || !expected.has(item.name)) return false;
    if (item.type === "secret_text" && Object.keys(item).some(k=> k!=="name" && k!=="type")) return false;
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
export async function verifyMiddleDryRunPackage(bytes,source){
  middleStrictConfig(source);
  if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024)throw Error("Middle dry-run package unverified.");
  const end=bytes.indexOf("\r\n");
  const line=bytes.subarray(0,end).toString("ascii");
  if(end<3||end>100||!/^--[A-Za-z0-9-]+$/.test(line))throw Error("Middle dry-run package unverified.");
  let form,meta;
  try{
    form=await new Response(bytes,{headers:{"Content-Type":"multipart/form-data; boundary="+line.slice(2)}}).formData();
    const records=form.getAll("metadata");
    if(records.length!==1||typeof records[0]!=="string")throw Error();
    meta=JSON.parse(records[0]);
  }catch{throw Error("Middle dry-run package unverified.");}
  if(!meta||typeof meta.main_module!=="string"||form.getAll(meta.main_module).length!==1||typeof form.get(meta.main_module)==="string"||
    !bindingsMatch(meta,source,true,false)||meta.compatibility_date!==COMPATIBILITY_DATE||
    (meta.compatibility_flags!==undefined&&(!Array.isArray(meta.compatibility_flags)||meta.compatibility_flags.length!==0))||
    !Array.isArray(meta.keep_bindings)||canonicalize(meta.keep_bindings)!==canonicalize(["secret_text","secret_key"])||
    ["assets","migrations","observability","logpush","tail_consumers","streaming_tail_consumers"].some(k=>Object.hasOwn(meta,k)))
    throw Error("Middle dry-run package unverified.");
  return true;
}

// All metadata requests are GETs to an immutable account/Worker path. Never print a
// remote response, token, binding inventory, or secret value. Strict equality
// for the observed domain and schedule catches the absent-resource blind spot
// of Wrangler's dashboard diff. The existing token must already allow reads.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SCRIPT="/scripts/"+WORKER;
function middleClient(fetchImpl,env){
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account??"") || !token) throw Error("Middle read credentials unavailable.");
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
    } catch { throw Error("Middle metadata read failed; no rollout authorized."); }
  }
  return {get};
}
export async function verifyMiddleMetadata(source, fetchImpl=fetch, env=process.env) {
  const {get}=middleClient(fetchImpl,env);
  const script=SCRIPT;
  const schedule=await get(script+"/schedules");
  if(!Array.isArray(schedule?.schedules)||schedule.schedules.length!==1||schedule.schedules[0]?.cron!==CRON)
    throw Error("Middle schedule differs from reviewed production.");
  const domains=await get("/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production");
  if(!Array.isArray(domains)||domains.length!==1||domains[0]?.hostname!==HOST||
    domains[0]?.zone_name!==ZONE||domains[0]?.enabled!==true||domains[0]?.previews_enabled!==false)
    throw Error("Middle custom domain differs from reviewed production.");
  const routes=await get(script+"/routes?show_zonename=true");
  if(!Array.isArray(routes)||routes.length!==0) throw Error("Middle routes differ from reviewed production.");
  const subdomain=await get(script+"/subdomain");
  if(subdomain?.enabled!==true||subdomain.previews_enabled!==true) throw Error("Middle Worker preview configuration differs.");
  const settings=await get(script+"/settings");
  if(!bindingsMatch(settings,source)) throw Error("Middle binding descriptors differ from reviewed production.");
  if(settings.compatibility_date!==COMPATIBILITY_DATE||!Array.isArray(settings.compatibility_flags)||settings.compatibility_flags.length!==0)
    throw Error("Middle compatibility settings differ from reviewed production.");
  const worker=await get("/workers/"+WORKER);
  const ob=worker?.observability;
  if(worker?.name!==WORKER||ob?.enabled!==true||ob.head_sampling_rate!==1||
    ob.redact_query_string!==false||ob.logs?.enabled!==true||ob.logs.invocation_logs!==true||
    ob.logs.persist!==true||ob.logs.head_sampling_rate!==1||ob.traces?.enabled!==false||
    (ob.issues!==undefined&&ob.issues?.enabled!==false)||
    (ob.logs.destinations!==undefined&&(!Array.isArray(ob.logs.destinations)||ob.logs.destinations.length!==0))||
    (ob.traces.destinations!==undefined&&(!Array.isArray(ob.traces.destinations)||ob.traces.destinations.length!==0))||
    worker.logpush!==false||!Array.isArray(worker.tail_consumers)||worker.tail_consumers.length!==0)
    throw Error("Middle observability differs from reviewed production.");
  const service=await get("/services/"+WORKER);
  const tags=service?.default_environment?.script?.tags;
  if(service?.default_environment?.environment!=="production"||!Array.isArray(tags)||!tags.every(x=>typeof x==="string"))
    throw Error("Middle grouping tags differ from reviewed production.");
  const nextTags=tags.filter(x=>!x.startsWith("cf:service=")&&!x.startsWith("cf:environment="));
  nextTags.push("cf:service=agenda-intelligence-a2a","cf:environment="+MIDDLE_ENV);
  if(tags.length!==nextTags.length||tags.some((x,i)=>x!==nextTags[i]))
    throw Error("Middle grouping tags differ from reviewed production.");
  // Require exact equality of selected stable metadata pre/post, including tag
  // order, full measured observability, route/domain/schedule and descriptors.
  // Raw metadata and fingerprints never leave this process.
  // Require exact equality of the observed observability shape pre/post.
  // Missing optional API fields remain unknown, not fabricated defaults.
  return createHash("sha256").update(canonicalize({schedule,domains,routes,subdomain,bindings:[...settings.bindings].sort((a,b)=>a.name.localeCompare(b.name)),compatibility_date:settings.compatibility_date,compatibility_flags:settings.compatibility_flags,tags,observability:ob,logpush:worker.logpush,tail_consumers:worker.tail_consumers})).digest("hex");
}

function activeDeployment(deployment){
  if(!UUID.test(deployment?.id??"")||deployment.strategy!=="percentage"||
    !Array.isArray(deployment.versions)||deployment.versions.length!==1||
    deployment.versions[0]?.percentage!==100||!UUID.test(deployment.versions[0]?.version_id??""))
    throw Error("Middle deployment is not a single verified version.");
  return {id:deployment.id,version:deployment.versions[0].version_id};
}
async function currentState(client){
  const d=await client.get(SCRIPT+"/deployments?per_page=1&page=1");
  if(!Array.isArray(d?.deployments)||d.deployments.length!==1)throw Error("Middle active deployment is unverified.");
  const active=activeDeployment(d.deployments[0]);
  const v=await client.get(SCRIPT+"/versions?per_page=1&page=1");
  if(!Array.isArray(v?.items)||v.items.length!==1||!UUID.test(v.items[0]?.id??""))
    throw Error("Middle latest version is unverified.");
  return {active,latest:v.items[0].id};
}
function structuredRecord(raw,type){
  if(typeof raw!=="string"||raw.length>65536)throw Error("Middle upload record unverified.");
  let rows;
  try{rows=raw.trim().split("\n").map(JSON.parse).filter(x=>x?.type===type);}
  catch{throw Error("Middle upload record unverified.");}
  const r=rows[0];
  if(rows.length!==1||r.version!==1||r.worker_name!==WORKER)throw Error("Middle upload record unverified.");
  return r;
}
export function readMiddleUploadRecord(raw){
  const r=structuredRecord(raw,"version-upload");
  if(r.wrangler_environment!==MIDDLE_ENV||r.worker_name_overridden!==false||!UUID.test(r.version_id??""))
    throw Error("Middle upload record unverified.");
  return r.version_id;
}
export function readMiddleDeployRecord(raw){
  const r=structuredRecord(raw,"version-deploy");
  if(!UUID.test(r.deployment_id??""))throw Error("Middle activation outcome unconfirmed; inspect deployment history, do not retry.");
  return r.deployment_id;
}
// versions deploy synchronizes only explicitly defined non-versioned settings.
// This independent activation config contains none of those settings, no
// triggers, routes or bindings. The staged version already contains bindings.
export const MIDDLE_ACTIVATION_CONFIG='name = "middle-corridor-deal-risk-gate-a2a"\ncompatibility_date = "2026-05-22"\n';
function verifyStagedVersion(v,version,source){
  const resources=v?.resources,runtime=resources?.script_runtime;
  // Cloudflare documents absent compatibility_flags on version detail as
  // the empty set. Secret descriptor payloads are rejected without reading
  // their values; no raw returned version data is emitted.
  if(v?.id!==version||!bindingsMatch(resources,source,true)||
     runtime?.compatibility_date!==COMPATIBILITY_DATE||
     (runtime.compatibility_flags!==undefined&&(!Array.isArray(runtime.compatibility_flags)||runtime.compatibility_flags.length!==0)))
    throw Error("Middle staged version descriptors differ from reviewed configuration.");
}

// Executed only inside runGatedDeploy's ALLOW callback. The upload remains
// inactive until exact structured output, version metadata and stable live
// routing have been verified. No retry of an ambiguous write.
export async function deployMiddleVersion({source,upload,activate,fetchImpl=fetch,env=process.env,message}){
  if(typeof message!=="string"||!/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src [0-9a-f]{12}$/.test(message))throw Error("Middle gate receipt message missing.");
  const config=middleStrictConfig(source);
  const client=middleClient(fetchImpl,env), check=()=>verifyMiddleMetadata(source,fetchImpl,env);
  const before=await check();
  const current=await currentState(client);
  if(current.latest!==current.active.version)throw Error("Middle active version is not latest; inherited bindings may differ.");
  // Prove version-detail access and descriptor shape on the active version
  // before creating even an inactive version. Fail closed if unsupported.
  verifyStagedVersion(await client.get(SCRIPT+"/versions/"+current.active.version),current.active.version,source);
  try{
    // Exclusive change window is required at dispatch. This immediate second
    // observation reduces but cannot eliminate the Wrangler internal tag GET
    // race against external dashboard edits. Never claim an absolute no-PATCH
    // guarantee under concurrent external mutations.
    if(await check()!==before)throw Error("Middle metadata changed before staging; upload stopped.");
    const preStage=await currentState(client);
    if(preStage.active.id!==current.active.id||preStage.active.version!==current.active.version||preStage.latest!==current.latest)
      throw Error("Middle version or active deployment changed before staging; upload stopped.");
    const stage=await upload(config,message);
    if(!UUID.test(stage??"")||stage===current.active.version)throw Error("Middle staged version identity invalid.");
    verifyStagedVersion(await client.get(SCRIPT+"/versions/"+stage),stage,source);
    if(await check()!==before)throw Error("Middle metadata changed during staging; activation stopped.");
    const ready=await currentState(client);
    if(ready.latest!==stage||ready.active.id!==current.active.id||ready.active.version!==current.active.version)
      throw Error("Middle version or active deployment changed during staging; activation stopped.");
    const deploymentId=await activate(stage,message);
    if(!UUID.test(deploymentId??""))throw Error("Middle activation outcome unconfirmed; inspect deployment history, do not retry.");
    const after=await currentState(client);
    if(after.active.id!==deploymentId||after.active.version!==stage||after.latest!==stage)
      throw Error("Middle activation outcome unconfirmed; inspect deployment history, do not retry.");
    verifyStagedVersion(await client.get(SCRIPT+"/versions/"+stage),stage,source);
    return stage;
  }finally{
    if(await check()!==before)throw Error("Middle observed metadata changed; do not report success.");
  }
}
async function uploadVersion(config,message){
  const path=new URL(".wrangler-middle-"+randomUUID()+".toml",SOURCE);
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"middle-upload-"));
  const output=join(folder,"wrangler.jsonl");
  let handle;
  try{
    handle=await open(path,"wx",0o600);
    await handle.writeFile(config);
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","upload","--env",MIDDLE_ENV,"--config",fileURLToPath(path),"--strict","--message",message],{stdio:"ignore",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",()=>no(Error("Middle version upload could not start.")));
      child.once("close",(code,signal)=>code===0&&!signal?ok():no(Error("Middle strict version upload failed; activation stopped.")));
    });
    return readMiddleUploadRecord(await readFile(output,"utf8"));
  }finally{
    if(handle){await handle.close();await rm(path,{force:true});}
    await rm(folder,{recursive:true,force:true});
  }
}
async function activateVersion(version,message){
  if(!UUID.test(version))throw Error("Middle staged version identity invalid.");
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"middle-activate-"));
  const file=join(folder,"wrangler.toml"),output=join(folder,"wrangler.jsonl");
  try{
    const config=await open(file,"wx",0o600);
    try{await config.writeFile(MIDDLE_ACTIVATION_CONFIG);}finally{await config.close();}
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const error=()=>no(Error("Middle activation outcome unconfirmed; inspect deployment history, do not retry."));
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","deploy",version+"@100%","--yes","--config",file,"--message",message],{stdio:"ignore",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",error);
      child.once("close",(code,signal)=>code===0&&!signal?ok():error());
    });
    return readMiddleDeployRecord(await readFile(output,"utf8"));
  }finally{await rm(folder,{recursive:true,force:true});}
}
export function assertMiddleDispatch(env) {
  if (env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
     env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/middle-corridor-version-deploy.yml@refs/heads/main"||
     !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
     env.EXCLUSIVE_CHANGE_WINDOW!=="true"||env.GITHUB_REF!=="refs/heads/main"||
     env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
     env.DEPLOY_TARGET!=="middle-corridor"||env.INITIALIZE_AGENT_CARD_SIGNING!=="false"||
     env.PRESERVE_CRON_TRIGGERS!=="true") throw Error("Individual protected Middle preserve-cron dispatch required.");
}
async function main(){
  assertMiddleDispatch(process.env);
  if(createHash("sha256").update(process.env.CLOUDFLARE_ACCOUNT_ID??"").digest("hex")!==ACCOUNT_HASH)
    throw Error("Middle account does not match the reviewed owner account.");
  if(workerTargetFor(MIDDLE_ENV)!=="worker:"+WORKER)throw Error("Wrong deploy target.");
  const git=(args)=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536}).trim();
  const commit=git(["rev-parse","--verify","HEAD"]);
  if(commit!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw Error("Immutable clean main required.");
  const {digest}=await bundleDigest();
  if(!digest||!process.env.VIZIER_API_KEY)throw Error("Reviewed bundle or gate credentials unavailable.");
  const source=await readFile(SOURCE,"utf8");
  middleStrictConfig(source);
  let activeVersion;
  const result=await runGatedDeploy({metadata:{commit,dirty:false},apiKey:await readVizierCredential(),grant:await readDeploymentGrant(),env:MIDDLE_ENV,
    execute:async receipt=>{
      activeVersion=await deployMiddleVersion({source,upload:uploadVersion,activate:activateVersion,message:"Vizier ALLOW receipt "+receipt+" "+DIGEST_PREFIX+" "+digest});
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
    const safe=/^Middle (?:metadata read failed; no rollout authorized|schedule differs from reviewed production|custom domain differs from reviewed production|routes differ from reviewed production|Worker preview configuration differs|binding descriptors differ from reviewed production|compatibility settings differ from reviewed production|observability differs from reviewed production|grouping tags differ from reviewed production|metadata changed before staging; upload stopped|version or active deployment changed before staging; upload stopped|active version is not latest; inherited bindings may differ|deployment is not a single verified version|active deployment is unverified|latest version is unverified|upload record unverified|staged version identity invalid|staged version descriptors differ from reviewed configuration|metadata changed during staging; activation stopped|version or active deployment changed during staging; activation stopped|strict version upload failed; activation stopped|activation outcome unconfirmed; inspect deployment history, do not retry|observed metadata changed; do not report success)\.$/.test(message);
    console.error(safe?message:"Middle protected deployment stopped; inspect redacted workflow status.");
    process.exitCode=1;
  });
