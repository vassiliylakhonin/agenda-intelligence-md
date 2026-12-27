// Interaction Trust dashboard-to-code reconciliation. This adapter has no
// independent deploy authority: the existing principal-signed Vizier gate
// must ALLOW the immutable main commit before the exact Worker can be shipped.
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { open, readFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { bundleDigest, DIGEST_PREFIX } from "./deploy-all.js";
import { canonicalize, omitCronTriggers, readDeploymentGrant, readVizierCredential,
  runGatedDeploy, workerTargetFor } from "./vizier-gated-deploy.js";

export const TRUST_ENV = "agentic-interaction-trust";
const WORKER = "agentic-interaction-trust-a2a";
const HOST = "interaction-trust.agendamcp.dpdns.org";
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
  if (text.split(before).length !== 2) throw Error("Trust source configuration differs from reviewed template.");
  return text.replace(before, after);
}
const HEADER = '[env.agentic-interaction-trust]\nname = "agentic-interaction-trust-a2a"\nmain = "src/index.js"\nworkers_dev = true\n';
const SERVICE = '[[env.agentic-interaction-trust.services]]\nbinding = "VIZIER"\nservice = "vizier"\n';
const DATABASE = '[[env.agentic-interaction-trust.d1_databases]]\nbinding = "PAYMENT_LEDGER"\ndatabase_name = "agenda-fleet-payments"\ndatabase_id = "' + DB + '"\nmigrations_dir = "migrations"\n';
export function trustStrictConfig(source, reapply) {
  if (typeof reapply !== "boolean") throw Error("Explicit cron mode required.");
  if (!source.includes('compatibility_date = "'+COMPATIBILITY_DATE+'"') || /^compatibility_flags\s*=/m.test(source))
    throw Error("Trust compatibility configuration is unreviewed.");
  // Keep the source TOML untouched, including D1 migration configuration.
  // A nonempty reviewed schedule is emitted only for an owner-approved
  // individual Trust dispatch; otherwise Wrangler receives no cron setting.
  let text = omitCronTriggers(source);
  text = exactReplace(text, HEADER, HEADER + 'preview_urls = true\n\n[[env.agentic-interaction-trust.routes]]\npattern = "' + HOST + '"\nzone_name = "' + ZONE + '"\ncustom_domain = true\nenabled = true\npreviews_enabled = false\n\n[env.agentic-interaction-trust.observability]\nenabled = true\nredact_query_string = false\n');
  text = exactReplace(text, SERVICE, SERVICE + 'environment = "production"\n');
  text = exactReplace(text, DATABASE, '[[env.agentic-interaction-trust.d1_databases]]\nbinding = "PAYMENT_LEDGER"\ndatabase_id = "' + DB + '"\n');
  if (reapply) text += '\n[env.agentic-interaction-trust.triggers]\ncrons = ["' + CRON + '"]\n';
  return text;
}

function plainVars(source) {
  const match = /\[env\.agentic-interaction-trust\.vars\]\n([\s\S]*?)(?=\n\[)/.exec(source);
  if (!match) throw Error("Trust variables are unreviewed.");
  const vars = {};
  for (const line of match[1].split("\n").map(s => s.trim())) {
    if (!line || line.startsWith("#")) continue;
    const row = /^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if (!row || Object.hasOwn(vars, row[1])) throw Error("Trust variable format is unreviewed.");
    vars[row[1]] = JSON.parse(row[2]);
  }
  if (!Object.hasOwn(vars, "AGENT_PROFILE") || vars.AGENT_PROFILE !== "agentic_interaction_trust")
    throw Error("Wrong Trust profile.");
  return vars;
}
function exactBinding(item, expected) {
  return Object.keys(item).length === Object.keys(expected).length &&
    Object.entries(expected).every(([k, v]) => item[k] === v);
}
function bindingsMatch(settings, source) {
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
    if (item.type === "d1" && Object.hasOwn(item,"id")) {
      if (Object.hasOwn(item,"database_id") && item.id !== item.database_id) return false;
      const {id,...rest} = item; item = {...rest,database_id:id};
    }
    if (!exactBinding(item,expected.get(item.name))) return false;
    expected.delete(item.name);
  }
  return expected.size === 0;
}

