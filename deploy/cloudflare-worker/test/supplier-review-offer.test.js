import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {handleRequest} from '../src/index.js';
import {SUPPLIER_REVIEW_SAMPLE,supplierScopeMailto} from '../src/supplier-review-offer.js';
import {WORKED_EXAMPLES} from '../src/worked-examples.js';
const origin='https://example.test';
const headers={'x-client-id':'agenda-owner-supplier-review-offer'};
test('all existing profiles serve a bounded offer and consistent synthetic sample without upload or checkout',async()=>{
  for(const profile of Object.keys(WORKED_EXAMPLES)) {
    const env={AGENT_PROFILE:profile};
    const response=await handleRequest(new Request(origin+'/supplier-review',{headers}),env);
    assert.equal(response.status,200,profile);
    const html=await response.text();
    for(const term of ['99 USD','five files','20 pages','ten stated claims','written quote','Synthetic example','R1','R2','1m/2m','authorization granted: false']) {
      assert.ok(html.includes(term),term);
    }
    assert.match(html,/One revision/);assert.match(html,/before paying/);
    assert.match(html,/<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/supplier-review">/);
    assert.match(html,/<section id="supplier-sample"/);
    assert.match(html,/<section id="supplier-quote"/);
    assert.match(html,/<script src="\/supplier-review\.js" defer>/);
    assert.doesNotMatch(html,/<iframe|<input[^>]+type="file"|<form[^>]+action=/i);
    assert.match(response.headers.get('content-security-policy'),/default-src 'none'.*script-src 'self'.*form-action 'none'/);
    const md=await handleRequest(new Request(origin+'/supplier-review/sample.md',{headers}),env);
    assert.match(md.headers.get('content-type'),/^text\/markdown/);
    assert.equal(await md.text(),SUPPLIER_REVIEW_SAMPLE);
    for(const id of ['S1','S2','S3','C1','C2','C3','C4','R1','R2']) assert.ok(SUPPLIER_REVIEW_SAMPLE.includes(id));
    assert.match(SUPPLIER_REVIEW_SAMPLE,/gap remains open/);
    assert.match(SUPPLIER_REVIEW_SAMPLE,/not been accepted by a customer reviewer/);
  }
});
test('offer routes implement GET/HEAD only and a scope draft never preattaches dossier contents',async()=>{
  for(const path of ['/supplier-review','/supplier-review/sample.md','/supplier-review.js']) {
    const head=await handleRequest(new Request(origin+path,{method:'HEAD',headers}),{});
    assert.equal(head.status,200);assert.equal(await head.text(),'');
    const post=await handleRequest(new Request(origin+path,{method:'POST',headers}),{});
    assert.equal(post.status,405);assert.equal(post.headers.get('allow'),'GET, HEAD');
  }
  const draft=new URL(supplierScopeMailto());
  assert.equal(draft.protocol,'mailto:');
  assert.match(draft.searchParams.get('body'),/no confidential documents yet/);
  assert.doesNotMatch(draft.searchParams.get('body'),/Example Components|S1|attachment=/);
});

test('quote form creates a local editable email draft with no network call', async () => {
  const script = await handleRequest(new Request(origin+'/supplier-review.js',{headers}), {});
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  const fields = { task:'Compare a certificate with the questionnaire', volume:'3 files, 12 pages', deadline:'Friday' };
  const ids = ['supplier-quote-form','supplier-quote-draft','supplier-quote-message','supplier-send-email',
    'supplier-quote-status','supplier-copy-quote'];
  const elements = Object.fromEntries(ids.map(id => [id,{hidden:true, addEventListener(event,fn){this[event]=fn;},focus(){},select(){}}]));
  elements['supplier-quote-form'].elements = {task:{focus(){}}};
  let copied;
  vm.runInNewContext(await script.text(),{
    document:{getElementById:id=>elements[id]},
    FormData:class { get(name){return fields[name];} },
    navigator:{clipboard:{async writeText(content){copied=content;}}},
    fetch(){assert.fail('Preparing a draft should make no network request');}
  });
  assert.equal(elements['supplier-quote-form'].hidden,false);
  const event = {preventDefault(){}};
  elements['supplier-quote-form'].submit(event);
  const draft = new URL(elements['supplier-send-email'].href);
  assert.equal(draft.protocol,'mailto:');
  assert.match(draft.searchParams.get('body'), /Task and decision: Compare a certificate with the questionnaire\nApproximate number of files and pages: 3 files, 12 pages\nDesired deadline: Friday/);
  assert.equal(elements['supplier-quote-draft'].hidden,false);
  await elements['supplier-copy-quote'].click();
  assert.equal(copied,draft.searchParams.get('body'));
});
