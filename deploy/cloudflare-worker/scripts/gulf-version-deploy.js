// Gulf Maritime version-only reconciliation. This adapter has no
// independent deploy authority: the existing principal-signed Vizier gate
// must ALLOW the immutable main commit before the exact Worker can be shipped.
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { open, readFile, rm, mkdtemp } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve, join } from "node:path";
import { bundleDigest, DIGEST_PREFIX } from "./deploy-all.js";
import { tmpdir } from "node:os";
import { canonicalize, omitCronTriggers, readDeploymentGrant, readVizierCredential,
  runGatedDeploy, workerTargetFor } from "./vizier-gated-deploy.js";

export const GULF_ENV = "gulf-maritime-exposure";
const WORKER = "gulf-maritime-exposure-a2a";
const HOST = "gulf-maritime-exposure.agendamcp.dpdns.org";
const ZONE = "agendamcp.dpdns.org";
const CRON = "17 * * * *";
const VERSION = "4.176.0";
const ACCOUNT_HASH = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const COMPATIBILITY_DATE = "2026-05-22";
const KNOWN_SECRETS = ["AGENT_CARD_SIGNING_KEY", "BASE_RPC_URL", "STATS_TOKEN"];
const DB = "fb2d998c-007e-4c16-abb0-207727da1589";
const KV = "d2228183999246ccbec8aa2d5f130bfc";
const SOURCE = new URL("../wrangler.toml", import.meta.url);

function exactReplace(text, before, after) {
  if (text.split(before).length !== 2) throw Error("Gulf source configuration differs from reviewed template.");
  return text.replace(before, after);
}
const HEADER = '[env.gulf-maritime-exposure]\nname = "gulf-maritime-exposure-a2a"\nmain = "src/index.js"\nworkers_dev = true\n';
const SERVICE = '[[env.gulf-maritime-exposure.services]]\nbinding = "VIZIER"\nservice = "vizier"\n';
const DATABASE = '[[env.gulf-maritime-exposure.d1_databases]]\nbinding = "PAYMENT_LEDGER"\ndatabase_name = "agenda-fleet-payments"\ndatabase_id = "' + DB + '"\nmigrations_dir = "migrations"\n';
export function gulfStrictConfig(source) {
  if (!source.includes('compatibility_date = "'+COMPATIBILITY_DATE+'"') || /^compatibility_flags\s*=/m.test(source))
    throw Error("Gulf compatibility configuration is unreviewed.");
  // Match the existing schedule for strict version-upload comparison only.
  // Neither the upload command nor the separate versions deploy command
  // changes cron or domain triggers; never run a triggers deploy command.
  let text = omitCronTriggers(source);
  text = exactReplace(text, HEADER, HEADER + 'preview_urls = true\n\n[[env.gulf-maritime-exposure.routes]]\npattern = "' + HOST + '"\nzone_name = "' + ZONE + '"\ncustom_domain = true\nenabled = true\npreviews_enabled = false\n\n[env.gulf-maritime-exposure.observability]\nenabled = true\nredact_query_string = false\n');
  text = exactReplace(text, SERVICE, SERVICE + 'environment = "production"\n');
  text = exactReplace(text, DATABASE, '[[env.gulf-maritime-exposure.d1_databases]]\nbinding = "PAYMENT_LEDGER"\ndatabase_id = "' + DB + '"\n');
  text += '\n[env.gulf-maritime-exposure.triggers]\ncrons = ["' + CRON + '"]\n';
  return text;
}

