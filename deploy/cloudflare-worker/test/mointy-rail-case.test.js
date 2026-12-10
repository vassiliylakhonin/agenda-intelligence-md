import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRequest } from '../src/index.js';
import { MOINTY_CASE_PATH } from '../src/mointy-rail-case.js';

const origin = 'https://agendamcp.dpdns.org';
const request = (path, method = 'GET', profile = 'agenda', host = origin) =>
  handleRequest(new Request(host + path, {method, headers:{accept:'text/html'}}), {AGENT_PROFILE:profile});

test('Mointy case ties the two lengths to comparable source records without promising a freight slot', async () => {
  const response = await request(MOINTY_CASE_PATH);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = await response.text();
  const requirements = [
    '<link rel="canonical" href="' + origin + MOINTY_CASE_PATH + '">',
    'Option 4 in design note',
    'Same figure as option 1 in design note',
    'The newer regional release does not explain why it uses 366 km',
    '366 km for option 1 and 322.3 km for option 4',
    'LoadFile/248712#page=155',
    'Do not commit volume',
    'They are not amounts to add to the loan',
    'Financial close or drawdown is not established',
    'bookable freight capacity',
    'not proof of a delay',
    '/work-with-vassiliy#contact',
  ];
  for (const fragment of requirements) assert.ok(body.includes(fragment), fragment);
  const ld = JSON.parse(body.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(ld['@type'], 'Article');
  assert.equal(ld.author.name, 'Vassiliy Lakhonin');
  assert.equal(ld.mainEntityOfPage, origin + MOINTY_CASE_PATH);
});

test('Mointy route supports HEAD and preserves attribution on canonical redirect', async () => {
  const head = await request(MOINTY_CASE_PATH, 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const redirect = await request(MOINTY_CASE_PATH + '/?src=linkedin');
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), origin + MOINTY_CASE_PATH + '?src=linkedin');
  const denied = await request(MOINTY_CASE_PATH, 'GET', 'agent_output_verification', 'https://output-verification.agendamcp.dpdns.org');
  assert.equal(denied.status, 404);
  const post = await request(MOINTY_CASE_PATH, 'POST');
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
});

test('portfolio links the case with a dedicated action, not a generic page view', async () => {
  const page = await request('/work-with-vassiliy');
  assert.match(await page.text(), /data-portfolio-action="mointy_case" href="\/research\/mointy-kyzylzhar-railway"/);
  const event = new Request(origin+'/work-with-vassiliy/event', {
    method: 'POST',
    headers: {'content-type':'application/json', 'sec-fetch-site':'same-origin', origin},
    body:JSON.stringify({action:'mointy_case', entry:'research', source:'linkedin'}),
  });
  assert.equal((await handleRequest(event,{AGENT_PROFILE:'agenda'})).status, 204);
});
