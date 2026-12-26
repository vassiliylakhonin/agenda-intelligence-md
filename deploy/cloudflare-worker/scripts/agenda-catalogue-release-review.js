// Review-only protocol model. No live transport, credential reader, production
// CLI, or deployment workflow. Activation requires a separate reviewed change.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { canonicalize, createDeployRequest, validateVizierResponse, runGatedDeploy, workerTargetFor } from "./vizier-gated-deploy.js";

export const CATALOGUE_BASE = "8c5f46d1561304642e8c1f84759c0c79eec36c5f";
export const CATALOGUE_HEAD = "d14f4c40e59d6ea274330b3c6c16b86071b23516";
export const AGENDA_WORKER = "agenda-intelligence-a2a";
export const CURRENT_REVIEWED_VERSION = "9a686f47-8e08-479a-9c6f-31cf409f4e43";
const reviewedChanges = {
  "deploy/cloudflare-worker/src/index.js": ["M", "282412ecd903dd83f332ee4e793f8285b255ae73"],
  "deploy/cloudflare-worker/src/landing-ui.js": ["M", "3611786c639a775ce32f82661942b4f34935c7e4"],
  "deploy/cloudflare-worker/src/web-discovery.js": ["M", "1352ffa48518b68d4c6903da6053fbb51cc0b206"],
  "deploy/cloudflare-worker/src/workflow-catalogue.js": ["A", "f76be73baaee7ce8adc5f89c54aa099f76fdc3c3"],
  "deploy/cloudflare-worker/test/agent-onboarding.test.js": ["M", "dda9840e925c0b7a906ea4e37e1fb4a0151a298f"],
  "deploy/cloudflare-worker/test/main-site-seo.test.js": ["M", "9c1ba984bbd6e8da6b252f67eee78eb06d17af94"],
  "deploy/cloudflare-worker/test/workflow-catalogue.test.js": ["A", "95941cf432d5937332d5b53ac621e5d0ffaf9e27"]
};
export const REVIEWED_CHANGES = Object.freeze(Object.fromEntries(Object.entries(reviewedChanges)
  .map(([path,entry])=>[path,Object.freeze(entry)])));
const BINDING_TYPES = Object.freeze({
  AGENDA_USAGE: "kv_namespace", AGENSTRY_VERIFY_TOKEN: "plain_text",
  AGENT_CARD_SIGNING_KEY: "secret_text", AGENT_PROFILE: "plain_text",
  BILLING_MODE: "plain_text", CF_VERSION_METADATA: "version_metadata",
  PAYMENT_LEDGER: "d1", RATE_LIMIT_PER_HOUR: "plain_text", RESEARCH_AI: "ai",
  RESEARCH_DAILY_JOB_LIMIT: "plain_text", RESEARCH_DB: "d1",
  RESEARCH_ENABLED: "plain_text", RESEARCH_WORKFLOW: "workflow", STATS_TOKEN: "secret_text",
  TASK_SCOPE_AUTH_REQUIRED: "plain_text", VIZIER: "service", VIZIER_BASE_URL: "plain_text",
  WORKER_FREE_TRIAL: "plain_text", X402_STANDARD: "plain_text"
});
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const SHA = /^[a-f0-9]{64}$/;
const record = x => x !== null && typeof x === "object" && !Array.isArray(x);
const equal = (a,b) => canonicalize(a) === canonicalize(b);
const fail = () => { throw new Error("Agenda release review refused: incomplete, changed or unverified evidence."); };
const hash = value => createHash("sha256").update(canonicalize(value)).digest("hex");
const empty = x => x == null || (Array.isArray(x) ? x.length === 0 : record(x) && Object.keys(x).length === 0);

