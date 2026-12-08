import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { ECMR_CASE_PATH } from '../src/ecmr-d25a-case.js';
const origin='https://agendamcp.dpdns.org';
const req=(path,method='GET')=>handleRequest(new Request(origin+path,{method}),{AGENT_PROFILE:'agenda'});
test('eCMR page has explicit provenance, replay link and claim limits',async()=>{
  const r=await req(ECMR_CASE_PATH); assert.equal(r.status,200);
  const html=await r.text();
  for(const s of ['canonical','Vassiliy Lakhonin','100.D25A','18 synthetic handoffs','does not establish legal compliance','examples/ecmr-d25a-handoff','/work-with-vassiliy#freight-handoff-review']) assert.ok(html.includes(s),s);
  const head=await req(ECMR_CASE_PATH,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
  const redirect=await req(ECMR_CASE_PATH+'/?s=example');assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+ECMR_CASE_PATH+'?s=example');
});
test('eCMR page is in portfolio, directory and sitemap',async()=>{
 for(const path of ['/work-with-vassiliy','/project-directory','/sitemap.xml']) {
   const r=await req(path);assert.equal(r.status,200);assert.ok((await r.text()).includes(ECMR_CASE_PATH));
 }
});
