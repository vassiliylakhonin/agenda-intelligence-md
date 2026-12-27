import assert from "node:assert/strict";
import test from "node:test";
import {readFile,stat} from "node:fs/promises";
import {dispatchMode,trustStrictConfig,verifyTrustMetadata,withTrustConfig} from "../scripts/trust-reviewed-deploy.js";
const source=await readFile(new URL("../wrangler.toml",import.meta.url),"utf8");
const host="interaction-trust.agendamcp.dpdns.org", zone="agendamcp.dpdns.org";
const worker="agentic-interaction-trust-a2a";
const cron="17 * * * *";
const fake={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_API_TOKEN:"mock-only"};
const vars=Object.fromEntries([...source.split("[env.agentic-interaction-trust.vars]")[1].split("\n[")[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,name,value])=>[name,JSON.parse(value)]));
function fixture(){
 return {
  ["/scripts/"+worker+"/schedules"]:{schedules:[{cron}]},
  ["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]:[{hostname:host,zone_name:zone,enabled:true,previews_enabled:false}],
  ["/scripts/"+worker+"/routes?show_zonename=true"]:[],
  ["/scripts/"+worker+"/subdomain"]:{enabled:true,previews_enabled:true},
  ["/scripts/"+worker+"/settings"]:{compatibility_date:"2026-05-22",compatibility_flags:[],bindings:[
    ...["AGENT_CARD_SIGNING_KEY","BASE_RPC_URL","STATS_TOKEN"].map(name=>({name,type:"secret_text"})),
    {name:"PAYMENT_LEDGER",type:"d1",database_id:"fb2d998c-007e-4c16-abb0-207727da1589"},
    {name:"AGENDA_USAGE",type:"kv_namespace",namespace_id:"d2228183999246ccbec8aa2d5f130bfc"},
    {name:"CF_VERSION_METADATA",type:"version_metadata"},
    {name:"VIZIER",type:"service",service:"vizier",environment:"production"},
    ...Object.entries(vars).map(([name,text])=>({name,type:"plain_text",text}))
  ]},
  ["/workers/"+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]}
 };
}
function mock(data,seen=[]){return async(url,init)=>{
 assert.equal(init.method,"GET");assert.equal(init.redirect,"error");
 const prefix="https://api.cloudflare.com/client/v4/accounts/"+fake.CLOUDFLARE_ACCOUNT_ID+"/workers";
 assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);seen.push(path);
 assert.ok(Object.hasOwn(data,path));return Response.json({success:true,result:data[path]});
};}
test("Trust source overlay is scoped, never mutates original, and preserves other Worker settings",()=>{
 const p=trustStrictConfig(source,false),r=trustStrictConfig(source,true);
 assert.match(p,/\[\[env\.agentic-interaction-trust\.routes\]\][\s\S]*?pattern = "interaction-trust\.agendamcp\.dpdns\.org"[\s\S]*?previews_enabled = false/);
 assert.match(p,/\[\[env\.agentic-interaction-trust\.services\]\][\s\S]*?environment = "production"/);
 assert.doesNotMatch(p,/^crons\s*=/m);
 assert.match(r,/\[env\.agentic-interaction-trust\.triggers\]\ncrons = \["17 \* \* \* \*"\]/);
 const db=p.split("[[env.agentic-interaction-trust.d1_databases]]")[1].split("\n[")[0];
 assert.match(db,/database_id = "fb2d998c-007e-4c16-abb0-207727da1589"/);assert.doesNotMatch(db,/database_name|migrations_dir/);
 assert.match(source,/\[env\.agentic-interaction-trust\.triggers\]\ncrons = \[\]/);
 assert.throws(()=>trustStrictConfig(source.replace('name = "agentic-interaction-trust-a2a"','name = "other"'),true),/differs/);
});
test("exact observed metadata matches, with no raw data in returned fingerprint",async()=>{
 const seen=[];const f=await verifyTrustMetadata(source,mock(fixture(),seen),fake);
 assert.match(f,/^[a-f0-9]{64}$/);assert.equal(seen.length,6);
});
test("fail closed if any reviewed resource or secret descriptor changes, including absent route or cron",async()=>{
 const mutations=[
  x=>{x["/scripts/"+worker+"/schedules"].schedules=[];},
  x=>{x["/scripts/"+worker+"/schedules"].schedules.push({cron:"0 * * * *"});},
  x=>{x["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"]=[];},
  x=>{x["/domains/records?page=0&per_page=5&service="+worker+"&environment=production"][0].previews_enabled=true;},
  x=>{x["/scripts/"+worker+"/routes?show_zonename=true"]=[{pattern:"unexpected"}];},
  x=>{x["/scripts/"+worker+"/subdomain"].previews_enabled=false;},
  x=>{x["/scripts/"+worker+"/settings"].bindings.push({name:"UNREVIEWED",type:"secret_text"});},
  x=>{x["/scripts/"+worker+"/settings"].bindings.shift();},
  x=>{x["/scripts/"+worker+"/settings"].bindings[1].text="synthetic-sensitive-data";},
  x=>{x["/scripts/"+worker+"/settings"].bindings[3].database_id="mismatch";},
  x=>{x["/scripts/"+worker+"/settings"].compatibility_date="2026-05-21";},
  x=>{x["/workers/"+worker].observability.logs.enabled=false;},
  x=>{x["/workers/"+worker].observability.logs.destinations=["unreviewed"];},
  x=>{x["/workers/"+worker].observability.issues={enabled:true};}
 ];
 for(const mutate of mutations){const data=fixture();mutate(data);await assert.rejects(verifyTrustMetadata(source,mock(data),fake),/Trust .* differ/);}
 await assert.rejects(verifyTrustMetadata(source,async()=>new Response(null,{status:403}),fake),/metadata read failed/);
});
test("temporary config guarded before and after all exits, including failure, then removed",async()=>{
 for(const code of [0,1]){let seen=0,path;assert.equal(await withTrustConfig(source,true,async p=>{path=p;assert.equal(seen,1);assert.equal((await stat(p)).mode&0o777,0o600);return code;},async()=>{seen++;return "same";}),code);assert.equal(seen,2);await assert.rejects(stat(path),{code:"ENOENT"});}
 let executed=false;await assert.rejects(withTrustConfig(source,true,async()=>{executed=true;},async()=>{throw Error("preflight denied")}),/preflight denied/);assert.equal(executed,false);
 let n=0,path;await assert.rejects(withTrustConfig(source,true,async p=>{path=p;return 0;},async()=>String(++n)),/metadata changed/);await assert.rejects(stat(path),{code:"ENOENT"});
});
test("only individual protected dispatch, explicit cron mode, no signing initialization",()=>{
 const env={GITHUB_ACTIONS:"true",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:"vassiliylakhonin/agenda-intelligence-md",DEPLOY_TARGET:"interaction-trust",INITIALIZE_AGENT_CARD_SIGNING:"false",PRESERVE_CRON_TRIGGERS:"false"};
 assert.equal(dispatchMode(env),true);
 assert.equal(dispatchMode({...env,PRESERVE_CRON_TRIGGERS:"true"}),false);
 for(const [key,value] of [["GITHUB_ACTIONS","false"],["GITHUB_REF","refs/heads/dev"],["DEPLOY_TARGET","all"],["INITIALIZE_AGENT_CARD_SIGNING","true"],["PRESERVE_CRON_TRIGGERS",undefined]])assert.throws(()=>dispatchMode({...env,[key]:value}),/protected Trust dispatch required/);
});
