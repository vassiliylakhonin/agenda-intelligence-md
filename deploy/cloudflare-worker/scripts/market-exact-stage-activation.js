// Activation-only of the one previously staged Market version, never upload,
// force, rollback, config sync, cron/settings/secret/migration writes. No
// deployment is authorized by this preparation. A future protected, first
// attempt explicit owner dispatch and fresh Vizier ALLOW are mandatory.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createDeployRequest, validateVizierResponse, canonicalize, requestHash,
  readDeploymentGrant, readVizierCredential } from "./vizier-gated-deploy.js";
import { verifyMarketMetadata, marketStrictConfig } from "./market-version-deploy.js";
import { runDiagnostic } from "./market-version-diagnostics.js";
import { runProof, assertPinnedInputs } from "./market-module-byte-proof.js";

const ENV="kazakhstan-market-entry-readiness",WORKER=ENV+"-a2a",SCRIPT="/scripts/"+WORKER;
const ACTIVE="30f33994-11df-4e45-9e46-670c254d3fa0",STAGED="cb623239-ff3a-47b0-a31d-a94edd50d661";
const MODULE_SHA256="785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c";
const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const HISTORICAL_RECEIPT="vrf_0636a0ea-aa36-4432-a728-4f87391ecb6a",HISTORICAL_SOURCE="45b86f3aa1b8";
const HISTORICAL_RUN=52505599623,HISTORICAL_COMMIT="40984f1d665a35f868b7d1efc06f4eff14264a0a";
const HISTORICAL_MESSAGE="Vizier ALLOW receipt "+HISTORICAL_RECEIPT+" src "+HISTORICAL_SOURCE;
const ACTIVE_SECOND="2026-12-25T17:17:00",STAGED_SECOND="2026-12-29T10:58:32";
const ROUTE="/v1/middle-corridor/deal-risk",EXPORT="DIRECT_V1_ROUTES";
const ROUTES=[
  ROUTE,"/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
  "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
  "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
].sort();
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const equal=(a,b)=>canonicalize(a)===canonicalize(b);
const sha=x=>createHash("sha256").update(x).digest("hex");
const STOP="Market exact-stage activation stopped before mutation.";
const UNKNOWN="Market activation outcome unconfirmed; inspect read-only deployment history, do not retry.";
const stop=()=>Error(STOP),unknown=()=>Error(UNKNOWN);
const activationMessage=id=>"Vizier ALLOW receipt "+id+" activate reviewed staged version";
const exactDeployment=(p,id)=>record(p)&&p.id===id&&p.strategy==="percentage"&&Array.isArray(p.versions)&&p.versions.length===1&&p.versions[0]?.version_id===STAGED&&p.versions[0]?.percentage===100;

