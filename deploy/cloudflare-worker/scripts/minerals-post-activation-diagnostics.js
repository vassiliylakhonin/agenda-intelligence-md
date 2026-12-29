// Incident-scoped read-only reconciliation; no Cloudflare write, credential export,
// deployment authorization, executable bytes or source-map retrieval.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {createFourStageAdapter,exactReviewedDelta} from "./four-worker-version-stage.js";
import {assertPinnedInputs} from "./remaining-stage-byte-proof.js";
const TARGET="critical-minerals-due-diligence",WORKER=TARGET+"-a2a",SCRIPT="/scripts/"+WORKER;
const OLD="f33057e8-0be7-4e89-9382-64c84fe320d8",ACTIVE="97b9981f-75e8-4f12-a566-7d689561a83d";
const ACCOUNT_HASH="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const FRESH_MESSAGE="Vizier ALLOW receipt vrf_5ea03bb4-f78f-4be6-af2c-db9da02d98dc activate reviewed staged version";
const UPLOAD_MESSAGE="Vizier ALLOW receipt vrf_df29178a-c4a0-4208-8531-f8391da745e9 src 45b86f3aa1b8";
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const LIST=SCRIPT+"/deployments?per_page=1&page=1",LATEST=SCRIPT+"/versions?per_page=1&page=1";
const CONFIG_PATHS=[SCRIPT+"/schedules",SCRIPT+"/routes?show_zonename=true",SCRIPT+"/subdomain",SCRIPT+"/settings",
  "/domains/records?page=0&per_page=5&service="+WORKER+"&environment=production","/workers/"+WORKER,"/services/"+WORKER];
