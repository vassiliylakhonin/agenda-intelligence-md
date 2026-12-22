import test from 'node:test';
import assert from 'node:assert/strict';
import { agentCard, handleRequest, landingHtml } from '../src/index.js';
import { CARD_DESCRIPTIONS } from '../src/card-descriptions.js';
import { WORKED_EXAMPLES } from '../src/worked-examples.js';

const origin = 'https://example.test';
const req = (path) => new Request(origin + path, { headers: { accept: 'text/html' } });

test('all twelve hosted cards explain a profile-specific task and a saved first step', () => {
  const profiles = Object.keys(CARD_DESCRIPTIONS);
  assert.equal(profiles.length, 12);
  assert.equal(new Set(Object.values(CARD_DESCRIPTIONS)).size, 12);
  for (const profile of profiles) {
    assert.ok(WORKED_EXAMPLES[profile], profile + ' has a saved example');
    const published = agentCard(req('/.well-known/agent-card.json'), { AGENT_PROFILE: profile });
    assert.match(published.description, /saved.*(?:example|dossier)/i, profile);
    assert.match(published.description, /A2A setup/, profile);
  }
});

test('Middle Corridor separates dossier example from name lookup without advertising a disabled integration', async () => {
  const env = { AGENT_PROFILE: 'kazakhstan', WORKER_FREE_TRIAL: '1', BILLING_MODE: 'pay_per_call' };
  const enabled = { ...env, CORRIDOR_SANCTIONS_LOOKUP: { lookup() { throw new Error('discovery must not perform lookup'); } } };
  const response = await handleRequest(req('/?source=agenstry#worked-example'), enabled);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /href="\/\?example=1#worked-example"[^>]*>See a shipment dossier example/);
  assert.match(html, /href="#counterparty-lookup-guide">Check one name via MCP or A2A/);
  assert.match(html, /No match does not mean clearance/);
  assert.doesNotMatch(landingHtml(req('/'), env, true), /id="counterparty-lookup-guide"/);

  assert.match(html, /href="\/\?example=1#shipment-example-run"[^>]*>Run a free sample check/);
  assert.doesNotMatch(landingHtml(req('/'), {...env, WORKER_FREE_TRIAL: '0'}, true), /href="\/\?example=1#shipment-example-run"/);

  const target = req('/.well-known/agent-card.json');
  const card = agentCard(target, enabled);
  assert.equal(card.documentationUrl, origin + '/?source=agenstry#shipment-example-run');
  assert.equal(card.x_agenda_intelligence.onboarding.agenstry_example_url, origin + '/?source=agenstry#worked-example');
  assert.equal(agentCard(target, {...env, WORKER_FREE_TRIAL: '0'}).documentationUrl, origin + '/?source=agenstry#worked-example');
  const lookup = card.x_agenda_intelligence.counterparty_lookup;
  assert.equal(lookup.mcp_tool, 'middle_corridor_counterparty_lookup');
  assert.equal(lookup.payment_required, false);
  assert.equal(lookup.attempt_consumed, false);
  assert.match(card.description, /Separate option, where enabled/);
  assert.match(card.x_agenda_intelligence.commercial_positioning, /dossier review itself does not search lists/);
  assert.equal(agentCard(target, env).x_agenda_intelligence.counterparty_lookup, undefined);
});