function plainVars(source) {
  const match = /\[env\.gulf-maritime-exposure\.vars\]\n([\s\S]*?)(?=\n\[)/.exec(source);
  if (!match) throw Error("Gulf variables are unreviewed.");
  const vars = {};
  for (const line of match[1].split("\n").map(s => s.trim())) {
    if (!line || line.startsWith("#")) continue;
    const row = /^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if (!row || Object.hasOwn(vars, row[1])) throw Error("Gulf variable format is unreviewed.");
    vars[row[1]] = JSON.parse(row[2]);
  }
  if (!Object.hasOwn(vars, "AGENT_PROFILE") || vars.AGENT_PROFILE !== "gulf_maritime_exposure")
    throw Error("Wrong Gulf profile.");
  return vars;
}
function exactBinding(item, expected) {
  return Object.keys(item).length === Object.keys(expected).length &&
    Object.entries(expected).every(([k, v]) => item[k] === v);
}
function bindingsMatch(settings, source, versionDetail=false) {
  const items = settings?.bindings;
  if (!Array.isArray(items)) return false;
  const expected = new Map([
    ["PAYMENT_LEDGER", {name:"PAYMENT_LEDGER",type:"d1",database_id:DB}],
    ["AGENDA_USAGE", {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:KV}],
    ["CF_VERSION_METADATA", {name:"CF_VERSION_METADATA",type:"version_metadata"}],
    ["VIZIER", {name:"VIZIER",type:"service",service:"vizier",environment:"production"}],
    ...KNOWN_SECRETS.map(name => [name,{name,type:"secret_text"}]),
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

// All metadata requests are GETs to an immutable account/Worker path. Never print a
// remote response, token, binding inventory, or secret value. Strict equality
// for the observed domain and schedule catches the absent-resource blind spot
// of Wrangler's dashboard diff. The existing token must already allow reads.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SCRIPT="/scripts/"+WORKER;
function gulfClient(fetchImpl,env){
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account??"") || !token) throw Error("Gulf read credentials unavailable.");
  const base="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
  async function get(path) {
    try {
      const r=await fetchImpl(base+path,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      if (!r.ok) throw Error();
      const raw=await r.arrayBuffer();
      if(raw.byteLength>1048576) throw Error();
      const parsed=JSON.parse(Buffer.from(raw).toString("utf8"));
      if(parsed.success!==true || !Object.hasOwn(parsed,"result")) throw Error();
      return parsed.result;
    } catch { throw Error("Gulf metadata read failed; no rollout authorized."); }
  }
  return {get};
}
export async function verifyGulfMetadata(source, fetchImpl=fetch, env=process.env) {
  const {get}=gulfClient(fetchImpl,env);
  const script=SCRIPT;
  const schedule=await get(script+"/schedules");
  if(!Array.isArray(schedule?.schedules)||schedule.schedules.length!==1||schedule.schedules[0]?.cron!==CRON)
    throw Error("Gulf schedule differs from reviewed production.");
  const domains=await get("/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production");
  if(!Array.isArray(domains)||domains.length!==1||domains[0]?.hostname!==HOST||
    domains[0]?.zone_name!==ZONE||domains[0]?.enabled!==true||domains[0]?.previews_enabled!==false)
    throw Error("Gulf custom domain differs from reviewed production.");
  const routes=await get(script+"/routes?show_zonename=true");
  if(!Array.isArray(routes)||routes.length!==0) throw Error("Gulf routes differ from reviewed production.");
  const subdomain=await get(script+"/subdomain");
  if(subdomain?.enabled!==true||subdomain.previews_enabled!==true) throw Error("Gulf Worker preview configuration differs.");
  const settings=await get(script+"/settings");
  if(!bindingsMatch(settings,source)) throw Error("Gulf binding descriptors differ from reviewed production.");
  if(settings.compatibility_date!==COMPATIBILITY_DATE||!Array.isArray(settings.compatibility_flags)||settings.compatibility_flags.length!==0)
    throw Error("Gulf compatibility settings differ from reviewed production.");
  const worker=await get("/workers/"+WORKER);
  const ob=worker?.observability;
  if(worker?.name!==WORKER||ob?.enabled!==true||ob.head_sampling_rate!==1||
    ob.redact_query_string!==false||ob.logs?.enabled!==true||ob.logs.invocation_logs!==true||
    ob.logs.persist!==true||ob.logs.head_sampling_rate!==1||ob.traces?.enabled!==false||
    (ob.issues!==undefined&&ob.issues?.enabled!==false)||
    (ob.logs.destinations!==undefined&&(!Array.isArray(ob.logs.destinations)||ob.logs.destinations.length!==0))||
    (ob.traces.destinations!==undefined&&(!Array.isArray(ob.traces.destinations)||ob.traces.destinations.length!==0))||
    worker.logpush!==false||!Array.isArray(worker.tail_consumers)||worker.tail_consumers.length!==0)
    throw Error("Gulf observability differs from reviewed production.");
  // Require exact equality of the observed observability shape pre/post.
  // Missing optional API fields remain unknown, not fabricated defaults.
  return createHash("sha256").update(canonicalize({observability:ob,logpush:worker.logpush,tail_consumers:worker.tail_consumers})).digest("hex");
}

function activeDeployment(deployment){
  if(!UUID.test(deployment?.id??"")||deployment.strategy!=="percentage"||
    !Array.isArray(deployment.versions)||deployment.versions.length!==1||
    deployment.versions[0]?.percentage!==100||!UUID.test(deployment.versions[0]?.version_id??""))
    throw Error("Gulf deployment is not a single verified version.");
  return {id:deployment.id,version:deployment.versions[0].version_id};
}
async function currentState(client){
  const d=await client.get(SCRIPT+"/deployments?per_page=1&page=1");
  if(!Array.isArray(d?.deployments)||d.deployments.length!==1)throw Error("Gulf active deployment is unverified.");
  const active=activeDeployment(d.deployments[0]);
  const v=await client.get(SCRIPT+"/versions?per_page=1&page=1");
  if(!Array.isArray(v?.items)||v.items.length!==1||!UUID.test(v.items[0]?.id??""))
    throw Error("Gulf latest version is unverified.");
  return {active,latest:v.items[0].id};
}
function structuredRecord(raw,type){
  if(typeof raw!=="string"||raw.length>65536)throw Error("Gulf upload record unverified.");
  let rows;
  try{rows=raw.trim().split("\n").map(JSON.parse).filter(x=>x?.type===type);}
  catch{throw Error("Gulf upload record unverified.");}
  const r=rows[0];
  if(rows.length!==1||r.version!==1||r.worker_name!==WORKER)throw Error("Gulf upload record unverified.");
  return r;
}
export function readGulfUploadRecord(raw){
  const r=structuredRecord(raw,"version-upload");
  if(r.wrangler_environment!==GULF_ENV||r.worker_name_overridden!==false||!UUID.test(r.version_id??""))
    throw Error("Gulf upload record unverified.");
  return r.version_id;
}
export function readGulfDeployRecord(raw){
  const r=structuredRecord(raw,"version-deploy");
  if(!UUID.test(r.deployment_id??""))throw Error("Gulf activation outcome unconfirmed; inspect deployment history, do not retry.");
  return r.deployment_id;
}
// versions deploy synchronizes only explicitly defined non-versioned settings.
// This independent activation config contains none of those settings, no
// triggers, routes or bindings. The staged version already contains bindings.
export const GULF_ACTIVATION_CONFIG='name = "gulf-maritime-exposure-a2a"\ncompatibility_date = "2026-05-22"\n';
function verifyStagedVersion(v,version,source){
  const resources=v?.resources,runtime=resources?.script_runtime;
  // Cloudflare documents absent compatibility_flags on version detail as
  // the empty set. Secret descriptor payloads are rejected without reading
  // their values; no raw returned version data is emitted.
  if(v?.id!==version||!bindingsMatch(resources,source,true)||
     runtime?.compatibility_date!==COMPATIBILITY_DATE||
     (runtime.compatibility_flags!==undefined&&(!Array.isArray(runtime.compatibility_flags)||runtime.compatibility_flags.length!==0)))
    throw Error("Gulf staged version descriptors differ from reviewed configuration.");
}

// Executed only inside runGatedDeploy's ALLOW callback. The upload remains
// inactive until exact structured output, version metadata and stable live
// routing have been verified. No retry of an ambiguous write.
export async function deployGulfVersion({source,upload,activate,fetchImpl=fetch,env=process.env,message}){
  if(typeof message!=="string"||!/^Vizier ALLOW receipt [A-Za-z0-9_-]+ src [0-9a-f]{12}$/.test(message))throw Error("Gulf gate receipt message missing.");
  const client=gulfClient(fetchImpl,env), check=()=>verifyGulfMetadata(source,fetchImpl,env);
  const before=await check();
  const current=await currentState(client);
  if(current.latest!==current.active.version)throw Error("Gulf active version is not latest; inherited bindings may differ.");
  // Prove version-detail access and descriptor shape on the active version
  // before creating even an inactive version. Fail closed if unsupported.
  verifyStagedVersion(await client.get(SCRIPT+"/versions/"+current.active.version),current.active.version,source);
  try{
    const stage=await upload(gulfStrictConfig(source),message);
    if(!UUID.test(stage??"")||stage===current.active.version)throw Error("Gulf staged version identity invalid.");
    verifyStagedVersion(await client.get(SCRIPT+"/versions/"+stage),stage,source);
    if(await check()!==before)throw Error("Gulf metadata changed during staging; activation stopped.");
    const ready=await currentState(client);
    if(ready.latest!==stage||ready.active.id!==current.active.id||ready.active.version!==current.active.version)
      throw Error("Gulf version or active deployment changed during staging; activation stopped.");
    const deploymentId=await activate(stage,message);
    if(!UUID.test(deploymentId??""))throw Error("Gulf activation outcome unconfirmed; inspect deployment history, do not retry.");
    const after=await currentState(client);
    if(after.active.id!==deploymentId||after.active.version!==stage||after.latest!==stage)
      throw Error("Gulf activation outcome unconfirmed; inspect deployment history, do not retry.");
    return stage;
  }finally{
    if(await check()!==before)throw Error("Gulf observed metadata changed; do not report success.");
  }
}
async function uploadVersion(config,message){
  const path=new URL(".wrangler-gulf-"+randomUUID()+".toml",SOURCE);
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"gulf-upload-"));
  const output=join(folder,"wrangler.jsonl");
  let handle;
  try{
    handle=await open(path,"wx",0o600);
    await handle.writeFile(config);
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","upload","--env",GULF_ENV,"--config",fileURLToPath(path),"--strict","--message",message],{stdio:"inherit",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",()=>no(Error("Gulf version upload could not start.")));
      child.once("close",(code,signal)=>code===0&&!signal?ok():no(Error("Gulf strict version upload failed; activation stopped.")));
    });
    return readGulfUploadRecord(await readFile(output,"utf8"));
  }finally{
    if(handle){await handle.close();await rm(path,{force:true});}
    await rm(folder,{recursive:true,force:true});
  }
}
async function activateVersion(version,message){
  if(!UUID.test(version))throw Error("Gulf staged version identity invalid.");
  const folder=await mkdtemp(join(process.env.RUNNER_TEMP??tmpdir(),"gulf-activate-"));
  const file=join(folder,"wrangler.toml"),output=join(folder,"wrangler.jsonl");
  try{
    const config=await open(file,"wx",0o600);
    try{await config.writeFile(GULF_ACTIVATION_CONFIG);}finally{await config.close();}
    const out=await open(output,"wx",0o600);await out.close();
    await new Promise((ok,no)=>{
      const error=()=>no(Error("Gulf activation outcome unconfirmed; inspect deployment history, do not retry."));
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"versions","deploy",version+"@100%","--yes","--config",file,"--message",message],{stdio:"inherit",shell:false,env:{...process.env,WRANGLER_OUTPUT_FILE_PATH:output,WRANGLER_SEND_METRICS:"false"}});
      child.once("error",error);
      child.once("close",(code,signal)=>code===0&&!signal?ok():error());
    });
    return readGulfDeployRecord(await readFile(output,"utf8"));
  }finally{await rm(folder,{recursive:true,force:true});}
}
export function assertGulfDispatch(env) {
  if (env.GITHUB_ACTIONS!=="true"||env.GITHUB_REF!=="refs/heads/main"||
     env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
     env.DEPLOY_TARGET!=="gulf-maritime"||env.INITIALIZE_AGENT_CARD_SIGNING!=="false"||
     env.PRESERVE_CRON_TRIGGERS!=="true") throw Error("Individual protected Gulf preserve-cron dispatch required.");
}
async function main(){
  assertGulfDispatch(process.env);
  if(createHash("sha256").update(process.env.CLOUDFLARE_ACCOUNT_ID??"").digest("hex")!==ACCOUNT_HASH)
    throw Error("Gulf account does not match the reviewed owner account.");
  if(workerTargetFor(GULF_ENV)!=="worker:"+WORKER)throw Error("Wrong deploy target.");
  const git=(args)=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536}).trim();
  const commit=git(["rev-parse","--verify","HEAD"]);
  if(commit!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw Error("Immutable clean main required.");
  const {digest}=await bundleDigest();
  if(!digest||!process.env.VIZIER_API_KEY)throw Error("Reviewed bundle or gate credentials unavailable.");
  const source=await readFile(SOURCE,"utf8");
  let activeVersion;
  const result=await runGatedDeploy({metadata:{commit,dirty:false},apiKey:await readVizierCredential(),grant:await readDeploymentGrant(),env:GULF_ENV,
    execute:async receipt=>{
      activeVersion=await deployGulfVersion({source,upload:uploadVersion,activate:activateVersion,message:"Vizier ALLOW receipt "+receipt+" "+DIGEST_PREFIX+" "+digest});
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
    const safe=/^Gulf (?:metadata read failed; no rollout authorized|schedule differs from reviewed production|custom domain differs from reviewed production|routes differ from reviewed production|Worker preview configuration differs|binding descriptors differ from reviewed production|compatibility settings differ from reviewed production|observability differs from reviewed production|active version is not latest; inherited bindings may differ|deployment is not a single verified version|active deployment is unverified|latest version is unverified|upload record unverified|staged version identity invalid|staged version descriptors differ from reviewed configuration|metadata changed during staging; activation stopped|version or active deployment changed during staging; activation stopped|strict version upload failed; activation stopped|activation outcome unconfirmed; inspect deployment history, do not retry|observed metadata changed; do not report success)\.$/.test(message);
    console.error(safe?message:"Gulf protected deployment stopped; inspect redacted workflow status.");
    process.exitCode=1;
  });
