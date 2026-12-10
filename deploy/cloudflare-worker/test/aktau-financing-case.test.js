import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { AKTAU_FINANCING_CASE_PATH as path } from '../src/aktau-financing-case.js';

const root = 'https://agendamcp.dpdns.org';
const get = (suffix, method='GET', origin=root, env={}) => handleRequest(new Request(origin+suffix,{method}),env);

test('Aktau case exposes primary sources, qualified arithmetic and a public inquiry link', async () => {
  const response=await get(path);
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/^text\/html/);
  const html=await response.text();
  for(const token of [root+path,'€55m − €35m − €10m','not proof of a funding shortfall',
    'psd/53786.html','BDSM2516w.pdf#page=7','berths 3 and 12','two ship-to-shore cranes','€10.4 million','describes this contribution as within the €35 million loan','24570098','applicable taxes (including VAT)','private working papers','mailto:', 'Vassiliy Lakhonin'])
    assert.ok(html.includes(token),token);
  assert.ok(html.includes(`rel="canonical" href="${root}${path}"`));
  const article=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  assert.equal(article['@type'],'Article');
  assert.equal(article.citation.length,5);
  for(const host of ['www.ebrd.com','www.eeas.europa.eu','railways.kz','ecepp.ebrd.com'])
    assert.ok(article.citation.some(url=>new URL(url).hostname===host),host);
  assert.doesNotMatch(html,/corridor-bankability-analyst|bankability-screen\.md|claim-ledger\.md|review-record\.md|€9[.,]6m/);
  assert.equal(article.author.url,root+'/work-with-vassiliy');
  assert.equal((await get(path,'HEAD')).status,200);
  assert.equal(await (await get(path,'HEAD')).text(),'');
  assert.equal((await get(path+'/?via=example')).headers.get('location'),root+path+'?via=example');
  assert.equal((await get(path,'GET','https://output-verification.agendamcp.dpdns.org',{AGENT_PROFILE:'agent_output_verification'})).status,404);
});

test('Aktau case is reachable through public portfolio, directory, sitemap and llms guide', async () => {
  const bodies=await Promise.all(['/work-with-vassiliy','/project-directory','/sitemap.xml','/llms.txt'].map(async u=>(await get(u)).text()));
  for(const html of bodies) assert.ok(html.includes(path));
});
