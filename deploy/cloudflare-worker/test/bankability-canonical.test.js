import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRequest } from '../src/index.js';

const origin = 'https://agendamcp.dpdns.org';
const primary = origin + '/corridor-bankability-screener';
const env = { AGENT_PROFILE: 'agenda', BILLING_MODE: 'pay_per_call', VIZIER_DISABLED: '1' };
const get = (url) => handleRequest(new Request(url, { headers: { accept: 'text/html' } }), env);

test('public bankability aliases redirect once and preserve attribution and encoded values', async () => {
  const query = '?source=agenstry&owner_test=1&ref=a%2Bb';
  for (const alias of ['/bankability', '/corridor-bankability']) {
    const response = await get(origin + alias + query);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), primary + query);
  }
  const response = await get(primary + query);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.deepEqual(Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)">/g), (m) => m[1]), [primary]);
  assert.match(html, /\/v1\/corridor-bankability\/screen/);
});

test('private or alternate deployments do not redirect to the public domain', async () => {
  const response = await get('https://preview.example/bankability?owner_test=1');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('location'), null);
  assert.doesNotMatch(await response.text(), /rel="canonical"/);
});
