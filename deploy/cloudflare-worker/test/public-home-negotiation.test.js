import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';

const profiles = [
  ['', 'agenda'], ['middle-corridor-deal-risk-gate', 'kazakhstan'],
  ['cis-secondary-sanctions', 'cis_secondary_sanctions'],
  ['interaction-trust', 'agentic_interaction_trust'],
  ['output-verification', 'agent_output_verification'],
  ['gulf-maritime-exposure', 'gulf_maritime_exposure'],
  ['kazakhstan-market-entry-readiness', 'market_entry_readiness'],
  ['critical-minerals-due-diligence', 'critical_minerals_due_diligence'],
  ['dual-use-technology-export', 'dual_use_technology_export'],
  ['agent-financial-guard', 'agent_financial_guard'],
  ['m2m-escrow-arbiter', 'm2m_escrow_arbiter'],
  ['corridor-sanctions-assistant', 'corridor_sanctions_assistant'],
];
const browser = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const inspection = browser + ' (compatible; Google-InspectionTool/1.0)';
const htmlHeaders = [
  { 'user-agent': inspection },
  { 'user-agent': inspection, accept: '*/*' },
  { 'user-agent': 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)', accept: '*/*' },
  { 'user-agent': browser + ' (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', accept: '*/*' },
  { 'user-agent': 'Mozilla/5.0 (compatible; bingbot/2.0)', accept: '*/*' },
  { 'user-agent': browser, accept: '*/*' },
  { 'sec-fetch-dest': 'document', accept: '*/*' },
];
const jsonHeaders = [
  {}, { accept: '*/*' }, { accept: 'application/json' },
  { 'user-agent': inspection, accept: 'application/json' },
  { 'user-agent': browser, 'sec-fetch-dest': 'empty', accept: '*/*' },
  { 'user-agent': inspection, accept: 'text/html;q=0,*/*' },
  { 'user-agent': browser, accept: 'image/png' },
];

test('all canonical fleet landing pages expose identical human and crawler HTML while preserving machine JSON', async () => {
  for (const [host, profile] of profiles) {
    const origin = 'https://' + (host ? host + '.' : '') + 'agendamcp.dpdns.org';
    const env = { AGENT_PROFILE: profile };
    const get = (headers, method = 'GET', path = '/') => handleRequest(new Request(origin + path, { headers, method }), env);
    const baseline = await get({ accept: 'text/html', 'user-agent': browser });
    const body = await baseline.text();
    assert.equal(baseline.status, 200, origin);
    assert.ok(body.includes('rel="canonical" href="' + origin + (host ? '/' : '/overview') + '"'), origin);
    for (const headers of htmlHeaders) {
      const response = await get(headers);
      assert.equal(response.status, 200, origin);
      assert.match(response.headers.get('content-type'), /^text\/html/);
      assert.equal(response.headers.get('vary'), 'Accept, User-Agent, Sec-Fetch-Dest');
      assert.equal(await response.text(), body, origin + ' ' + JSON.stringify(headers));
      const head = await get(headers, 'HEAD');
      assert.equal(head.status, 200, origin);
      assert.equal(head.headers.get('content-type'), response.headers.get('content-type'));
      assert.equal(head.headers.get('vary'), response.headers.get('vary'));
      assert.equal(await head.text(), '');
    }
    for (const headers of jsonHeaders) {
      const response = await get(headers);
      assert.equal(response.status, 200, origin);
      assert.match(response.headers.get('content-type'), /^application\/json/);
      assert.equal((await response.json()).ok, true);
      const head = await get(headers, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-type'), response.headers.get('content-type'));
      assert.equal(await head.text(), '');
    }
    for (const path of ['/robots.txt', '/sitemap.xml']) {
      const response = await get({}, 'GET', path);
      const head = await get({}, 'HEAD', path);
      assert.equal(response.status, 200, origin + path);
      assert.equal(head.status, response.status);
      assert.equal(head.headers.get('content-type'), response.headers.get('content-type'));
      assert.equal(await head.text(), '');
    }
  }
});
