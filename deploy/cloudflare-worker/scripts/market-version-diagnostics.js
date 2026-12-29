// One incident, read-only, no deploy authority. Never return remote descriptor
// names, values, identifiers other than the two already reviewed version labels,
// secret hashes, or error text. Internal equality checks retain descriptors only
// in memory; the resulting fixed-schema report is suitable for workflow logs.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const ACTIVE = "30f33994-11df-4e45-9e46-670c254d3fa0";
const STAGED = "cb623239-ff3a-47b0-a31d-a94edd50d661";
const SCRIPT = "/scripts/kazakhstan-market-entry-readiness-a2a";
const ACCOUNT_HASH = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const CONFIG_HASH = "ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87";
const DATE = "2026-05-22";
const RUNTIME_KEYS = ["compatibility_date","compatibility_flags","exports","limits","migration_tag","usage_model"];
const BINDING_CATEGORIES = ["d1","kv_namespace","version_metadata","service","plain_text","secret_text"];
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const sha = value => createHash("sha256").update(value).digest("hex");
const own = (object,key) => Object.hasOwn(object,key);
const stable = value => Array.isArray(value) ? "["+value.map(stable).join(",")+"]" :
  record(value) ? "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+stable(value[k])).join(",")+"}" : JSON.stringify(value);
const equal = (a,b) => stable(a)===stable(b);
const unknownCount = (object,allowed) => record(object) ? Object.keys(object).filter(k=>!allowed.includes(k)).length : 0;
const readFailure = () => Error("Market diagnostic stopped; metadata unavailable or unverified.");
function expectedBindings(source) {
  if (sha(source)!==CONFIG_HASH) throw readFailure();
  const match=/\[env\.kazakhstan-market-entry-readiness\.vars\]\n([\s\S]*?)(?=\n\[)/.exec(source);
  if(!match) throw readFailure();
  const expected = new Map([
    ["PAYMENT_LEDGER",{name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"}],
    ["AGENDA_USAGE",{name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"}],
    ["CF_VERSION_METADATA",{name:"CF_VERSION_METADATA",type:"version_metadata"}],
    ["VIZIER",{name:"VIZIER",type:"service",service:"vizier",environment:"production"}]
  ]);
  for(const line of match[1].split("\n").map(s=>s.trim())){
    if(!line||line.startsWith("#"))continue;
    const row=/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/.exec(line);
    if(!row||expected.has(row[1]))throw readFailure();
    expected.set(row[1],{name:row[1],type:"plain_text",text:JSON.parse(row[2])});
  }
  if(expected.get("AGENT_PROFILE")?.text!=="market_entry_readiness")throw readFailure();
  return expected;
}
function analyzeBindings(bindings,expected){
  const counts=Object.fromEntries(BINDING_CATEGORIES.map(k=>[k,0]));
  const categories=BINDING_CATEGORIES.filter(k=>k!=="secret_text");
  const mismatches=Object.fromEntries(categories.map(k=>[k,0]));
  const shapeMismatches=Object.fromEntries(categories.map(k=>[k,0]));
  const valueMismatches=Object.fromEntries(categories.map(k=>[k,0]));
  let malformed=0,otherType=0,unexpected=0,duplicates=0,invalidSecret=0;
  const names=new Set(),found=new Set(),secrets=new Set();
  for(let item of Array.isArray(bindings)?bindings:[]){
    if(!record(item)||typeof item.name!=="string"){malformed++;continue;}
    if(names.has(item.name))duplicates++;
    names.add(item.name);
    if(BINDING_CATEGORIES.includes(item.type))counts[item.type]++;else otherType++;
    if(item.type==="secret_text"){
      if(Object.keys(item).length!==2||!own(item,"name")||!own(item,"type")||
        !/^[A-Z][A-Z0-9_]{0,127}$/.test(item.name)||expected.has(item.name))invalidSecret++;
      secrets.add(item.name); continue;
    }
    const target=expected.get(item.name);
    if(!target){unexpected++;continue;}
    found.add(item.name);
    if(item.type==="service"&&!own(item,"environment"))item={...item,environment:"production"};
    if(item.type==="d1"&&own(item,"id")){
      if(own(item,"database_id")&&item.id!==item.database_id){mismatches[target.type]++;valueMismatches[target.type]++;continue;}
      const {id,...rest}=item;item={...rest,database_id:id};
    }
    const shapeOk=Object.keys(item).length===Object.keys(target).length&&Object.keys(target).every(k=>own(item,k));
    const valuesOk=Object.entries(target).every(([k,v])=>item[k]===v);
    if(!shapeOk)shapeMismatches[target.type]++;
    if(!valuesOk)valueMismatches[target.type]++;
    if(!shapeOk||!valuesOk)mismatches[target.type]++;
  }
  const missing=expected.size-found.size;
  return {secrets, report:{array:Array.isArray(bindings),counts,malformed,otherType,unexpected,duplicates,invalidSecret,
    secretDescriptorSetValid:counts.secret_text>0&&counts.secret_text<=64&&invalidSecret===0&&secrets.size===counts.secret_text,
    missing,mismatches,shapeMismatches,valueMismatches}};
}
// Named JS exports from the previously verified pinned Wrangler 4.176.0
// local dry-run package (ed112c9, multipart SHA256
// c286f19a915d1234f5a0fecf4fd8bed7de46f60f7a39a4f0c5623e68cc53b3f4).
// Source/config and package lock are unchanged through the reviewed base
// f73ad36. This is a diagnostic reference, NOT an assertion that Cloudflare
// reports every exported JS symbol as a named handler or that remote names
// are expected to match this set exactly.
const LOCAL_BUNDLE_REFERENCE = new Set([
  "AGENSTRY_VERIFICATION_PATHS","CAPABILITY_REQUEST_PATH","CIS_BATCH_GUIDE",
  "DECISION_POLICIES_LIST_GUIDE","DECISION_VERIFY_GUIDE","DIRECT_V1_ROUTES",
  "GATE_REQUEST_GUIDES","PRE_ACTION_CHECK_GUIDE","a2aResultForCorridorSanctionsAssistant",
  "a2aResultForScreenDualUseHsCode","agentCard","agentsRegistryDocument","aiCatalog","aiPluginDocument",
  "apiCatalog","brickBlueDocument","buildRepairPromptJs","buildUsageEvent","callOutcome",
  "canonicalDecisionInput","capabilityRequestContract","capabilityRequestsForDate","checkRateLimit",
  "criticalMineralsResult","dealRiskContractResponseForRequest","decisionRuns","didDocument",
  "directRouteHtml","directRouteJson","dualUseTechnologyExportResult","entityMap",
  "extractCisSecondarySanctionsParameters","extractCriticalMineralsParameters","extractDualUseParameters",
  "extractGulfMaritimeParameters","funnelStepForPath","handleCapabilityRequest","handleCisReviewIntake",
  "handleCisReviewIntakeList","handleDirectV1","handleDossierExportRequest","handleEvidencePacketCheck",
  "handleEvidencePacketRepairPrompt","handleJsonRpc","handleMcpJsonRpc","handleMcpPost","handleRequest",
  "handleSampleDossierRequest","healthInfo","isAssistantVizierEnabled","isCriticalMineralsVizierEnabled",
  "isDualUseVizierEnabled","isGatewayVizierEnabled","isMiddleCorridorVizierEnabled","isProductionAuthorized",
  "isStatsAuthorized","landingHtml","logFunnelEvent","mcpServerCard","messageSendGuideJson","okfMarkdown","openApiDocument",
  "productionAuthKey","profileContent","rateLimitPerHour","recordDecision","recordUsageStats","robotsTxt",
  "routeModules","sendCisReviewEmailNotification","signalScreenForText","statusInfo","toSpecWireCard",
  "triageForText","usageStats","verificationStatus","verifyAssistantWithVizier","verifyCriticalMineralsWithVizier",
  "verifyDualUseWithVizier","verifyGatewayWithVizier","verifyMiddleCorridorWithVizier"
]);
// Fixed public labels, not an attempt to interpret arbitrary remote strings.
// Cloudflare documents these event/entrypoint names in:
// https://developers.cloudflare.com/workers/runtime-apis/handlers/
// https://developers.cloudflare.com/durable-objects/api/base/
// https://developers.cloudflare.com/cf/projects/cloudflare-config/
// https://developers.cloudflare.com/workflows/get-started/guide/
// Standard JS property labels and own property keys reviewed in the public
// local export source are kept separate: seeing one in named_handlers is
// metadata evidence, not proof of an externally callable event.
const DOCUMENTED_EVENT_LABELS = [
  "alarm","connect","email","fetch","queue","run","scheduled","tail","tailStream",
  "webSocketMessage","webSocketClose","webSocketError"
];
const STANDARD_JS_PROPERTY_LABELS = [
  "length","name","prototype","arguments","caller","constructor","apply","bind","call",
  "toString","valueOf","toLocaleString","hasOwnProperty","isPrototypeOf","propertyIsEnumerable",
  "__proto__","__defineGetter__","__defineSetter__","__lookupGetter__","__lookupSetter__"
];
const PUBLIC_SOURCE_PROPERTY_LABELS = new Map([
  ["PRE_ACTION_CHECK_GUIDE",["title","schema","required","example"]],
  ["DECISION_POLICIES_LIST_GUIDE",["title","schema","required","exampleNote","example"]],
  ["DECISION_VERIFY_GUIDE",["title","schema","required","exampleNote","example"]],
  ["CIS_BATCH_GUIDE",["title","schema","required","example"]],
  ["GATE_REQUEST_GUIDES",[
    "corridor_bankability","cis_secondary_sanctions","agentic_interaction_trust","agent_output_verification",
    "gulf_maritime_exposure","kazakhstan_market_entry_readiness","kazakhstan","critical_minerals_due_diligence",
    "dual_use_technology_export","agent_financial_guard","m2m_escrow_arbiter"
  ]],
  ["DIRECT_V1_ROUTES",[
    "/v1/middle-corridor/deal-risk","/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
    "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness",
    "/v1/agent-output/verification","/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence",
    "/v1/agent-financial/pre-sign-check","/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"
  ]]
]);
function labelEvents(events,exportLabel){
  const counts=new Map();
  for(const event of events)counts.set(event,(counts.get(event)??0)+1);
  // Iterate static labels, never remote values. Emit only those literals from
  // the allowlist, plus counts. Any unrecognized value (including a canary
  // crafted to resemble a property or event) remains a count, not a hash.
  const used=new Set();
  function bucket(labels){
    const out=[];
    for(const label of labels){
      if(!used.has(label)&&counts.has(label)){
        out.push({label,count:counts.get(label)});used.add(label);
      }
    }
    return out;
  }
  const documentedEvents=bucket(DOCUMENTED_EVENT_LABELS);
  const sourcePropertyLabels=bucket(PUBLIC_SOURCE_PROPERTY_LABELS.get(exportLabel)??[]);
  const standardJsPropertyLabels=bucket(STANDARD_JS_PROPERTY_LABELS);
  const unknown=[...counts].filter(([key])=>!used.has(key));
  return {eventCount:events.length,documentedEvents,sourcePropertyLabels,standardJsPropertyLabels,
    unknownUniqueCount:unknown.length,unknownEventCount:unknown.reduce((sum,[,count])=>sum+count,0)};
}
function singleReviewedNamedChange(a,b,delta,changedNames,otherReviewedContractMatches){
  if(!otherReviewedContractMatches)return {reported:false,reason:"other_reviewed_metadata_differs"};
  // Only the already reviewed incident shape (80 names all from our 81 local
  // public exports, no duplicates, no name changes, exactly one changed event
  // set/entry) permits a literal public label to be selected. Any other
  // shape is still represented by the previous aggregate diagnostics.
  const eligible=delta.comparable&&a.report.present&&b.report.present&&
    a.report.entryCount===80&&b.report.entryCount===80&&delta.sharedUniqueNames===80&&
    delta.addedUniqueNames===0&&delta.removedUniqueNames===0&&
    a.report.uniqueValidNamesOutsideLocalBundleReference===0&&b.report.uniqueValidNamesOutsideLocalBundleReference===0&&
    a.report.duplicateNameEntries===0&&b.report.duplicateNameEntries===0&&
    a.report.duplicateEventEntries===0&&b.report.duplicateEventEntries===0&&
    delta.sharedNamesWithChangedEventSets===1&&delta.sharedNamesWithChangedEventMultiplicity===1&&
    delta.sharedNamesWithChangedEntryMultisets===1&&changedNames.length===1;
  if(!eligible)return {reported:false,reason:"not_reviewed_single_change_shape"};
  // Explicitly select the literal from the checked-in local list. The raw
  // remote string itself is not returned even when it equals this label.
  const exportLabel=[...LOCAL_BUNDLE_REFERENCE].find(label=>label===changedNames[0]);
  if(exportLabel===undefined)return {reported:false,reason:"not_reviewed_public_export"};
  const active=a.byName.get(exportLabel)[0],staged=b.byName.get(exportLabel)[0];
  const activeSet=new Set(active),stagedSet=new Set(staged);
  const before=labelEvents(active,exportLabel),after=labelEvents(staged,exportLabel);
  const removed=labelEvents(active.filter(event=>!stagedSet.has(event)),exportLabel);
  const added=labelEvents(staged.filter(event=>!activeSet.has(event)),exportLabel);
  return {reported:true,exportLabel,before,after,added,removed,
    allChangedLabelsRecognized:added.unknownEventCount===0&&removed.unknownEventCount===0,
    allBeforeAfterLabelsRecognized:before.unknownEventCount===0&&after.unknownEventCount===0};
}
function namedSummary(script){
  const present=record(script)&&own(script,"named_handlers"), value=script?.named_handlers;
  const array=Array.isArray(value), rows=array?value:[];
  let invalidEntries=0,invalidNames=0,invalidEventLists=0,invalidEventEntries=0;
  let validEntries=0,duplicateEventEntries=0;
  const byName=new Map(),projection=[];
  for(const row of rows){
    if(!record(row)){invalidEntries++;continue;}
    const nameOk=typeof row.name==="string", eventsOk=Array.isArray(row.handlers);
    if(!nameOk)invalidNames++;
    if(!eventsOk)invalidEventLists++;
    const badEvents=eventsOk?row.handlers.filter(x=>typeof x!=="string").length:0;
    invalidEventEntries+=badEvents;
    if(!nameOk||!eventsOk||badEvents){invalidEntries++;continue;}
    validEntries++;
    duplicateEventEntries+=row.handlers.length-new Set(row.handlers).size;
    const events=[...row.handlers];
    projection.push({name:row.name,handlers:events});
    if(!byName.has(row.name))byName.set(row.name,[]);
    byName.get(row.name).push([...events].sort());
  }
  // Absent was normalized to [] in the existing rollout predicate. Do not
  // classify malformed shapes as an empty valid comparison.
  const shapeValid=!present||(array&&invalidEntries===0);
  const names=[...byName.keys()];
  const report={present,array,shapeValid,entryCount:array?rows.length:null,invalidEntries,invalidNames,
    invalidEventLists,invalidEventEntries,validEntries,uniqueValidNames:names.length,
    duplicateNameEntries:validEntries-names.length,duplicateEventEntries,
    localBundleReferenceCount:LOCAL_BUNDLE_REFERENCE.size,
    uniqueValidNamesOutsideLocalBundleReference:names.filter(n=>!LOCAL_BUNDLE_REFERENCE.has(n)).length,
    localBundleReferenceNamesNotReported:[...LOCAL_BUNDLE_REFERENCE].filter(n=>!byName.has(n)).length};
  return {report,shapeValid,byName,projection};
}
function namedDelta(active,staged,otherReviewedContractMatches){
  const a=namedSummary(active),b=namedSummary(staged);
  const comparable=a.shapeValid&&b.shapeValid;
  const delta={comparable,presenceEqual:a.report.present===b.report.present,
    shapeValidityEqual:a.shapeValid===b.shapeValid,
    sharedUniqueNames:null,addedUniqueNames:null,removedUniqueNames:null,
    sharedNamesWithChangedEventSets:null,sharedNamesWithChangedEventMultiplicity:null,
    sharedNamesWithChangedEntryMultisets:null,
    rawProjectedOrderEqual:null,canonicalEntryMultisetsEqual:null,orderOnlyDifference:null};
  const changedNames=[];
  if(comparable){
    const an=[...a.byName.keys()],bn=[...b.byName.keys()],shared=an.filter(n=>b.byName.has(n));
    delta.sharedUniqueNames=shared.length;
    delta.addedUniqueNames=bn.filter(n=>!a.byName.has(n)).length;
    delta.removedUniqueNames=an.filter(n=>!b.byName.has(n)).length;
    let changedSets=0,changedMultiplicity=0,changedEntries=0;
    for(const n of shared){
      const x=a.byName.get(n),y=b.byName.get(n);
      const xm=x.flat().sort(),ym=y.flat().sort();
      if(!equal([...new Set(xm)],[...new Set(ym)])){changedSets++;changedNames.push(n);}
      if(!equal(xm,ym))changedMultiplicity++;
      if(!equal(x.map(stable).sort(),y.map(stable).sort()))changedEntries++;
    }
    delta.sharedNamesWithChangedEventSets=changedSets;
    delta.sharedNamesWithChangedEventMultiplicity=changedMultiplicity;
    delta.sharedNamesWithChangedEntryMultisets=changedEntries;
    delta.rawProjectedOrderEqual=equal(a.projection,b.projection);
    delta.canonicalEntryMultisetsEqual=delta.addedUniqueNames===0&&delta.removedUniqueNames===0&&changedEntries===0;
    delta.orderOnlyDifference=delta.presenceEqual&&delta.canonicalEntryMultisetsEqual&&!delta.rawProjectedOrderEqual;
  }
  return {active:a.report,staged:b.report,delta,singleReviewedChange:singleReviewedNamedChange(a,b,delta,changedNames,otherReviewedContractMatches)};
}
function analyzeVersion(v,version,expected){
  const resources=v?.resources,runtime=resources?.script_runtime,script=resources?.script;
  const b=analyzeBindings(resources?.bindings,expected);
  const handlers=script?.handlers, named=script?.named_handlers;
  const handlerShape=Array.isArray(handlers)&&handlers.length>0&&handlers.every(x=>typeof x==="string");
  const namedShape=named===undefined||(Array.isArray(named)&&named.every(item=>record(item)&&typeof item.name==="string"&&Array.isArray(item.handlers)&&item.handlers.every(x=>typeof x==="string")));
  const normalizedRuntime=record(runtime)?{...runtime,compatibility_flags:runtime.compatibility_flags??[]}:null;
  const normalizedHandlers=handlerShape?[...handlers].sort():null;
  const normalizedNamed=namedShape?(named??[]).map(x=>({name:x.name,handlers:[...x.handlers].sort()})).sort((a,b)=>a.name.localeCompare(b.name)):null;
  const runtimeUnknown=unknownCount(runtime,RUNTIME_KEYS);
  const resourceUnknown=unknownCount(resources,["bindings","script","script_runtime"]);
  const report={versionIdMatches:v?.id===version,resourcesObject:record(resources),unknownResourceFields:resourceUnknown,
    bindings:b.report,runtimeObject:record(runtime),unknownRuntimeFields:runtimeUnknown,
    runtimeFieldsPresent:Object.fromEntries(RUNTIME_KEYS.map(k=>[k,record(runtime)&&own(runtime,k)])),
    compatibilityDateMatches:runtime?.compatibility_date===DATE,
    compatibilityFlagsEmptyOrOmitted:runtime?.compatibility_flags===undefined||(Array.isArray(runtime.compatibility_flags)&&runtime.compatibility_flags.length===0),
    handlerShape,fetchHandler:handlerShape&&handlers.includes("fetch"),scheduledHandler:handlerShape&&handlers.includes("scheduled"),namedShape,
    handlerCount:handlerShape?handlers.length:0,namedHandlerCount:namedShape?(named??[]).length:0};
  // Match the rollout's actual version checks. An active descriptor baseline
  // passed before the historical upload; compare it directly, no secret hash.
  const bindingOk=b.report.array&&b.report.secretDescriptorSetValid&&[b.report.malformed,b.report.otherType,b.report.unexpected,b.report.duplicates,b.report.missing,...Object.values(b.report.mismatches)].every(n=>n===0);
  const shapeOk=report.versionIdMatches&&report.resourcesObject&&resourceUnknown===0&&bindingOk&&report.runtimeObject&&runtimeUnknown===0&&report.compatibilityDateMatches&&report.compatibilityFlagsEmptyOrOmitted&&report.fetchHandler&&report.scheduledHandler&&namedShape;
  return {report,shapeOk,secrets:b.secrets,normalizedRuntime,normalizedHandlers,normalizedNamed};
}
function compareVersions(active,staged,source){
  const expected=expectedBindings(source), a=analyzeVersion(active,ACTIVE,expected), b=analyzeVersion(staged,STAGED,expected);
  const secretDescriptorSetsEqual=a.secrets.size===b.secrets.size&&[...a.secrets].every(n=>b.secrets.has(n));
  const runtimeFieldEqual=Object.fromEntries(RUNTIME_KEYS.map(k=>[k,a.normalizedRuntime!==null&&b.normalizedRuntime!==null&&equal(a.normalizedRuntime[k],b.normalizedRuntime[k])]));
  const runtimeEqual=equal(a.normalizedRuntime,b.normalizedRuntime);
  const handlersEqual=equal(a.normalizedHandlers,b.normalizedHandlers),namedHandlersEqual=equal(a.normalizedNamed,b.normalizedNamed);
  return {active:a.report,staged:b.report,namedHandlerDetails:namedDelta(active?.resources?.script,staged?.resources?.script,
    a.shapeOk&&b.shapeOk&&secretDescriptorSetsEqual&&runtimeEqual&&handlersEqual),comparison:{activeShapeMatches:a.shapeOk,stagedShapeMatches:b.shapeOk,secretDescriptorSetsEqual,
    runtimeFieldEqual,runtimeEqual,handlersEqual,namedHandlersEqual,
    stagedMatchesActiveReviewedContract:a.shapeOk&&b.shapeOk&&secretDescriptorSetsEqual&&runtimeEqual&&handlersEqual&&namedHandlersEqual}};
}
function checkCredentials(env){
  if(!/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID??"")||sha(env.CLOUDFLARE_ACCOUNT_ID)!==ACCOUNT_HASH||!env.CLOUDFLARE_API_TOKEN)throw readFailure();
}
function getClient(env, fetchImpl){
  checkCredentials(env);
  const base="https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers"+SCRIPT;
  const allowed=["/versions/"+ACTIVE,"/versions/"+STAGED,"/deployments?per_page=1&page=1","/versions?per_page=1&page=1"];
  return async path=>{
    try{
      if(!allowed.includes(path))throw readFailure();
      const r=await fetchImpl(base+path,{method:"GET",headers:{Authorization:"Bearer "+env.CLOUDFLARE_API_TOKEN,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
      if(r.status!==200||r.headers.get("location")!==null||!/^application\/json(?:\s*;|$)/i.test(r.headers.get("content-type")??""))throw readFailure();
      const reader=r.body?.getReader();if(!reader)throw readFailure();
      let length=0;const chunks=[];
      for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1048576){await reader.cancel();throw readFailure();}chunks.push(Buffer.from(value));}
      const p=JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const empty=Array.isArray(p.errors)&&p.errors.length===0&&Array.isArray(p.messages)&&p.messages.length===0;
      const nil=own(p,"errors")&&p.errors===null&&own(p,"messages")&&p.messages===null;
      if(p.success!==true||!own(p,"result")||!(empty||nil)||!record(p.result))throw readFailure();
      return p.result;
    }catch{throw readFailure();}
  };
}
function statusFrom(deployments,versions){
  const d=deployments.deployments,v=versions.items;
  const valid=Array.isArray(d)&&d.length===1&&d[0]?.strategy==="percentage"&&Array.isArray(d[0].versions)&&d[0].versions.length===1&&d[0].versions[0]?.percentage===100;
  const label=id=>id===ACTIVE?"reviewed_active":id===STAGED?"reviewed_staged":"other_or_unverified";
  return {active:valid?label(d[0].versions[0].version_id):"other_or_unverified",latest:Array.isArray(v)&&v.length===1?label(v[0]?.id):"other_or_unverified"};
}
export async function runDiagnostic({source,env,fetchImpl=fetch}){
  expectedBindings(source); // fail before credentials/network if source drifted
  const get=getClient(env,fetchImpl);
  const d=await get("/deployments?per_page=1&page=1"), v=await get("/versions?per_page=1&page=1");
  const status=statusFrom(d,v);
  if(status.active!=="reviewed_active"||status.latest!=="reviewed_staged")return {status,comparisonPerformed:false};
  const active=await get("/versions/"+ACTIVE),staged=await get("/versions/"+STAGED);
  const after=statusFrom(await get("/deployments?per_page=1&page=1"),await get("/versions?per_page=1&page=1"));
  if(!equal(status,after))return {status:after,comparisonPerformed:false};
  return {status,comparisonPerformed:true,...compareVersions(active,staged,source)};
}
export function assertDiagnosticDispatch(env){
  if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_EVENT_NAME!=="workflow_dispatch"||env.GITHUB_RUN_ATTEMPT!=="1"||
    env.GITHUB_WORKFLOW_REF!=="vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-entry-version-diagnostics.yml@refs/heads/main"||
    env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="vassiliylakhonin/agenda-intelligence-md"||
    !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??"")||env.REVIEWED_SHA!==env.GITHUB_SHA||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.CONFIRM_READ_ONLY!=="true")throw readFailure();
}
async function main(){
  assertDiagnosticDispatch(process.env);
  const git=args=>execFileSync("/usr/bin/git",args,{encoding:"utf8",maxBuffer:65536,stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","--verify","HEAD"])!==process.env.GITHUB_SHA||git(["status","--porcelain"])!=="")throw readFailure();
  const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
  const report=await runDiagnostic({source,env:process.env});
  console.log(JSON.stringify(report));
  return report.comparisonPerformed?0:1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main().then(code=>{process.exitCode=code;}).catch(()=>{console.error("Market diagnostic stopped; no verified redacted report.");process.exitCode=1;});
