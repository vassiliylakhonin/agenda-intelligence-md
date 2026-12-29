import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {assertDiagnosticDispatch,runDiagnostic} from "../scripts/market-version-diagnostics.js";

const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const file=new URL("../scripts/market-version-diagnostics.js",import.meta.url);
const fixtureAccount="a".repeat(32);
const env={CLOUDFLARE_ACCOUNT_ID:fixtureAccount,CLOUDFLARE_API_TOKEN:"SYNTHETIC_TOKEN_CANARY"};
// Independently verify the real fixed-account guard rejects synthetic creds.
// For HTTP fixture coverage, substitute only that immutable account digest in
// an in-memory test copy. No credential, CLI option or runtime bypass exists
// in the production module; all requests use an injected mock transport.
const code=await readFile(file,"utf8");
const realHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
assert.equal(code.split(realHash).length,2);
const fixtureCode=code.replace(realHash,createHash("sha256").update(fixtureAccount).digest("hex"));
const {runDiagnostic:mockRun}=await import("data:text/javascript;base64,"+Buffer.from(fixtureCode).toString("base64"));
const active="30f33994-11df-4e45-9e46-670c254d3fa0",staged="cb623239-ff3a-47b0-a31d-a94edd50d661";
const path="/scripts/kazakhstan-market-entry-readiness-a2a";
const vars=Object.fromEntries([...source.split("[env.kazakhstan-market-entry-readiness.vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,name,value])=>[name,JSON.parse(value)]));
function version(id){
  return {id,metadata:{author_email:"PRIVATE_CANARY"},resources:{
    bindings:[
      {name:"SECRET_NAME_CANARY",type:"secret_text"},{name:"ANOTHER_SECRET_CANARY",type:"secret_text"},
      {name:"PAYMENT_LEDGER",type:"d1",id:"fb2d998c-007e-4c16-abb0-207727da1589"},
      {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
      {name:"CF_VERSION_METADATA",type:"version_metadata"},{name:"VIZIER",type:"service",service:"vizier"},
      ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
    ],
    script:{handlers:["fetch","scheduled"],etag:"ETAG_CANARY"},
    script_runtime:{compatibility_date:"2026-05-22",limits:{cpu_ms:30000},usage_model:"standard"}
  }};
}
function fixture(){
  const result={
    [path+"/deployments?per_page=1&page=1"]:{deployments:[{id:"DEPLOYMENT_CANARY",strategy:"percentage",versions:[{version_id:active,percentage:100}]}]},
    [path+"/versions?per_page=1&page=1"]:{items:[{id:staged}]},
    [path+"/versions/"+active]:version(active),[path+"/versions/"+staged]:version(staged)
  };
  const calls=[];
  const fetchImpl=async(url,init)=>{
    const prefix="https://api.cloudflare.com/client/v4/accounts/"+fixtureAccount+"/workers";
    assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.equal(init.body,undefined);
    assert.ok(url.startsWith(prefix));assert.equal(init.headers.Authorization,"Bearer "+env.CLOUDFLARE_API_TOKEN);
    const endpoint=url.slice(prefix.length);assert.ok(Object.hasOwn(result,endpoint));calls.push(endpoint);
    return Response.json({success:true,errors:[],messages:[],result:result[endpoint]});
  };
  return {result,calls,fetchImpl,stage:result[path+"/versions/"+staged],old:result[path+"/versions/"+active]};
}
const run=async h=>mockRun({source,env,fetchImpl:h.fetchImpl});
const privacy=r=>assert.doesNotMatch(JSON.stringify(r),/CANARY|SECRET_NAME|ANOTHER_SECRET|[a-f0-9]{64}|PAYMENT_LEDGER|AGENDA_USAGE|CF_VERSION_METADATA|VIZIER|fb2d998c|d2228183|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/);
test("real fixed account validation rejects wrong account and source before transport",async()=>{
  let calls=0;const fetchImpl=()=>{calls++;throw Error("CANARY");};
  await assert.rejects(runDiagnostic({source,env,fetchImpl}),/^Error: Market diagnostic stopped; metadata unavailable or unverified\.$/);
  await assert.rejects(mockRun({source:source+"\n",env,fetchImpl}),/Market diagnostic stopped/);assert.equal(calls,0);
});
test("actual CLI entry point fails closed without workflow dispatch, never emits arbitrary input",()=>{
  const p=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false",CLOUDFLARE_API_TOKEN:"CANARY"},encoding:"utf8"});
  assert.equal(p.status,1);assert.equal(p.stdout,"");assert.equal(p.stderr,"Market diagnostic stopped; no verified redacted report.\n");
});
test("manual reviewed immutable gate refuses alternates and reattempts",()=>{
  const sha="1".repeat(40);
  const e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/market-entry-version-diagnostics.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
  assert.doesNotThrow(()=>assertDiagnosticDispatch(e));
  for(const k of Object.keys(e))assert.throws(()=>assertDiagnosticDispatch({...e,[k]:"CANARY"}),/Market diagnostic stopped/);
});
test("same descriptors including default service environment and equivalent D1 aliases",async()=>{
  const h=fixture();h.stage.resources.script.handlers.reverse();h.stage.resources.script_runtime.compatibility_flags=[];
  h.stage.resources.bindings.find(b=>b.type==="service").environment="production";
  const db=h.stage.resources.bindings.find(b=>b.type==="d1");db.database_id=db.id;delete db.id;
  const r=await run(h);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,true);
  assert.deepEqual(h.calls,[path+"/deployments?per_page=1&page=1",path+"/versions?per_page=1&page=1",path+"/versions/"+active,path+"/versions/"+staged,path+"/deployments?per_page=1&page=1",path+"/versions?per_page=1&page=1"]);
  assert.deepEqual(r.status,{active:"reviewed_active",latest:"reviewed_staged"});privacy(r);
});
test("binding categories reveal shape and value mismatch without raw values",async()=>{
  const h=fixture();const b=h.stage.resources.bindings;
  b.find(x=>x.type==="d1").id="PRIVATE_CANARY";
  b.find(x=>x.type==="service").environment="PRIVATE_CANARY";
  b.find(x=>x.type==="plain_text").text="PRIVATE_CANARY";
  b.find(x=>x.type==="kv_namespace").PRIVATE_CANARY="PRIVATE_CANARY";
  b.push({name:"UNKNOWN_CANARY",type:"UNKNOWN_TYPE_CANARY",value:"PRIVATE_CANARY"});
  const r=await run(h);
  assert.equal(r.staged.bindings.valueMismatches.d1,1);assert.equal(r.staged.bindings.valueMismatches.service,1);
  assert.equal(r.staged.bindings.valueMismatches.plain_text,1);assert.equal(r.staged.bindings.shapeMismatches.kv_namespace,1);
  assert.equal(r.staged.bindings.otherType,1);assert.equal(r.staged.bindings.unexpected,1);
  assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);privacy(r);
});
test("secret descriptors compared with no name, raw value or digest emitted",async()=>{
  const h=fixture();h.stage.resources.bindings[0].name="REPLACEMENT_CANARY";
  let r=await run(h);assert.equal(r.staged.bindings.secretDescriptorSetValid,true);assert.equal(r.comparison.secretDescriptorSetsEqual,false);privacy(r);
  h.stage.resources.bindings[0].value="NEVER_LOG_VALUE_CANARY";
  r=await run(h);assert.equal(r.staged.bindings.invalidSecret,1);assert.equal(r.staged.bindings.secretDescriptorSetValid,false);privacy(r);
});
test("unknown resources/runtime and changed known runtime fields distinguished",async()=>{
  const h=fixture();h.stage.resources.UNKNOWN_CANARY="RAW_CANARY";h.stage.resources.script_runtime.UNKNOWN_CANARY={PRIVATE_CANARY:"RAW_CANARY"};
  h.stage.resources.script_runtime.limits.cpu_ms=60000;h.stage.resources.script_runtime.usage_model="bundled";
  h.stage.resources.script.handlers=["fetch"];h.stage.resources.script.named_handlers=[{name:"NAMED_CANARY",handlers:["HANDLER_CANARY"]}];
  const r=await run(h);assert.equal(r.staged.unknownResourceFields,1);assert.equal(r.staged.unknownRuntimeFields,1);
  assert.equal(r.staged.scheduledHandler,false);assert.equal(r.comparison.runtimeFieldEqual.limits,false);assert.equal(r.comparison.runtimeFieldEqual.usage_model,false);
  assert.equal(r.comparison.handlersEqual,false);assert.equal(r.comparison.namedHandlersEqual,false);privacy(r);
});
test("stale observed version pair stops before detail reads; change during observation also stops",async()=>{
  let h=fixture();h.result[path+"/versions?per_page=1&page=1"].items[0].id="UNEXPECTED_CANARY";
  let r=await run(h);assert.equal(r.comparisonPerformed,false);assert.equal(h.calls.length,2);privacy(r);
  h=fixture();const orig=h.fetchImpl;h.fetchImpl=async(url,init)=>{if(h.calls.length===4)h.result[path+"/deployments?per_page=1&page=1"].deployments[0].versions[0].version_id=staged;return orig(url,init);};
  r=await run(h);assert.equal(r.comparisonPerformed,false);assert.equal(h.calls.length,6);privacy(r);
});
test("invalid response, redirect, malformed envelope, overlarge result and thrown canary sanitized",async()=>{
  for(const fetchImpl of [
    async()=>{throw new Error("RAW_CANARY");},
    async()=>new Response("RAW_CANARY",{status:302,headers:{location:"https://example.invalid/RAW_CANARY"}}),
    async()=>Response.json({success:true,result:{RAW_CANARY:true},errors:[{message:"RAW_CANARY"}],messages:[]}),
    async()=>new Response("RAW_CANARY"),
    async()=>Response.json({success:true,result:{RAW_CANARY:"x".repeat(1048577)},errors:[],messages:[]})
  ])await assert.rejects(mockRun({source,env,fetchImpl}),/^Error: Market diagnostic stopped; metadata unavailable or unverified\.$/);
});

test("same named entry count can conceal added/removed names and changed event sets",async()=>{
  const h=fixture();
  h.old.resources.script.named_handlers=[
    {name:"handleRequest",handlers:["fetch"]},
    {name:"recordDecision",handlers:["scheduled"]},
    {name:"REMOVED_CANARY",handlers:["PRIVATE_EVENT_CANARY"]}
  ];
  h.stage.resources.script.named_handlers=[
    {name:"handleRequest",handlers:["fetch","PRIVATE_EVENT_CANARY"]},
    {name:"recordDecision",handlers:["scheduled"]},
    {name:"ADDED_CANARY",handlers:["PRIVATE_EVENT_CANARY"]}
  ];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(r.active.namedHandlerCount,r.staged.namedHandlerCount);
  assert.equal(r.comparison.namedHandlersEqual,false);
  assert.equal(d.delta.sharedUniqueNames,2);
  assert.equal(d.delta.addedUniqueNames,1);assert.equal(d.delta.removedUniqueNames,1);
  assert.equal(d.delta.sharedNamesWithChangedEventSets,1);
  assert.equal(d.delta.sharedNamesWithChangedEventMultiplicity,1);
  assert.equal(d.delta.sharedNamesWithChangedEntryMultisets,1);
  assert.equal(d.delta.canonicalEntryMultisetsEqual,false);
  assert.equal(d.active.localBundleReferenceCount,81);
  assert.equal(d.active.uniqueValidNamesOutsideLocalBundleReference,1);
  assert.equal(d.active.localBundleReferenceNamesNotReported,79);
  assert.equal(d.staged.uniqueValidNamesOutsideLocalBundleReference,1);
  assert.doesNotMatch(JSON.stringify(r),/handleRequest|recordDecision/);
  privacy(r);
});

test("unique named records and event order can differ while canonical multisets are equal",async()=>{
  const h=fixture();
  h.old.resources.script.named_handlers=[
    {name:"PRIVATE_NAME_CANARY",handlers:["EVENT_A_CANARY","EVENT_B_CANARY"]},
    {name:"handleRequest",handlers:["fetch"]}
  ];
  h.stage.resources.script.named_handlers=[
    {name:"handleRequest",handlers:["fetch"]},
    {name:"PRIVATE_NAME_CANARY",handlers:["EVENT_B_CANARY","EVENT_A_CANARY"]}
  ];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(r.comparison.namedHandlersEqual,true);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,true);
  assert.equal(d.delta.rawProjectedOrderEqual,false);assert.equal(d.delta.canonicalEntryMultisetsEqual,true);
  assert.equal(d.delta.orderOnlyDifference,true);assert.equal(d.delta.sharedNamesWithChangedEventSets,0);privacy(r);
});

test("duplicate name order is isolated but does not relax the existing rollout predicate",async()=>{
  const h=fixture();
  h.old.resources.script.named_handlers=[
    {name:"DUPLICATE_CANARY",handlers:["EVENT_A_CANARY"]},
    {name:"DUPLICATE_CANARY",handlers:["EVENT_B_CANARY"]}
  ];
  h.stage.resources.script.named_handlers=[...h.old.resources.script.named_handlers].reverse();
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(r.comparison.namedHandlersEqual,false);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);
  assert.equal(d.active.duplicateNameEntries,1);assert.equal(d.staged.duplicateNameEntries,1);
  assert.equal(d.delta.orderOnlyDifference,true);assert.equal(d.delta.canonicalEntryMultisetsEqual,true);
  assert.equal(d.delta.sharedNamesWithChangedEventMultiplicity,0);privacy(r);
});