const FIXED=[LIST,LATEST,SCRIPT+"/versions/"+OLD,SCRIPT+"/versions/"+ACTIVE,...CONFIG_PATHS];
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const hash=x=>createHash("sha256").update(x).digest("hex");
const stable=x=>Array.isArray(x)?"["+x.map(stable).join(",")+"]":record(x)?"{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stable(x[k])).join(",")+"}":JSON.stringify(x);
const equal=(a,b)=>stable(a)===stable(b);
const fail=()=>Error("Minerals read-only reconciliation stopped; no mutation performed.");
const second=(v,s)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&v.slice(0,19)===s;
const receiptShape=v=>v===undefined?"absent":v===FRESH_MESSAGE?"exact_fresh_receipt":"different";
function deploymentFlags(d){
  const versions=d?.versions;
  return {object:record(d),idIsUuid:UUID.test(d?.id??""),strategyMatches:d?.strategy==="percentage",
    singleVersion:Array.isArray(versions)&&versions.length===1,
    expectedVersionAt100:Array.isArray(versions)&&versions.length===1&&versions[0]?.version_id===ACTIVE&&versions[0]?.percentage===100,
    sourcePresent:d?.source!==undefined,sourceMatchesApi:d?.source==="api",
    createdOnPresent:d?.created_on!==undefined,creationMatchesObservedSecond:second(d?.created_on,"2026-12-29T14:10:29"),
    receiptAnnotation:receiptShape(d?.annotations?.["workers/message"])};
}
function strictEffect(f){return f.object&&f.idIsUuid&&f.strategyMatches&&f.singleVersion&&f.expectedVersionAt100&&f.sourceMatchesApi&&f.creationMatchesObservedSecond&&f.receiptAnnotation==="exact_fresh_receipt";}
function endpointReport(r){return {httpStatus:r.status,jsonContentType:/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""),redirectAbsent:r.headers.get("location")===null};}
async function readEnvelope(r,diag){
  Object.assign(diag,endpointReport(r));
  if(diag.httpStatus!==200||!diag.jsonContentType||!diag.redirectAbsent)return null;
  const reader=r.body?.getReader();if(!reader)return null;
  let size=0,parts=[],raw;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1048576){await reader.cancel();return null;}parts.push(Buffer.from(value));}
    raw=Buffer.concat(parts);
    const declared=r.headers.get("content-length"),encoding=r.headers.get("content-encoding");
    diag.contentLengthValid=declared===null||(!/^\d+$/.test(declared)?false:(!encoding||encoding==="identity")?Number(declared)===raw.length:true);
    if(!diag.contentLengthValid)return null;
    const p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
    const empty=Array.isArray(p?.errors)&&p.errors.length===0&&Array.isArray(p?.messages)&&p.messages.length===0;
    const nil=record(p)&&p.errors===null&&p.messages===null;
    diag.successEnvelope=p?.success===true&&(empty||nil)&&Object.hasOwn(p,"result");
    diag.resultObject=record(p?.result);
    return diag.successEnvelope?p:null;
  }catch{return null;}finally{raw?.fill(0);for(const b of parts)b.fill(0);}
}
function normalizeBindings(rows){
  if(!Array.isArray(rows)||rows.length!==15)return null;
  const known=new Set(),out=[];
  for(const row of rows){
    if(!record(row)||typeof row.name!=="string"||typeof row.type!=="string"||known.has(row.name))return null;
    known.add(row.name);
    const keys=Object.keys(row),exact=k=>keys.length===k.length&&k.every(x=>Object.hasOwn(row,x));
    if(row.type==="secret_text"){
      // Reject unknown fields before reading payload. Only names and types stay in memory.
      if(!exact(["name","type"])||!/^[A-Z][A-Z0-9_]{0,127}$/.test(row.name))return null;
      out.push({name:row.name,type:row.type});continue;
    }
    if(row.type==="d1"){
      const hasId=Object.hasOwn(row,"id"),hasDb=Object.hasOwn(row,"database_id");
      if(!hasId&&!hasDb||!exact(["name","type",...(hasId?["id"]:[]),...(hasDb?["database_id"]:[])])||
         (hasId&&typeof row.id!=="string")||(hasDb&&typeof row.database_id!=="string")||(hasId&&hasDb&&row.id!==row.database_id))return null;
      out.push({name:row.name,type:row.type,database_id:row.database_id??row.id});continue;
    }
    if(row.type==="service"){
      const has=Object.hasOwn(row,"environment");
      if(!exact(["name","type","service",...(has?["environment"]:[])])||typeof row.service!=="string"||(has&&row.environment!=="production"))return null;
      out.push({name:row.name,type:row.type,service:row.service,environment:"production"});continue;
    }
    const keysByType={plain_text:["name","type","text"],kv_namespace:["name","type","namespace_id"],version_metadata:["name","type"]};
    if(!Object.hasOwn(keysByType,row.type)||!exact(keysByType[row.type])||!Object.values(row).every(x=>typeof x==="string"))return null;
    out.push({...row});
  }
  if(out.filter(x=>x.type==="secret_text").length!==3)return null;
  return out.sort((a,b)=>a.name.localeCompare(b.name));
}
function descriptors(v,id){
  if(v?.id!==id||!record(v.resources)||!record(v.resources.script)||!record(v.resources.script_runtime))return null;
  const bindings=normalizeBindings(v.resources.bindings),s=v.resources.script,r=v.resources.script_runtime;
  if(!bindings||Object.keys(v.resources).some(k=>!["bindings","script","script_runtime"].includes(k))||
    Object.keys(s).some(k=>!["etag","handlers","named_handlers","last_deployed_from"].includes(k))||
    Object.keys(r).some(k=>!["compatibility_date","compatibility_flags","exports","limits","migration_tag","usage_model"].includes(k))||
    r.compatibility_date!=="2026-05-22"||r.usage_model!=="standard"||
    (r.compatibility_flags!==undefined&&(!Array.isArray(r.compatibility_flags)||r.compatibility_flags.length!==0))||
    (r.exports!==undefined&&(!record(r.exports)||Object.keys(r.exports).length!==0))||
    (r.migration_tag!==undefined&&r.migration_tag!==null&&r.migration_tag!=="")||
    !Array.isArray(s.handlers)||!equal([...s.handlers].sort(),["fetch","scheduled"])||
    !Array.isArray(s.named_handlers)||s.named_handlers.length!==80||
    s.named_handlers.some(x=>!record(x)||Object.keys(x).length!==2||typeof x.name!=="string"||!Array.isArray(x.handlers)||!x.handlers.every(y=>typeof y==="string")||new Set(x.handlers).size!==x.handlers.length)||
    new Set(s.named_handlers.map(x=>x.name)).size!==80)return null;
  const prov=id===ACTIVE?second(v.metadata?.created_on,"2026-12-29T13:43:26")&&v.metadata?.source==="api"&&v.annotations?.["workers/message"]===UPLOAD_MESSAGE:
    second(v.metadata?.created_on,"2026-12-25T17:21:50")&&v.metadata?.source==="dash"&&(v.annotations?.["workers/message"]===undefined||v.annotations["workers/message"]==="Add secret: BASE_RPC_URL");
  if(!prov)return null;
  return {bindings,runtime:{...r,compatibility_flags:r.compatibility_flags??[]},handlers:[...s.handlers].sort(),
    named_handlers:s.named_handlers.map(x=>({name:x.name,handlers:[...x.handlers].sort()})).sort((a,b)=>a.name.localeCompare(b.name))};
}
const knownConfigErrors=new Map([
  ["Four Worker metadata read failed; no rollout authorized.","read_or_envelope"],
  ["Four Worker schedule differs from reviewed production.","schedule"],
  ["Four Worker custom domain differs from reviewed production.","domain"],
  ["Four Worker routes differ from reviewed production.","routes"],
  ["Four Worker Worker preview configuration differs.","preview"],
  ["Four Worker binding descriptors differ from reviewed production.","bindings"],
  ["Four Worker compatibility settings differ from reviewed production.","compatibility"],
  ["Four Worker observability differs from reviewed production.","observability"],
  ["Four Worker grouping tags differ from reviewed production.","grouping"]
]);
export async function reconcile({source,env,fetchImpl=fetch}){
  if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||hash(env.CLOUDFLARE_ACCOUNT_ID)!==ACCOUNT_HASH||!env.CLOUDFLARE_API_TOKEN)throw fail();
  const base="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers";
  let detailPath=null;
  const adapter=createFourStageAdapter(TARGET);
  adapter.strictConfig(source);
  const report={target:TARGET,operation:"get_only",activationAuthorized:false,originalFailureCauseEstablished:false,
    historicalFullPrePostConfigEqualityEstablished:false,requestReports:[]};
  async function read(path,label){
    if(!FIXED.includes(path)&&path!==detailPath)throw fail();
    const diag={label};report.requestReports.push(diag);
    try{
      const r=await fetchImpl(base+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      return await readEnvelope(r,diag);
    }catch{diag.transportUnverified=true;return null;}
  }
  const first=await read(LIST,"deployment_list_before"),latest=await read(LATEST,"latest_version_before");
  const items=first?.result?.deployments,d=Array.isArray(items)?items[0]:null;
  report.listCount=Array.isArray(items)?items.length:null;
  report.listFlags=deploymentFlags(d);
  report.priorVerifierSingleItemListMatches=report.listCount===1;
  report.latestExpected=Array.isArray(latest?.result?.items)&&latest.result.items.length===1&&latest.result.items[0]?.id===ACTIVE;
  if(!report.listFlags.idIsUuid||!report.listFlags.expectedVersionAt100||!report.listFlags.strategyMatches||!report.latestExpected){
    return {...report,status:"current_identity_unverified",metadataVerified:false};
  }
  // Only accept detail for the current exact active version; reject contradictory
  // receipt/source/time and report absent fields separately without guessing values.
  const lf=report.listFlags;
  report.listStrictEffect=strictEffect(lf);
  report.listConflicts=(lf.sourcePresent&&!lf.sourceMatchesApi)||(lf.createdOnPresent&&!lf.creationMatchesObservedSecond)||lf.receiptAnnotation==="different";
  if(report.listConflicts)return {...report,status:"deployment_receipt_conflict",metadataVerified:false};
  detailPath=SCRIPT+"/deployments/"+d.id;
  const detail=await read(detailPath,"exact_current_deployment_detail");
  const dd=detail?.result,df=deploymentFlags(dd);
  report.detailFlags=df;
  report.detailIdMatches=dd?.id===d.id;
  report.detailStrictEffect=report.detailIdMatches&&strictEffect(df);
  report.detailConflicts=record(dd)&&(!report.detailIdMatches||(df.sourcePresent&&!df.sourceMatchesApi)||(df.createdOnPresent&&!df.creationMatchesObservedSecond)||df.receiptAnnotation==="different"||!df.expectedVersionAt100);
  report.receiptLinkedActiveState=!report.detailConflicts&&(report.listStrictEffect||report.detailStrictEffect);
  const a=await read(SCRIPT+"/versions/"+ACTIVE,"active_version_metadata");
  const o=await read(SCRIPT+"/versions/"+OLD,"previous_version_metadata");
  const av=descriptors(a?.result,ACTIVE),ov=descriptors(o?.result,OLD);
  report.versionDescriptorsValid=Boolean(av&&ov);
  report.legacyActiveBindingsMatch=Boolean(av&&ov&&equal(av.bindings,ov.bindings));
  if(av&&ov){
    const {bindings:ab,...ad}=av,{bindings:ob,...od}=ov;
    try{report.descriptorComparison=exactReviewedDelta(od,ad);}catch{report.descriptorComparison="unverified";}
  }
  const configCheck=async(suffix)=>{
    let settings=null;
    const wrapped=async(url,init)=>{
      const path=url.startsWith(base)?url.slice(base.length):"";
      if(init?.method!=="GET"||init?.body!==undefined||init?.redirect!=="error"||!CONFIG_PATHS.includes(path))throw fail();
      const label=CONFIG_PATHS.indexOf(path);
      const p=await read(path,"config_"+suffix+"_"+label);
      if(!p)throw fail();
      if(path===SCRIPT+"/settings"){
        const r=p.result;
        if(!record(r))throw fail();
        const bindings=normalizeBindings(r.bindings);
        if(!bindings)throw fail();
        const annotation=r.annotations;
        if(annotation!==undefined&&(!record(annotation)||Object.keys(annotation).some(k=>!["workers/message","workers/tag","workers/triggered_by"].includes(k))||!Object.values(annotation).every(x=>typeof x==="string")))throw fail();
        settings={bindings,annotationHash:hash(stable(annotation??null)),annotationKind:annotation===undefined?"absent":
          annotation["workers/message"]===FRESH_MESSAGE?"activation_receipt":annotation["workers/message"]===UPLOAD_MESSAGE?"stage_receipt":
          annotation["workers/message"]==="Add secret: BASE_RPC_URL"?"previous_message":"other_or_unverified"};
        // Same annotation exclusion as the activation adapter; never output data.
        const {annotations:omitted,...rest}=r;
        return Response.json({...p,result:rest});
      }
      return Response.json(p);
    };
    try{
      const result=await adapter.verifyMetadata(source,wrapped,env);
      if(!settings||!/^[a-f0-9]{64}$/.test(result.fingerprint??"")||!/^[a-f0-9]{64}$/.test(result.secretHash??""))throw fail();
      return {result,settings};
    }catch(e){report["configurationFailure_"+suffix]=knownConfigErrors.get(e?.message)??"schema_or_read_unverified";return null;}
  };
  const c1=await configCheck("first"),c2=await configCheck("second");
  report.configurationMatchesReviewedExpected=Boolean(c1&&c2);
  report.configurationStableNow=Boolean(c1&&c2&&equal(c1.result,c2.result)&&equal(c1.settings,c2.settings));
  report.configurationBindingDescriptorsMatchVersion=Boolean(c1&&c2&&av&&equal(c1.settings.bindings,av.bindings)&&equal(c2.settings.bindings,av.bindings));
  report.settingsAnnotationKind=c2?.settings?.annotationKind??"unverified";
  const after=await read(LIST,"deployment_list_after"),last=await read(LATEST,"latest_version_after");
  report.identityStableNow=Array.isArray(after?.result?.deployments)&&after.result.deployments[0]?.id===d.id&&
    equal(deploymentFlags(after.result.deployments[0]),lf)&&Array.isArray(last?.result?.items)&&last.result.items.length===1&&last.result.items[0]?.id===ACTIVE;
  const verified=report.receiptLinkedActiveState&&report.configurationMatchesReviewedExpected&&report.configurationStableNow&&report.configurationBindingDescriptorsMatchVersion&&
    report.versionDescriptorsValid&&report.legacyActiveBindingsMatch&&report.descriptorComparison==="exact_reviewed_route_addition"&&report.identityStableNow;
  return {...report,status:verified?"current_activation_and_reviewed_configuration_verified":"current_reconciliation_incomplete",metadataVerified:verified};
}
export function assertDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/minerals-post-activation-diagnostics.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_READ_ONLY!=="true")throw fail();
}
async function main(){
  assertDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw fail();
  assertPinnedInputs(git);
  if(git(["rev-parse","--verify","HEAD:deploy/cloudflare-worker/scripts/remaining-stage-byte-proof.js"])!=="f060d565e26efc1c45ad7ba9f136926f95e841eb")throw fail();
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const r=await reconcile({source,env:process.env});
  console.log(JSON.stringify(r));
  return r.metadataVerified?0:1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Minerals read-only reconciliation stopped; no mutation performed.");process.exitCode=1;});