export function assertExactDiagnostic(report){
  const c=report?.comparison,d=report?.namedHandlerDetails?.delta,x=report?.namedHandlerDetails?.singleReviewedChange;
  if(report?.comparisonPerformed!==true||report?.status?.active!=="reviewed_active"||report?.status?.latest!=="reviewed_staged"||
    c?.activeShapeMatches!==true||c.stagedShapeMatches!==true||c.secretDescriptorSetsEqual!==true||
    c.runtimeEqual!==true||c.handlersEqual!==true||c.namedHandlersEqual!==false||
    d?.comparable!==true||d.sharedUniqueNames!==80||d.addedUniqueNames!==0||d.removedUniqueNames!==0||
    d.sharedNamesWithChangedEventSets!==1||d.sharedNamesWithChangedEventMultiplicity!==1||d.sharedNamesWithChangedEntryMultisets!==1||
    d.orderOnlyDifference!==false||x?.reported!==true||x.exportLabel!==EXPORT||
    x.allBeforeAfterLabelsRecognized!==true||x.allChangedLabelsRecognized!==true)throw stop();
  const expect=(section,names)=>{
    if(!record(section)||section.eventCount!==names.length||section.unknownEventCount!==0||section.unknownUniqueCount!==0||
      !equal(section.documentedEvents,[])||!equal(section.standardJsPropertyLabels,[])||!Array.isArray(section.sourcePropertyLabels)||
      !section.sourcePropertyLabels.every(v=>v?.count===1&&typeof v.label==="string")||
      !equal(section.sourcePropertyLabels.map(v=>v.label).sort(),[...names].sort()))throw stop();
  };
  expect(x.before,ROUTES.filter(v=>v!==ROUTE));expect(x.after,ROUTES);expect(x.added,[ROUTE]);expect(x.removed,[]);
}
export function assertByteProof(report){
  const required=["proofPerformed","reviewedVersionPairStable","metadataStable","versionIdMatches","entrypointMatches","exactModuleShape",
    "moduleNameMatches","moduleTypeMatches","canonicalBase64","moduleByteLengthMatches","moduleSha256Matches",
    "executableByteMatch","bindingArrayPresent","bindingMapPresent","bindingArrayValid","bindingMapValid",
    "bindingRepresentationsEqual","legacyBindingDescriptorsMatch","bindingDescriptorsSafe"];
  if(report?.status!=="staged_executable_matches_reference"||report.moduleCount!==1||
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
  async function activate(receiptId){
    if(attempted||!/^vrf_[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(receiptId))throw stop();
    attempted=true;
    try{
      const body={strategy:"percentage",versions:[{version_id:STAGED,percentage:100}],
        annotations:{"workers/message":activationMessage(receiptId)}};
      const p=cfResult(await envelope(await fetchImpl(origin+SCRIPT+"/deployments",{method:"POST",
        headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json","Content-Type":"application/json"},
        redirect:"error",signal:AbortSignal.timeout(30000),body:JSON.stringify(body)}),1024*1024));
      if(!UUID.test(p.id??"")||!exactDeployment(p,p.id)||
        (Object.hasOwn(p,"annotations")&&(!record(p.annotations)||(Object.hasOwn(p.annotations,"workers/message")&&p.annotations["workers/message"]!==activationMessage(receiptId)))))throw unknown();
      acceptedDeployment=p.id;
      return p.id;
    }catch{throw unknown();}
  }
  // The create acknowledgement may omit annotations. Independently retrieve
  // only the exact acknowledged deployment ID; require its durable message.
  // https://developers.cloudflare.com/api/workers/deployments/methods/get/
  async function confirmDeployment(id,receiptId){
    if(!attempted||id!==acceptedDeployment||!UUID.test(id??""))throw unknown();
    try{
      const p=cfResult(await envelope(await fetchImpl(origin+SCRIPT+"/deployments/"+id,{method:"GET",
        headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)}),1024*1024));
      if(!exactDeployment(p,id)||p.annotations?.["workers/message"]!==activationMessage(receiptId))throw unknown();
    }catch{throw unknown();}
  }
  return {get,activate,confirmDeployment};
}
async function currentState(get,activeId){
  const d=await get(SCRIPT+"/deployments?per_page=1&page=1"),v=await get(SCRIPT+"/versions?per_page=1&page=1");
  const deployment=Array.isArray(d.deployments)&&d.deployments.length===1?d.deployments[0]:null;
  if(!UUID.test(deployment?.id??"")||deployment.strategy!=="percentage"||!Array.isArray(deployment.versions)||deployment.versions.length!==1||
    deployment.versions[0]?.version_id!==activeId||deployment.versions[0]?.percentage!==100||
    !Array.isArray(v.items)||v.items.length!==1||v.items[0]?.id!==STAGED)throw stop();
  return deployment.id;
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
    !Array.isArray(resources.bindings)||resources.bindings.length!==15||
    !Array.isArray(script.handlers)||!equal([...script.handlers].sort(),["fetch","scheduled"])||
    !Array.isArray(script.named_handlers)||script.named_handlers.length!==80||
    !script.named_handlers.every(row=>record(row)&&Object.keys(row).length===2&&Object.hasOwn(row,"name")&&Object.hasOwn(row,"handlers")&&
      typeof row.name==="string"&&row.name.length>0&&Array.isArray(row.handlers)&&row.handlers.every(x=>typeof x==="string"&&x.length>0)&&
      new Set(row.handlers).size===row.handlers.length)||
    new Set(script.named_handlers.map(row=>row.name)).size!==80)throw stop();
  // Historical upload provenance is a verified dashboard/API observation and
  // matching annotation, not a claim that the old receipt was reauthenticated.
  if(id===STAGED&&(!secondMatches(metadata.created_on,STAGED_SECOND)||!["wrangler","api"].includes(metadata.source)||
    value.annotations?.["workers/message"]!==HISTORICAL_MESSAGE))throw stop();
  if(id===ACTIVE&&(!secondMatches(metadata.created_on,ACTIVE_SECOND)||metadata.source!=="dash"))throw stop();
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
  if(secrets.length!==3||new Set(secrets).size!==3||sha(canonicalize(secrets.sort()))!==secretHash)throw stop();
  // Exact snapshot of stable version resources and reviewed provenance;
  // internal only, never include raw descriptors or hashes in logs.
  return {id,resources,createdOn:metadata.created_on,source:metadata.source,
    reviewedMessage:id===STAGED?HISTORICAL_MESSAGE:null,annotationFingerprint:annotationFingerprint(value.annotations)};
}
async function pairSnapshot(get,secretHash){
  return {active:versionSnapshot(await get(SCRIPT+"/versions/"+ACTIVE),ACTIVE,secretHash),
    staged:versionSnapshot(await get(SCRIPT+"/versions/"+STAGED),STAGED,secretHash)};
}
// Inspect the same existing Market settings/domain GETs before delegating to
// the established strict guard. No endpoint or account expansion. The settings
// read contains version annotations as well as configuration; preserve every
// reviewed settings field except that documented version-only annotation, which
// is separately checked for pre-state stability or the known staged message.
const SETTINGS_FIELDS=["annotations","bindings","cache_options","compatibility_date","compatibility_flags","exports","exports_reconciliation",
  "limits","logpush","observability","placement","tags","tail_consumers","streaming_tail_consumers","usage_model","migrations"];
