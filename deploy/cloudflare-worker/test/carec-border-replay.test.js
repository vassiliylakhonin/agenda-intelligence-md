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
  assert.equal(data.possibleSourceDiscrepancy.publishedDiscrepancy, true);
  assert.equal(data.possibleSourceDiscrepancy.differenceHours, 0.5);
  assert.equal(data.possibleSourceDiscrepancy.inboundTextHours, 76.4);
  const inbound = data.altynkolInboundRail;
  assert.equal(inbound.direction, 'inbound');
  assert.equal(inbound.statistic, 'mean');
  assert.equal(inbound.checkpointCode, 'P53-2');
  assert.deepEqual(inbound.series.map(({ year, hours, observationCount }) => [year, hours, observationCount]), [[2023, 76.9, 147], [2024, 59.9, 150]]);
  assert.equal(inbound.change2023To2024Percent, -22.1);
  assert.equal(inbound.series[0].source, data.sources.report2023Appendix);
  assert.equal(inbound.series[1].source, data.sources.report2024Appendix);
  assert.deepEqual(data.series[2].hours.slice(1), inbound.series.map(row => row.hours));
});

test('public page, reusable data and canonical URLs are consistent', async () => {
  const page = await request(CAREC_REPLAY_PATH);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('<link rel="canonical" href="' + origin + CAREC_REPLAY_PATH + '">'));
  for (const expected of ['Vassiliy Lakhonin', '76.9', '76.4', '2022', 'GitHub', 'No CAREC Institute or ADB affiliation', 'CAREC Corridor 1 (1a and 1b)', 'Kazakhstan (inbound)', 'China (outbound)', 'not the same shipments']) assert.ok(html.includes(expected), expected);
  for (const expected of ['76.9 hours for 2023 and 59.9 for 2024', '147 observations for 2023', '150 for 2024', '22.1%', 'differ by 30 minutes', 'does not treat it as a typo', 'CPMM-Annual-Report-2024.pdf#page=35', 'CPMM-Annual-Report-2024.pdf#page=52', '"dateModified":"2026-12-09"']) assert.ok(html.includes(expected), expected);
  const article = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
  assert.equal(article.maintainer['@id'], origin + '/work-with-vassiliy#person');
  assert.equal(article.author, undefined);
  assert.match(html, /Research inquiries: <a href="\/work-with-vassiliy">Vassiliy Lakhonin<\/a>/);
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
  for (const expected of ['Dostyk / Alashankou', 'Altynkol / Horgos', '61.0', '19.2', '59.9', '22.6', '#page=11', '#page=12', 'do not add them', 'confirmed departure', 'all-in rate', 'compare terminal-only and Almaty warehouse-delivered freight quotes', 'not historical CAREC rates or live quotes']) {
    assert.ok(brief.includes(expected), expected);
  }
  assert.ok(brief.includes('href="/research/shipment-decision-card"'));
  const quotes = await request('/research/shipment-decision-card');
  assert.equal(quotes.status, 200);
  assert.match(await quotes.text(), /Synthetic shipment/i);
  const data = await (await request(CAREC_REPLAY_PATH + '.json')).json();
  assert.deepEqual(data.railBrief.railGateways.map(g => [g.kazakhstanHours, g.chinaHours]), [[61, 19.2], [59.9, 22.6]]);
  const portfolio = await (await request('/work-with-vassiliy')).text();
  assert.ok(portfolio.includes('data-portfolio-action="carec_case" href="' + CAREC_REPLAY_PATH + '#route-brief"'));
});
