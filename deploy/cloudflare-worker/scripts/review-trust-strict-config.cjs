// Opt-in characterization only. Supply the installed, pinned official Wrangler
// package directory explicitly. This never invokes Wrangler CLI or Cloudflare
// HTTP. The internal comparator is not a stable API, hence the exact version
// check and independent ordinary unit tests.
const assert=require("node:assert/strict"),fs=require("node:fs"),Module=require("node:module"),{resolve,dirname}=require("node:path"),{pathToFileURL}=require("node:url");
const net=require("node:net");net.Socket.prototype.connect=()=>{throw Error("network blocked")};globalThis.fetch=()=>{throw Error("network blocked")};
(async()=>{
 const root=resolve(process.argv[2]),pkg=resolve(process.argv[3]);
 const version=require(resolve(pkg,"package.json")).version;assert.equal(version,"4.176.0");
 const file=resolve(pkg,"wrangler-dist/cli.js"),mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(dirname(file));
 mod._compile(fs.readFileSync(file,"utf8")+"\ninit_config_diffs();init_construct_wrangler_config();Object.assign(exports,{getRemoteConfigDiff,constructWranglerConfig,resolveCronTriggers});",file);
 const w=mod.exports,adapter=await import(pathToFileURL(resolve(root,"scripts/trust-reviewed-deploy.js"))),source=fs.readFileSync(resolve(root,"wrangler.toml"),"utf8");
 const temp=resolve(root,".wrangler-trust-compare-"+require("node:crypto").randomUUID()+".toml");
 let created=false;
 try{
  fs.writeFileSync(temp,adapter.trustStrictConfig(source,true),{flag:"wx",mode:0o600});created=true;
  const cfg=w.unstable_readConfig({config:temp,env:"agentic-interaction-trust"},{hideWarnings:true});
  const id="00000000-0000-4000-8000-000000000001",host="interaction-trust.agendamcp.dpdns.org",zone="agendamcp.dpdns.org";
  const l={workers_dev:cfg.workers_dev,preview_urls:cfg.preview_urls,routes:cfg.routes??[],triggers:cfg.triggers,observability:cfg.observability,services:cfg.services,d1_databases:cfg.d1_databases.map(d=>({...d,database_id:id}))};
  const f={name:cfg.name,entrypoint:"index.js",compatibility_date:"2026-01-01",bindings:[{name:"PAYMENT_LEDGER",type:"d1",id},{name:"VIZIER",type:"service",service:"vizier",environment:"production"}],routes:[],domains:[{hostname:host,zone_name:zone,enabled:true,previews_enabled:false}],subdomain:{enabled:true,previews_enabled:true},schedules:[{cron:"17 * * * *"}],observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}}};
  const actual=w.constructWranglerConfig(f);const remote=Object.fromEntries(Object.keys(l).filter(k=>Object.hasOwn(actual,k)).map(k=>[k,actual[k]]));
  const diff=w.getRemoteConfigDiff(structuredClone(remote),structuredClone(l));
  console.log("exact fixture conflict fields:",Object.keys(diff.diff??{}).filter(k=>k!=="toString"));
  assert.equal(diff.diff,null);assert.equal(diff.nonDestructive,true);
  assert.deepEqual(w.resolveCronTriggers({},l),["17 * * * *"]);
  const mutations=[x=>x.routes[0].pattern="other.example.org",x=>x.routes[0].previews_enabled=true,x=>x.triggers.crons[0]="0 * * * *",x=>x.services[0].environment="staging",x=>x.d1_databases[0].database_id="other",x=>x.observability.redact_query_string=true];
  for(const mutate of mutations){const r=structuredClone(remote);mutate(r);assert.equal(w.getRemoteConfigDiff(r,structuredClone(l)).nonDestructive,false);}
  console.log("Pinned Wrangler 4.176.0: exact known drift fixture passes; six changes blocked; exact cron selected (no actual requests).");
 }finally{if(created)fs.unlinkSync(temp);}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