test("duplicate event multiplicity changes without changing the event set",async()=>{
  const h=fixture();
  h.old.resources.script.named_handlers=[{name:"handleRequest",handlers:["fetch","EVENT_CANARY"]}];
  h.stage.resources.script.named_handlers=[{name:"handleRequest",handlers:["fetch","EVENT_CANARY","EVENT_CANARY"]}];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(r.comparison.namedHandlersEqual,false);assert.equal(d.active.duplicateEventEntries,0);
  assert.equal(d.staged.duplicateEventEntries,1);assert.equal(d.delta.sharedNamesWithChangedEventSets,0);
  assert.equal(d.delta.sharedNamesWithChangedEventMultiplicity,1);assert.equal(d.delta.sharedNamesWithChangedEntryMultisets,1);
  assert.equal(d.delta.orderOnlyDifference,false);privacy(r);
});

test("duplicate named records partitioned differently preserve aggregate events but not entry multiset",async()=>{
  const h=fixture();
  h.old.resources.script.named_handlers=[{name:"NAME_CANARY",handlers:["EVENT_A_CANARY","EVENT_B_CANARY"]},{name:"NAME_CANARY",handlers:[]}];
  h.stage.resources.script.named_handlers=[{name:"NAME_CANARY",handlers:["EVENT_A_CANARY"]},{name:"NAME_CANARY",handlers:["EVENT_B_CANARY"]}];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(d.delta.sharedNamesWithChangedEventSets,0);
  assert.equal(d.delta.sharedNamesWithChangedEventMultiplicity,0);
  assert.equal(d.delta.sharedNamesWithChangedEntryMultisets,1);assert.equal(d.delta.orderOnlyDifference,false);privacy(r);
});

