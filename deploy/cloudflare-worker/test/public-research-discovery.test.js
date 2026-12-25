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
  '/research/data-center-power-readiness-kazakhstan-memphis',
  '/research/north-south-rail-evidence',
  '/research/copper-shipment-evidence',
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

test('MCP fleet and manifest lead to the canonical read-only case catalog, not a tool call', async () => {
  async function rpc(method, params) {
    const res = await handleRequest(new Request(origin + '/mcp/agent', {
      method: 'POST',
      headers: {'content-type':'application/json', accept:'application/json, text/event-stream'},
      body: JSON.stringify({jsonrpc:'2.0', id:1, method, params}),
    }), {AGENT_PROFILE:'agenda'});
    assert.equal(res.status,200);
    const body = await res.json();
    assert.ok(!body.error, JSON.stringify(body.error));
    return body.result;
  }
  const result = await rpc('tools/call', {name:'fleet_directory', arguments:{}});
  const linked = result.structuredContent.public_research;
  assert.equal(result.isError, false);
  assert.deepEqual(JSON.parse(result.content[0].text).public_research, linked);
  assert.deepEqual(linked, {
    directory_url: origin + '/project-directory#featured-cases',
    catalog_url: origin + '/.well-known/ai-catalog.json',
    catalog_capability: 'read-public-case',
    access: 'read-only',
  });
  const resource = await rpc('resources/read', {uri:'agenda://manifest'});
  assert.deepEqual(JSON.parse(resource.contents[0].text).public_research, linked);
  const list = await rpc('tools/list', {});
  assert.ok(!list.tools.some(tool => tool.name.includes('mointy')), 'Article is not a tool');
  const directory = await request(new URL(linked.directory_url).pathname,{AGENT_PROFILE:'agenda'});
  assert.match(await directory.text(),/id="featured-cases"/);
});

test('home offers direct descriptive crawl links and both named cases have consistent indexable HTML', async () => {
  const env = {AGENT_PROFILE:'agenda'};
  const home = await request('/',env).then(r=>r.text());
  const list = home.match(/<section class="home-research"[\s\S]*?<\/section>/)?.[0];
  assert.ok(list);
  for (const path of cases) assert.ok(list.includes(`href="${path}"`),path);
  const expectations = [
    [cases[0], /Kazakhstan–China border crossing times: CAREC data/, /22\.0 hours at Nur Zholy/, /historical checkpoint averages/],
    [cases[1], /eCMR D25A XML validation: what a freight handoff can lose/, /electronic road consignment note \(eCMR\)/, /synthetic XML handoffs/],
  ];
  for (const [path, title, queryAnswer, qualifier] of expectations) {
    assert.match(list,title);
    const responses = await Promise.all(['Googlebot','OAI-SearchBot'].map(userAgent=>handleRequest(
      new Request(origin+path,{headers:{'user-agent':userAgent}}),env)));
    for(const response of responses) {
      assert.equal(response.status,200);
      assert.match(response.headers.get('content-type'),/^text\/html/);
      assert.doesNotMatch(response.headers.get('x-robots-tag')??'',/noindex|none/i);
    }
    const [google, oai] = await Promise.all(responses.map(r=>r.text()));
    assert.equal(google,oai);
    assert.doesNotMatch(google,/<meta[^>]+(?:noindex|name="robots")/i);
    assert.ok(google.includes(`rel="canonical" href="${origin}${path}"`));
    assert.match(google.match(/<h1>(.*?)<\/h1>/)?.[1]??'', title);
    assert.match(google,queryAnswer);
    assert.match(google,qualifier);
  }
});

test('data-center case is evidence-only and isolated to Agenda HTML routes', async () => {
  const path = cases[4];
  const env = {AGENT_PROFILE:'agenda'};
  const res = await request(path,env);
  assert.equal(res.status,200);
  const html = await res.text();
  assert.match(html,/REVIEW REQUIRED for both evidence packets/);
  assert.match(html,/not a readiness score/);
  assert.match(html,/Colossus II at Tulane Road/);
  assert.match(html,/57dcb986c1fbb895241080be0ccd415ecb0339e6\/examples\/data-center-power-readiness/);
  assert.equal((html.match(/<li class="criterion">/g) || []).length,8);
  assert.equal((html.match(/<dt>Still needed<\/dt>/g) || []).length,8);
  assert.match(html,/<html lang="en">/);
  assert.match(html,/<a class="skip" href="#main-content">/);
  for (const id of ['criteria','reproduce','sources']) assert.ok(html.includes('id="'+id+'"'));
  assert.match(html,/https:\/\/www.gov.kz\/org\/maidd\/press\/news\/details\/1214392/);
  assert.match(html,/https:\/\/www.mlgw.com\/images\/content\/files\/pdf\/new\/5-5-25/);
  const head = await handleRequest(new Request(origin+path,{method:'HEAD'}),env);
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
  const trailing = await request(path+'/?source=test',env);
  assert.equal(trailing.status,308);
  assert.equal(trailing.headers.get('location'),origin+path+'?source=test');
  const post = await handleRequest(new Request(origin+path,{method:'POST'}),env);
  assert.equal(post.status,405);
  const specialist = await request(path,{AGENT_PROFILE:'agent_output_verification'},'https://output-verification.agendamcp.dpdns.org');
  assert.equal(specialist.status,404);
  const list = await handleRequest(new Request(origin+'/mcp/agent',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})}),env);
  assert.ok(!(await list.json()).result.tools.some(tool=>tool.name.includes('data_center_power')));
});
