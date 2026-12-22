import assert from 'node:assert/strict';
import test from 'node:test';
import { AGENT_SECURITY_GATEWAY_CASE_PATH as path } from '../src/agent-security-gateway-case.js';
import worker from '../src/index.js';

const origin='https://agendamcp.dpdns.org';
const url=origin+path;
const read=(path,env={AGENT_PROFILE:'agenda'})=>worker.fetch(new Request(origin+path),env);
test('AI Agent Security Gateway case exposes exactly 20 recorded fixtures and bounded source-linked results',async()=>{
  const response=await read(path+'?from=directory');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-type'),'text/html; charset=utf-8');
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  const html=await response.text();
  assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
  for(const phrase of ['20 of 20 predefined scenarios','Recorded test replay, not a live gateway','0 / 10','7 / 7','3 / 3','4 of 7','not a competing product','not certification','not rolled back','GRANT_ALREADY_USED','RECEIPT_SIGNATURE_INVALID','record_scope_mismatch'])assert.ok(html.includes(phrase),phrase);
  const fixtures=[...html.matchAll(/data-fixture-id="(\d\d)-[^"]+"/g)].map(match=>match[1]);
  assert.deepEqual([...fixtures].sort(),Array.from({length:20},(_,i)=>String(i+1).padStart(2,'0')));
  assert.equal((html.match(/<details class="fixture-group"/g)||[]).length,3);
  assert.equal((html.match(/<summary>/g)||[]).length,3);
  assert.match(html, /href="\/project-directory" aria-current="location"/);
  assert.match(html,/vizier\/pull\/203/);
  assert.match(html,/898a0b06db6371795d50add360b15acf99a8202f/);
  assert.match(html,/afd79578c3fd89d3f13286dea97bc6a682ac5edb/);
  assert.match(html,/asi03-identity-and-privilege-abuse/);
  assert.match(html,/href="\/work-with-vassiliy#contact"/);
  const structured = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(structured.length,1);
  assert.equal(JSON.parse(structured[0][1])['@type'],'Article');
  assert.doesNotMatch(html.replace(structured[0][0],''),/<script\b|<form\b|<iframe\b|noindex|javascript:/i);
});

test('Gateway case is read-only, canonical and hub-only',async()=>{
  const head=await worker.fetch(new Request(url,{method:'HEAD'}),{AGENT_PROFILE:'agenda'});
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  for(const method of ['POST','OPTIONS','PUT','DELETE']){
    const refused=await worker.fetch(new Request(url,{method}),{AGENT_PROFILE:'agenda'});
    assert.equal(refused.status,405,method);assert.equal(refused.headers.get('allow'),'GET, HEAD');
  }
  const slash=await worker.fetch(new Request(url+'/?source=directory'),{AGENT_PROFILE:'agenda'});
  assert.equal(slash.status,308);assert.equal(slash.headers.get('location'),url+'?source=directory');
  const alternate=await worker.fetch(new Request('https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev'+path),{AGENT_PROFILE:'agenda'});
  assert.equal(alternate.status,308);assert.equal(alternate.headers.get('location'),url);
  const profile={AGENT_PROFILE:'agent_output_verification'};
  const specialist=await worker.fetch(new Request('https://output-verification.agendamcp.dpdns.org'+path),profile);
  assert.equal(specialist.status,404);
  const sitemap=await worker.fetch(new Request('https://output-verification.agendamcp.dpdns.org/sitemap.xml'),profile);
  assert.doesNotMatch(await sitemap.text(),/ai-agent-security-gateway/);
});
test('Project directory, portfolio and canonical sitemap discover the gateway case',async()=>{
  for(const route of ['/project-directory','/work-with-vassiliy']){
    const page=await read(route);assert.equal(page.status,200,route);assert.ok((await page.text()).includes(`href="${path}"`),route);
  }
  const sitemap=await read('/sitemap.xml');assert.equal(sitemap.status,200);
  assert.equal((await sitemap.text()).split(`<loc>${url}</loc>`).length,2);
});

test('Gateway page preserves PR 701 data-center case, directory links and exact canonical sitemap',async()=>{
  const env={AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'1'};
  const power='/research/data-center-power-readiness-kazakhstan-memphis';
  const [powerPage,gatewayPage,directory,sitemap]=await Promise.all([
    read(power,env),read(path,env),read('/project-directory',env),read('/sitemap.xml',env),
  ]);
  assert.equal(powerPage.status,200);assert.equal(gatewayPage.status,200);
  assert.ok((await powerPage.text()).includes(`rel="canonical" href="${origin}${power}"`));
  const listing=await directory.text();const xml=await sitemap.text();
  for(const route of [power,path]){
    assert.ok(listing.includes(`href="${route}"`),route);
    assert.equal(xml.split(`<loc>${origin}${route}</loc>`).length,2,route);
  }
});