// Classifier is not wired to Output. A future separately reviewed integration
// must verify the actual immutable main parent and additional control-file diff.
export function classifyCatalogueSource({event, intent, base, changes}) {
  if (event === "workflow_dispatch" || !intent) return "normal_output";
  if (event !== "push" || base !== CATALOGUE_BASE || !record(changes)) return "halt";
  return equal(changes, REVIEWED_CHANGES) ? "exact_catalogue_candidate" : "halt";
}
function verifyBindingSet(bindings) {
  if (!Array.isArray(bindings) || bindings.length !== Object.keys(BINDING_TYPES).length) fail();
  const names = new Set();
  for (const b of bindings) {
    if (!record(b) || !Object.hasOwn(BINDING_TYPES,b.name) ||
        names.has(b.name) || b.type !== BINDING_TYPES[b.name]) fail();
    names.add(b.name);
    if (b.type === "secret_text" && Object.keys(b).some(k=>!["name","type"].includes(k))) fail();
  }
  return [...bindings].sort((a,b)=>a.name.localeCompare(b.name));
}
function reviewedVersion(version) {
  if (!record(version) || !UUID.test(version.id) ||
      version.compatibility_date !== "2026-05-22" ||
      !Array.isArray(version.compatibility_flags ?? []) || (version.compatibility_flags ?? []).length ||
      !record(version.env ?? {}) || typeof version.main_module !== "string") fail();
  const allowed = new Set([
    "id","number","source","created_on","author_id","author_email","annotations","urls","startup_time_ms",
    "bindings","env","main_module","compatibility_date","compatibility_flags","limits","cache_options","placement",
    "exports","exports_reconciliation","containers","assets","migrations","migration_tag","modules","package_dependencies"
  ]);
  if (Object.keys(version).some(k=>!allowed.has(k))) fail();
  // Unknown or nonempty configuration is deliberately refused. Real API
  // support for the existing Workflow entrypoint still needs verification.
  for (const k of ["exports","exports_reconciliation","containers","assets","migrations","migration_tag","limits","cache_options","placement","package_dependencies"]) {
    if (!empty(version[k])) fail();
  }
  const bindings = verifyBindingSet(version.bindings);
  if (Object.keys(version.env ?? {}).length) {
    const projection = Object.fromEntries(bindings.map(({name,...rest})=>[name,rest]));
    if (!equal(projection,version.env)) fail();
  }
  return {id:version.id,bindings,compatibility_date:version.compatibility_date,
    compatibility_flags:version.compatibility_flags ?? [],main_module:version.main_module};
}
function verifyModules(moduleSet) {
  if (!record(moduleSet) || !Array.isArray(moduleSet.modules) || moduleSet.modules.length !== 1 ||
      !record(moduleSet.modules[0]) || moduleSet.modules[0].name !== moduleSet.main_module ||
      moduleSet.modules[0].content_type !== "application/javascript+module" ||
      typeof moduleSet.modules[0].content_base64 !== "string") fail();
  const module = moduleSet.modules[0];
  if (!/^[a-zA-Z0-9_-]+\.js$/.test(module.name) ||
      Object.keys(module).sort().join(",") !== "content_base64,content_type,name") fail();
  const code = Buffer.from(module.content_base64,"base64");
  if (!code.length || code.length > 16*1024*1024 || code.toString("base64") !== module.content_base64 ||
      !SHA.test(moduleSet.sha256) || createHash("sha256").update(code).digest("hex") !== moduleSet.sha256) fail();
  return structuredClone(moduleSet.modules);
}
function checkDeployment(deployment, expectedVersion) {
  if (!record(deployment) || !UUID.test(deployment.id) ||
      deployment.strategy !== "percentage" || !Array.isArray(deployment.versions) ||
      deployment.versions.length !== 1 ||
      !equal(deployment.versions[0], {version_id:expectedVersion,percentage:100})) fail();
}
function verifySnapshot(snapshot, expectedVersion, approvedDigest) {
  if (!record(snapshot) || !record(snapshot.nonversioned) || !SHA.test(approvedDigest) ||
      hash(snapshot.nonversioned) !== approvedDigest) fail();
  if (Object.keys(snapshot.nonversioned).sort().join(",") !== "domains,schedules,script_settings,subdomain" ||
      Object.values(snapshot.nonversioned).some(empty)) fail();
  checkDeployment(snapshot.deployment,expectedVersion);
  const version = reviewedVersion(snapshot.version);
  if (version.id !== expectedVersion) fail();
  return version;
}
function makeVersionBody(active,moduleSet,message) {
  return {
    deploy:false, annotations:{"workers/message":message},
    main_module:moduleSet.main_module, modules:verifyModules(moduleSet),
    compatibility_date:active.compatibility_date, compatibility_flags:active.compatibility_flags,
    bindings:active.bindings.map(({name})=>({name,type:"inherit",version_id:active.id}))
  };
}

