// Activation-only of one of three specifically reviewed inactive versions, never upload,
// force, rollback, config sync, cron/settings/secret/migration writes. No
// deployment is authorized by this preparation. A future protected, first
// attempt explicit owner dispatch and fresh Vizier ALLOW are mandatory.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createDeployRequest, validateVizierResponse, canonicalize, requestHash,
  readDeploymentGrant, readVizierCredential } from "./vizier-gated-deploy.js";
import { createFourStageAdapter } from "./four-worker-version-stage.js";
import { createRemainingProof, assertPinnedInputs } from "./remaining-stage-byte-proof.js";

const PROFILES=Object.freeze({
  "critical-minerals-due-diligence": {
    "active": "f33057e8-0be7-4e89-9382-64c84fe320d8",
    "staged": "97b9981f-75e8-4f12-a566-7d689561a83d",
    "oldSecond": "2026-12-25T17:21:50",
    "stagedSecond": "2026-12-29T13:43:26",
    "receipt": "vrf_df29178a-c4a0-4208-8531-f8391da745e9",
    "count": 3,
    "uploadRun": 52533100177
  },
  "dual-use-technology-export": {
    "active": "9f174fb3-a4f9-43d3-bf1e-ab02d677f110",
    "staged": "ccae2550-a17f-4d99-aa92-5389783ccac8",
    "oldSecond": "2026-12-25T17:26:34",
    "stagedSecond": "2026-12-29T13:46:09",
    "receipt": "vrf_ae57e83a-4729-4d6a-a65e-138257866744",
    "count": 3,
    "uploadRun": 52533609191
  },
  "m2m-escrow-arbiter": {
    "active": "0340aabd-1847-4d0d-a189-0f4969410784",
    "staged": "6308a8ae-9490-4490-9848-3df2bba7f7b8",
    "oldSecond": "2026-12-25T17:31:06",
    "stagedSecond": "2026-12-29T13:48:25",
    "receipt": "vrf_9a3bdda0-a8f1-423c-857f-6911db50063c",
    "count": 2,
    "uploadRun": 52534047584
  }
});
export function createRemainingActivation(target){
  if(!Object.hasOwn(PROFILES,target))throw Error("Remaining exact-stage activation stopped before mutation.");
  const p=PROFILES[target];
  const ENV=target,WORKER=ENV+"-a2a",SCRIPT="/scripts/"+WORKER;
  const ACTIVE=p.active,STAGED=p.staged,SECRET_COUNT=p.count;
  const MODULE_SHA256="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
  const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
  const HISTORICAL_RECEIPT=p.receipt,HISTORICAL_SOURCE="45b86f3aa1b8";
  const HISTORICAL_RUN=p.uploadRun,HISTORICAL_COMMIT="c9c45db47d63bf7a37b3c70766061c074ba6d430";
  const HISTORICAL_MESSAGE="Vizier ALLOW receipt "+HISTORICAL_RECEIPT+" src "+HISTORICAL_SOURCE;
  const ACTIVE_SECOND=p.oldSecond,STAGED_SECOND=p.stagedSecond;
  const OLD_MESSAGE="Add secret: BASE_RPC_URL";
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const equal=(a,b)=>canonicalize(a)===canonicalize(b);
const sha=x=>createHash("sha256").update(x).digest("hex");
const STOP="Remaining exact-stage activation stopped before mutation.";
const UNKNOWN="Remaining activation outcome unconfirmed; inspect read-only deployment history, do not retry.";
const stop=()=>Error(STOP);
const REASONS=new Set(["post_ack_conflict","post_ack_id_conflict","latest_version_changed","unexpected_active_deployment",
  "receipt_conflict","observed_deployment_changed","post_read_unavailable","predecessor_still_visible","receipt_not_yet_visible","post_read_exhausted"]);
const unknown=(reason="post_read_exhausted")=>Object.assign(Error(UNKNOWN),{reason:REASONS.has(reason)?reason:"post_read_exhausted"});
const pending=(reason)=>Object.assign(Error("Read-only observation incomplete."),{pending:reason});
const pendingReasons=new Set(["post_read_unavailable","predecessor_still_visible","receipt_not_yet_visible"]);
const safeReason=e=>e?.message===UNKNOWN&&REASONS.has(e.reason)?e.reason:"post_read_exhausted";
const afterWriteReadDelays=Object.freeze([0,1000,2000,4000,8000,12000]);
const present=x=>x!==undefined&&x!==null;
function validCreated(value,receiptTime,now){
  const created=Date.parse(value);
  return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)&&Number.isFinite(created)&&created>=receiptTime-5000&&created<=now()+5000;
}
function receiptConflicts(p,receiptId,receiptTime,now){
  return (present(p?.source)&&p.source!=="api")||
    (present(p?.annotations)&&!record(p.annotations))||
    (present(p?.annotations?.["workers/message"])&&p.annotations["workers/message"]!==activationMessage(receiptId))||
    (present(p?.created_on)&&!validCreated(p.created_on,receiptTime,now));
}
function receiptComplete(p,receiptId,receiptTime,now){
  return p?.source==="api"&&p.annotations?.["workers/message"]===activationMessage(receiptId)&&validCreated(p.created_on,receiptTime,now);
}
const activationMessage=id=>"Vizier ALLOW receipt "+id+" activate reviewed staged version";
const exactDeployment=(p,id)=>record(p)&&p.id===id&&p.strategy==="percentage"&&Array.isArray(p.versions)&&p.versions.length===1&&p.versions[0]?.version_id===STAGED&&p.versions[0]?.percentage===100;