const own=(x,k)=>record(x)&&Object.hasOwn(x,k);
const strings=x=>Array.isArray(x)&&x.every(v=>typeof v==="string");
const sampling=x=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1;
function requireKnownRecord(value,keys,check=scalar){
  if(!record(value)||Object.keys(value).some(k=>!keys.includes(k))||!Object.values(value).every(check))throw stop();
}
function safeBindingSnapshot(rows){
  if(!Array.isArray(rows)||rows.length!==15)throw stop();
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
  const settingsURL=base+SCRIPT+"/settings",domainURL=base+"/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production";
  let settings=null,domainVerified=false;
  const wrapped=async(url,init)=>{
    if(url!==settingsURL&&url!==domainURL)return fetchImpl(url,init);
    if(init.method!=="GET"||init.redirect!=="error")throw stop();
    const p=await envelope(await fetchImpl(url,init),1024*1024);
    const empty=Array.isArray(p?.errors)&&p.errors.length===0&&Array.isArray(p.messages)&&p.messages.length===0;
    const nil=record(p)&&Object.hasOwn(p,"errors")&&p.errors===null&&Object.hasOwn(p,"messages")&&p.messages===null;
    if(p?.success!==true||!(empty||nil))throw stop();
    if(url===settingsURL){
      if(settings!==null)throw stop();
      settings=settingsSnapshot(p.result);
    }else{
      // Documented count is per requested service; total_count is unfiltered
      // account-wide. Require positive first-page evidence for exactly one
      // domain, never broaden the query or infer completeness from length.
      // https://developers.cloudflare.com/api/workers/domains/methods/list/
      const info=p.result_info;
      if(domainVerified||!Array.isArray(p.result)||p.result.length!==1||!record(info)||info.count!==1||
        ![0,1].includes(info.page)||info.per_page!==5||
        (own(info,"total_pages")&&(!Number.isSafeInteger(info.total_pages)||info.total_pages<0||info.total_pages>1)))throw stop();
      domainVerified=true;
    }
    // Existing guard receives just its validated result, not pagination or
    // other response data. The same single GET served both checks.
    return Response.json({success:true,errors:[],messages:[],result:p.result});
  };
  const existing=await verifyMarketMetadata(source,wrapped,env);
  if(settings===null||!domainVerified)throw stop();
  return {...existing,...settings};
}
export function exactActivationRequest(commit,grant,activeDeploymentId){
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
export async function runExactActivation({source,env,commit,grant,apiKey,fetchImpl=fetch,now=Date.now}){
  assertActivationDispatch(env);
  if(commit!==env.GITHUB_SHA||typeof grant!=="string"||!grant.length||grant.length>32768||typeof apiKey!=="string"||!apiKey.trim())throw stop();
  const {get,activate,confirmDeployment}=client(env,fetchImpl);
  marketStrictConfig(source);
  const baseline=await reviewedMetadata(source,fetchImpl,env);
  const predecessor=await currentState(get,ACTIVE),initialPair=await pairSnapshot(get,baseline.secretHash);
  assertExactDiagnostic(await runDiagnostic({source,env,fetchImpl}));
  assertByteProof(await runProof({env,fetchImpl}));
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
  let deployment;
  try{
    deployment=await activate(receipt.id);
    if(deployment===predecessor)throw unknown();
    await confirmDeployment(deployment,receipt.id);
    const observed=await currentState(get,STAGED);
    const post=await reviewedMetadata(source,fetchImpl,env),pair=await pairSnapshot(get,baseline.secretHash);
    if(observed!==deployment||post.fingerprint!==baseline.fingerprint||post.secretHash!==baseline.secretHash||
      post.fullSettingsFingerprint!==baseline.fullSettingsFingerprint||
      (post.settingsAnnotationFingerprint!==baseline.settingsAnnotationFingerprint&&post.settingsAnnotationFingerprint!==initialPair.staged.annotationFingerprint)||
      !equal(initialPair,pair)||await currentState(get,STAGED)!==deployment)throw unknown();
    return {status:"exact_reviewed_stage_activated",activeAt100Percent:true,nonVersionedMetadataStable:true,
      byteProofRechecked:true,deploymentReceiptAnnotationVerified:true,sourceMapVerified:false,authorityProvenance:"principal_signed",historicalReceiptReauthenticated:false};
  }catch{throw unknown();}
}
export function assertActivationDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-exact-stage-activation.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_ACTIVATION!=="true"||env.EXCLUSIVE_CHANGE_WINDOW!=="true"||env.CONFIRMED_STAGE!==STAGED)throw stop();
}
async function main(){
  assertActivationDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw stop();
  assertPinnedInputs(git);
  if(!process.env.VIZIER_API_KEY)throw stop();
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const grant=await readDeploymentGrant(),apiKey=await readVizierCredential();
  const report=await runExactActivation({source,env:process.env,commit:process.env.GITHUB_SHA,grant,apiKey});
  console.log(JSON.stringify(report));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().catch(error=>{console.error(error?.message===UNKNOWN?UNKNOWN:STOP);process.exitCode=1;});