// Strictly offline test adapter. No actual network implementation is included.
// The caller-supplied simulator must model the GA version API AND independent
// read-only snapshots. This cannot be used as the live release entry point.
export async function runOfflineCatalogueReview({
  transport,vizierFetch,metadata,grant,apiKey,accountId,moduleSet,
  before,sourceChanges,approvedSnapshotDigest,approvedVersionDigest,approvedBundleDigest
}) {
  if (typeof transport !== "function" || typeof vizierFetch !== "function" ||
      !/^[a-f0-9]{32}$/.test(accountId ?? "") || metadata?.commit !== CATALOGUE_HEAD ||
      classifyCatalogueSource({event:"push",intent:true,base:CATALOGUE_BASE,changes:sourceChanges}) !== "exact_catalogue_candidate" ||
      !/^[a-f0-9]{12}$/.test(approvedBundleDigest ?? "") ||
      workerTargetFor("") !== "worker:" + AGENDA_WORKER) fail();
  const immutableBefore = structuredClone(before);
  const original = verifySnapshot(immutableBefore,CURRENT_REVIEWED_VERSION,approvedSnapshotDigest);
  if (!SHA.test(approvedVersionDigest ?? "") || hash(original)!==approvedVersionDigest) fail();
  const immutableModule = structuredClone({...moduleSet,modules:verifyModules(moduleSet)});
  const oldBindingHash = hash(original.bindings);
  const cfBase = "/accounts/" + accountId + "/workers";
  const versionPath = cfBase + "/workers/" + AGENDA_WORKER + "/versions";
  const deployPath = cfBase + "/scripts/" + AGENDA_WORKER + "/deployments";
  const result = await runGatedDeploy({
    metadata,grant,apiKey,fetchImpl:vizierFetch,env:"",
    execute:async receipt=>{
      const message = "Vizier ALLOW receipt " + receipt + " src " + approvedBundleDigest;
      const justBefore = await transport({kind:"read_snapshot",worker:AGENDA_WORKER});
      const active = verifySnapshot(justBefore,CURRENT_REVIEWED_VERSION,approvedSnapshotDigest);
      if (hash(active.bindings)!==oldBindingHash || !equal(justBefore.deployment,immutableBefore.deployment)) fail();
      const uploaded = await transport({kind:"create_version",method:"POST",path:versionPath+"?deploy=false",
        body:makeVersionBody(active,immutableModule,message)});
      if (!record(uploaded) || !UUID.test(uploaded.id) || uploaded.id===active.id) fail();
      const candidate = reviewedVersion(await transport({
        kind:"read_version",method:"GET",path:versionPath+"/"+uploaded.id
      }));
      if (candidate.id!==uploaded.id || hash(candidate.bindings)!==oldBindingHash ||
          candidate.main_module!==immutableModule.main_module) fail();
      if (await transport({kind:"read_module_hash",version:uploaded.id,worker:AGENDA_WORKER})!==immutableModule.sha256) fail();
      const immediate = await transport({kind:"read_snapshot",worker:AGENDA_WORKER});
      const stillActive = verifySnapshot(immediate,active.id,approvedSnapshotDigest);
      if (hash(stillActive.bindings)!==oldBindingHash || !equal(immediate.deployment,immutableBefore.deployment)) fail();
      const promoted = await transport({kind:"promote_version",method:"POST",path:deployPath,
        body:{strategy:"percentage",versions:[{version_id:uploaded.id,percentage:100}],annotations:{"workers/message":message}}});
      checkDeployment(promoted,uploaded.id);
      const after = await transport({kind:"read_snapshot",worker:AGENDA_WORKER});
      const afterVersion = verifySnapshot(after,uploaded.id,approvedSnapshotDigest);
      if (hash(afterVersion.bindings)!==oldBindingHash || !equal(after.deployment,promoted)) fail();
      return 0;
    }
  });
  return {...result,status:result.status==="deployed"?"simulated_deployed":result.status,production_enabled:false};
}
export function reviewVersionDigest(version) { return hash(reviewedVersion(version)); }
export function reviewSnapshotDigest(nonversioned) { return hash(nonversioned); }