function assertByteProof(report){
  const required=["proofPerformed","reviewedVersionPairStable","metadataStable","configurationStable","versionIdMatches","entrypointMatches","exactModuleShape",
    "moduleNameMatches","moduleTypeMatches","canonicalBase64","moduleByteLengthMatches","moduleSha256Matches",
    "executableByteMatch","bindingArrayPresent","bindingMapPresent","bindingArrayValid","bindingMapValid",
    "bindingRepresentationsEqual","legacyBindingDescriptorsMatch","bindingDescriptorsSafe"];
  if(report?.status!=="staged_executable_matches_reference"||report.moduleCount!==1||report.activeVersion!==ACTIVE||
    report.stagedVersion!==STAGED||report.descriptorComparison!=="exact_reviewed_route_addition"||
    !required.every(k=>report[k]===true)||report.sourceMapVerified!==false||report.activationAuthorized!==false)throw stop();
}
async function envelope(response,cap){
  if(response.status!==200||response.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type")??""))throw stop();
  const declared=response.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>cap))throw stop();
  const reader=response.body?.getReader();if(!reader)throw stop();
  const parts=[];let count=0,raw;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>cap){await reader.cancel();throw stop();}parts.push(Buffer.from(value));}
    raw=Buffer.concat(parts);
    const encoding=response.headers.get("content-encoding");
    if(declared!==null&&(!encoding||encoding==="identity")&&Number(declared)!==raw.length)throw stop();
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
  }finally{raw?.fill(0);for(const p of parts)p.fill(0);}
}
function cfResult(p){
  const empty=Array.isArray(p?.errors)&&p.errors.length===0&&Array.isArray(p.messages)&&p.messages.length===0;
  const nil=record(p)&&Object.hasOwn(p,"errors")&&p.errors===null&&Object.hasOwn(p,"messages")&&p.messages===null;
  if(p?.success!==true||!record(p.result)||!(empty||nil))throw stop();
  return p.result;
}
function client(env,fetchImpl){
  if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||sha(env.CLOUDFLARE_ACCOUNT_ID)!==ACCOUNT_HASH||!env.CLOUDFLARE_API_TOKEN)throw stop();
  const origin="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers";
  const allowed=[SCRIPT+"/deployments?per_page=1&page=1",SCRIPT+"/versions?per_page=1&page=1",SCRIPT+"/versions/"+ACTIVE,SCRIPT+"/versions/"+STAGED];
  let attempted=false,acceptedDeployment=null;
  async function get(path){
    if(!allowed.includes(path))throw stop();
    try{return cfResult(await envelope(await fetchImpl(origin+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)}),1024*1024));}
    catch{throw stop();}
  }
  // Official documented Create Worker Deployment endpoint; no force or
  // synchronization flags, no version upload, no configuration endpoint.
  // https://developers.cloudflare.com/api/workers/deployments/methods/create/
  async function activate(receiptId,receiptTime,now){
    if(attempted||!/^vrf_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(receiptId))throw stop();
    attempted=true;
    let p;
    try{
      const body={strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],
        annotations:{"workers/message":activationMessage(receiptId)}};
      // One POST only. A transport or envelope failure is ambiguous rather
      // than evidence that the change failed. Resolve with bounded GETs; no retry.
      p=cfResult(await envelope(await fetchImpl(origin+SCRIPT+"/deployments",{method:"POST",
        headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json","Content-Type":"application/json"},
        redirect:"error",signal:AbortSignal.timeout(30000),body:JSON.stringify(body)}),1024*1024));
    }catch{return "unconfirmed";}
    // Missing fields are not a contradictory acknowledgement: keep any valid
    // deployment ID as a binding and require independent fresh receipt evidence.
    // Explicit contradictory identity, strategy, version, percentage, timestamp
    // or annotation fails closed; no second write or relaxed acceptance.
    if((present(p.id)&&!UUID.test(p.id))||
      (present(p.strategy)&&p.strategy!=="percentage")||
      (present(p.versions)&&(!Array.isArray(p.versions)||p.versions.length!==1||p.versions[0]?.version_id!==STAGED||p.versions[0]?.percentage!==100))||
      receiptConflicts(p,receiptId,receiptTime,now))throw unknown("post_ack_conflict");
    if(UUID.test(p.id??""))acceptedDeployment=p.id;
    return acceptedDeployment!==null&&exactDeployment(p,acceptedDeployment)?"acknowledged":"unconfirmed";
  }
  async function confirmDeployment(id,receiptId,predecessor,receiptTime,now){
    if(!attempted||id===predecessor||!UUID.test(id??""))throw unknown("unexpected_active_deployment");
    if(acceptedDeployment!==null&&id!==acceptedDeployment)throw unknown("post_ack_id_conflict");
    let list;
    try{list=await get(SCRIPT+"/deployments?per_page=1&page=1");}catch{throw pending("post_read_unavailable");}
    const p=Array.isArray(list.deployments)&&list.deployments.length===1?list.deployments[0]:null;
    if(!p||!UUID.test(p.id??""))throw pending("post_read_unavailable");
    if(p.id===predecessor&&isSingleAt100(p,ACTIVE))throw pending("predecessor_still_visible");
    if(!exactDeployment(p,id))throw unknown("observed_deployment_changed");
    if(receiptConflicts(p,receiptId,receiptTime,now))throw unknown("receipt_conflict");
    if(receiptComplete(p,receiptId,receiptTime,now))return;
    // Receipt metadata may be absent from the list. A separate GET can supply
    // it, but only for the exact newly observed deployment ID.
    let detail;
    try{detail=cfResult(await envelope(await fetchImpl(origin+SCRIPT+"/deployments/"+id,{method:"GET",
          headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)}),1024*1024));}
    catch{throw pending("post_read_unavailable");}
    if(!exactDeployment(detail,id)||receiptConflicts(detail,receiptId,receiptTime,now))throw unknown("receipt_conflict");
    if(!receiptComplete(detail,receiptId,receiptTime,now))throw pending("receipt_not_yet_visible");
  }
  return {get,activate,confirmDeployment};
}
function isSingleAt100(deployment,version){
  return record(deployment)&&UUID.test(deployment.id??"")&&deployment.strategy==="percentage"&&
    Array.isArray(deployment.versions)&&deployment.versions.length===1&&
    deployment.versions[0]?.version_id===version&&deployment.versions[0]?.percentage===100;
}
async function readState(get){
  const d=await get(SCRIPT+"/deployments?per_page=1&page=1"),v=await get(SCRIPT+"/versions?per_page=1&page=1");
  const deployment=Array.isArray(d.deployments)&&d.deployments.length===1?d.deployments[0]:null;
  if(!UUID.test(deployment?.id??"")||!Array.isArray(v.items)||v.items.length!==1||!UUID.test(v.items[0]?.id??""))throw stop();
  return {deployment,latest:v.items[0].id};
}
async function currentState(get,activeId){
  const {deployment,latest}=await readState(get);
  if(!isSingleAt100(deployment,activeId)||latest!==STAGED)throw stop();
  return deployment.id;
}
// A bounded post-POST reconciliation loop performs GETs only. The exact
// predecessor may still be visible, and temporarily missing/invalid reads
// or receipt fields may be retried. A contradictory version, ID, percentage,
// latest version or receipt is not transient and stops immediately.
async function waitForEffect({get,confirmDeployment,predecessor,receipt,now,sleep}){
  const receiptTime=Date.parse(receipt.created_at);
  let last="post_read_exhausted",observedId=null;
  for(let i=0;i<afterWriteReadDelays.length;i++){
    if(afterWriteReadDelays[i])await sleep(afterWriteReadDelays[i]);
    try{
      let st;
      try{st=await readState(get);}catch{throw pending("post_read_unavailable");}
      if(st.latest!==STAGED)throw unknown("latest_version_changed");
      if(st.deployment.id===predecessor&&isSingleAt100(st.deployment,ACTIVE)){
        if(observedId!==null)throw unknown("observed_deployment_changed");
        throw pending("predecessor_still_visible");
      }
      if(st.deployment.id===predecessor||!isSingleAt100(st.deployment,STAGED))throw unknown("unexpected_active_deployment");
      const id=st.deployment.id;
      if(observedId!==null&&id!==observedId)throw unknown("observed_deployment_changed");
      observedId=id;
      await confirmDeployment(id,receipt.id,predecessor,receiptTime,now);
      // Once the receipt-linked effect has been seen, require another exact
      // active/latest read. An observed conflicting state is NOT glossed over.
      let final;
      try{final=await readState(get);}catch{throw pending("post_read_unavailable");}
      if(final.latest!==STAGED||final.deployment.id!==id||!isSingleAt100(final.deployment,STAGED))throw unknown("observed_deployment_changed");
      return {deployment:id,observationAttempts:i+1};
    }catch(e){
      if(e?.message===UNKNOWN)throw e;
      if(!pendingReasons.has(e?.pending))throw unknown("post_read_unavailable");
      last=e.pending;
    }
  }
  throw unknown(last);
}
function secondMatches(value,second){
  return typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)&&Number.isFinite(Date.parse(value))&&value.slice(0,19)===second;
}
function annotationFingerprint(value){
  if(value!==undefined){
    if(!record(value)||Object.keys(value).some(k=>!["workers/message","workers/tag","workers/triggered_by"].includes(k))||
      !Object.values(value).every(x=>typeof x==="string"))throw stop();
  }
  return sha(canonicalize(value??null));
}
function versionSnapshot(value,id,secretHash){
  const metadata=value?.metadata,resources=value?.resources,script=resources?.script;
  if(value?.id!==id||!record(metadata)||!record(resources)||!record(script)||!record(resources.script_runtime)||
    Object.keys(resources).some(k=>!["bindings","script","script_runtime"].includes(k))||
    Object.keys(script).some(k=>!["etag","handlers","named_handlers","last_deployed_from"].includes(k))||
    !Array.isArray(resources.bindings)||resources.bindings.length!==12+SECRET_COUNT||
    !Array.isArray(script.handlers)||!equal([...script.handlers].sort(),["fetch","scheduled"])||
    !Array.isArray(script.named_handlers)||script.named_handlers.length!==80||
    !script.named_handlers.every(row=>record(row)&&Object.keys(row).length===2&&Object.hasOwn(row,"name")&&Object.hasOwn(row,"handlers")&&
      typeof row.name==="string"&&row.name.length>0&&Array.isArray(row.handlers)&&row.handlers.every(x=>typeof x==="string"&&x.length>0)&&
      new Set(row.handlers).size===row.handlers.length)||
    new Set(script.named_handlers.map(row=>row.name)).size!==80)throw stop();
  // Historical upload provenance is a verified dashboard/API observation and
  // matching annotation, not a claim that the old receipt was reauthenticated.
  if(id===STAGED&&(!secondMatches(metadata.created_on,STAGED_SECOND)||metadata.source!=="api"||
    value.annotations?.["workers/message"]!==HISTORICAL_MESSAGE))throw stop();
  if(id===ACTIVE&&(!secondMatches(metadata.created_on,ACTIVE_SECOND)||metadata.source!=="dash"||(value.annotations?.["workers/message"]!==undefined&&value.annotations["workers/message"]!==OLD_MESSAGE)))throw stop();
  const secrets=[];
  for(const row of resources.bindings){
    if(!record(row)||typeof row.name!=="string"||typeof row.type!=="string")throw stop();
    if(row.type==="secret_text"){
      if(Object.keys(row).length!==2||!/^[A-Z][A-Z0-9_]{0,127}$/.test(row.name))throw stop();
      secrets.push(row.name);
    }else if(!["plain_text","d1","kv_namespace","service","version_metadata"].includes(row.type)||
      Object.keys(row).some(k=>!["name","type","text","id","database_id","namespace_id","service","environment"].includes(k))||
      !Object.values(row).every(x=>typeof x==="string"))throw stop();
  }
  if(secrets.length!==SECRET_COUNT||new Set(secrets).size!==SECRET_COUNT||sha(canonicalize(secrets.sort()))!==secretHash)throw stop();
  // Exact snapshot of stable version resources and reviewed provenance;
  // internal only, never include raw descriptors or hashes in logs.
  return {id,resources,createdOn:metadata.created_on,source:metadata.source,
    reviewedMessage:id===STAGED?HISTORICAL_MESSAGE:null,annotationFingerprint:annotationFingerprint(value.annotations)};
}
async function pairSnapshot(get,secretHash){
  return {active:versionSnapshot(await get(SCRIPT+"/versions/"+ACTIVE),ACTIVE,secretHash),
    staged:versionSnapshot(await get(SCRIPT+"/versions/"+STAGED),STAGED,secretHash)};
}
// Inspect the same existing target settings/domain GETs before delegating to
// the established strict guard. No endpoint or account expansion. The settings
// read contains version annotations as well as configuration; preserve every
// reviewed settings field except that documented version-only annotation, which
// is separately checked for pre-state stability or the known staged message.
const SETTINGS_FIELDS=["annotations","bindings","cache_options","compatibility_date","compatibility_flags","exports","exports_reconciliation",
  "limits","logpush","observability","placement","tags","tail_consumers","streaming_tail_consumers","usage_model","migrations"];
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const strings=x=>Array.isArray(x)&&x.every(v=>typeof v==="string");
const sampling=x=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1;
function requireKnownRecord(value,keys,check){
  if(!record(value)||Object.keys(value).some(k=>!keys.includes(k))||!Object.values(value).every(check))throw stop();
}
function safeBindingSnapshot(rows){
  if(!Array.isArray(rows)||rows.length!==12+SECRET_COUNT)throw stop();
  for(const row of rows){
    if(!record(row)||typeof row.name!=="string"||typeof row.type!=="string")throw stop();
    if(row.type==="secret_text"){
      // Reject unknown fields before accessing any secret field content.
      if(Object.keys(row).length!==2||!own(row,"name")||!own(row,"type"))throw stop();
    }else if(!["plain_text","d1","kv_namespace","service","version_metadata"].includes(row.type)||
      Object.keys(row).some(k=>!["name","type","text","id","database_id","namespace_id","service","environment"].includes(k))||
      !Object.values(row).every(x=>typeof x==="string"))throw stop();
  }
}
function settingsSnapshot(settings){
  if(!record(settings)||Object.keys(settings).some(k=>!SETTINGS_FIELDS.includes(k)))throw stop();
  safeBindingSnapshot(settings.bindings);
  for(const k of ["exports","exports_reconciliation","migrations"])if(own(settings,k)&&settings[k]!==null&&
    !(record(settings[k])&&Object.keys(settings[k]).length===0)&&!(Array.isArray(settings[k])&&settings[k].length===0))throw stop();
  for(const k of ["tail_consumers","streaming_tail_consumers"])if(own(settings,k)&&(!Array.isArray(settings[k])||settings[k].length!==0))throw stop();
  if(own(settings,"tags")&&settings.tags!==null&&!strings(settings.tags))throw stop();
  if(own(settings,"usage_model")&&!["standard","bundled","unbound"].includes(settings.usage_model))throw stop();
  if(own(settings,"limits"))requireKnownRecord(settings.limits,["cpu_ms","subrequests"],x=>Number.isSafeInteger(x)&&x>=0);
  if(own(settings,"cache_options"))requireKnownRecord(settings.cache_options,["enabled","cross_version_cache"],x=>typeof x==="boolean");
  if(own(settings,"placement")){
    const p=settings.placement;
    if(!record(p)||Object.keys(p).some(k=>!["mode","region","hostname","host","target"].includes(k)))throw stop();
    for(const [k,v] of Object.entries(p)){
      if(k==="target"){
        if(!Array.isArray(v)||v.length>1)throw stop();
        for(const row of v)requireKnownRecord(row,["region","hostname","host"],x=>typeof x==="string");
      }else if(typeof v!=="string")throw stop();
    }
  }
  if(own(settings,"observability")){
    const o=settings.observability;
    if(!record(o)||Object.keys(o).some(k=>!["enabled","head_sampling_rate","issues","logs","redact_query_string","traces"].includes(k)))throw stop();
    for(const [k,v] of Object.entries(o)){
      if(["issues","logs","traces"].includes(k)){
        if(v===null)continue;
        const keys=k==="issues"?["enabled"]:k==="logs"?["enabled","invocation_logs","destinations","head_sampling_rate","persist"]:
          ["enabled","destinations","head_sampling_rate","persist","propagation_policy"];
        if(!record(v)||Object.keys(v).some(x=>!keys.includes(x)))throw stop();
        for(const [key,value] of Object.entries(v)){
          if(key==="destinations"?!strings(value)||value.length!==0:key==="head_sampling_rate"?!sampling(value):
            key==="propagation_policy"?![null,"authenticated","accept"].includes(value):typeof value!=="boolean")throw stop();
        }
      }else if(k==="head_sampling_rate"?!sampling(v):typeof v!=="boolean")throw stop();
    }
  }
  if(own(settings,"annotations"))requireKnownRecord(settings.annotations,["workers/message","workers/tag","workers/triggered_by"],x=>typeof x==="string");
  const {annotations,...config}=settings;
  config.bindings=[...settings.bindings].sort((a,b)=>a.name.localeCompare(b.name));
  // Exact stable JSON shape, including documented fields absent from the
  // older selected fingerprint. Fail on unsupported fields rather than read
  // arbitrary unknown content. Internally hash only validated descriptors.
  return {fullSettingsFingerprint:sha(canonicalize(config)),settingsAnnotationFingerprint:annotationFingerprint(annotations)};
}
async function reviewedMetadata(source,fetchImpl,env){
  const base="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers";
  const settingsURL=base+SCRIPT+"/settings";
  let settings=null;
  const wrapped=async(url,init)=>{
    if(init?.method!=="GET"||init.body!==undefined||init.redirect!=="error")throw stop();
    if(url!==settingsURL)return fetchImpl(url,init);
    const p=await envelope(await fetchImpl(url,init),1024*1024);
    const config=cfResult(p);
    if(settings!==null)throw stop();
    settings=settingsSnapshot(config);
    // Preserve and assess annotations separately. The strict four-worker
    // comparator already validates complete domain pagination; do not rewrite
    // any domain response. Exclude only version-specific annotations from the
    // settings fingerprint because activation may expose the staged annotation.
    const {annotations:omitted,...nonVersioned}=config;
    return Response.json({success:true,errors:[],messages:[],result:nonVersioned});
  };
  const existing=await createFourStageAdapter(ENV).verifyMetadata(source,wrapped,env);
  if(settings===null)throw stop();
  return {...existing,...settings};
}
function exactActivationRequest(commit,grant,activeDeploymentId){
  if(!/^[a-f0-9]{40}$/.test(commit??"")||typeof grant!=="string"||!grant.length||grant.length>32768||!UUID.test(activeDeploymentId??""))throw stop();
  const request=createDeployRequest({commit,dirty:false},ENV,grant);
  if(request.action.target!=="worker:"+WORKER||request.action.type!=="deploy_worker")throw stop();
  // The existing principal-signed grant scopes deploy_worker + exact Worker.
  // Exact stage, predecessor and bytes are bound to this verification request
  // and receipt request_hash, NOT claimed to be signed grant parameters.
  request.action.parameters={...request.action.parameters,operation:"activate_reviewed_staged_version",
    expected_active_version_id:ACTIVE,expected_active_deployment_id:activeDeploymentId,staged_version_id:STAGED,
    module_sha256:MODULE_SHA256,traffic_percentage:100,historical_upload_run:HISTORICAL_RUN,
    historical_upload_commit:HISTORICAL_COMMIT,historical_upload_receipt:HISTORICAL_RECEIPT,historical_source_prefix:HISTORICAL_SOURCE};
  return request;
}
function validFreshReceipt(response,request,now){
  validateVizierResponse(response,request);
  const receipt=response.receipt,t=Date.parse(receipt.created_at),expires=Date.parse(receipt.grant?.expires_at);
  if(response.decision!=="ALLOW"||!/^vrf_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(receipt.id)||
    receipt.id===HISTORICAL_RECEIPT||receipt.request_hash!==requestHash(request)||!Number.isFinite(t)||
    t>now+5000||now-t>120000||!Number.isFinite(expires)||expires<=now+5000||expires>now+605000)throw stop();
  return receipt;
}
async function freshApproval(request,apiKey,fetchImpl,now){
  if(typeof apiKey!=="string"||!apiKey.trim())throw stop();
  try{
    const r=await fetchImpl("https://vizier.vassiliy-lakhonin.workers.dev/v1/verify",{method:"POST",
      headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json",Accept:"application/json"},
      redirect:"error",signal:AbortSignal.timeout(10000),body:JSON.stringify(request)});
    return validFreshReceipt(await envelope(r,256*1024),request,now());
  }catch{throw stop();}
}
async function runExactActivation({source,env,commit,grant,apiKey,fetchImpl=fetch,now=Date.now,sleep=delay}){
  assertActivationDispatch(env);
  if(commit!==env.GITHUB_SHA||typeof grant!=="string"||!grant.length||grant.length>32768||typeof apiKey!=="string"||!apiKey.trim())throw stop();
  const {get,activate,confirmDeployment}=client(env,fetchImpl);
  const adapter=createFourStageAdapter(ENV);
  adapter.strictConfig(source);
  const baseline=await reviewedMetadata(source,fetchImpl,env);
  const predecessor=await currentState(get,ACTIVE),initialPair=await pairSnapshot(get,baseline.secretHash);
  // Only the already reviewed read-only proof can supply exact staged bytes.
  const readOnly=(url,init)=>{if(init?.method!=="GET"||init.body!==undefined)throw stop();return fetchImpl(url,init);};
  assertByteProof(await createRemainingProof(ENV).runProof({env,fetchImpl:readOnly,verifyConfig:()=>adapter.verifyMetadata(source,readOnly,env)}));
  const stablePre=async()=>{
    const metadata=await reviewedMetadata(source,fetchImpl,env),pair=await pairSnapshot(get,baseline.secretHash);
    return metadata.fingerprint===baseline.fingerprint&&metadata.secretHash===baseline.secretHash&&metadata.fullSettingsFingerprint===baseline.fullSettingsFingerprint&&
      metadata.settingsAnnotationFingerprint===baseline.settingsAnnotationFingerprint&&equal(initialPair,pair)&&
      await currentState(get,ACTIVE)===predecessor;
  };
  if(!await stablePre())throw stop();
  const request=exactActivationRequest(commit,grant,predecessor);
  const receipt=await freshApproval(request,apiKey,fetchImpl,now);
  // Recheck the non-versioned config, exact immutable resource snapshots and
  // active deployment immediately before the single action. Exclusive owner
  // window is required because Cloudflare does not provide a documented
  // atomic compare-and-swap predecessor condition for this POST.
  if(!await stablePre())throw stop();
  if(Date.parse(receipt.grant.expires_at)<=now()+5000||now()-Date.parse(receipt.created_at)>120000)throw stop();
  let deployment,createAcknowledgment,observationAttempts;
  try{
    createAcknowledgment=await activate(receipt.id,Date.parse(receipt.created_at),now);
    ({deployment,observationAttempts}=await waitForEffect({get,confirmDeployment,predecessor,receipt,now,sleep}));
  }catch(e){throw unknown(safeReason(e));}
  const evidence={target:ENV,activeAt100PercentObserved:true,byteProofRechecked:true,readOnlyObservationAttempts:observationAttempts,
    deploymentReceiptAnnotationVerified:true,createAcknowledgment,deploymentId:deployment,activeVersion:STAGED,
    sourceMapVerified:false,authorityProvenance:"principal_signed",historicalReceiptReauthenticated:false};
  try{
    const post=await reviewedMetadata(source,fetchImpl,env),pair=await pairSnapshot(get,baseline.secretHash);
    if(post.fingerprint!==baseline.fingerprint||post.secretHash!==baseline.secretHash||
      post.fullSettingsFingerprint!==baseline.fullSettingsFingerprint||
      (![baseline.settingsAnnotationFingerprint,initialPair.staged.annotationFingerprint,
        annotationFingerprint({"workers/message":activationMessage(receipt.id)}),
        annotationFingerprint({"workers/message":activationMessage(receipt.id),"workers/triggered_by":"deployment"})].includes(post.settingsAnnotationFingerprint))||
      !equal(initialPair,pair)||await currentState(get,STAGED)!==deployment)throw unknown();
    return {status:"exact_reviewed_stage_activated",...evidence,activeAt100Percent:true,nonVersionedMetadataStable:true};
  }catch{
    // An independently confirmed, receipt-linked activation remains an observed effect.
    // Do not claim unchanged post-config or authorize another worker on this basis.
    return {status:"activation_receipt_confirmed_post_config_unverified",...evidence,nonVersionedMetadataStable:false};
  }
}

function assertActivationDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/remaining-exact-stage-activation.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_ACTIVATION!=="true"||env.EXCLUSIVE_CHANGE_WINDOW!=="true"||env.CONFIRMED_STAGE!==STAGED||env.CONFIRMED_TARGET!==ENV)throw stop();
}
return {assertActivationDispatch,exactActivationRequest,assertByteProof,runExactActivation,stop};
}
async function main(){
  const {assertActivationDispatch,runExactActivation,stop}=createRemainingActivation(process.env.CONFIRMED_TARGET);
  assertActivationDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw stop();
  assertPinnedInputs(git);
  if(git(["rev-parse","--verify","HEAD:deploy/cloudflare-worker/scripts/remaining-stage-byte-proof.js"])!=="f060d565e26efc1c45ad7ba9f136926f95e841eb")throw stop();
  if(!process.env.VIZIER_API_KEY)throw stop();
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const grant=await readDeploymentGrant(),apiKey=await readVizierCredential();
  const report=await runExactActivation({source,env:process.env,commit:process.env.GITHUB_SHA,grant,apiKey});
  console.log(JSON.stringify(report));
  if(report.status!=="exact_reviewed_stage_activated")process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().catch(error=>{
    const unconfirmed=error?.message==="Remaining activation outcome unconfirmed; inspect read-only deployment history, do not retry.";
    if(unconfirmed){
      const permitted=new Set(["post_ack_conflict","post_ack_id_conflict","latest_version_changed","unexpected_active_deployment","receipt_conflict","observed_deployment_changed","post_read_unavailable","predecessor_still_visible","receipt_not_yet_visible","post_read_exhausted"]);
      console.log(JSON.stringify({status:"activation_outcome_unconfirmed",reason:permitted.has(error.reason)?error.reason:"post_read_exhausted",doNotRetry:true}));
    }
    console.error(unconfirmed?error.message:"Remaining exact-stage activation stopped before mutation.");process.exitCode=1;
  });

