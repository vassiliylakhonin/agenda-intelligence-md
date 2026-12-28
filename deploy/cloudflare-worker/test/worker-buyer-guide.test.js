import test from 'node:test';
import assert from 'node:assert/strict';
import { agentCard, handleRequest } from '../src/index.js';
import { WORKED_EXAMPLES, FOCUSED_WORKED_EXAMPLES } from '../src/worked-examples.js';
import { reviewSummary } from '../src/product-workflows.js';
import { evaluationAmount, routingToolForProfile } from '../src/pricing-policy.js';

const origin = 'https://example.test';
const req = path => new Request(origin + path, {headers:{accept:'text/html'}});
const get = (path, env) => handleRequest(req(path), env);
const profiles = Object.keys(WORKED_EXAMPLES).filter(profile => profile !== 'agenda');

for (const profile of profiles) {
  test('buyer question, saved fixture and access before interaction: ' + profile, async () => {
    const env = {AGENT_PROFILE:profile, BILLING_MODE:'pay_per_call', WORKER_FREE_TRIAL:'1'};
    const response = await get('/', env);
    assert.equal(response.status, 200);
    const html = await response.text();
    const access = html.match(/id="access-summary">([\s\S]*?)<\/p>/)[1];
    const guide = html.match(/<section class="card" id="worker-buyer-guide"[^>]*>([\s\S]*?)<\/section>/)[1];
    const fixture = profile === 'kazakhstan' ? WORKED_EXAMPLES[profile] : FOCUSED_WORKED_EXAMPLES[profile] || WORKED_EXAMPLES[profile];
    const route = reviewSummary(fixture.response).route;
    assert.ok(html.indexOf('id="access-summary"') < html.indexOf('id="worker-buyer-guide"'));
    assert.ok(html.indexOf('id="worker-buyer-guide"') < html.indexOf('id="worked-example"'));
    assert.ok(guide.includes('id="worker-buyer-question"'));
    assert.match(guide, /Input in the saved fictional example:/);
    assert.match(guide, /Saved result:/);
    assert.ok(guide.includes('<code>' + route + '</code>'), route);
    assert.match(guide, /Limits:.*Human review is required/);
    assert.match(guide, /href="\/landing-examples.json"/);
    assert.match(guide, /free to view; no check or trial attempt/);
    const input = guide.match(/href="(#.+?)">Prepare your own authorized input/)[1].slice(1);
    assert.ok(html.includes('id="' + input + '"'), 'real existing input anchor: ' + input);
    assert.doesNotMatch(guide, /\b(?:onclick|onsubmit|<form)\b/);
    assert.match(access, /Saved examples use no payment or trial attempt/);
    assert.match(access, /href="\/\.well-known\/x402"/);
    if (routingToolForProfile(profile)) {
      assert.match(access, /Question routing is free/);
      assert.doesNotMatch(access, /USDC per paid check/);
    } else {
      assert.ok(access.includes(evaluationAmount(profile, WORKED_EXAMPLES[profile].tool) + ' USDC per paid check on Base'));
    }
    const json = await (await get('/landing-examples.json', env)).json();
    assert.equal(json.evaluation_performed, false);
    assert.equal(json.attempt_consumed, false);
    assert.deepEqual(json.example, structuredClone(WORKED_EXAMPLES[profile]));
    assert.deepEqual(json.focused, FOCUSED_WORKED_EXAMPLES[profile] || null);
    const card = agentCard(req('/.well-known/agent-card.json'), env);
    assert.match(card.description, /Current operation prices and admission: https:\/\/example\.test\/\.well-known\/x402/);
    assert.match(card.description, /viewing a saved example uses no trial attempt/);
    assert.match(card.description, /A2A setup:/);
    const disabled = await (await get('/', {...env,WORKER_FREE_TRIAL:'0'})).text();
    const disabledAccess = disabled.match(/id="access-summary">([\s\S]*?)<\/p>/)[1];
    assert.doesNotMatch(disabledAccess, /\d+ free checks/);
    if (!routingToolForProfile(profile)) assert.match(disabledAccess, /No free live trial enabled here/);
  });
}

test('agenda homepage has its existing navigation and does not look like a specialist', async () => {
  const html = await (await get('/', {AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'1'})).text();
  assert.doesNotMatch(html, /id="worker-buyer-guide"/);
  assert.match(html, /id="start-here"/);
  assert.match(html, /Question routing is free/);
});