// Non-negotiable CLI stop. No flag, token or environment variable enables a
// production write. Activation requires a new independently reviewed change.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.error("Agenda catalogue release is REVIEW_ONLY: no live transport or deployment is enabled.");
  process.exitCode=2;
}

/**
 * GA capability diagnostic: fixture transport only. No HTTP implementation,
 * credential access, stdout or workflow dispatch; deliberately cannot run live.
 * Return only bounded assertions, never API strings, module bytes, names,
 * account identifiers, binding values, response bodies or caught exceptions.
 */
export async function reviewGaReadCapability({accountId, fixtureTransport} = {}) {
  const refused = () => ({mode:"offline_fixture",status:"blocked",liveCapabilityVerified:false});
  try {
    if (!/^[a-f0-9]{32}$/.test(accountId) || typeof fixtureTransport !== "function") return refused();
    const endpoint = "https://api.cloudflare.com/client/v4/accounts/" + accountId +
      "/workers/workers/" + AGENDA_WORKER + "/versions/" + CURRENT_REVIEWED_VERSION +
      "?include=modules%2Csourcemaps";
    const response = await fixtureTransport(Object.freeze({method:"GET",url:endpoint,redirect:"error"}));
    if (!record(response) || response.status !== 200 || !record(response.body) ||
        response.body.success !== true || !Array.isArray(response.body.errors) ||
        response.body.errors.length || !record(response.body.result)) return refused();
    const version = response.body.result;
    if (version.id !== CURRENT_REVIEWED_VERSION || version.compatibility_date !== "2026-05-22" ||
        version.main_module !== "research-entry.js" ||
        !Array.isArray(version.compatibility_flags ?? []) || (version.compatibility_flags ?? []).length)
      return refused();
    verifyBindingSet(version.bindings);
    if (!Array.isArray(version.modules) || version.modules.length !== 2) return refused();
    const seen = new Set();
    let hasCode = false, hasSourceMap = false;
    for (const module of version.modules) {
      if (!record(module) || seen.has(module.name) ||
          typeof module.content_base64 !== "string" || module.content_base64.length > 40_000_000)
        return refused();
      seen.add(module.name);
      const bytes = Buffer.from(module.content_base64,"base64");
      if (!bytes.length || bytes.toString("base64") !== module.content_base64) return refused();
      if (module.name === version.main_module && module.content_type === "application/javascript+module") {
        if (!bytes.includes("CorridorResearchWorkflow")) return refused();
        hasCode = true;
      } else if (module.name === version.main_module + ".map" && module.content_type === "application/source-map") {
        const parsed = JSON.parse(bytes.toString("utf8"));
        if (!record(parsed) || parsed.version !== 3 || !Array.isArray(parsed.sources) ||
            !parsed.sources.length || typeof parsed.mappings !== "string" || !parsed.mappings.length)
          return refused();
        hasSourceMap = true;
      } else return refused();
    }
    if (!hasCode || !hasSourceMap) return refused();
    // Syntax/presence of returned source map is not semantic equivalence proof.
    return {mode:"offline_fixture",status:"fixture_shape_pass",liveCapabilityVerified:false,
      reviewedVersionMatches:true,bindingNameTypesMatch:true,bindingCount:19,
      mainModuleShapeMatches:true,sourceMapShapeMatches:true,sourceMapSemanticsVerified:false,
      deploymentReady:false};
  } catch { return refused(); }
}

