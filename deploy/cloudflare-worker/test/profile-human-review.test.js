import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest, agentCard } from '../src/index.js';
import { WORKED_EXAMPLES } from '../src/worked-examples.js';

const origin = 'https://example.test';
const req = path => new Request(origin + path, { headers: { accept: 'text/html', 'x-client-id': 'agenda-owner-landing-tests' } });
const expected = {
  cis_secondary_sanctions: ['central-asia-research', 'Discuss a counterparty evidence review', 'not a sanctions decision'],
  agentic_interaction_trust: ['mcp-a2a-review', 'Discuss an agent permission workflow review', 'not action authorization'],
  gulf_maritime_exposure: ['contact', 'Discuss a voyage document review', 'insurance quotation'],
  market_entry_readiness: ['central-asia-research', 'Discuss a Kazakhstan entry evidence review', 'No partner finding'],
  critical_minerals_due_diligence: ['contact', 'Discuss a mineral dossier evidence review', 'conflict-minerals certification'],
  dual_use_technology_export: ['contact', 'Discuss an export dossier evidence review', 'No HS or ECCN classification decision'],
  agent_financial_guard: ['bank-agent-readiness', 'Discuss a payment workflow readiness review', 'No funds are moved'],
  m2m_escrow_arbiter: ['mcp-a2a-review', 'Discuss delivery-evidence workflow QA', 'No arbitration']
};
const getHtml = async (profile, mode = 'pay_per_call', trial = true) => (await handleRequest(req('/'), {
  AGENT_PROFILE: profile, BILLING_MODE: mode, ...(trial ? { WORKER_FREE_TRIAL: '1' } : {})
})).text();

for (const [profile, [anchor, label, boundary]] of Object.entries(expected)) {
  test('profile-specific human next step: ' + profile, async () => {
    const env = { AGENT_PROFILE: profile, BILLING_MODE: 'pay_per_call', WORKER_FREE_TRIAL: '1' };
    const before = JSON.stringify(agentCard(req('/'), env));
    const html = await getHtml(profile);
    const card = html.match(/<section class="card" id="profile-human-next-step"[\s\S]*?<\/section>/)?.[0];
    assert.ok(card);
    assert.ok(html.indexOf('id="profile-human-next-step"') > html.indexOf('aria-label="Example result"'));
    assert.ok(html.indexOf('id="profile-human-next-step"') < html.indexOf('id="worked-example"'));
    assert.ok(card.includes('https://agendamcp.dpdns.org/work-with-vassiliy#' + anchor));
    assert.ok(card.includes(label));
    assert.ok(card.includes(boundary));
    assert.ok(card.includes('Scope, availability and price are agreed separately in writing'));
    assert.ok(card.includes('An automated check does not purchase human work'));
    assert.ok(card.includes('This link carries no supplied evidence'));
    assert.doesNotMatch(card, /mailto:|<form|<script|<button|\?src=|utm_source=/);
    assert.ok(html.includes('href="#profile-human-next-step">Scope this kind of human review'));
    const price = html.match(/id="access-summary">([\s\S]*?)<\/p>/)[1];
    assert.ok(price.includes(profile === 'm2m_escrow_arbiter' ? '0.05 USDC' : '0.01 USDC'));
    const example = await (await handleRequest(req('/landing-examples.json'), env)).json();
    assert.equal(example.attempt_consumed, false);
    assert.equal(example.evaluation_performed, false);
    assert.deepEqual(example.example, JSON.parse(JSON.stringify(WORKED_EXAMPLES[profile])));
    assert.equal(JSON.stringify(agentCard(req('/'), env)), before);
    for (const other of Object.keys(expected).filter(x => x !== profile)) assert.ok(!card.includes(expected[other][1]));
  });
}

test('preserved root, output, Middle Corridor, and Corridor Assistant do not get duplicate human CTA', async () => {
  for (const profile of ['agenda', 'agent_output_verification', 'kazakhstan', 'corridor_sanctions_assistant']) {
    const html = await getHtml(profile);
    assert.doesNotMatch(html, /id="profile-human-next-step"|Scope this kind of human review/);
    assert.match(html, /href="#scoped-services"/);
  }
});

test('Financial Guard freemium remains free; Escrow paid terms remain conditional', async () => {
  const financial = await getHtml('agent_financial_guard', 'freemium', false);
  const price = financial.match(/id="access-summary">([\s\S]*?)<\/p>/)[1];
  assert.match(price, /Standard evaluation is free during the pilot/);
  assert.doesNotMatch(price, /optional paid tools|USDC per paid check/);
  assert.match(financial, /id="profile-human-next-step"/);
  const escrow = await getHtml('m2m_escrow_arbiter', 'pay_per_call', false);
  const escrowPrice = escrow.match(/id="access-summary">([\s\S]*?)<\/p>/)[1];
  assert.match(escrowPrice, /No free live trial enabled here; 0.05 USDC/);
  assert.match(escrow, /id="profile-human-next-step"/);
});
