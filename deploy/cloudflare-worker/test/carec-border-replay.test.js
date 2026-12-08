import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { CAREC_REPLAY_PATH, replayResult } from '../src/carec-border-replay.js';

const origin = 'https://agendamcp.dpdns.org';
const request = (p, method = 'GET') =>
  handleRequest(new Request(origin + p, { method }), { AGENT_PROFILE: 'agenda' });

test('replay computes changes without silently reconciling incomparable data', () => {
  const data = replayResult();
  assert.deepEqual(data.series.map(x => x.change2023To2024Hours), [5.5, -6.6, -17]);
  assert.equal(data.possibleSourceDiscrepancy.status, 'comparability_unknown');
  assert.notEqual(data.possibleSourceDiscrepancy.chartHours, data.possibleSourceDiscrepancy.inboundTextHours);
});

test('public page, reusable data and canonical URLs are consistent', async () => {
  const page = await request(CAREC_REPLAY_PATH);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('<link rel="canonical" href="' + origin + CAREC_REPLAY_PATH + '">'));
  for (const expected of ['Vassiliy Lakhonin', '76.9', '76.4', '2022', 'GitHub', 'No CAREC Institute or ADB affiliation']) assert.ok(html.includes(expected), expected);
  const data = await request(CAREC_REPLAY_PATH + '.json');
  assert.equal(data.status, 200);
  assert.deepEqual(await data.json(), replayResult());
  const head = await request(CAREC_REPLAY_PATH, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const canonical = await request(CAREC_REPLAY_PATH + '/?src=test');
  assert.equal(canonical.status, 308);
  assert.equal(canonical.headers.get('location'), origin + CAREC_REPLAY_PATH + '?src=test');
});

test('case is linked from portfolio, directory and sitemap', async () => {
  for (const path of ['/work-with-vassiliy', '/project-directory', '/sitemap.xml']) {
    const res = await request(path);
    assert.equal(res.status, 200, path);
    assert.ok((await res.text()).includes(CAREC_REPLAY_PATH), path);
  }
});

test('Route Brief keeps the two rail sides separate and links the decision from the portfolio', async () => {
  const page = await request(CAREC_REPLAY_PATH);
  const html = await page.text();
  const brief = html.match(/<section class="route-brief" id="route-brief"[\s\S]*?<\/section>/)?.[0];
  assert.ok(brief);
  for (const expected of ['Dostyk / Alashankou', 'Altynkol / Horgos', '61.0', '19.2', '59.9', '22.6', '#page=11', '#page=12', 'do not add them', 'confirmed departure', 'all-in rate']) {
    assert.ok(brief.includes(expected), expected);
  }
  const data = await (await request(CAREC_REPLAY_PATH + '.json')).json();
  assert.deepEqual(data.railBrief.railGateways.map(g => [g.kazakhstanHours, g.chinaHours]), [[61, 19.2], [59.9, 22.6]]);
  const portfolio = await (await request('/work-with-vassiliy')).text();
  assert.ok(portfolio.includes('data-portfolio-action="carec_case" href="' + CAREC_REPLAY_PATH + '#route-brief"'));
});