/*
 * Upload-only review model. This intentionally cannot activate production.
 * The GA GET diagnostic proved response shape, not actual POST behavior.
 */
const SOURCE_MAP_LIMIT = 60 * 1024 * 1024;
const VLQ_DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decodeSegment(text) {
  const values=[]; let value=0, multiplier=1, pending=false;
  for (const char of text) {
    const digit=VLQ_DIGITS.indexOf(char);
    if(digit<0) fail();
    pending=true; value+=(digit%32)*multiplier;
    if(!Number.isSafeInteger(value)||value>2**32) fail();
    if(digit>=32){multiplier*=32;if(multiplier>2**35) fail();continue;}
    const magnitude=Math.floor(value/2);
    values.push(value%2===1?-magnitude:magnitude);
    value=0;multiplier=1;pending=false;
  }
  if(pending||![1,4,5].includes(values.length)) fail();
  return values;
}

// Compare the exact stack-trace mapping projection (not the JSON bytes).
// This accepts only regular v3 maps. It does not guess sourceRoot/path
// rewrites, indexed maps, extensions, or undisclosed Cloudflare transforms.
export function sourceMapSemanticDigest(bytes) {
  if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>SOURCE_MAP_LIMIT) fail();
  const map=JSON.parse(bytes.toString("utf8"));
  const allowed=["version","file","sourceRoot","sources","sourcesContent","names","mappings"];
  if(!record(map)||map.version!==3||Object.keys(map).some(k=>!allowed.includes(k))||
      !Array.isArray(map.sources)||!map.sources.length||map.sources.length>100000||
      !Array.isArray(map.names)||map.names.length>100000||
      [...map.sources,...map.names].some(v=>typeof v!=="string")||
      typeof map.mappings!=="string"||!map.mappings.length||
      (map.sourceRoot!==undefined&&typeof map.sourceRoot!=="string")||
      (map.file!==undefined&&map.file!=="research-entry.js")) fail();
  if(map.sourcesContent!==undefined&&(!Array.isArray(map.sourcesContent)||
      map.sourcesContent.length!==map.sources.length||
      map.sourcesContent.some(v=>v!==null&&typeof v!=="string"))) fail();
  const digest=createHash("sha256");
  digest.update(JSON.stringify(["sourceRoot",map.sourceRoot??""])+"\n");
  let source=0,originalLine=0,originalColumn=0,name=0,line=0;
  for(const row of map.mappings.split(";")){
    let generated=0;
    digest.update(JSON.stringify(["line",line++])+"\n");
    if(!row) continue;
    for(const raw of row.split(",")){
      const v=decodeSegment(raw);
      if(v[0]<0) fail();
      generated+=v[0];if(!Number.isSafeInteger(generated)) fail();
      if(v.length===1){digest.update(JSON.stringify([generated,null])+"\n");continue;}
      source+=v[1];originalLine+=v[2];originalColumn+=v[3];
      if(source<0||source>=map.sources.length||originalLine<0||originalColumn<0||
        !Number.isSafeInteger(originalLine)||!Number.isSafeInteger(originalColumn)) fail();
      let symbol=null;
      if(v.length===5){name+=v[4];if(name<0||name>=map.names.length) fail();symbol=map.names[name];}
      digest.update(JSON.stringify([generated,map.sources[source],originalLine,originalColumn,symbol])+"\n");
    }
  }
  return digest.digest("hex");
}
function uploadModules(modules) {
  if(!Array.isArray(modules)||modules.length!==2) fail();
  const names=["research-entry.js","research-entry.js.map"];
  const types=["application/javascript+module","application/source-map"];
  const decoded=names.map((name,i)=>{
    const entry=modules.find(m=>record(m)&&m.name===name);
    if(!entry||entry.content_type!==types[i]||
        Object.keys(entry).sort().join(",")!=="content_base64,content_type,name"||
        typeof entry.content_base64!=="string"||entry.content_base64.length>84*1024*1024) fail();
    const bytes=Buffer.from(entry.content_base64,"base64");
    if(!bytes.length||bytes.toString("base64")!==entry.content_base64||
        bytes.length>(i===0?16*1024*1024:SOURCE_MAP_LIMIT)) fail();
    return {entry,bytes,sha:createHash("sha256").update(bytes).digest("hex")};
  });
  if(!decoded[0].bytes.includes("CorridorResearchWorkflow")||
      !decoded[0].bytes.includes("/workflow-catalogue")) fail();
  return {modules:structuredClone(decoded.map(d=>d.entry)),codeSha256:decoded[0].sha,
    mapSha256:decoded[1].sha,mapSemanticSha256:sourceMapSemanticDigest(decoded[1].bytes)};
}
function uploadSnapshot(snapshot) {
  if(!record(snapshot)||!record(snapshot.nonversioned)||
      Object.keys(snapshot.nonversioned).sort().join(",")!=="domains,schedules,script_settings,subdomain,workflow"||
      Object.values(snapshot.nonversioned).some(empty)) fail();
  const nv=snapshot.nonversioned;
  // Production currently has preview URLs enabled. Unpromoted does NOT mean
  // inaccessible. Do not change that setting to satisfy this fixture.
  if(nv.subdomain.previews_enabled!==false||nv.subdomain.enabled!==true) fail();
  if(!Array.isArray(nv.domains)||nv.domains.length!==1||
      nv.domains[0]?.hostname!=="agendamcp.dpdns.org"||nv.domains[0]?.enabled!==true||
      nv.domains[0]?.custom_domain!==true||nv.domains[0]?.previews_enabled===true||
      !equal(nv.schedules,[{cron:"17 * * * *"}])||
      !equal(nv.workflow,{name:"agenda-corridor-research",className:"CorridorResearchWorkflow",
        worker:AGENDA_WORKER,successRetentionSeconds:86400,errorRetentionSeconds:86400,scheduledTriggers:[]})) fail();
  checkDeployment(snapshot.deployment,CURRENT_REVIEWED_VERSION);
  const version=reviewedVersion(snapshot.version);
  if(version.id!==CURRENT_REVIEWED_VERSION||version.main_module!=="research-entry.js"||
      !version.bindings.some(b=>b.name==="VIZIER"&&b.service==="vizier"&&b.environment==="production")||
      !version.bindings.some(b=>b.name==="RESEARCH_WORKFLOW"&&b.workflow_name==="agenda-corridor-research"&&
        b.class_name==="CorridorResearchWorkflow")) fail();
  return {version,nonversionedSha256:hash(nv),deploymentSha256:hash(snapshot.deployment),
    versionSha256:hash(version)};
}
export function prepareOfflineUploadPlan({metadata,sourceChanges,before,modules}) {
  if(metadata?.commit!==CATALOGUE_HEAD||metadata.dirty!==false||
      !equal(sourceChanges,REVIEWED_CHANGES)||workerTargetFor("")!=="worker:"+AGENDA_WORKER) fail();
  const snapshot=uploadSnapshot(before), bundle=uploadModules(modules);
  // Exact source, code bytes, raw uploaded map bytes and semantic map proof
  // are independently bound, along with reviewed active config and deployment.
  const plan={operation:"upload_version_only_no_promotion",target:"worker:"+AGENDA_WORKER,
    reviewed_candidate_commit:metadata.commit,source_changes_sha256:hash(sourceChanges),
    active_version:CURRENT_REVIEWED_VERSION,active_version_sha256:snapshot.versionSha256,
    nonversioned_sha256:snapshot.nonversionedSha256,active_deployment_sha256:snapshot.deploymentSha256,
    code_sha256:bundle.codeSha256,source_map_sha256:bundle.mapSha256,
    source_map_semantic_sha256:bundle.mapSemanticSha256,deploy:false};
  return {plan,planSha256:hash(plan),production_enabled:false};
}

