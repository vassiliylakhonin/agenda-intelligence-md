// Read-only executable proof for the three observed inactive stages only. No write, upload, activation, or retry.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const TARGETS=Object.freeze({
  "critical-minerals-due-diligence": {
    "active": "f33057e8",
    "staged": "97b9981f",
    "activeSecond": "2026-12-25T17:21:50Z",
    "stagedSecond": "2026-12-29T13:43:26Z",
    "receipt": "vrf_df29178a-c4a0-4208-8531-f8391da745e9",
    "secretCount": 3
  },
  "dual-use-technology-export": {
    "active": "9f174fb3",
    "staged": "ccae2550",
    "activeSecond": "2026-12-25T17:26:34Z",
    "stagedSecond": "2026-12-29T13:46:09Z",
    "receipt": "vrf_ae57e83a-4729-4d6a-a65e-138257866744",
    "secretCount": 3
  },
  "m2m-escrow-arbiter": {
    "active": "0340aabd",
    "staged": "6308a8ae",
    "activeSecond": "2026-12-25T17:31:06Z",
    "stagedSecond": "2026-12-29T13:48:25Z",
    "receipt": "vrf_9a3bdda0-a8f1-423c-857f-6911db50063c",
    "secretCount": 2
  }
});
const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const EXPECTED_BYTES=9183314, EXPECTED_SHA256="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const MAX_MODULE_BYTES=32*1024*1024, MAX_ENVELOPE_BYTES=32*1024*1024, MAX_METADATA_BYTES=1024*1024;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// Pin the local public source inputs behind that reference, including relative
// imported trees. The exact reviewed main + clean checkout are separate guards.
const INPUT_OBJECTS={
  "deploy/cloudflare-worker/scripts/four-worker-version-stage.js":"3ae8801ad0f4c13db8b84d5c10f4cd16fcc46fbb",
  "deploy/cloudflare-worker/src":"7a8efa5a22d81f86e6f93cbb78c9a9c5fba178a9",
  "deploy/cloudflare-worker/wrangler.toml":"8d891fdf2520160469fdc9d16d162071f7282cba",
  "deploy/cloudflare-worker/package.json":"410983e1db62d83cc04bf5eea1eeec000a453228",
  "deploy/cloudflare-worker/package-lock.json":"231efd3b99e39ad39de590397aa4702b555785b4",
  "source-requirements":"c1908ae986f3fb4f63e8286617bd89c55af4353e",
  "schemas":"1e1c70bd3b423d39d8cfddd95aff5d70db4b1839",
  "examples/shipment-recovery":"69f372667875d4c1fce906240292091e55803cfb"
};
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const sha=x=>createHash("sha256").update(x).digest("hex");
const stable=x=>Array.isArray(x)?"["+x.map(stable).join(",")+"]":record(x)?"{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stable(x[k])).join(",")+"}":JSON.stringify(x);
const equal=(a,b)=>stable(a)===stable(b);
const failed=()=>Error("Remaining stage executable proof stopped; no verified redacted report.");
export function createRemainingProof(target){
  if(!Object.hasOwn(TARGETS,target))throw failed();
  const profile=TARGETS[target],ACTIVE_PREFIX=profile.active,STAGED_PREFIX=profile.staged;
  const ACTIVE_MESSAGE="Add secret: BASE_RPC_URL",STAGED_MESSAGE="Vizier ALLOW receipt "+profile.receipt+" src 45b86f3aa1b8";
  const ACTIVE_SECOND=profile.activeSecond,STAGED_SECOND=profile.stagedSecond,SECRET_COUNT=profile.secretCount;
  const WORKER=target+"-a2a",SCRIPT="/scripts/"+WORKER;
  const modulePath=id=>"/workers/"+WORKER+"/versions/"+id+"?include=modules";
const MODULE_KEYS=["name","content_type","content_base64"];
// Official GA version read endpoint: worker_id may be the fixed name.
// https://developers.cloudflare.com/api/workers/versions/methods/get/
// include=modules explicitly excludes source maps. The response module schema
// documents exactly these three fields, with base64-encoded content.
function checkModuleResponse(result,stagedId,legacyBindings=null){
  const modules=result?.modules;
  const bindingReport=gaBindings(result,legacyBindings);
  const report={versionIdMatches:UUID.test(stagedId??"")&&stagedId.startsWith(STAGED_PREFIX)&&result?.id===stagedId,entrypointMatches:result?.main_module==="index.js",
    moduleCount:Array.isArray(modules)?modules.length:null,exactModuleShape:false,moduleNameMatches:false,
    moduleTypeMatches:false,canonicalBase64:false,moduleByteLengthMatches:false,moduleSha256Matches:false,
    sourceMapVerified:false,activationAuthorized:false,executableByteMatch:false,
    ...bindingReport};
  if(!record(result)||!report.versionIdMatches||!report.entrypointMatches||own(result,"main_script_base64")||
      !report.bindingDescriptorsSafe||!Array.isArray(modules)||modules.length!==1)return report;
  const module=modules[0];
  if(!record(module))return report;
  report.exactModuleShape=Object.keys(module).length===MODULE_KEYS.length&&MODULE_KEYS.every(k=>own(module,k));
  report.moduleNameMatches=module.name==="index.js";report.moduleTypeMatches=module.content_type==="application/javascript+module";
  if(!report.exactModuleShape||!report.moduleNameMatches||!report.moduleTypeMatches)return report;
  const encoded=module.content_base64;
  // Node's decoder deliberately accepts many noncanonical variants. Reject
  // whitespace, URL alphabet, missing/excess padding and nonzero pad bits by
  // strict padded RFC4648 syntax, size arithmetic and a reversible roundtrip.
  if(typeof encoded!=="string"||!encoded.length||encoded.length>4*Math.ceil(MAX_MODULE_BYTES/3)||
      encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return report;
  const padding=encoded.endsWith("==")?2:encoded.endsWith("=")?1:0;
  const size=encoded.length/4*3-padding;
  if(size<1||size>MAX_MODULE_BYTES)return report;
  const bytes=Buffer.from(encoded,"base64");
  try{
    report.canonicalBase64=bytes.length===size&&bytes.toString("base64")===encoded;
    if(!report.canonicalBase64)return report;
    report.moduleByteLengthMatches=bytes.length===EXPECTED_BYTES;
    if(!report.moduleByteLengthMatches)return report;
    report.moduleSha256Matches=sha(bytes)===EXPECTED_SHA256;
    report.executableByteMatch=report.moduleSha256Matches;
    return report;
  }finally{bytes.fill(0);}
}
function client(env,fetchImpl){
  if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||sha(env.CLOUDFLARE_ACCOUNT_ID)!==ACCOUNT_HASH||!env.CLOUDFLARE_API_TOKEN)throw failed();
  const origin="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers";
  const statePaths=[SCRIPT+"/deployments?per_page=1&page=1",SCRIPT+"/versions?per_page=1&page=1"];
  return async (path,observed=null)=>{
    let chunks=[],raw;
    try{
      const selected=observed&&UUID.test(observed.active)&&UUID.test(observed.latest)&&observed.active.startsWith(ACTIVE_PREFIX)&&observed.latest.startsWith(STAGED_PREFIX);
      const isModule=Boolean(selected&&path===modulePath(observed.latest));
      if(!statePaths.includes(path)&&!(selected&&(path===SCRIPT+"/versions/"+observed.active||path===SCRIPT+"/versions/"+observed.latest||isModule)))throw failed();
      const cap=isModule?MAX_ENVELOPE_BYTES:MAX_METADATA_BYTES;
      const r=await fetchImpl(origin+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},
        redirect:"error",signal:AbortSignal.timeout(isModule?60000:15000)});
      if(r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))throw failed();
      const lengthHeader=r.headers.get("content-length");
      if(lengthHeader!==null&&(!/^\d+$/.test(lengthHeader)||Number(lengthHeader)>cap))throw failed();
      const reader=r.body?.getReader();if(!reader)throw failed();
      let size=0;
      for(;;){
        const {done,value}=await reader.read();if(done)break;
        size+=value.byteLength;if(size>cap){await reader.cancel();throw failed();}
        chunks.push(Buffer.from(value));
      }
      raw=Buffer.concat(chunks);
      const encoding=r.headers.get("content-encoding");
      if(lengthHeader!==null&&(!encoding||encoding==="identity")&&Number(lengthHeader)!==raw.length)throw failed();
      // Fatal UTF-8 decoding prevents silent replacement of malformed bytes.
      const p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
      const empty=Array.isArray(p.errors)&&p.errors.length===0&&Array.isArray(p.messages)&&p.messages.length===0;
      const nil=own(p,"errors")&&p.errors===null&&own(p,"messages")&&p.messages===null;
      if(p.success!==true||!record(p.result)||!(empty||nil))throw failed();
      return p.result;
    }catch{throw failed();}
    finally{raw?.fill(0);for(const b of chunks)b.fill(0);chunks=[];}
  };
}
async function state(get){
  const d=await get(SCRIPT+"/deployments?per_page=1&page=1"),v=await get(SCRIPT+"/versions?per_page=1&page=1");
  const dep=Array.isArray(d.deployments)&&d.deployments.length===1?d.deployments[0]:null;
  const active=dep?.strategy==="percentage"&&Array.isArray(dep.versions)&&dep.versions.length===1&&dep.versions[0]?.percentage===100?dep.versions[0].version_id:null;
  const latest=Array.isArray(v.items)&&v.items.length===1?v.items[0]?.id:null;
  return UUID.test(dep?.id??"")&&UUID.test(active??"")&&UUID.test(latest??"")&&active.startsWith(ACTIVE_PREFIX)&&latest.startsWith(STAGED_PREFIX)&&active!==latest?{deploymentId:dep.id,active,latest}:null;
}
// The documented GA read includes both bindings and env; env values contain
// the same payload without name, and reads omit secret values in both.
// Only the reviewed target inventory (12 known nonsecret names +
// exact target-specific descriptor-only secret count) is supported. Unknown or incomplete
// representations cannot yield a verified byte-proof report.
const PUBLIC_PLAIN_NAMES=new Set(["AGENT_PROFILE","TASK_SCOPE_AUTH_REQUIRED","BILLING_MODE","X402_STANDARD",
  "WORKER_FREE_TRIAL","VIZIER_BASE_URL","RATE_LIMIT_PER_HOUR","AGENSTRY_VERIFY_TOKEN"]);
