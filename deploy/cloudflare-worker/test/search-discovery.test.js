import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';

const aliases = [
  ['https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev', 'https://agendamcp.dpdns.org'],
  ['https://corridor-sanctions-assistant-a2a.vassiliy-lakhonin.workers.dev', 'https://corridor-sanctions-assistant.agendamcp.dpdns.org'],
  ['https://middle-corridor-deal-risk-gate-a2a.vassiliy-lakhonin.workers.dev', 'https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org']
];
const html = { accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' };
const probe = (url, options = {}) => handleRequest(new Request(url, options));

test('known legacy HTML home redirects keep the exact query and canonical targets serve GET/HEAD', async () => {
  const query = '?utm_source=bing%20search&code=%2F&code=other';
  for (const [oldOrigin, canonical] of aliases) {
    for (const method of ['GET', 'HEAD']) {
      const response = await probe(oldOrigin + '/' + query, { method, headers: html });
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), canonical + '/' + query);
      assert.equal(response.headers.get('vary'), 'Accept');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(await response.text(), '');
      const target = await probe(response.headers.get('location'), { method, headers: html });
      assert.equal(target.status, 200);
      assert.equal(target.headers.get('location'), null);
      assert.match(target.headers.get('content-type'), /^text\/html/);
      if (method === 'HEAD') assert.equal(await target.text(), '');
      else assert.match(await target.text(), /<!doctype html>/i);
    }
  }
});

test('redirect leaves JSON health, A2A/MCP, other hosts and refused HTML unchanged', async () => {
  for (const [oldOrigin] of aliases) {
    for (const headers of [{}, { accept: '*/*' }, { accept: 'application/json' }]) {
      const response = await probe(oldOrigin + '/', { headers });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('location'), null);
      assert.equal((await response.json()).ok, true);
    }
    assert.equal((await probe(oldOrigin + '/', { headers: { accept: 'application/json,text/html;q=0' } })).status, 200);
    const health = await probe(oldOrigin + '/health', { headers: html });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).ok, true);
    const mcp = await probe(oldOrigin + '/mcp', { headers: html });
    assert.equal(mcp.status, 200);
    assert.equal(mcp.headers.get('location'), null);
    const card = await (await probe(oldOrigin + '/.well-known/agent-card.json', { headers: html })).json();
    assert.equal(card.supportedInterfaces[0].url, oldOrigin + '/message/send');
    const post = await probe(oldOrigin + '/', { method: 'POST', headers: html, body: 'not-json' });
    assert.equal(post.headers.get('location'), null);
  }
  for (const otherOrigin of [
    'https://preview.vassiliy-lakhonin.workers.dev',
    'https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev.example.test',
    'https://agent-output-verification-a2a.vassiliy-lakhonin.workers.dev'
  ]) {
    const response = await probe(otherOrigin + '/', { headers: html });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
  }
});

test('Bing verification appears exactly once in canonical Agenda home head only', async () => {
  const tag = '<meta name="msvalidate.01" content="EF3FA7F38F3BA2E321E9DFBDC3421257">';
  const root = aliases[0][1];
  const response = await probe(root + '/', { headers: html });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.ok(body.split('</head>', 1)[0].includes(tag));
  assert.equal(body.split(tag).length, 2);
  for (const url of [
    root + '/message/send', root + '/project-directory', aliases[0][0] + '/',
    aliases[1][1] + '/', 'https://output-verification.agendamcp.dpdns.org/'
  ]) {
    assert.doesNotMatch(await (await probe(url, { headers: html })).text(), /msvalidate\.01/);
  }
});

test('official Bing verification XML is a canonical-root GET/HEAD file without Accept negotiation', async () => {
  const path = '/BingSiteAuth.xml';
  const root = aliases[0][1];
  const xml = '<?xml version="1.0"?>\n<users>\n\t<user>EF3FA7F38F3BA2E321E9DFBDC3421257</user>\n</users>\n';
  for (const headers of [{}, { accept: '*/*' }, { accept: 'application/json' }]) {
    const response = await probe(root + path, { headers });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^application\/xml/);
    assert.equal(await response.text(), xml);
  }
  const head = await probe(root + path, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await probe(root + path, { method: 'POST' })).status, 404);
  for (const origin of [aliases[0][0], ...aliases.slice(1).flat(), 'https://output-verification.agendamcp.dpdns.org']) {
    assert.equal((await probe(origin + path)).status, 404);
  }
});

