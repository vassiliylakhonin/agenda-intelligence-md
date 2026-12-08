import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcpJsonRpc, handleRequest } from '../src/index.js';
import { FREIGHT_REVIEW_URL, freightHandoffIntent } from '../src/freight-handoff-orientation.js';
import { corridorPlanHtml } from '../src/fleet-review-view.js';
import { cardExtensionParams } from '../src/card-extension.js';

const origin = 'https://corridor-sanctions-assistant.agendamcp.dpdns.org';
const env = { AGENT_PROFILE: 'corridor_sanctions_assistant', VIZIER_DISABLED: '1' };
const mcp = async (text) => {
  const result = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'corridor_sanctions_assistant', arguments: { text } } }, new Request(origin + '/mcp'), env);
  assert.equal(result.result.isError, false);
  return result.result.structuredContent;
};
const samples = [
  'Compare two versions of an eCMR consignment note after a system handoff',
  'Сравни две версии накладной CIM/SMGS после конвертации',
  'Сверь грузовые документы до и после обмена'
];

test('EN and RU freight comparisons get a human referral, not a sanctions draft or upload', async () => {
  for (const text of samples) {
    const r = await mcp(text);
    const f = r.engagement.freight_handoff_review;
    assert.equal(f.mode, 'person_led_referral');
    assert.equal(f.service_url, FREIGHT_REVIEW_URL);
    assert.equal(f.accepts_files, false);
    assert.equal(f.performs_comparison, false);
    assert.equal(r.selected_route, null);
    assert.equal(r.handoff_draft, null);
    assert.equal(r.authorization_granted, false);
    assert.equal(r.caller_text, '');
    assert.deepEqual(r.route_plan, []);
    assert.match(r.handoff_notice, /Do not paste document contents/);
  }
});

test('shipment orientation is preserved; mixed requests keep specialist review separate', async () => {
  const r = await mcp('Which evidence does a bank need before a shipment through Aktau?');
  assert.equal(r.selected_route.profile, 'middle_corridor_deal_risk');
  assert.equal(r.engagement.freight_handoff_review, undefined);
  assert.equal(freightHandoffIntent('What is eCMR?'), false);
  const mixed = await mcp('Compare two versions of an eCMR and request sanctions review of the carrier.');
  assert.equal(mixed.selected_route.profile, 'cis_secondary_sanctions');
  assert.equal(mixed.handoff_draft, null);
  assert.equal(mixed.engagement.freight_handoff_review.service_url, FREIGHT_REVIEW_URL);
});

test('live entry and public card describe a referral only; result links only the approved URL', async () => {
  const [home, card] = await Promise.all([
    handleRequest(new Request(origin + '/', { headers: { accept: 'text/html' } }), env),
    handleRequest(new Request(origin + '/.well-known/agent-card.json'), env)
  ]);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /paid, person-led freight document handoff review/);
  assert.equal(card.status, 200);
  const c = await card.json();
  assert.equal(cardExtensionParams(c).x_agenda_intelligence.engagement.freight_handoff_review.service_url, FREIGHT_REVIEW_URL);
  assert.match(c.description, /No document upload or automatic comparison/);
  assert.ok(c.skills.flatMap(x => x.examples).some(x => /two versions of an eCMR/.test(x)));

  const response = await mcp(samples[0]);
  const escape = v => String(v).replaceAll('<', '&lt;');
  assert.ok(corridorPlanHtml(response, escape).includes('href="' + FREIGHT_REVIEW_URL + '"'));
  response.engagement.freight_handoff_review = { ...response.engagement.freight_handoff_review, service_url: 'https://example.com/' };
  assert.doesNotMatch(corridorPlanHtml(response, escape), /Ask about a one-pair review/);
});

test('A2A result sends the static service URL in text and JSON without echoing the question', async () => {
  const text = samples[0] + ' SYNTHETIC_QUESTION_MARKER';
  const request = new Request(origin + '/message/send', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 'freight-referral-fixture', method: 'message/send',
      params: { message: { parts: [{ kind: 'text', text }] } } })
  });
  const res = await handleRequest(request, env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.result.metadata.response.engagement.freight_handoff_review.service_url, FREIGHT_REVIEW_URL);
  assert.match(body.result.artifacts[0].parts[0].text, /Ask about a one-pair review/);
  assert.doesNotMatch(JSON.stringify(body), /SYNTHETIC_QUESTION_MARKER/);
});
