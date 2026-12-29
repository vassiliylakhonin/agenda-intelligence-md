// Read-only executable-byte proof of the one already staged, inactive version.
// The local reference was re-built credential-free with Wrangler 4.176.0
// on 780745d from unchanged reviewed runtime inputs, matching the prior pinned
// dry-run executable. Never fetch sourcemaps or another version's code.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const ACTIVE="30f33994-11df-4e45-9e46-670c254d3fa0", STAGED="cb623239-ff3a-47b0-a31d-a94edd50d661";
const WORKER="kazakhstan-market-entry-readiness-a2a", SCRIPT="/scripts/"+WORKER;
const MODULE_PATH="/workers/"+WORKER+"/versions/"+STAGED+"?include=modules";
const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const EXPECTED_BYTES=9183314, EXPECTED_SHA256="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const MAX_MODULE_BYTES=32*1024*1024, MAX_ENVELOPE_BYTES=32*1024*1024, MAX_METADATA_BYTES=1024*1024;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
// Pin the local public source inputs behind that reference, including relative
// imported trees. The exact reviewed main + clean checkout are separate guards.
const INPUT_OBJECTS={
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
const failed=()=>Error("Market executable proof stopped; no verified redacted report.");
const MODULE_KEYS=["name","content_type","content_base64"];
// Official GA version read endpoint: worker_id may be the fixed name.
// https://developers.cloudflare.com/api/workers/versions/methods/get/
// include=modules explicitly excludes source maps. The response module schema
// documents exactly these three fields, with base64-encoded content.
export function checkModuleResponse(result,legacyBindings=null){
  const modules=result?.modules;
  const bindingReport=gaBindings(result,legacyBindings);
  const report={versionIdMatches:result?.id===STAGED,entrypointMatches:result?.main_module==="index.js",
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
  const allowed=[SCRIPT+"/deployments?per_page=1&page=1",SCRIPT+"/versions?per_page=1&page=1",
    SCRIPT+"/versions/"+ACTIVE,SCRIPT+"/versions/"+STAGED,MODULE_PATH];
  return async path=>{
    let chunks=[],raw;
    try{
      if(!allowed.includes(path))throw failed();
      const cap=path===MODULE_PATH?MAX_ENVELOPE_BYTES:MAX_METADATA_BYTES;
      const r=await fetchImpl(origin+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},
        redirect:"error",signal:AbortSignal.timeout(path===MODULE_PATH?60000:15000)});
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
  return UUID.test(dep?.id??"")&&active===ACTIVE&&latest===STAGED?{deploymentId:dep.id,active,latest}:null;
}
// The documented GA read includes both bindings and env; env values contain
// the same payload without name, and reads omit secret values in both.
// Only the previously reviewed Market inventory (12 known nonsecret names +
// three descriptor-only secret names) is supported. Unknown or incomplete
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
  if(entries.length!==15)return null;
  const names=new Set(),rows=[];
  for(const [name,descriptor] of entries){
    if(names.has(name))return null;
    const row=bindingDescriptor(name,descriptor,fromEnv);
    if(row===null)return null;
    names.add(name);rows.push(row);
  }
  if(rows.filter(x=>x.type==="secret_text").length!==3||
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
function versionMetadata(v,id){
  const resources=v?.resources,script=resources?.script,runtime=resources?.script_runtime;
  const normalizedBindings=normalizeBindings(resources?.bindings);
  if(v?.id!==id||!record(resources)||Object.keys(resources).some(k=>!["bindings","script","script_runtime"].includes(k))||
    normalizedBindings===null||!record(script)||!record(runtime)||
    !Array.isArray(script.handlers)||!script.handlers.every(x=>typeof x==="string")||
    !script.handlers.includes("fetch")||!script.handlers.includes("scheduled")||
    !(script.named_handlers===undefined||(Array.isArray(script.named_handlers)&&script.named_handlers.every(x=>record(x)&&typeof x.name==="string"&&Array.isArray(x.handlers)&&x.handlers.every(y=>typeof y==="string")))))throw failed();
  // Both versions are observed, but only metadata. Their resource shapes need
  // not match each other (the existing diagnostic identified a delta).
  // Compare the same version before/after byte retrieval, in memory only.
  return {id:v.id,resources,normalizedBindings};
}
async function metadataPair(get){
  return {active:versionMetadata(await get(SCRIPT+"/versions/"+ACTIVE),ACTIVE),
    staged:versionMetadata(await get(SCRIPT+"/versions/"+STAGED),STAGED)};
}
function resultStatus(status,extra={}){
  return {status,sourceMapVerified:false,activationAuthorized:false,proofPerformed:false,...extra};
}
export async function runProof({env,fetchImpl=fetch}){
  const get=client(env,fetchImpl);
  const before=await state(get);
  if(before===null)return resultStatus("reviewed_active_latest_pair_unverified");
  const baseline=await metadataPair(get);
  // Do not request active-version code, sourcemaps, or unrelated fields via
  // extra endpoints. The response is processed and discarded in memory.
  const moduleReport=checkModuleResponse(await get(MODULE_PATH),baseline.staged.normalizedBindings);
  const metadataAfter=await metadataPair(get),after=await state(get);
  if(!equal(before,after)||!equal(baseline,metadataAfter))return resultStatus("metadata_or_version_changed");
  return resultStatus(moduleReport.executableByteMatch?"staged_executable_matches_reference":"staged_executable_unverified",
    {proofPerformed:true,reviewedVersionPairStable:true,metadataStable:true,...moduleReport});
}
export function assertProofDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-module-byte-proof.yml@refs/heads/main"||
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
  const report=await runProof({env:process.env});
  console.log(JSON.stringify(report));
  return report.executableByteMatch?0:1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Market executable proof stopped; no verified redacted report.");process.exitCode=1;});
