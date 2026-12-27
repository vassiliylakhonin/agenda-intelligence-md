import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { handleRequest } from '../src/index.js';
import { REPORT_RECONCILIATION_PATH, REPORT_RECONCILIATION_DOWNLOAD_PATH } from '../src/report-reconciliation-page.js';

const origin='https://agendamcp.dpdns.org';
const env={AGENT_PROFILE:'agenda'};
const request=(path,method='GET',configuration=env,host=origin,extra={})=>handleRequest(new Request(host+path,{method,...extra}),configuration);
const sourceURL=new URL('../../../examples/output-verification/report-reconciliation/report-reconciliation.html',import.meta.url);
const script=html=>/<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
const failOnAccess = new Proxy({AGENT_PROFILE:'agenda'}, {get(target,key){if(key==='AGENT_PROFILE')return target[key];throw Error('unexpected binding access: '+String(key))}});

test('canonical root page returns a static synthetic repair finding and privacy boundaries',async()=>{
  const r=await request(REPORT_RECONCILIATION_PATH,'GET',failOnAccess);
  assert.equal(r.status,200);
  const html=await r.text();
  assert.match(html,/<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/report-evidence-reconciliation">/);
  assert.match(html,/4 of 5 draft records need attention/);
  assert.match(html,/120 people.*?102 \(Partner ledger row 13\).*?\+18/s);
  assert.match(html,/After: illustrative revised draft.*?102 people.*?102 \(Partner ledger row 13\).*?0.*?Human still verifies source authenticity/s);
  assert.match(html,/Input stays in this browser tab and is not uploaded/);
  assert.match(html,/No automatic correction, source authentication or semantic inference/);
  assert.match(html,/href="\/find-capability#missing-panel"/);
  assert.match(html,/never your report or source data/);
  assert.match(html,/Optional human review of one donor report/);
  assert.match(html,/separate paid human review covers 10–20 agreed figures or claims/);
  assert.match(html,/fee and scope are agreed in writing; email is sufficient, with no introductory call required/);
  assert.match(html,/<a href="https:\/\/agendamcp\.dpdns\.org\/work-with-vassiliy#donor-report-qa">See the review scope and request a written quote<\/a>/);
  assert.match(html,/Opening the link does not request work or transfer your CSV data/);
  assert.match(html,/non-confidential description in the initial inquiry, not report files or personal data/);
  assert.doesNotMatch(html,/href=["']mailto:|href=["'][^"']*checkout|<form\b/i);
  assert.doesNotMatch(html,/<script[^>]+src=|<iframe|<form[^>]+action=|<link[^>]+rel="stylesheet"/i);
  const csp=r.headers.get('content-security-policy');
  const hash=createHash('sha256').update(script(html)).digest('base64');
  assert.ok(csp.includes("script-src 'sha256-"+hash+"'"));
  for(const rule of ["connect-src 'none'","default-src 'none'","form-action 'none'","frame-ancestors 'none'"])assert.ok(csp.includes(rule));
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
});

test('served script is exactly the tested offline engine and computes/downloads local review outputs',async()=>{
  const r=await request(REPORT_RECONCILIATION_PATH);
  const html=await r.text();
  const original=readFileSync(sourceURL,'utf8');
  assert.equal(script(html),script(original));
  const nodes=new Map(),downloads=[];
  function node(){return {value:'',textContent:'',disabled:false,children:[],
    replaceChildren(){this.children=[]},append(x){this.children.push(x)},
    click(){if(this.download){downloads.push(this.download)}else this.onclick?.()}}}
  function get(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
  const blobs=[];
  const context=vm.createContext({document:{getElementById:get,createElement:node},
    Blob,URL:{createObjectURL(blob){blobs.push(blob);return 'blob:test'},revokeObjectURL(){}},
    setTimeout(fn){fn()},fetch(){throw Error('must not request network')}});
  vm.runInContext(script(html),context,{timeout:2500});
  get('run').click();
  assert.match(get('status').textContent,/4 of 5 rows require attention/);
  assert.equal(get('csv').disabled,false);
  const firstRow=get('table').children[1].children.map(cell=>cell.textContent);
  assert.ok(firstRow.includes('18'));assert.ok(firstRow.includes('Partner ledger row 13'));
  get('csv').click();get('json').click();
  assert.deepEqual(downloads,['repair-queue.csv','repair-queue.json']);
  assert.match(await blobs[0].text(),/Partner ledger row 13/);
  const result=JSON.parse(await blobs[1].text());
  assert.equal(result.summary.rows_requiring_review,4);assert.equal(result.summary.authorization_granted,false);
  assert.equal(result.summary.human_review_required,true);assert.equal(result.summary.source_authenticity,'not_assessed');
  get('draft').value=get('draft').value.replace(',120,Report p.7',',102,Report p.7');
  get('draft').oninput();assert.equal(get('csv').disabled,true);get('run').click();
  assert.match(get('status').textContent,/3 of 5 rows require attention/);
  get('draft').value='PRIVATE MALFORMED';get('draft').oninput();get('run').click();
  assert.equal(get('json').disabled,true);assert.match(get('status').textContent,/Expected header/);
});

test('offline attachment is byte-identical, read-only, nonindexable, and root only',async()=>{
  const r=await request(REPORT_RECONCILIATION_DOWNLOAD_PATH);
  assert.equal(r.status,200);
  const offline=await r.text();
  assert.equal(offline,readFileSync(sourceURL,'utf8'));
  assert.doesNotMatch(offline,/work-with-vassiliy|Optional human review of one donor report/);
  assert.match(r.headers.get('content-disposition'),/^attachment; filename="report-evidence-reconciliation.html"$/);
  assert.equal(r.headers.get('x-robots-tag'),'noindex');
  for(const path of [REPORT_RECONCILIATION_PATH,REPORT_RECONCILIATION_DOWNLOAD_PATH]){
    const h=await request(path,'HEAD');
    assert.equal(h.status,200);assert.equal(await h.text(),'');
    const get=await request(path);
    for(const key of ['content-type','content-disposition','content-security-policy','cache-control','x-robots-tag'])
      assert.equal(h.headers.get(key),get.headers.get(key));
    const post=await request(path,'POST',failOnAccess,origin,{body:'private'});
    assert.equal(post.status,405);assert.equal(post.headers.get('allow'),'GET, HEAD');assert.equal(await post.text(),'');
    for(const [host,profile] of [['https://output-verification.agendamcp.dpdns.org','agent_output_verification'],['https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev','agenda'],[origin,'agent_output_verification']]){
      assert.equal((await request(path,'GET',{AGENT_PROFILE:profile},host)).status,404);
    }
  }
  const slash=await request(REPORT_RECONCILIATION_PATH+'/?ref=demo','GET');
  assert.equal(slash.status,308);assert.equal(slash.headers.get('location'),origin+REPORT_RECONCILIATION_PATH+'?ref=demo');
});

test('canonical home, project directory, sitemap, catalog and guide discover the local page without claiming a paid API',async()=>{
  const home=await (await request('/overview')).text();
  assert.match(home,/href="\/report-evidence-reconciliation">Compare report and source CSVs free/);
  const dir=await (await request('/project-directory')).text();
  assert.match(dir,/href="\/report-evidence-reconciliation"/);
  const xml=await (await request('/sitemap.xml')).text();
  assert.equal(xml.split('<loc>'+origin+REPORT_RECONCILIATION_PATH+'</loc>').length,2);
  assert.ok(!xml.includes(REPORT_RECONCILIATION_DOWNLOAD_PATH));
  const catalog=await (await request('/.well-known/ai-catalog.json')).json();
  const entries=catalog.entries.filter(item=>item.url===origin+REPORT_RECONCILIATION_PATH||item.url===origin+REPORT_RECONCILIATION_DOWNLOAD_PATH);
  assert.equal(entries.length,2);assert.ok(entries.every(entry=>entry.type==='text/html'));
  assert.match(entries[0].description,/Not a hosted evaluation/);
  const guide=await (await request('/llms.txt')).text();
  assert.ok(guide.includes(origin+REPORT_RECONCILIATION_PATH));assert.match(guide,/No upload, hosted call, wallet, payment/);
  const otherHost='https://output-verification.agendamcp.dpdns.org';
  const specialized={AGENT_PROFILE:'agent_output_verification'};
  for(const path of ['/sitemap.xml','/.well-known/ai-catalog.json','/llms.txt']){
    const text=await (await request(path,'GET',specialized,otherHost)).text();
    assert.ok(!text.includes(REPORT_RECONCILIATION_PATH),path);
  }
});
