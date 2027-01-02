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
  assert.match(first, /data-portfolio-action="ecmr_review_email_click"[^>]*>Request a quote for one eCMR exchange<\/a>/);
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
  assert.match(ecmr, /class="byline">By <a rel="author" href="\/work-with-vassiliy">Vassiliy Lakhonin/);
});

test('both eCMR case quote links open the same scoped email without a site detour', async () => {
  const html = await (await req(ECMR_CASE_PATH)).text();
  const quotes = [...html.matchAll(/data-portfolio-action="ecmr_review_email_click" href="([^"]+)">Request a quote for one eCMR exchange<\/a>/g)];
  assert.equal(quotes.length, 2);
  assert.equal(quotes[0][1], quotes[1][1]);
  assert.match(quotes[0][1], /^mailto:.*Sender%20and%20receiver%20formats/);
});

test('donor report scope, public sample and quote are reachable together', async () => {
  const html = await (await req('/work-with-vassiliy')).text();
  assert.match(html, /href="#donor-report-qa">Check figures in a donor report/);
  const donor = html.match(/<section[^>]*aria-labelledby="donor-report-qa"[\s\S]*?<\/section>/)?.[0];
  assert.ok(donor);
  for (const expected of ['10–20 agreed', '2,058 people', '1,763', 'March 2024',
    'not a client audit', 'Pricing on request', 'email_donor_review', 'No upload or attachments',
    'mongolia-water-compact-kpi-q12.pdf', 'mcc-program-data-fy24q2']) {
    assert.ok(donor.includes(expected), expected);
  }
  assert.ok(donor.indexOf('donor-report-sample') < donor.indexOf('email_donor_review'));
});

test('worked transport sample distinguishes source metadata and document identity on the existing public page',async()=>{
  const html=await(await req(ECMR_CASE_PATH)).text();
  const section=html.match(/<section id="worked-transport-data-review"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.equal(html.match(/id="worked-transport-data-review"/g)?.length,1);
  for(const phrase of ['120 tonnes','comparable_metadata_in_scope','SUPPORTED','coverage.mismatch:src-api',
    'edition.mismatch:src-api','1,502 KGM and 32 packages','DEMO-001','DEMO-DIFFERENT','document.receiver.identity_mismatch',
    'separate synthetic fixtures','not one actual shipment','XSD validity, authority clearance or delivery',
    '38b4a770b91c2e87b3198118047d797ae2ba9d87/examples/corridor-observation-comparison',
    '38b4a770b91c2e87b3198118047d797ae2ba9d87/examples/ecmr-d25a-handoff/ACCEPTANCE.md']) assert.ok(section.includes(phrase),phrase);
  assert.doesNotMatch(section,/<(?:form|input|button|script|iframe)\b/i);
  const selected=await(await req('/selected-work')).text();
  assert.match(selected,/href="\/research\/ecmr-d25a-handoff#worked-transport-data-review"/);
});
