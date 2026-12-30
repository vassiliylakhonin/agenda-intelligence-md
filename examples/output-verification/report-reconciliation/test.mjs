import test from 'node:test';import assert from 'node:assert/strict';import {parseCsv,reconcile,toCsv} from './reconcile.mjs';
const h='metric_id,period,scope,unit,value,reference\n';const csv=(...r)=>h+r.join('\n');const d='participants,Q4,Central Asia,people,120,report p7',s='participants,Q4,Central Asia,people,102,partner ledger R13';
const run=(a=d,b=s)=>reconcile(csv(a),csv(b));
test('numeric difference and proposed value, not auto approval',()=>{const r=run();assert.equal(r.rows[0].delta,'18');assert.equal(r.rows[0].suggested_value,'102');assert.equal(r.summary.authorization_granted,false)});
test('exact decimal matching',()=>assert.equal(run('m,Q4,x,USD,0.100,a','m,Q4,x,USD,0.1,b').rows[0].status,'match'));
test('negative exact delta',()=>assert.equal(run('m,Q4,x,USD,-0.01,a','m,Q4,x,USD,0.02,b').rows[0].delta,'-0.03'));
test('wrong period not matched',()=>assert.equal(run(d,s.replace('Q4','Q3')).rows[0].status,'missing_source'));
test('wrong scope not matched',()=>assert.equal(run(d,s.replace('Central Asia','Kazakhstan')).rows[0].status,'missing_source'));
test('unit mismatch never guessed',()=>{let x=run(d,s.replace('people','households')).rows[0];assert.equal(x.status,'unit_mismatch');assert.equal(x.suggested_value,'')});
test('duplicate source remains ambiguous',()=>{let r=reconcile(csv(d),csv(s,s));assert.equal(r.rows[0].status,'ambiguous_source');assert.equal(r.rows[0].delta,'')});
test('duplicate draft remains unresolved',()=>assert.equal(reconcile(csv(d,d),csv(s)).rows[1].status,'duplicate_draft'));
test('source only count',()=>assert.equal(reconcile(csv(d),csv(s,'other,Q4,x,USD,1,book')).summary.source_only_rows,1));
test('quoted multiline records',()=>assert.equal(parseCsv(csv('m,Q1,x,USD,1,"source, with\nnewline"'))[0].reference,'source, with\nnewline'));
test('formula safe CSV',()=>assert.ok(toCsv(run(d,s.replace('partner ledger R13','=1+1'))).includes("'=1+1")));
test('reject ambiguous grouped decimals',()=>assert.throws(()=>run('m,Q4,x,USD,"1,000",a','m,Q4,x,USD,1000,b')));
test('reject unknown headers',()=>assert.throws(()=>parseCsv('x,y\n1,2')));
test('reject unclosed quote',()=>assert.throws(()=>parseCsv(csv('m,Q4,x,USD,1,"oops'))));
test('reject malformed numbers',()=>assert.throws(()=>run('m,Q4,x,USD,NaN,a','m,Q4,x,USD,0,b')));
test('zero included',()=>assert.equal(run('m,Q4,x,USD,0,a','m,Q4,x,USD,0,b').rows[0].status,'match'));
test('no source authenticity claim',()=>assert.equal(run().summary.source_authenticity,'not_assessed'));
test('source row trace survives',()=>{const r=run();assert.equal(r.rows[0].source_record,2);assert.equal(r.rows[0].source_reference,'partner ledger R13')});