// All requests are GETs to an immutable account/Worker path. Never print a
// remote response, token, binding inventory, or secret value. Strict equality
// for the observed domain and schedule catches the absent-resource blind spot
// of Wrangler's dashboard diff. The existing token must already allow reads.
export async function verifyTrustMetadata(source, fetchImpl=fetch, env=process.env) {
  const account=env.CLOUDFLARE_ACCOUNT_ID, token=env.CLOUDFLARE_API_TOKEN;
  if (!/^[a-f0-9]{32}$/i.test(account??"") || !token) throw Error("Trust read credentials unavailable.");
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
    } catch { throw Error("Trust metadata read failed; no rollout authorized."); }
  }
  const script="/scripts/"+WORKER;
  const schedule=await get(script+"/schedules");
  if(!Array.isArray(schedule?.schedules)||schedule.schedules.length!==1||schedule.schedules[0]?.cron!==CRON)
    throw Error("Trust schedule differs from reviewed production.");
  const domains=await get("/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production");
  if(!Array.isArray(domains)||domains.length!==1||domains[0]?.hostname!==HOST||
    domains[0]?.zone_name!==ZONE||domains[0]?.enabled!==true||domains[0]?.previews_enabled!==false)
    throw Error("Trust custom domain differs from reviewed production.");
  const routes=await get(script+"/routes?show_zonename=true");
  if(!Array.isArray(routes)||routes.length!==0) throw Error("Trust routes differ from reviewed production.");
  const subdomain=await get(script+"/subdomain");
  if(subdomain?.enabled!==true||subdomain.previews_enabled!==true) throw Error("Trust Worker preview configuration differs.");
  const settings=await get(script+"/settings");
  if(!bindingsMatch(settings,source)) throw Error("Trust binding descriptors differ from reviewed production.");
  if(settings.compatibility_date!==COMPATIBILITY_DATE||!Array.isArray(settings.compatibility_flags)||settings.compatibility_flags.length!==0)
    throw Error("Trust compatibility settings differ from reviewed production.");
  const worker=await get("/workers/"+WORKER);
  const ob=worker?.observability;
  if(worker?.name!==WORKER||ob?.enabled!==true||ob.head_sampling_rate!==1||
    ob.redact_query_string!==false||ob.logs?.enabled!==true||ob.logs.invocation_logs!==true||
    ob.logs.persist!==true||ob.logs.head_sampling_rate!==1||ob.traces?.enabled!==false||
    (ob.issues!==undefined&&ob.issues?.enabled!==false)||
    (ob.logs.destinations!==undefined&&(!Array.isArray(ob.logs.destinations)||ob.logs.destinations.length!==0))||
    (ob.traces.destinations!==undefined&&(!Array.isArray(ob.traces.destinations)||ob.traces.destinations.length!==0))||
    worker.logpush!==false||!Array.isArray(worker.tail_consumers)||worker.tail_consumers.length!==0)
    throw Error("Trust observability differs from reviewed production.");
  // Require exact equality of the observed observability shape pre/post.
  // Missing optional API fields remain unknown, not fabricated defaults.
  return createHash("sha256").update(canonicalize({observability:ob,logpush:worker.logpush,tail_consumers:worker.tail_consumers})).digest("hex");
}
export async function withTrustConfig(source, reapply, execute, check=()=>verifyTrustMetadata(source)){
  const before=await check();
  const config=trustStrictConfig(source,reapply);
  const path=new URL(".wrangler-trust-"+randomUUID()+".toml",SOURCE);
  const handle=await open(path,"wx",0o600);
  try{
    await handle.writeFile(config);
    try{return await execute(fileURLToPath(path));}
    finally{if(await check()!==before)throw Error("Trust metadata changed during deployment; do not report success.");}
  }finally{await handle.close();await rm(path,{force:true});}
}
export function dispatchMode(env) {
  // This adapter cannot be selected from bulk deployment. It is only run by
  // the protected workflow after a separate owner-approved individual target.
  if (env.GITHUB_ACTIONS!=="true"||env.GITHUB_REF!=="refs/heads/main"||
     env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
     env.DEPLOY_TARGET!=="interaction-trust"||env.INITIALIZE_AGENT_CARD_SIGNING!=="false"||
     !["true","false"].includes(env.PRESERVE_CRON_TRIGGERS)) throw Error("Individual protected Trust dispatch required.");
  return env.PRESERVE_CRON_TRIGGERS==="false";
}
async function main(){
  const reapply=dispatchMode(process.env);
  if(createHash("sha256").update(process.env.CLOUDFLARE_ACCOUNT_ID??"").digest("hex")!==ACCOUNT_HASH)
    throw Error("Trust account does not match the reviewed owner account.");
  if(workerTargetFor(TRUST_ENV)!=="worker:"+WORKER)throw Error("Wrong deploy target.");
  const git=(args)=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536}).trim();
  const commit=git(["rev-parse","--verify","HEAD"]);
  if(commit!==process.env.GITHUB_SHA || git(["status","--porcelain"])!=="")throw Error("Immutable clean main required.");
  const {digest}=await bundleDigest();
  if(!digest||!process.env.VIZIER_API_KEY)throw Error("Reviewed bundle or gate credentials unavailable.");
  const source=await readFile(SOURCE,"utf8");
  // The request and authorization are precisely the same ones used for the
  // existing fleet deployer. No bypass of Vizier or Wrangler strict mode.
  const result=await runGatedDeploy({metadata:{commit,dirty:false},apiKey:await readVizierCredential(),grant:await readDeploymentGrant(),env:TRUST_ENV,
    execute:receipt=>withTrustConfig(source,reapply,file=>new Promise((resolvePromise,reject)=>{
      const child=spawn("npx",["--yes","wrangler@"+VERSION,"deploy","--env",TRUST_ENV,"--config",file,"--strict","--message","Vizier ALLOW receipt "+receipt+" "+DIGEST_PREFIX+" "+digest],{stdio:"inherit",shell:false});
      child.once("error",()=>reject(Error("Wrangler could not start.")));
      child.once("close",(code,signal)=>signal?reject(Error("Wrangler interrupted.")):resolvePromise(code??1));
    }))});
  console.log(JSON.stringify({event:"vizier.gated_deploy.completed",target:"worker:"+WORKER,status:result.status,decision:result.decision,receipt_id:result.receiptId,cron_triggers:reapply?"reassert_reviewed":"preserve",reason_codes:result.reasonCodes,...(result.status==="stopped"?{}:{exit_code:result.exitCode,authority_provenance:"principal_signed"})}));
  return result.status==="stopped"?2:result.exitCode;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(error=>{
    const safe = /^(Trust (?:metadata read failed; no rollout authorized|schedule differs from reviewed production|custom domain differs from reviewed production|routes differ from reviewed production|Worker preview configuration differs|binding descriptors differ from reviewed production|compatibility settings differ from reviewed production|observability differs from reviewed production|metadata changed during deployment; do not report success|account does not match the reviewed owner account))\.$/.test(error?.message??"");
    console.error(safe ? error.message : "Trust protected deployment stopped; inspect redacted workflow status.");
    process.exitCode=1;
  });
