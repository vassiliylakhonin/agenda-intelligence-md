import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createFourStageAdapter,TARGETS,exactReviewedDelta,assertStageDispatch} from '../scripts/four-worker-version-stage.js';
import {handleRequest,DIRECT_V1_ROUTES} from '../src/index.js';
const file=new URL('../scripts/four-worker-version-stage.js',import.meta.url),source=await readFile(new URL('../wrangler.toml',import.meta.url),'utf8');
const code=await readFile(file,'utf8'),account='a'.repeat(32),hash=v=>createHash('sha256').update(v).digest('hex');
const fake={CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:'TOKEN_CANARY'};
const replaced=code.replaceAll("import.meta.url",JSON.stringify(file.href)).replace('69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845',hash(account)).replace(/from "(\.\/[^"]+)"/g,(_,p)=>'from '+JSON.stringify(new URL(p,file).href));
const {createFourStageAdapter:mockAdapter}=await import('data:text/javascript;base64,'+Buffer.from(replaced).toString('base64'));
const msg='Vizier ALLOW receipt vrf_fixture src 45b86f3aa1b8';
const proof={moduleBytes:9183314,moduleSha256:'785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c'};
const stage='22222222-2222-4222-8222-222222222222',deployment='33333333-3333-4333-8333-333333333333';
const route='/v1/middle-corridor/deal-risk',oldRoutes=Object.keys(DIRECT_V1_ROUTES).filter(k=>k!==route).sort();
function harness(target){
 const cfg=TARGETS[target],worker=target+'-a2a',s='/scripts/'+worker,old=cfg.prefix+'-1111-4111-8111-111111111111';
 const vars=Object.fromEntries([...source.split('[env.'+target+'.vars]')[1].split('\n[')[0].matchAll(/^([A-Z][A-Z0-9_]*)\s*=\s*("(?:[^"\\]|\\.)*")$/gm)].map(([,k,v])=>[k,JSON.parse(v)]));
 const bindings=[...Array.from({length:cfg.secrets},(_,i)=>({name:'PRIVATE_CANARY_'+i,type:'secret_text'})),
 {name:'PAYMENT_LEDGER',type:'d1',database_id:'fb2d998c-007e-4c16-abb0-207727da1589'},
 {name:'AGENDA_USAGE',type:'kv_namespace',namespace_id:'d2228183999246ccbec8aa2d5f130bfc'},
 {name:'CF_VERSION_METADATA',type:'version_metadata'},{name:'VIZIER',type:'service',service:'vizier',environment:'production'},
 ...Object.entries(vars).map(([name,text])=>({name,type:'plain_text',text}))];
 const domain='/domains/records?page=0&per_page=5&service='+worker+'&environment=production';
 const data={
 [s+'/schedules']:{schedules:[{cron:'17 * * * *'}]},[domain]:[{hostname:target+'.agendamcp.dpdns.org',zone_name:'agendamcp.dpdns.org',enabled:true,previews_enabled:false}],
 [s+'/routes?show_zonename=true']:[],[s+'/subdomain']:{enabled:true,previews_enabled:true},
 [s+'/settings']:{bindings,compatibility_date:'2026-05-22',compatibility_flags:[]},
 ['/workers/'+worker]:{name:worker,observability:{enabled:true,head_sampling_rate:1,redact_query_string:false,logs:{enabled:true,invocation_logs:true,persist:true,head_sampling_rate:1},traces:{enabled:false}},logpush:false,tail_consumers:[]},
 ['/services/'+worker]:{default_environment:{environment:'production',script:{tags:['TAG_CANARY','cf:service=agenda-intelligence-a2a','cf:environment='+target]}}},
 [s+'/deployments?per_page=1&page=1']:{deployments:[{id:deployment,strategy:'percentage',versions:[{version_id:old,percentage:100}]}]},
 [s+'/versions?per_page=1&page=1']:{items:[{id:old}]}
 };
 const details={id:old,resources:{bindings:structuredClone(bindings),script:{handlers:['fetch','scheduled'],named_handlers:[{name:'DIRECT_V1_ROUTES',handlers:oldRoutes},...Array.from({length:79},(_,i)=>({name:'PRIVATE_HANDLER_'+i,handlers:[]}))]},script_runtime:{compatibility_date:'2026-05-22',usage_model:'standard',limits:{cpu_ms:30000}}}};
 delete details.resources.bindings.find(x=>x.name==='VIZIER').environment;
 data[s+'/versions/'+old]=details;data[s+'/versions/'+stage]={...structuredClone(details),id:stage,annotations:{"workers/message":msg}};
 let uploads=0;
 const calls=[];
 const h={data,bindings,target,old,stage,domain,s,details:data[s+'/versions/'+stage],get uploads(){return uploads},calls,pageInfo:{count:1,page:0,per_page:5,total_pages:1},
 upload:async(c,m)=>{uploads++;assert.equal(m,msg);assert.match(c,/crons = \["17 \* \* \* \*"\]/);data[s+'/versions?per_page=1&page=1'].items[0].id=stage;return {version:stage,recordSha256:'a'.repeat(64),requestSha256:'b'.repeat(64)}},
 fetch:async(url,init)=>{const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers';assert.ok(url.startsWith(base));assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.body,undefined);const path=url.slice(base.length);assert.ok(Object.hasOwn(data,path));calls.push(path);return Response.json({success:true,errors:[],messages:[],result:data[path],...(path===domain?{result_info:h.pageInfo}:{} )})}};
 h.run=()=>mockAdapter(target).stageOnly({source,upload:h.upload,fetchImpl:h.fetch,env:fake,message:msg,packageProof:proof});return h;
}
test('only four fixed targets; exact source and scoped config',()=>{
 for(const t of Object.keys(TARGETS)){
  const c=createFourStageAdapter(t).strictConfig(source);assert.match(c,new RegExp('name = "'+t+'-a2a"'));assert.match(c,/crons = \["17 \* \* \* \*"\]/);
  assert.doesNotMatch(c,/database_name|migrations_dir/);
  for(const other of Object.keys(TARGETS).filter(x=>x!==t))assert.doesNotMatch(c,new RegExp('\\[env\\.'+other+'\\]'));
  assert.throws(()=>createFourStageAdapter(t).strictConfig(source+'\n'));assert.equal(createFourStageAdapter(t).uploadVersion,undefined);
 }
 for(const x of ['all','market-entry','cis-secondary-sanctions','__proto__','constructor'])assert.throws(()=>createFourStageAdapter(x));
});
test('manual first attempt guard, immutable source and no credentials on wrong account',async()=>{
 const sha='a'.repeat(40),e={GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:'vassiliylakhonin/agenda-intelligence-md/.github/workflows/four-worker-version-stage.yml@refs/heads/main',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'vassiliylakhonin/agenda-intelligence-md',GITHUB_SHA:sha,REVIEWED_SHA:sha,GITHUB_WORKFLOW_SHA:sha,EXCLUSIVE_CHANGE_WINDOW:'true',CONFIRM_STAGE_ONLY:'true',DEPLOY_TARGET:Object.keys(TARGETS)[0]};
 assert.doesNotThrow(()=>assertStageDispatch(e));for(const k of Object.keys(e))assert.throws(()=>assertStageDispatch({...e,[k]:'CANARY'}));
 let calls=0;await assert.rejects(createFourStageAdapter(e.DEPLOY_TARGET).verifyMetadata(source,()=>{calls++},fake));assert.equal(calls,0);
});
test('all four stage exactly once, never activation; exact equal or single known safe route',async()=>{
 for(const [i,t] of Object.keys(TARGETS).entries()){
  const h=harness(t);if(i%2)h.details.resources.script.named_handlers[0].handlers=[...oldRoutes,route];
  const r=await h.run();assert.equal(h.uploads,1);assert.equal(r.activeVersion,h.old);assert.equal(r.stagedVersion,stage);assert.equal(r.descriptorComparison,i%2?'exact_reviewed_route_addition':'exact_equal');assert.equal(r.activeUnchanged,true);assert.equal(r.previewMayBeAccessible,true);assert.equal(r.activationPerformed,false);assert.equal(r.activationAuthorized,false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_CANARY|TOKEN_CANARY|TAG_CANARY|PRIVATE_HANDLER/);
 }
});
test('unknown/different stage descriptor changes stop, exact route addition not wildcard',async()=>{
 for(const mutate of [h=>h.details.resources.script.named_handlers[0].handlers.push('/unreviewed'),h=>h.details.resources.script.named_handlers[0].handlers[0]=route,h=>h.details.resources.script.named_handlers[1].handlers.push('UNKNOWN_CANARY'),h=>h.details.resources.script.named_handlers[1].name='UNKNOWN_CANARY',h=>h.details.resources.script_runtime.limits.cpu_ms=60000,h=>h.details.resources.bindings[0].name='DIFFERENT_CANARY',h=>h.details.resources.script.named_handlers[0].handlers.push(route,route),h=>h.details.resources.script.unknown_runtime='CANARY',h=>h.details.resources.script.named_handlers[1].unknown_policy='CANARY']){
  const h=harness(Object.keys(TARGETS)[0]);mutate(h);await assert.rejects(h.run());assert.equal(h.uploads,1);
 }
});
test('active != latest, wrong prefix, metadata drift, malformed pagination or missing secrets stop before upload',async()=>{
 for(const mutate of [h=>h.data[h.s+'/versions?per_page=1&page=1'].items[0].id=stage,h=>{h.data[h.s+'/versions?per_page=1&page=1'].items[0].id=stage;h.data[h.s+'/deployments?per_page=1&page=1'].deployments[0].versions[0].version_id=stage},h=>h.data[h.s+'/schedules'].schedules=[],h=>h.data[h.domain][0].previews_enabled=true,h=>h.pageInfo=null,h=>h.pageInfo.count=2,h=>h.data[h.s+'/settings'].bindings.shift(),h=>h.data[h.s+'/settings'].bindings.find(x=>x.type==='service').environment='staging',h=>h.data['/workers/'+h.target+'-a2a'].streaming_tail_consumers=[{worker:'CANARY'}],h=>h.data[h.s+'/versions/'+h.old].resources.script.unknown_runtime='CANARY',h=>h.data[h.s+'/versions/'+h.old].resources.script.named_handlers[1].unknown_policy='CANARY']){
  const h=harness(Object.keys(TARGETS)[0]);mutate(h);await assert.rejects(h.run());assert.equal(h.uploads,0);
 }
});
test('post-upload race never success and never retry',async()=>{
 for(const mutate of [h=>h.data[h.s+'/schedules'].schedules=[],h=>h.data[h.s+'/deployments?per_page=1&page=1'].deployments[0].versions[0].version_id=stage,h=>h.data[h.s+'/versions?per_page=1&page=1'].items[0].id=h.old]){
  const h=harness(Object.keys(TARGETS)[0]),upload=h.upload;h.upload=async(...args)=>{const v=await upload(...args);mutate(h);return v;};await assert.rejects(h.run());assert.equal(h.uploads,1);
 }

});
test('known Middle route is not a paid cross-profile surface for all four',async t=>{
 t.mock.method(globalThis,'fetch',()=>{throw Error('network forbidden')});
 t.mock.method(console,'log',()=>{});
 for(const profile of Object.keys(TARGETS)){
  const env={AGENT_PROFILE:profile.replaceAll('-','_'),BILLING_MODE:'pay_per_call',TASK_SCOPE_AUTH_REQUIRED:'1',X402_STANDARD:'1',WORKER_FREE_TRIAL:'1',VIZIER_DISABLED:'1'};
  for(const host of [profile+'.agendamcp.dpdns.org','middle-corridor-deal-risk-gate.agendamcp.dpdns.org'])
   for(const method of ['GET','HEAD','POST','PUT','DELETE'])
    for(const headers of [{},{Authorization:'Bearer synthetictoken','payment-signature':'invalid','x-payment-tx':'invalid'}]){
      const r=await handleRequest(new Request('https://'+host+route,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body:'{}'})}),env);
      assert.equal(r.status,404);assert.equal(r.headers.has('payment-required'),false);
    }
 }
});
test('unreviewed package proof refuses before any transport; wrong stage annotation refuses without retry',async()=>{
 const t=Object.keys(TARGETS)[0],a=mockAdapter(t),h=harness(t);
 for(const packageProof of [undefined,{...proof,moduleBytes:1},{...proof,moduleSha256:'a'.repeat(64)}])
    await assert.rejects(a.stageOnly({source,upload:h.upload,fetchImpl:h.fetch,env:fake,message:msg,packageProof}));
 assert.equal(h.calls.length,0);assert.equal(h.uploads,0);
 h.details.annotations={"workers/message":"RAW_CANARY"};
 await assert.rejects(h.run(),/annotation unverified/);assert.equal(h.uploads,1);
});
test('malformed or altered module package refuses, no activation command exposed',async()=>{
 const t=Object.keys(TARGETS)[0],adapter=createFourStageAdapter(t),h=harness(t);
 for(const bytes of [Buffer.from('junk'),Buffer.alloc(33*1024*1024)])await assert.rejects(adapter.verifyDryRunPackage(bytes,source));
 const bindings=h.bindings.filter(x=>x.type!=='secret_text');
 const f=new FormData();
 f.append('metadata',JSON.stringify({main_module:'index.js',bindings,compatibility_date:'2026-05-22',keep_bindings:['secret_text','secret_key'],annotations:{}}));
 f.append('index.js',new Blob(['// altered'],{type:'application/javascript+module'}),'index.js');
 f.append('index.js.map',new Blob(['{}'],{type:'application/source-map'}),'index.js.map');
 const req=new Request('https://example.invalid',{method:'POST',body:f});
 const bytes=Buffer.from(await req.arrayBuffer());
 await assert.rejects(adapter.verifyDryRunPackage(bytes,source),/executable differs/);
 assert.equal(adapter.uploadVersion,undefined);
 assert.doesNotMatch(code,/"versions"\s*,\s*"deploy"|function\s+activateVersion|spawn\(/);
});

// Exercise the exact production upload helper in an in-memory module with only
// the account and local module reference replaced for a small synthetic package.
// No production endpoint is invoked, and this helper is not exported by release code.
test('strict multipart POST, bounded acknowledgment, lost ack never retry and no PATCH',async()=>{
 const moduleBytes=Buffer.from('// synthetic package'),moduleHash=hash(moduleBytes);
 const mockCode=replaced.replace('const EXPECTED_MODULE_BYTES=9183314','const EXPECTED_MODULE_BYTES='+moduleBytes.length)
   .replace('785a4ca85125d11df23f4a151121f7d6c46c2b670f033c365c76ef6205bebb7c',moduleHash)+'\nexport {buildAdapter as testBuildAdapter};';
 const {testBuildAdapter}=await import('data:text/javascript;base64,'+Buffer.from(mockCode).toString('base64'));
 const t=Object.keys(TARGETS)[0],h=harness(t),a=testBuildAdapter(t);
 const bindings=h.bindings.filter(x=>x.type!=='secret_text'),meta={main_module:'index.js',bindings,compatibility_date:'2026-05-22',compatibility_flags:[],keep_bindings:['secret_text','secret_key'],annotations:{}};
 const f=new FormData();f.append('metadata',JSON.stringify(meta));
 f.append('index.js',new Blob([moduleBytes],{type:'application/javascript+module'}),'index.js');
 f.append('index.js.map',new Blob(['SOURCE_MAP_CANARY'],{type:'application/source-map'}),'index.js.map');
 const bytes=Buffer.from(await new Request('https://example.invalid',{method:'POST',body:f}).arrayBuffer());
 const prepared=await a.prepareAnnotatedPackage(bytes,source,msg);
 const expected=Buffer.from(bytes.toString('utf8').replace('"annotations":{}','"annotations":'+JSON.stringify({"workers/message":msg})));
 assert.deepEqual(prepared.packet,expected);assert.equal(prepared.requestSha256,hash(expected));
 let calls=0;
 const response=options=>Response.json({success:true,errors:[],messages:[],result:{id:stage,number:1,
   metadata:{author_email:"AUTHOR_CANARY",source:"api",created_on:"2026-12-29T11:00:00Z",modified_on:"2026-12-29T11:00:00Z"},
   resources:{bindings:[{name:"BINDING_CANARY",type:"plain_text",text:"VALUE_CANARY"}],script:{etag:"ETAG_CANARY",handlers:["fetch"],last_deployed_from:"api"},script_runtime:{usage_model:"standard"}},
   exports_reconciliation:{created:[],updated:[],deleted:[],renamed:[],info:[],warnings:[],removable_entries:[],transferred:[],transfer_pending:[]},startup_time_ms:10},...options});
 const check=async(url,init)=>{
   calls++;assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/'+t+'-a2a/versions?bindings_inherit=strict');
   assert.equal(init.method,'POST');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer TOKEN_CANARY');
   assert.equal(init.headers['Content-Type'],prepared.contentType);assert.deepEqual(init.body,expected);
 };
 const pass=await a.uploadVersion(bytes,source,msg,{env:fake,fetchImpl:async(url,init)=>{await check(url,init);return response();}});
 assert.equal(calls,1);assert.equal(pass.version,stage);assert.equal(pass.requestSha256,hash(expected));assert.doesNotMatch(JSON.stringify(pass),/CANARY/);assert.match(pass.recordSha256,/^[a-f0-9]{64}$/);
 calls=0;
 const annotatedAck=await a.uploadVersion(bytes,source,msg,{env:fake,fetchImpl:async(url,init)=>{await check(url,init);return response({result:{id:stage,number:2,annotations:{"workers/message":msg}}});}});
 assert.equal(calls,1);assert.equal(annotatedAck.version,stage);
 for(const bad of [
   ()=>{throw Error('LOST_ACK_CANARY')},
   ()=>new Response(null,{status:503}),()=>new Response(null,{status:429}),()=>new Response(null,{status:302,headers:{location:'https://example.invalid'}}),
   ()=>response({result:{id:'RAW_CANARY'}}),()=>response({result:{id:stage,annotations:{"workers/message":"RAW_CANARY"}}}),
   ...[0,-1,1.5,"1",null,Number.MAX_SAFE_INTEGER+1].map(number=>()=>response({result:{id:stage,number}})),
   ...[-1,1.5,"10",null].map(startup_time_ms=>()=>response({result:{id:stage,startup_time_ms}})),
   ()=>response({result:{id:stage,annotations:{"workers/message":msg},unknown:'RAW_CANARY'}}),
   ()=>response({messages:[{message:'RAW_CANARY'}]}),
   ()=>response({result:{id:stage,annotations:{"workers/message":msg},exports_reconciliation:{created:["RAW_CANARY"]}}}),
   ()=>Response.json({success:true,errors:[],messages:[],result:{id:stage,annotations:{"workers/message":msg},unknown:'X'.repeat(1048577)}})
 ]){
   calls=0;await assert.rejects(a.uploadVersion(bytes,source,msg,{env:fake,fetchImpl:async(url,init)=>{await check(url,init);return bad();}}),
     /^Error: Four Worker upload outcome ambiguous; inspect read-only state; do not retry\.$/);
   assert.equal(calls,1);
 }
 calls=0;await assert.rejects(a.uploadVersion(bytes,source,'RAW_CANARY',{env:fake,fetchImpl:()=>{calls++;}}));assert.equal(calls,0);
});