test("named field presence is separate from normalized equality",async()=>{
  const h=fixture();h.stage.resources.script.named_handlers=[];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(d.active.present,false);assert.equal(d.active.entryCount,null);
  assert.equal(d.staged.present,true);assert.equal(d.staged.entryCount,0);
  assert.equal(d.delta.presenceEqual,false);assert.equal(d.delta.comparable,true);
  assert.equal(d.delta.canonicalEntryMultisetsEqual,true);assert.equal(d.delta.orderOnlyDifference,false);
  assert.equal(r.comparison.namedHandlersEqual,true);privacy(r);
});

test("malformed named handler records yield fixed counts and no semantic verdict",async()=>{
  const h=fixture();
  h.stage.resources.script.named_handlers=[
    "PRIVATE_CANARY",{name:123,handlers:[]},{name:"NAME_CANARY",handlers:null},
    {name:"NAME_CANARY",handlers:["EVENT_CANARY",{}]},
    {name:"NAME_CANARY",handlers:["EVENT_CANARY"]}
  ];
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(d.staged.present,true);assert.equal(d.staged.shapeValid,false);
  assert.equal(d.staged.invalidEntries,4);assert.equal(d.staged.invalidNames,1);
  assert.equal(d.staged.invalidEventLists,1);assert.equal(d.staged.invalidEventEntries,1);
  assert.equal(d.staged.validEntries,1);assert.equal(d.delta.comparable,false);
  assert.equal(d.delta.addedUniqueNames,null);assert.equal(d.delta.canonicalEntryMultisetsEqual,null);
  assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);privacy(r);
});

