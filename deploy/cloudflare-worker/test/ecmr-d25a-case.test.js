import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { ECMR_CASE_PATH } from '../src/ecmr-d25a-case.js';
const origin='https://agendamcp.dpdns.org';
const req=(path,method='GET')=>handleRequest(new Request(origin+path,{method}),{AGENT_PROFILE:'agenda'});
test('eCMR page has explicit provenance, replay link and claim limits',async()=>{
  const r=await req(ECMR_CASE_PATH); assert.equal(r.status,200);
  const html=await r.text();
  for(const s of ['canonical','Vassiliy Lakhonin','100.D25A','20 synthetic handoffs','locally supplied eCMR D25A XSD bundle','not a UNECE-published checksum','requires the matching schema archive','does not rerun XSD validation','does not establish legal compliance','Article 6(1)(c)','name and address of the carrier','cmr_e.pdf#page=4','examples/ecmr-d25a-handoff','/work-with-vassiliy#freight-handoff-review']) assert.ok(html.includes(s),s);
  const head=await req(ECMR_CASE_PATH,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
  const redirect=await req(ECMR_CASE_PATH+'/?s=example');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+ECMR_CASE_PATH+'?s=example');
});
test('eCMR page is in portfolio, directory and sitemap',async()=>{
 for(const path of ['/work-with-vassiliy','/project-directory','/sitemap.xml']) {
   const r=await req(path);assert.equal(r.status,200);assert.ok((await r.text()).includes(ECMR_CASE_PATH));
 }
});

test('eCMR public example explains why valid XML can still need line matching review', async () => {
 const html=await (await req(ECMR_CASE_PATH)).text();
 const section=html.match(/<section id="line-matching"[\s\S]*?<\/section>/)?.[0];
 assert.ok(section);
 for(const s of ['equal weights and package counts', 'Both files pass', 'agreed stable line key', 'could not be matched reliably', 'fixtures/equal_mass_reordered_renumbered', 'results.json']) assert.ok(section.includes(s),s);
 assert.match(html, /<dt>11<\/dt>/);
 assert.match(html, /<dt>5<\/dt>/);
 assert.match(html, /<dt>4<\/dt>/);
 assert.match(html, /unchanged control with no agreed line key/);
 assert.match(section, /\/blob\/main\/examples\/ecmr-d25a-handoff\/results\.json/);
});
test('eCMR first screen links the exact carrier-loss pair and a scoped review', async () => {
  const html = await (await req(ECMR_CASE_PATH)).text();
  const first = html.split('<details class="panel replay"')[0];
  assert.ok(first.includes("<title>eCMR XML validation in Kazakhstan: D25A missing carrier example</title>"));
  assert.match(first, /data-portfolio-action="ecmr_review_email_click"[^>]*>Request a comparison of my two eCMR files<\/a>/);
  const sample = first.match(/<p id="ecmr-sample-result"[\s\S]*?<\/p>/)?.[0];
  assert.ok(sample);
  assert.match(sample, /DEMO-CARRIER-013<\/code> to missing/);
  assert.match(sample, /handoff needs review/);
  assert.match(sample, /href="#carrier-evidence"/);
  assert.match(first, /opens email, no file upload/);
  assert.ok(first.indexOf('id="ecmr-review"') < first.indexOf('id="carrier-evidence"'));

  for (const file of ['sender.xml', 'receiver.xml']) {
    assert.match(first, new RegExp('/blob/[a-f0-9]{40}/examples/ecmr-d25a-handoff/fixtures/missing_carrier/' + file));
  }
  for (const value of ['DEMO-CARRIER-013', 'python -m unittest -v test_offline_fixtures.py', 'does not rerun XSD validation', 'data-portfolio-action="ecmr_review_email_click"', 'No attachments in the first email.']) {
    assert.ok(first.includes(value), value);
  }
});

test('portfolio separates programme hiring and freight review and names the case reviewer', async () => {
  const page = await req('/work-with-vassiliy');
  assert.equal(page.status, 200);
  const html = await page.text();
  const hiring = html.match(/<section[^>]*aria-labelledby="programme-mel"[\s\S]*?<\/section>/)?.[0];
  const freight = html.match(/<section[^>]*aria-labelledby="freight-handoff-review"[\s\S]*?<\/section>/)?.[0];
  assert.ok(hiring && freight);
  for (const value of ['five Central Asian countries', 'across four', 'more than 15', 'remote roles', 'Programme%20management%20or%20MEL%20opportunity']) {
    assert.ok(hiring.includes(value), value);
  }
  assert.match(freight, /eCMR%20exchange%20acceptance%20review/);
  assert.match(freight, /ecmr-d25a-handoff#carrier-evidence/);
  const ecmr = await (await req(ECMR_CASE_PATH)).text();
  assert.match(ecmr, /class="byline">By <a href="\/work-with-vassiliy#freight-handoff-review">Vassiliy Lakhonin/);
});