// Only fixture objects are accepted; no HTTP transport or signing credential
// reader exists. The actual existing Vizier receipt validator checks the
// complete extended request hash and owner-signed provenance. This does not
// claim the live Vizier service has accepted these new action parameters.
export async function runOfflineUploadOnlyReview({metadata,sourceChanges,before,modules,accountId,
  approval,grant,vizierFixture,transport}) {
  const ref=prepareOfflineUploadPlan({metadata,sourceChanges,before,modules});
  if(!equal(approval,{mode:"offline_fixture",operation:"upload_version_only_no_promotion",
      planSha256:ref.planSha256})||typeof grant!=="string"||!grant.length||grant.length>32768||
      typeof vizierFixture!=="function"||typeof transport!=="function"||
      !/^[a-f0-9]{32}$/.test(accountId??"")) fail();
  const fixedBefore=structuredClone(before);
  const active=uploadSnapshot(fixedBefore).version;
  const bundle=uploadModules(modules);
  const request=createDeployRequest(metadata,"",grant,false);
  request.action.parameters={...request.action.parameters,...ref.plan,upload_plan_sha256:ref.planSha256};
  const receipt=validateVizierResponse(await vizierFixture(structuredClone(request)),request);
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(receipt.receipt.id)) fail();
  if(receipt.decision!=="ALLOW") return {status:"blocked",production_enabled:false,promotion_enabled:false};
  const path="/accounts/"+accountId+"/workers/workers/"+AGENDA_WORKER+"/versions";
  const sameSnapshot=async()=>{
    const current=await transport({kind:"read_snapshot",worker:AGENDA_WORKER});
    const reviewed=uploadSnapshot(current);
    if(reviewed.versionSha256!==ref.plan.active_version_sha256||
      reviewed.nonversionedSha256!==ref.plan.nonversioned_sha256||
      reviewed.deploymentSha256!==ref.plan.active_deployment_sha256) fail();
  };
  await sameSnapshot();
  if(Date.parse(receipt.receipt.grant.expires_at)<=Date.now()) fail();
  const uploaded=await transport({kind:"create_version_fixture",method:"POST",path:path+"?deploy=false",
    body:{annotations:{"workers/message":"Vizier ALLOW upload-only "+receipt.receipt.id+" plan "+ref.planSha256},
      main_module:"research-entry.js",modules:bundle.modules,
      compatibility_date:active.compatibility_date,compatibility_flags:active.compatibility_flags,
      bindings:active.bindings.map(({name})=>({name,type:"inherit",version_id:CURRENT_REVIEWED_VERSION}))}});
  if(!record(uploaded)||!UUID.test(uploaded.id)||uploaded.id===CURRENT_REVIEWED_VERSION) fail();
  const candidate=await transport({kind:"read_candidate_fixture",method:"GET",
    path:path+"/"+uploaded.id+"?include=modules%2Csourcemaps"});
  const candidateConfig=reviewedVersion(candidate);
  if(candidateConfig.id!==uploaded.id||!equal({...candidateConfig,id:active.id},active)||
      !Array.isArray(candidate.urls)||candidate.urls.length!==0) fail();
  const actual=uploadModules(candidate.modules);
  if(actual.codeSha256!==bundle.codeSha256||actual.mapSemanticSha256!==bundle.mapSemanticSha256) fail();
  await sameSnapshot();
  // Deliberately no deployment endpoint, force, retry, cleanup, promotion,
  // live URL invocation or rollback. Even fixture success is not production approval.
  return {status:"simulated_upload_verified",production_enabled:false,promotion_enabled:false,
    active_version_preserved:true,source_map_semantic_fixture_verified:true};
}
