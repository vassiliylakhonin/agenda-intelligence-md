import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {handleResearch} from '../src/research-http.js';
import {CORRIDOR_EXPOSURE_PATH as path, CORRIDOR_EXPOSURE_TITLE as title} from '../src/central-asia-corridor-exposure-case.js';

const origin = 'https://agendamcp.dpdns.org';
const env = {AGENT_PROFILE:'agenda', RESEARCH_ENABLED:'1'};
const read = (route, options={}) => handleRequest(new Request(origin+route, options),env);

test('corridor exposure case is canonical, searchable and numerically bounded', async () => {
  const res = await read(path,{headers:{'user-agent':'Googlebot'}});
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type'),/^text\/html/);
  assert.doesNotMatch(res.headers.get('x-robots-tag')??'',/noindex/);
  const html=await res.text();
  assert.ok(html.includes('<h1>'+title+'</h1>'));
  assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'));
  assert.match(html,/\$5\.221bn/);
  assert.match(html,/9\.0×/);
  assert.match(html,/\$578m/);
  assert.match(html,/\$261\.05m/);
  assert.match(html,/\$522\.10m/);
  assert.match(html,/\$1044\.20m/);
  assert.match(html,/not a finding that Kazakhstan has already lost transit traffic/);
  assert.match(html,/review required/);
  assert.match(html,/not freight costs, economic losses/);
  assert.match(html,/printed pages 114–115/);
  const article = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  assert.equal(article.headline,title);
  assert.equal(article.url,origin+path);
  assert.equal(article.inLanguage,'en');
  assert.equal((await read(path,{method:'HEAD'})).status,200);
  assert.equal(await (await read(path,{method:'HEAD'})).text(),'');
  const trail = await read(path+'/?ref=case'); assert.equal(trail.status,308);
  assert.equal(trail.headers.get('location'),origin+path+'?ref=case');
  assert.equal((await read(path,{method:'POST'})).status,405);
});

test('read-only case appears in human and machine discovery, not as a specialist tool', async () => {
  for (const route of ['/','/project-directory','/llms.txt','/sitemap.xml']) {
    const res=await read(route,{headers:{accept:'text/html'}}); assert.equal(res.status,200);
    assert.ok((await res.text()).includes(path),route);
  }
  const research=await handleResearch(new Request(origin+'/research'),env);
  assert.ok((await research.text()).includes(path));
  const catalog=await (await read('/.well-known/ai-catalog.json')).json();
  const entry=catalog.entries.find(x=>x.url===origin+path);
  assert.deepEqual(entry?.capabilities,['read-public-case']);
  assert.equal(entry.type,'text/html');
  const other=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org'+path),{AGENT_PROFILE:'agent_output_verification'});
  assert.equal(other.status,404);
  const oai=await read(path,{headers:{'user-agent':'OAI-SearchBot'}});
  assert.equal(await oai.text(),await (await read(path,{headers:{'user-agent':'Googlebot'}})).text());
  for (const href of ['/corridor-bankability-screener','/research/north-south-rail-evidence','/research/aktau-port-financing','/research/kazakhstan-china-border-crossing-times','/work-with-vassiliy']) {
    const target=await read(href,{headers:{accept:'text/html'}}); assert.equal(target.status,200,href);
  }
});
