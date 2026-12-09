import assert from 'node:assert/strict';
import test from 'node:test';
import {handleRequest} from '../src/index.js';
import {handleResearch} from "../src/research-http.js";

const origin = 'https://agendamcp.dpdns.org';
const cases = [
  '/research/kazakhstan-china-border-crossing-times',
  '/research/ecmr-d25a-handoff',
  '/research/aktau-port-financing',
  '/research/mointy-kyzylzhar-railway',
];
const dataPath = cases[0] + '.json';
const manifest = '/.well-known/corridor-research.json';
const request = (path, env={}, host=origin) =>
  handleRequest(new Request(host+path,{headers:{accept:'text/html'}}),env);

test('published evidence cases have canonical HTML, visible entry points and read-only catalog entries', async () => {
  const env = {AGENT_PROFILE:'agenda', RESEARCH_ENABLED:'1'};
  const [directory, research, guide, sitemap, catalog, data] = await Promise.all([
    request('/project-directory',env).then(r=>r.text()),
    handleResearch(new Request(origin+'/research'),env).then(r=>r.text()),
    request('/llms.txt',env).then(r=>r.text()),
    request('/sitemap.xml',env).then(r=>r.text()),
    request('/.well-known/ai-catalog.json',env).then(r=>r.json()),
    request(dataPath,env),
  ]);
  for (const path of cases) {
    for (const html of [directory,research]) assert.ok(html.includes(`href="${path}"`),path);
    assert.ok(guide.includes(`](${origin}${path})`),path);
    assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`),path);
    const response = await request(path,env);
    assert.equal(response.status,200,path);
    assert.ok((await response.text()).includes(`rel="canonical" href="${origin}${path}"`),path);
    const item = catalog.entries.find(x=>x.url===origin+path);
    assert.equal(item?.type,'text/html');
    assert.deepEqual(item?.capabilities,['read-public-case']);
    assert.ok(item.representativeQueries.length > 0);
  }
  assert.ok(research.indexOf('id="published-cases"') < research.indexOf('id="research"'));
  assert.match(guide,/case studies \(read only\)/);
  assert.ok(guide.includes(origin+dataPath));
  assert.equal(data.status,200);
  assert.match(data.headers.get('content-type'), /^application\/json/);
  assert.ok(catalog.entries.some(x=>x.url===origin+dataPath && x.type==='application/json'));
  assert.ok(guide.includes(origin+manifest));
  assert.match(guide,/not a lookup service/);
});

test('specialists and disabled research do not advertise a nonexistent research job route', async () => {
  const disabled = await request('/llms.txt',{AGENT_PROFILE:'agenda'}).then(r=>r.text());
  assert.ok(disabled.includes(origin+cases[0]));
  assert.ok(!disabled.includes(manifest));
  const host = 'https://output-verification.agendamcp.dpdns.org';
  const env = {AGENT_PROFILE:'agent_output_verification',RESEARCH_ENABLED:'1'};
  const specialist = await request('/.well-known/ai-catalog.json',env,host).then(r=>r.json());
  assert.ok(!specialist.entries.some(x=>x.capabilities?.includes('read-public-case')));
});