test('IndexNow ownership file returns exact UTF-8 key only on canonical Agenda GET/HEAD', async () => {
  const key = 'bf0d5870683270464d15bc746b24c492';
  const path = `/${key}.txt`;
  const root = aliases[0][1];
  for (const headers of [{}, { accept: '*/*' }, { accept: 'application/json' }]) {
    const response = await probe(root + path, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(await response.text(), key);
  }
  const head = await probe(root + path, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(await head.text(), '');
  assert.equal((await probe(root + path, { method: 'POST' })).status, 404);
  assert.equal((await probe(root + '/00000000000000000000000000000000.txt')).status, 404);
  for (const origin of [aliases[0][0], ...aliases.slice(1).flat(), 'https://output-verification.agendamcp.dpdns.org']) {
    assert.equal((await probe(origin + path)).status, 404);
  }
});

test('Agenda overview is unconditional HTML and duplicates the editorial home without changing machine discovery', async () => {
  const root = aliases[0][1];
  const url = root + '/overview';
  const humanHome = await probe(root + '/', { headers: html });
  const homeBody = await humanHome.text();
  for (const headers of [{}, { accept: '*/*' }, { accept: 'application/json' }]) {
    const overview = await probe(url, { headers });
    assert.equal(overview.status, 200);
    assert.match(overview.headers.get('content-type'), /^text\/html/);
    assert.equal(overview.headers.get('cache-control'), humanHome.headers.get('cache-control'));
    assert.equal(overview.headers.get('vary'), null);
    const body = await overview.text();
    assert.match(body, /<body[\s>]/);
    assert.match(body, /class="agenda-brand" href="\/overview"/);
    assert.equal(body, homeBody.replace(/<meta name="msvalidate\.01"[^>]*>/, ''));
    assert.ok(body.includes(`rel="canonical" href="${url}"`));
    assert.ok(body.includes(`property="og:url" content="${url}"`));
  }
  const head = await probe(url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /^text\/html/);
  assert.equal(await head.text(), '');
  assert.equal((await probe(url, { method: 'POST' })).status, 404);
  for (const headers of [{}, { accept: '*/*' }, { accept: 'application/json' }]) {
    const machineHome = await probe(root + '/', { headers });
    assert.match(machineHome.headers.get('content-type'), /^application\/json/);
    assert.equal(machineHome.headers.get('vary'), 'Accept, User-Agent, Sec-Fetch-Dest');
    const { checked_at: rootCheck, ...rootHealth } = await machineHome.json();
    const { checked_at: healthCheck, ...health } = await (await probe(root + '/health', { headers })).json();
    assert.ok(Number.isFinite(Date.parse(rootCheck)));
    assert.ok(Number.isFinite(Date.parse(healthCheck)));
    assert.deepEqual(rootHealth, health);
  }
  for (const origin of [aliases[0][0], ...aliases.slice(1).flat()]) {
    assert.equal((await probe(origin + '/overview')).status, 404);
  }
  const response = await probe(root + '/project-directory', { headers: { accept: '*/*' } });
  assert.match(await response.text(), /class="agenda-brand" href="\/overview"/);
});

test('canonical Agenda sitemap promotes only the HTML overview and canonical bankability screener', async () => {
  const root = aliases[0][1];
  const screener = root + '/corridor-bankability-screener';
  const xml = await (await probe(root + '/sitemap.xml')).text();
  assert.ok(xml.includes(`<loc>${root}/overview</loc>`));
  assert.ok(xml.includes(`<loc>${screener}</loc>`));
  assert.ok(xml.includes(`<loc>${root}/work-with-vassiliy</loc>`));
  assert.ok(!xml.includes(`<loc>${root}/</loc>`));
  for (const former of ['/bankability', '/corridor-bankability']) {
    assert.ok(!xml.includes(`<loc>${root}${former}</loc>`));
    const redirect = await probe(root + former);
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), screener);
  }
  const screen = await probe(screener);
  assert.equal(screen.status, 200);
  assert.match(screen.headers.get('content-type'), /^text\/html/);
  assert.ok((await screen.text()).includes(`rel="canonical" href="${screener}"`));
  const robots = await (await probe(root + '/robots.txt')).text();
  assert.ok(robots.includes(`Sitemap: ${root}/sitemap.xml`));
  assert.match(robots, /Content-Signal: ai-train=no, search=yes, ai-input=yes/);
  for (const origin of [aliases[0][0], ...aliases.slice(1).flat()]) {
    const alternateXml = await (await probe(origin + '/sitemap.xml')).text();
    assert.ok(!alternateXml.includes('/overview</loc>'));
  }
});
