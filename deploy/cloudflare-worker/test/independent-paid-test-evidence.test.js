import test from 'node:test';
import assert from 'node:assert/strict';
import { agentCard, handleRequest, mcpServerCard, toSpecWireCard } from '../src/index.js';
import { CARD_DESCRIPTIONS } from '../src/card-descriptions.js';
import { validateAgentCard } from '../scripts/verify-agent-card.js';
import { assertSignedCard } from '../scripts/card-signing-bootstrap.js';

const outputOrigin = 'https://output-verification.agendamcp.dpdns.org';
const trustOrigin = 'https://interaction-trust.agendamcp.dpdns.org';
const mainOrigin = 'https://agendamcp.dpdns.org';
const resolve = 'https://resolvebots.com/x402-trust-index/resources/paid-vassiliy-lakhonin-agent-output-verification';
const vet = 'https://vet402.com/observatory/e/71bbb032-07ee-455b-8846-f46a6127d603';
const settled = 'https://settled.tools/e/14272471';
const forgeMesh = 'https://forgemesh.io/verified/agenda-intelligence';
const forgeMeshTx = 'https://basescan.org/tx/0x26d6a169126c020427ca5e3fa602e4e2a2413b252eb652e3024f59dddcd8003e';
const trustTx = 'https://basescan.org/tx/0x4f169c4a66be114ba44353e8567f0278a8d6d5e1a48c6d34729c317d44bb2420';

const environment = profile => ({AGENT_PROFILE: profile, BILLING_MODE:'pay_per_call', WORKER_FREE_TRIAL:'1', X402_STANDARD:'1'});
async function get(origin, path, profile, accept = 'text/html') {
  const response = await handleRequest(new Request(origin + path, {headers:{accept}}), environment(profile));
  assert.equal(response.status, 200);
  return response.text();
}

test('Interaction Trust HTML records only its own bounded independent REST test', async () => {
  const html = await get(trustOrigin, '/', 'agentic_interaction_trust');
  for (const text of ['id="independent-paid-interaction-trust"', settled, trustTx, '13,470 bytes', '26 December 2026 at 05:34 UTC', '0.01 USDC', 'as advertised', 'not an endorsement, certification, organic demand or guarantee', 'not free A2A evaluation, browser checkout or any other Agenda API', 'Human review remains required']) assert.ok(html.includes(text), text);
  for (const text of [resolve, vet]) assert.ok(!html.includes(text), text);
  const json = await get(trustOrigin, '/', 'agentic_interaction_trust', 'application/json');
  assert.ok(!json.includes('independent-paid-interaction-trust'));
  const mirror = await get('https://example.test', '/', 'agentic_interaction_trust');
  assert.ok(!mirror.includes(settled));
  const other = await get('https://example.test', '/', 'gulf_maritime_exposure');
  assert.ok(!other.includes(settled));
});

test('main public home and overview link scoped independent REST proof without a fleet-wide claim', async () => {
  for(const path of ['/', '/overview']) {
    const html = await get(mainOrigin, path, 'agenda');
    for (const text of ['id="independent-api-tests"', outputOrigin + '/#independent-paid-verification', trustOrigin + '/#independent-paid-interaction-trust', 'not organic sales, endorsements, or a guarantee', 'do not test browser checkout, free A2A evaluation or other Agenda APIs', forgeMesh, forgeMeshTx, 'ForgeMesh Paid (31 Dec 2026)', 'Gulf Maritime Exposure REST call', 'Initial provisional listing score: 85/100', 'independent of the x402 Foundation and Coinbase']) assert.ok(html.includes(text), text);
  }
  const other = await get('https://example.test', '/', 'agenda');
  assert.ok(!other.includes('id="independent-api-tests"'));
  assert.ok(!other.includes(forgeMesh));
  for (const [origin, profile] of [[outputOrigin,'agent_output_verification'],[trustOrigin,'agentic_interaction_trust']]) {
    assert.ok(!(await get(origin, '/', profile)).includes(forgeMesh));
  }
  // The site uses a first-party HTML badge with a link to the live record,
  // not a third-party image request from every reader.
  assert.ok(!(await get(mainOrigin, '/', 'agenda')).includes('https://forgemesh.io/badge/'));
});

for (const [profile, origin, link, otherLink] of [
  ['agent_output_verification', outputOrigin, resolve, settled],
  ['agentic_interaction_trust', trustOrigin, settled, resolve],
]) {
  test(profile + ' canonical card retains task and admission, with proof visible in a short catalog preview', async () => {
    const request = new Request(origin + '/.well-known/agent-card.json');
    const env = environment(profile);
    const card = agentCard(request, env);
    assert.ok(card.description.startsWith(CARD_DESCRIPTIONS[profile]));
    assert.ok(card.description.slice(0,500).includes(link), card.description.slice(0,500));
    assert.ok(card.description.includes('0.01 USDC on Base; not A2A'));
    assert.ok(card.description.includes('historical test, not endorsement'));
    assert.ok(card.description.includes('A2A setup:'));
    assert.ok(card.description.includes('Shared-network limits and configured authentication apply.'));
    assert.ok(!card.description.includes(otherLink));
    assert.equal(mcpServerCard(request, env).description, card.description);
    assert.deepEqual(validateAgentCard(toSpecWireCard(card)), []);
    const mirror = agentCard(new Request('https://example.test/.well-known/agent-card.json'), env);
    assert.ok(!mirror.description.includes(link));
    const pair = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'}, true, ['sign','verify']);
    const jwk = {...await crypto.subtle.exportKey('jwk', pair.privateKey), kid:'independent-rest-copy-fixture', alg:'ES256', use:'sig'};
    const signedEnv = {...env, AGENT_CARD_SIGNING_KEY:JSON.stringify(jwk)};
    const signed = await (await handleRequest(request, signedEnv)).json();
    const jwks = await (await handleRequest(new Request(origin + '/.well-known/jwks.json'), signedEnv)).json();
    assert.ok(signed.description.includes(link));
    await assertSignedCard(signed, jwks, origin);
  });
}