test("nonarray named field never collapses to an absent or empty valid shape",async()=>{
  const h=fixture();h.stage.resources.script.named_handlers={RAW_CANARY:"PRIVATE_CANARY"};
  const r=await run(h),d=r.namedHandlerDetails;
  assert.equal(d.staged.present,true);assert.equal(d.staged.array,false);
  assert.equal(d.staged.shapeValid,false);assert.equal(d.delta.comparable,false);
  assert.equal(d.delta.orderOnlyDifference,null);privacy(r);
});

// Reproduce the incident's 80 unique reviewed names without using any live
// descriptor. The reference is a fixed public local list in production code.
const reviewedNames=JSON.parse("["+code.split("const LOCAL_BUNDLE_REFERENCE = new Set([")[1].split("]);")[0]+"]");
assert.equal(reviewedNames.length,81);assert.equal(new Set(reviewedNames).size,81);
function reviewedPair(exportName,activeEvents,stagedEvents){
  const h=fixture(),names=reviewedNames.filter(n=>n!=="verifyMiddleCorridorWithVizier");
  assert.equal(names.length,80);assert.ok(names.includes(exportName));
  h.old.resources.script.named_handlers=names.map(name=>({name,handlers:name===exportName?activeEvents:[]}));
  h.stage.resources.script.named_handlers=names.map(name=>({name,handlers:name===exportName?stagedEvents:[]}));
  return h;
}
const single=r=>r.namedHandlerDetails.singleReviewedChange;
test("exact one reviewed changed export emits only fixed event labels and precise added/removed counts",async()=>{
  const h=reviewedPair("handleRequest",["fetch","scheduled"],["queue","scheduled"]);
  const r=await run(h),x=single(r);
  assert.equal(x.reported,true);assert.equal(x.exportLabel,"handleRequest");
  assert.deepEqual(x.before.documentedEvents,[{label:"fetch",count:1},{label:"scheduled",count:1}]);
  assert.deepEqual(x.after.documentedEvents,[{label:"queue",count:1},{label:"scheduled",count:1}]);
  assert.deepEqual(x.removed.documentedEvents,[{label:"fetch",count:1}]);
  assert.deepEqual(x.added.documentedEvents,[{label:"queue",count:1}]);
  assert.equal(x.allChangedLabelsRecognized,true);assert.equal(x.allBeforeAfterLabelsRecognized,true);
  assert.equal(r.comparison.namedHandlersEqual,false);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);
  privacy(r);
});
test("built-in JS properties and public source-specific object keys are distinct from handler events",async()=>{
  const h=reviewedPair("PRE_ACTION_CHECK_GUIDE",["title","length","fetch"],["schema","name","fetch"]);
  const x=single(await run(h));
  assert.equal(x.reported,true);assert.equal(x.exportLabel,"PRE_ACTION_CHECK_GUIDE");
  assert.deepEqual(x.removed.sourcePropertyLabels,[{label:"title",count:1}]);
  assert.deepEqual(x.added.sourcePropertyLabels,[{label:"schema",count:1}]);
  assert.deepEqual(x.removed.standardJsPropertyLabels,[{label:"length",count:1}]);
  assert.deepEqual(x.added.standardJsPropertyLabels,[{label:"name",count:1}]);
  assert.deepEqual(x.removed.documentedEvents,[]);assert.equal(x.allChangedLabelsRecognized,true);
  // A property name from another public export is not automatically a property
  // of this export. It must remain unknown rather than being printed.
  const other=reviewedPair("handleRequest",["title"],["schema"]);
  const y=single(await run(other));
  assert.equal(y.removed.unknownEventCount,1);assert.equal(y.added.unknownEventCount,1);
  assert.equal(y.allChangedLabelsRecognized,false);
  assert.doesNotMatch(JSON.stringify(y),/"title"|"schema"/);
});
test("unknown event canaries and lookalikes are counted only, never emitted or hashed",async()=>{
  const h=reviewedPair("handleDirectV1",["PRIVATE_EVENT_CANARY","fetch"],["fetch\nPRIVATE_EVENT_CANARY","queue"]);
  const x=single(await run(h));
  assert.equal(x.reported,true);assert.equal(x.exportLabel,"handleDirectV1");
  for(const side of [x.before,x.after,x.added,x.removed]){
    assert.equal(side.unknownEventCount,1);assert.equal(side.unknownUniqueCount,1);
  }
  assert.deepEqual(x.removed.documentedEvents,[{label:"fetch",count:1}]);
  assert.deepEqual(x.added.documentedEvents,[{label:"queue",count:1}]);
  assert.equal(x.allChangedLabelsRecognized,false);assert.equal(x.allBeforeAfterLabelsRecognized,false);
  privacy(x);
});
test("unknown but unchanged events do not defeat a fully recognized delta or imply a fully known snapshot",async()=>{
  const h=reviewedPair("handleRequest",["PRIVATE_EVENT_CANARY","fetch"],["PRIVATE_EVENT_CANARY","scheduled"]);
  const x=single(await run(h));
  assert.equal(x.reported,true);assert.equal(x.allChangedLabelsRecognized,true);assert.equal(x.allBeforeAfterLabelsRecognized,false);
  assert.equal(x.before.unknownEventCount,1);assert.equal(x.after.unknownEventCount,1);
  assert.equal(x.added.unknownEventCount,0);assert.equal(x.removed.unknownEventCount,0);privacy(x);
});
test("nonreviewed single mismatch shape suppresses all labels",async()=>{
  const mutators=[
    h=>{h.old.resources.script.named_handlers[0].name="RAW_NAME_CANARY";h.stage.resources.script.named_handlers[0].name="RAW_NAME_CANARY";},
    h=>{h.stage.resources.script.named_handlers[0].handlers=["queue"];},
    h=>{h.stage.resources.script.named_handlers[0].name="RAW_NAME_CANARY";},
    h=>{h.old.resources.script.named_handlers.pop();h.stage.resources.script.named_handlers.pop();},
    h=>{h.stage.resources.script.named_handlers.find(row=>row.name==="handleRequest").handlers=["fetch","fetch"];},
    h=>{h.stage.resources.script.named_handlers[0].handlers=null;},
    h=>{h.old.resources.script.named_handlers[0].name=h.old.resources.script.named_handlers[1].name;h.stage.resources.script.named_handlers[0].name=h.stage.resources.script.named_handlers[1].name;},
    h=>{h.stage.resources.script.named_handlers.find(row=>row.name==="handleRequest").handlers=["fetch"];}
  ];
  for(const mutate of mutators){
    const h=reviewedPair("handleRequest",["fetch"],["scheduled"]);mutate(h);
    const x=single(await run(h));assert.equal(x.reported,false);assert.ok(["not_reviewed_single_change_shape","other_reviewed_metadata_differs"].includes(x.reason));assert.equal(Object.keys(x).length,2);privacy(x);
  }
});
test("order-only projection and multiplicity-only variants cannot expose labels or relax deployment predicate",async()=>{
  const a=reviewedPair("handleRequest",["fetch","scheduled"],["scheduled","fetch"]);
  assert.equal(single(await run(a)).reported,false);
  const b=reviewedPair("handleRequest",["fetch"],["fetch","fetch"]);
  const r=await run(b);assert.equal(single(r).reported,false);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);
});

test("unrelated version descriptor drift suppresses the targeted label report",async()=>{
  const h=reviewedPair("handleRequest",["fetch"],["scheduled"]);
  h.stage.resources.script_runtime.limits.cpu_ms=60000;
  const r=await run(h);
  assert.deepEqual(single(r),{reported:false,reason:"other_reviewed_metadata_differs"});
  assert.equal(r.comparison.runtimeEqual,false);assert.equal(r.comparison.stagedMatchesActiveReviewedContract,false);
  privacy(r);
});
