import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {assertDispatch,reconcile} from "../scripts/minerals-post-activation-diagnostics.js";
const root=new URL("../scripts/",import.meta.url),file=new URL("minerals-post-activation-diagnostics.js",root);
const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const account="a".repeat(32),env={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"TOKEN_CANARY"};
const actualHash="69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845";
const hash=v=>createHash("sha256").update(v).digest("hex");
const pin=x=>x.replaceAll(actualHash,hash(account));
const encoded=s=>"data:text/javascript;base64,"+Buffer.from(s).toString("base64");
const stage=pin(await readFile(new URL("four-worker-version-stage.js",root),"utf8"))
  .replace('"./deploy-all.js"',JSON.stringify(new URL("deploy-all.js",root).href))
  .replace('"./vizier-gated-deploy.js"',JSON.stringify(new URL("vizier-gated-deploy.js",root).href));
const code=pin(await readFile(file,"utf8")).replace('"./four-worker-version-stage.js"',JSON.stringify(encoded(stage)))
  .replace('"./remaining-stage-byte-proof.js"',JSON.stringify(new URL("remaining-stage-byte-proof.js",root).href));
const {reconcile:run}=await import(encoded(code));
const target="critical-minerals-due-diligence",worker=target+"-a2a",s="/scripts/"+worker;
const origin="https://api.cloudflare.com/client/v4/accounts/"+account+"/workers";
const OLD="f33057e8-0be7-4e89-9382-64c84fe320d8",ACTIVE="97b9981f-75e8-4f12-a566-7d689561a83d";
const depId="22222222-2222-4222-8222-222222222222",prev="11111111-1111-4111-8111-111111111111";
const LIST=s+"/deployments?per_page=1&page=1",LATEST=s+"/versions?per_page=1&page=1",DETAIL=s+"/deployments/"+depId,SETTINGS=s+"/settings";
const fresh="Vizier ALLOW receipt vrf_5ea03bb4-f78f-4be6-af2c-db9da02d98dc activate reviewed staged version";
const stageMessage="Vizier ALLOW receipt vrf_df29178a-c4a0-4208-8531-f8391da745e9 src 45b86f3aa1b8";
const vars=Object.fromEntries([...source.split("[env."+target+".vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,n,v])=>[n,JSON.parse(v)]));
const routes=["/v1/cis-secondary-sanctions/exposure/batch","/v1/cis-secondary-sanctions/exposure",
  "/v1/agentic-interaction/trust","/v1/gulf-maritime/exposure","/v1/market-entry/readiness","/v1/agent-output/verification",
  "/v1/agent-output/pre-action-check","/v1/critical-minerals/due-diligence","/v1/agent-financial/pre-sign-check",
  "/v1/m2m-escrow/evaluate-dispute","/v1/dual-use/technology-export","/v1/dual-use/screen"];
function fixture(){
  const bindings=[...["SECRET_A_CANARY","SECRET_B_CANARY","SECRET_C_CANARY"].map(name=>({name,type:"secret_text"})),
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},{name:"CF_VERSION_METADATA",type:"version_metadata"},
    ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))];
  const version=(id,staged)=>({id,metadata:{created_on:staged?"2026-12-29T13:43:26.100Z":"2026-12-25T17:21:50.100Z",source:staged?"api":"dash"},
    annotations:{"workers/message":staged?stageMessage:"Add secret: BASE_RPC_URL"},
    resources:{bindings:structuredClone(bindings),script:{etag:"CANARY",handlers:["fetch","scheduled"],named_handlers:[
      ...Array.from({length:79},(_,i)=>({name:"H"+i,handlers:["x"]})),{name:"DIRECT_V1_ROUTES",handlers:staged?[...routes,"/v1/middle-corridor/deal-risk"]:routes}]},
      script_runtime:{compatibility_date:"2026-05-22",usage_model:"standard"}}});
  const deployment={id:depId,source:"api",created_on:"2026-12-29T14:10:29.100Z",strategy:"percentage",
    annotations:{"workers/message":fresh},versions:[{version_id:ACTIVE,percentage:100}]};
  const data={
    [LIST]:{deployments:[structuredClone(deployment)]},[LATEST]:{items:[{id:ACTIVE}]},[DETAIL]:structuredClone(deployment),
    [s+"/versions/"+ACTIVE]:version(ACTIVE,true),[s+"/versions/"+OLD]:version(OLD,false),
    [s+"/schedules"]:{schedules:[{cron:"17 * * * *"}]},
    ["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]:[{hostname:target+".agendamcp.dpdns.org",zone_name:"agendamcp.dpdns.org",enabled:true,previews_enabled:false}],
    [s+"/routes?show_zonename=true"]:[],[s+"/subdomain"]:{enabled:true,previews_enabled:true},
    [SETTINGS]:{compatibility_date:"2026-05-22",compatibility_flags:[],bindings:structuredClone(bindings),annotations:{"workers/message":stageMessage}},
    ["/workers/"+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]},
    ["/services/"+worker]:{default_environment:{environment:"production",script:{tags:["fixture","cf:service=agenda-intelligence-a2a","cf:environment="+target]}}}
  };
  const calls=[],h={data,calls,mutate:null};
  h.fetchImpl=async(url,init)=>{
    assert.equal(init.method,"GET");assert.equal(init.body,undefined);assert.equal(init.redirect,"error");
    assert.ok(url.startsWith(origin));assert.equal(init.headers.Authorization,"Bearer "+env.CLOUDFLARE_API_TOKEN);
    const path=url.slice(origin.length);assert.ok(Object.hasOwn(data,path));calls.push(path);
    if(h.mutate){const r=h.mutate(path,h);if(r)return r;}
    return Response.json({success:true,errors:[],messages:[],result:data[path],...(path.startsWith("/domains/records?")?{result_info:{count:1,page:0,per_page:5,total_pages:1}}:{})});
  };
  return h;
}
const execute=h=>run({source,env,fetchImpl:h.fetchImpl});
const privateCheck=r=>{assert.doesNotMatch(JSON.stringify(r),/CANARY|[a-f0-9]{64}|TOKEN_|SECRET_|@/);assert.equal(r.activationAuthorized,false);assert.equal(r.originalFailureCauseEstablished,false);assert.equal(r.historicalFullPrePostConfigEqualityEstablished,false);};
test("protected dispatch no writes, known immutable config and exact current active receipts reconcile",async()=>{
  const sha="a".repeat(40),e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:"vassiliylakhonin/agenda-intelligence-md/.github/workflows/minerals-post-activation-diagnostics.yml@refs/heads/main",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,CONFIRM_READ_ONLY:"true"};
  assert.doesNotThrow(()=>assertDispatch(e));for(const k of Object.keys(e))assert.throws(()=>assertDispatch({...e,[k]:"CANARY"}));
  let n=0;await assert.rejects(reconcile({source,env,fetchImpl:()=>{n++;throw Error();}}));assert.equal(n,0);
  const cli=spawnSync(process.execPath,[file.pathname],{env:{GITHUB_ACTIONS:"false"},encoding:"utf8"});
  assert.equal(cli.status,1);assert.equal(cli.stdout,"");
  const h=fixture(),r=await execute(h);
  assert.equal(r.status,"current_activation_and_reviewed_configuration_verified");assert.equal(r.listStrictEffect,true);assert.equal(r.detailStrictEffect,true);
  assert.equal(r.configurationStableNow,true);assert.equal(r.configurationBindingDescriptorsMatchVersion,true);assert.equal(r.descriptorComparison,"exact_reviewed_route_addition");assert.equal(r.identityStableNow,true);privateCheck(r);
});
test("list missing annotations can reconcile with matching detail; shape discrepancy is visible without exposing metadata",async()=>{
  const h=fixture();delete h.data[LIST].deployments[0].annotations;
  const r=await execute(h);assert.equal(r.listStrictEffect,false);assert.equal(r.listFlags.receiptAnnotation,"absent");assert.equal(r.detailStrictEffect,true);
  assert.equal(r.metadataVerified,true);privateCheck(r);
});
test("list multiple results exposes prior strict limit gap yet first exact receipt can be independently confirmed",async()=>{
  const h=fixture();h.data[LIST].deployments.push({id:prev,versions:[{version_id:OLD,percentage:100}]});
  const r=await execute(h);assert.equal(r.listCount,2);assert.equal(r.priorVerifierSingleItemListMatches,false);
  assert.equal(r.metadataVerified,true);privateCheck(r);
});
test("wrong active id, latest mismatch, percentage and receipt conflict stop without additional detail",async()=>{
  for(const mutate of [
    h=>{h.data[LIST].deployments[0].versions[0].version_id=OLD;},
    h=>{h.data[LATEST].items[0].id=OLD;},
    h=>{h.data[LIST].deployments[0].versions[0].percentage=99;},
    h=>{h.data[LIST].deployments[0].annotations["workers/message"]="RAW_CANARY";},
    h=>{h.data[LIST].deployments[0].created_on="2026-12-29T14:00:00Z";},
  ]){const h=fixture();mutate(h);const r=await execute(h);assert.equal(r.metadataVerified,false);assert.equal(h.calls.length,2);privateCheck(r);}
});
test("unexpected detail or missing evidence cannot establish confirmed receipt",async()=>{
  for(const mut of [
    h=>{h.data[DETAIL].id=prev;},
    h=>{h.data[DETAIL].annotations["workers/message"]="WRONG_CANARY";},
    h=>{delete h.data[LIST].deployments[0].annotations;h.mutate=path=>path===DETAIL?new Response(null,{status:403}):null;}
  ]){const h=fixture();mut(h);const r=await execute(h);assert.equal(r.metadataVerified,false);assert.equal(r.receiptLinkedActiveState,false);privateCheck(r);}
});
test("current equivalent binding descriptors, secret payload, wrong route, failed schedules are not silently accepted",async()=>{
  for(const mut of [
    h=>{h.data[s+"/versions/"+ACTIVE].resources.bindings[0].text="SECRET_CANARY";},
    h=>{h.data[SETTINGS].bindings[0].name="CHANGED_CANARY";},
    h=>{h.data[s+"/versions/"+ACTIVE].resources.script.named_handlers[0].handlers.push("unexpected");},
    h=>{h.data[s+"/schedules"].schedules=[];}
  ]){const h=fixture();mut(h);const r=await execute(h);assert.equal(r.metadataVerified,false);privateCheck(r);}
});
test("configuration or deployment drift between independent reads suppresses success",async()=>{
  for(const mut of [
    h=>{h.mutate=(path,h)=>{if(path===SETTINGS&&h.calls.filter(x=>x===SETTINGS).length===2)h.data[SETTINGS].annotations={"workers/message":"OTHER_CANARY"};};},
    h=>{h.mutate=(path,h)=>{if(path===LIST&&h.calls.filter(x=>x===LIST).length===2)h.data[LIST].deployments[0].id=prev;};}
  ]){const h=fixture();mut(h);const r=await execute(h);assert.equal(r.metadataVerified,false);privateCheck(r);}
});
test("malformed envelope and no secret names appear in redacted structured result",async()=>{
  const h=fixture();h.mutate=path=>path===DETAIL?Response.json({success:false,errors:[{message:"SECRET_CANARY"}],messages:[],result:{}}):null;
  const r=await execute(h);assert.equal(r.detailStrictEffect,false);assert.equal(r.listStrictEffect,true);privateCheck(r);
});

