import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { auditDepartureDelay, kurykDepartureReplay, KURYK_DELAY_PATH } from '../src/kuryk-alat-delay-case.js';

const origin = 'https://agendamcp.dpdns.org';
const req = (path, method = 'GET') => handleRequest(new Request(origin + path, {method}), {AGENT_PROFILE:'agenda'});
const [sample] = kurykDepartureReplay().scenarios;
const {baseline, actual} = sample.evidence;

test('three synthetic cases keep timing separate from cause', () => {
  const replay = kurykDepartureReplay();
  assert.equal(replay.synthetic, true);
  assert.deepEqual(replay.scenarios.map(s => [s.id, s.status, s.offset_seconds, s.cause_status]), [
    ['weather-only', 'delayed', 64800, 'unconfirmed'],
    ['operator-notice', 'delayed', 64800, 'operator_attributed'],
    ['missing-baseline', 'needs_human_review', null, 'not_assessed']
  ]);
  assert.equal(sample.evidence.baseline.timestamp, '2026-11-18T14:00:00+05:00');
  assert.equal(sample.evidence.actual.timestamp, '2026-11-19T08:00:00+05:00');
  assert.equal(sample.evidence.weather_context.role, 'context_only');
  assert.equal(replay.scenarios[1].evidence.operator_notice.source_ref, 'N01');
  assert.equal(replay.scenarios[2].evidence.actual.source_ref, 'D01');
});

test('incomparable records cannot produce a delay or attributed cause', () => {
  const comparable = {baseline, actual};
  for (const packet of [
    {...comparable, baseline: {...baseline, status:'estimated'}},
    {...comparable, baseline: {...baseline, timestamp:'2026-11-18T14:00:00'}},
    {...comparable, baseline: {...baseline, timestamp:'2026-11-18T14:00:00-00:00'}},
    {...comparable, baseline: {...baseline, timestamp:'2026-02-30T14:00:00Z'}},
    {...comparable, baseline: {...baseline, timestamp:'2026-11-18T14:00:00+14:30'}},
    {...comparable, actual: {...actual, leg_id:'V02'}},
    {...comparable, actual: {...actual, shipment_id:'S02'}},
    {...comparable, actual: {...actual, event:'arrival'}}
  ]) {
    const result = auditDepartureDelay(packet);
    assert.equal(result.status, 'needs_human_review');
    assert.equal(result.offset_seconds, null);
    assert.equal(result.cause_status, 'not_assessed');
  }
  const mismatched = auditDepartureDelay({...comparable, operator_notice:{...actual, source_ref:'N02', leg_id:'V02', cause:'wind'}});
  assert.equal(mismatched.cause_status, 'unconfirmed');
  assert.equal(mismatched.operator_cause, undefined);
});

test('normalize offsets and distinguish on-time or early departures', () => {
  for (const [timestamp, seconds] of [['2026-11-18T09:00:00Z',0],['2026-11-18T12:30:00+04:00',-1800]]) {
    const result = auditDepartureDelay({baseline, actual: {...actual,timestamp}});
    assert.equal(result.status, 'not_delayed');
    assert.equal(result.offset_seconds, seconds);
    assert.equal(result.cause_status, 'not_assessed');
  }
});

test('Agenda serves the case and JSON from the existing Worker with read-only semantics', async () => {
  const response = await req(KURYK_DELAY_PATH);
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const token of ['Synthetic records only','18 hours','Cause not established','operator_attributed','needs_human_review','No sign-in, upload or live voyage lookup.',origin+KURYK_DELAY_PATH]) assert.ok(html.includes(token), token);
  const jsonHref = html.match(/href="([^"]+\.json)">Open the three worked results/)?.[1];
  assert.equal(jsonHref, KURYK_DELAY_PATH+'.json');
  const json = await req(jsonHref);
  assert.match(json.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await json.json(), kurykDepartureReplay());
  for (const path of [KURYK_DELAY_PATH,jsonHref]) {
    const head = await req(path,'HEAD');
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
    const post = await req(path,'POST');
    assert.equal(post.status,405);
    assert.equal(post.headers.get('allow'),'GET, HEAD');
  }
  const redirect = await req(KURYK_DELAY_PATH+'/?from=portfolio');
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get('location'),origin+KURYK_DELAY_PATH+'?from=portfolio');
  const specialist = await handleRequest(new Request('https://market-entry-readiness.agendamcp.dpdns.org'+jsonHref), {AGENT_PROFILE:'market_entry_readiness'});
  assert.equal(specialist.status,404);
});

test('the case is linked from the portfolio, directory and sitemap', async () => {
  for (const path of ['/work-with-vassiliy','/project-directory','/sitemap.xml']) {
    const result = await req(path);
    assert.equal(result.status,200);
    assert.ok((await result.text()).includes(KURYK_DELAY_PATH),path);
  }
});