const EXPECTED_DB="fb2d998c-007e-4c16-abb0-207727da1589", EXPECTED_KV="d2228183999246ccbec8aa2d5f130bfc";
const KNOWN_RESOURCE_NAMES=new Set(["PAYMENT_LEDGER","AGENDA_USAGE","VIZIER","CF_VERSION_METADATA"]);
function bindingDescriptor(name,row,fromEnv){
  if(!record(row)||typeof name!=="string"||!/^[A-Z][A-Z0-9_]{0,127}$/.test(name)||typeof row.type!=="string"||
    (fromEnv?own(row,"name"):!own(row,"name")||row.name!==name))return null;
  const keys=Object.keys(row).filter(k=>!(!fromEnv&&k==="name"));
  const exact=allowed=>keys.length===allowed.length&&allowed.every(k=>keys.includes(k));
  const type=row.type;
  // In particular, before any field value read, reject extra fields on
  // secret descriptors (including a text, key, value or nested payload).
  if(type==="secret_text")return exact(["type"])&&!PUBLIC_PLAIN_NAMES.has(name)&&!KNOWN_RESOURCE_NAMES.has(name)?{name,type}:null;
  if(type==="plain_text")return exact(["type","text"])&&PUBLIC_PLAIN_NAMES.has(name)&&typeof row.text==="string"?{name,type,text:row.text}:null;
  if(type==="version_metadata")return exact(["type"])&&name==="CF_VERSION_METADATA"?{name,type}:null;
  if(type==="kv_namespace")return exact(["type","namespace_id"])&&name==="AGENDA_USAGE"&&row.namespace_id===EXPECTED_KV?
    {name,type,namespace_id:row.namespace_id}:null;
  if(type==="d1"){
    const idPresent=own(row,"id"),dbPresent=own(row,"database_id");
    if(name!=="PAYMENT_LEDGER"||!idPresent&&!dbPresent||
      !exact(["type",...(idPresent?["id"]:[]),...(dbPresent?["database_id"]:[])])||
      (idPresent&&row.id!==EXPECTED_DB)||(dbPresent&&row.database_id!==EXPECTED_DB))return null;
    return {name,type,database_id:EXPECTED_DB};
  }
  if(type==="service"){
    const environmentPresent=own(row,"environment");
    if(name!=="VIZIER"||!exact(["type","service",...(environmentPresent?["environment"]:[])])||
      row.service!=="vizier"||(environmentPresent&&row.environment!=="production"))return null;
    return {name,type,service:"vizier",environment:"production"};
  }
  return null;
}
function normalizeBindings(input,fromEnv=false){
  if(fromEnv?!record(input):!Array.isArray(input))return null;
  const entries=fromEnv?Object.keys(input).map(name=>[name,input[name]]):input.map(row=>[row?.name,row]);
  if(entries.length!==12+SECRET_COUNT)return null;
  const names=new Set(),rows=[];
  for(const [name,descriptor] of entries){
    if(names.has(name))return null;
    const row=bindingDescriptor(name,descriptor,fromEnv);
    if(row===null)return null;
    names.add(name);rows.push(row);
  }
  if(rows.find(x=>x.name==="AGENT_PROFILE")?.text!==target.replaceAll("-","_")||rows.filter(x=>x.type==="secret_text").length!==SECRET_COUNT||
    [...PUBLIC_PLAIN_NAMES,...KNOWN_RESOURCE_NAMES].some(name=>!names.has(name)))return null;
  return rows.sort((a,b)=>a.name.localeCompare(b.name));
}
function gaBindings(result,legacyBindings){
  const bindingArrayPresent=own(result,"bindings"),bindingMapPresent=own(result,"env");
  const array=bindingArrayPresent?normalizeBindings(result.bindings):null;
  const map=bindingMapPresent?normalizeBindings(result.env,true):null;
  const bindingRepresentationsEqual=array!==null&&map!==null&&equal(array,map);
  const legacyBindingDescriptorsMatch=legacyBindings===null?null:bindingRepresentationsEqual&&equal(array,legacyBindings);
  return {bindingArrayPresent,bindingMapPresent,bindingArrayValid:array!==null,bindingMapValid:map!==null,
    bindingRepresentationsEqual,legacyBindingDescriptorsMatch,
    bindingDescriptorsSafe:bindingRepresentationsEqual&&legacyBindingDescriptorsMatch!==false};
}
function secondMatches(value,expected){
  return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)&&
    Number.isFinite(Date.parse(value))&&Math.floor(Date.parse(value)/1000)===Date.parse(expected)/1000;
}
const OLD_ROUTES=[
  "/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
  "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
  "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
].sort();
function versionMetadata(v,id,staged,secretHash){
  const resources=v?.resources,script=resources?.script,runtime=resources?.script_runtime;
  const normalizedBindings=normalizeBindings(resources?.bindings);
  const timestamp=staged?STAGED_SECOND:ACTIVE_SECOND, message=staged?STAGED_MESSAGE:ACTIVE_MESSAGE;
  if(v?.id!==id||!record(resources)||Object.keys(resources).some(k=>!["bindings","script","script_runtime"].includes(k))||
    normalizedBindings===null||sha(stable(normalizedBindings.filter(x=>x.type==="secret_text").map(x=>x.name).sort()))!==secretHash||
    !record(script)||Object.keys(script).some(k=>!["etag","handlers","last_deployed_from","named_handlers"].includes(k))||
    !record(runtime)||Object.keys(runtime).some(k=>!["compatibility_date","compatibility_flags","exports","limits","migration_tag","usage_model"].includes(k))||
    runtime.compatibility_date!=="2026-05-22"||runtime.usage_model!=="standard"||
    (runtime.compatibility_flags!==undefined&&(!Array.isArray(runtime.compatibility_flags)||runtime.compatibility_flags.length!==0))||
    (runtime.exports!==undefined&&(!record(runtime.exports)||Object.keys(runtime.exports).length!==0))||
    (runtime.migration_tag!==undefined&&runtime.migration_tag!==null&&runtime.migration_tag!=="")||
    !Array.isArray(script.handlers)||!equal([...script.handlers].sort(),["fetch","scheduled"])||
    !Array.isArray(script.named_handlers)||script.named_handlers.length!==80||
    script.named_handlers.some(x=>!record(x)||Object.keys(x).length!==2||typeof x.name!=="string"||!Array.isArray(x.handlers)||
      x.handlers.some(y=>typeof y!=="string")||new Set(x.handlers).size!==x.handlers.length)||
    new Set(script.named_handlers.map(x=>x.name)).size!==80||
    !secondMatches(v.metadata?.created_on,timestamp)||v.metadata?.source!==(staged?"api":"dash")||
    (staged?v.annotations?.["workers/message"]!==message:
      v.annotations?.["workers/message"]!==undefined&&v.annotations["workers/message"]!==message))throw failed();
  const descriptor={runtime:{...runtime,compatibility_flags:runtime.compatibility_flags??[]},
    handlers:[...script.handlers].sort(),named_handlers:script.named_handlers.map(x=>({name:x.name,handlers:[...x.handlers].sort()})).sort((a,b)=>a.name.localeCompare(b.name))};
  return {id:v.id,resources,normalizedBindings,descriptor,createdOn:v.metadata.created_on,source:v.metadata.source,annotations:v.annotations};
}
function reviewedDelta(old,next){
  if(equal(old,next))return "exact_equal";
  const expected=structuredClone(old),row=expected.named_handlers.find(x=>x.name==="DIRECT_V1_ROUTES");
  if(!row||!equal(row.handlers,OLD_ROUTES))throw failed();
  row.handlers=[...row.handlers,"/v1/middle-corridor/deal-risk"].sort();
  if(!equal(expected,next))throw failed();
  return "exact_reviewed_route_addition";
}
async function metadataPair(get,observed,secretHash){
  return {active:versionMetadata(await get(SCRIPT+"/versions/"+observed.active,observed),observed.active,false,secretHash),
    staged:versionMetadata(await get(SCRIPT+"/versions/"+observed.latest,observed),observed.latest,true,secretHash)};
}
function resultStatus(status,extra={}){
  return {status,sourceMapVerified:false,activationAuthorized:false,proofPerformed:false,...extra};
}
function checkedConfig(x){
  if(!record(x)||!(/^[a-f0-9]{64}$/.test(x.fingerprint??""))||!(/^[a-f0-9]{64}$/.test(x.secretHash??"")))throw failed();
  return {fingerprint:x.fingerprint,secretHash:x.secretHash};
}
async function runProof({env,fetchImpl=fetch,verifyConfig}){
  if(typeof verifyConfig!=="function")throw failed();
  const get=client(env,fetchImpl);
  const before=await state(get);
  if(before===null)return resultStatus("reviewed_active_latest_pair_unverified");
  const config=checkedConfig(await verifyConfig());
  const baseline=await metadataPair(get,before,config.secretHash);
  if(!equal(baseline.active.normalizedBindings,baseline.staged.normalizedBindings))throw failed();
  const descriptorComparison=reviewedDelta(baseline.active.descriptor,baseline.staged.descriptor);
  const moduleReport=checkModuleResponse(await get(modulePath(before.latest),before),before.latest,baseline.staged.normalizedBindings);
  const metadataAfter=await metadataPair(get,before,config.secretHash),after=await state(get),configAfter=checkedConfig(await verifyConfig());
  if(!equal(before,after)||!equal(baseline,metadataAfter)||!equal(config,configAfter))return resultStatus("metadata_or_version_changed");
  return resultStatus(moduleReport.executableByteMatch?"staged_executable_matches_reference":"staged_executable_unverified",
    {proofPerformed:true,activeVersion:before.active,stagedVersion:before.latest,reviewedVersionPairStable:true,
      metadataStable:true,configurationStable:true,descriptorComparison,...moduleReport});
}
  return {checkModuleResponse,runProof};
}
export async function runAllProofs({env,fetchImpl=fetch,verifyConfigFor}){
  if(typeof verifyConfigFor!=="function")throw failed();
  const reports=[];
  for(const target of Object.keys(TARGETS)){
    try{
      const result=await createRemainingProof(target).runProof({env,fetchImpl,verifyConfig:()=>verifyConfigFor(target)});
      reports.push({target,...result});
    }catch{
      reports.push({target,status:"proof_unverified",proofPerformed:false,activationAuthorized:false,sourceMapVerified:false});
    }
  }
  return {status:reports.every(x=>x.executableByteMatch===true)?"all_three_staged_executables_match":"one_or_more_unverified",reports,activationAuthorized:false};
}
export function assertProofDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-stage-byte-proof.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_READ_ONLY!=="true")throw failed();
}
export function assertPinnedInputs(git){
  for(const [path,object] of Object.entries(INPUT_OBJECTS))if(git(["rev-parse","--verify","HEAD:"+path])!==object)throw failed();
}
async function main(){
  assertProofDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw failed();
  assertPinnedInputs(git);
  // Reuse the existing strict GET-only configuration comparator. Wrap its
  // transport so an accidental non-GET cannot reach the API.
  const {createFourStageAdapter}=await import("./four-worker-version-stage.js");
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const readOnly=(url,init)=>{if(init?.method!=="GET"||init.body!==undefined)throw failed();return fetch(url,init);};
  const report=await runAllProofs({env:process.env,fetchImpl:readOnly,
    verifyConfigFor:target=>createFourStageAdapter(target).verifyMetadata(source,readOnly,process.env)});
  console.log(JSON.stringify(report));
  return report.status==="all_three_staged_executables_match"?0:1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Remaining stage executable proof stopped; no verified redacted report.");process.exitCode=1;});