import {spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=fileURLToPath(new URL('.',import.meta.url));
const cli=fileURLToPath(new URL('cli.mjs',import.meta.url));
const fixtureArgs=[join(root,'draft.csv'),join(root,'sources.csv')];
test('local CLI returns actionable JSON without contacting a service',()=>{
  const result=spawnSync(process.execPath,[cli,...fixtureArgs],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr);
  const r=JSON.parse(result.stdout);
  assert.equal(r.summary.rows_requiring_review,4);
  assert.equal(r.rows.find(row=>row.metric_id==='participants').delta,'18');
  assert.equal(r.rows.find(row=>row.metric_id==='participants').source_reference,'Partner ledger row 13');
  assert.equal(r.summary.human_review_required,true);
  assert.equal(r.summary.authorization_granted,false);
});
test('local CLI CSV export contains actionable source references and conditional values',()=>{
  const result=spawnSync(process.execPath,[cli,...fixtureArgs,'--format','csv'],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/draft_reference,.*source_reference,.*review_action,suggested_value/);
  assert.match(result.stdout,/Partner ledger row 13/);
  assert.match(result.stdout,/value_discrepancy/);
});
test('local CLI invalid CSV exits without emitting false results',()=>{
  const dir=mkdtempSync(join(tmpdir(),'agenda-report-reconciliation-'));
  try{
    const file=join(dir,'invalid.csv');writeFileSync(file,'bad,header\n');
    const result=spawnSync(process.execPath,[cli,file,fixtureArgs[1]],{encoding:'utf8',timeout:5000});
    assert.equal(result.status,2);assert.equal(result.stdout,'');assert.match(result.stderr,/Expected header/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('empty draft is not presented as a successful report check',()=>assert.throws(()=>reconcile(h,csv(s))));
test('unmatched source records retain record-level audit context',()=>{
  const r=reconcile(csv(d),csv(s,'other,Q4,x,USD,1,book row 42'));
  assert.equal(r.source_only[0].reference,'book row 42');assert.equal(r.source_only[0].record,3);
});
test('browser artifact is standalone and uses the same engine in its actual inline script',()=>{
  const html=readFileSync(join(root,'report-reconciliation.html'),'utf8');
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script[^>]+src=|<form[^>]+action=/i);
  const code=html.split('<script>')[1].split('</script>')[0];
  // Run the real browser script with a minimal DOM and no network capabilities.
  const nodes=new Map();
  function node(){return {value:'',textContent:'',disabled:false,children:[],replaceChildren(){this.children=[]},append(x){this.children.push(x)},click(){this.onclick?.()}};}
  const dom={getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},createElement(){return node();}};
  const context=vm.createContext({document:dom,console});
  vm.runInContext(code,context,{timeout:2500});
  nodes.get('run').click();
  assert.match(nodes.get('status').textContent,/4 of 5 rows require attention/);
  assert.equal(nodes.get('csv').disabled,false);
  assert.equal(nodes.get('table').children.length,6);
  const firstRow=nodes.get('table').children[1].children.map(cell=>cell.textContent);
  assert.ok(firstRow.includes('18'));assert.ok(firstRow.includes('Partner ledger row 13'));
  nodes.get('draft').value='malformed';nodes.get('draft').oninput();nodes.get('run').click();
  assert.equal(nodes.get('csv').disabled,true);assert.match(nodes.get('status').textContent,/Expected header/);
});
test('browser artifact has not diverged from the tested engine',()=>{
  const build=fileURLToPath(new URL('build-browser.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[build,'--check'],{encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr);
});

test('fixed scope-decoy replay matches the reviewed snapshot without authorizing release',()=>{
  const replay=fileURLToPath(new URL('../scope-decoy-audit/replay.mjs',import.meta.url));
  const expected=readFileSync(new URL('../scope-decoy-audit/expected.json.txt',import.meta.url),'utf8');
  for(let i=0;i<2;i++){
    const run=spawnSync(process.execPath,[replay],{encoding:'utf8',timeout:5000});
    assert.equal(run.status,0,run.stderr);
    assert.equal(run.stdout,expected);
    const result=JSON.parse(run.stdout);
    assert.equal(result.synthetic,true);
    assert.equal(result.cases,12);
    assert.equal(result.decoys,10);
    assert.equal(result.prose_decoys_flagged,5);
    assert.equal(result.prose_decoys_no_findings_human_review,5);
    assert.equal(result.mapped_decoys_flagged,10);
    assert.equal(result.valid_controls_match,2);
    assert.equal(result.automatic_releases,0);
    assert.ok(result.result.every(row=>row.human_review_required===true && row.authorization_granted===false));
  }
});
