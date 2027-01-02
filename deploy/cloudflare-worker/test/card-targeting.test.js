import test from 'node:test';
import assert from 'node:assert/strict';
import {agentCard} from '../src/index.js';

const card = async profile => agentCard(new Request('https://example.test/.well-known/agent-card.json'),
  {AGENT_PROFILE:profile,WORKER_FREE_TRIAL:'1',BILLING_MODE:'pay_per_call'});

test('selection copy stays focused without changing machine source keys or advice boundaries', async () => {
  for (const profile of ['kazakhstan','gulf_maritime_exposure','cis_secondary_sanctions','corridor_sanctions_assistant']) {
    const result = await card(profile);
    const copy = [result.description, ...result.skills.flatMap(skill => [skill.name,skill.description,...skill.tags])].join(' ');
    assert.doesNotMatch(copy,/\binsurance\b|(?<!marine cargo )\binsurers?\b/i,profile);
    assert.match(JSON.stringify(result.x_agenda_intelligence.boundaries),/No .*advice/);
    if (profile === 'kazakhstan') assert.ok(result.x_agenda_intelligence.required_before_go.includes('insurance_clause_or_underwriter_note'));
    if (profile === 'gulf_maritime_exposure') assert.ok(result.x_agenda_intelligence.required_before_review.includes('pi_insurance_certificate'));
  }
});

test('shipment, policy-memo and AI-report discovery have distinct jobs', async () => {
  const corridor = await card('kazakhstan'), agenda = await card('agenda'), output = await card('agent_output_verification');
  assert.ok(corridor.skills.some(skill => skill.id === 'middle-corridor-shipment-memo-check'));
  assert.ok(!corridor.skills.some(skill => ['risk-memo-quality-gate','a2a-evidence-pack-linter'].includes(skill.id)));
  assert.ok(agenda.skills.some(skill => skill.id === 'agenda-validate-memo'));
  assert.match(agenda.skills.find(skill => skill.id === 'agenda-audit-claims').name,/Packaged policy-memo/);
  assert.match(output.description,/^Check AI-generated reports for missing citations, mismatched quotes and evidence gaps against supplied source excerpts/);
  assert.match(output.description,/Saved fictional example: draft 120 participants, source 102; no wallet or trial attempt to view it/);
  assert.match(output.description,/No-wallet trial/);
  assert.ok(output.description.indexOf('Return findings and repair steps before a person reviews') < output.description.indexOf('No-wallet trial'));
  const main = output.skills.find(skill => skill.id === 'agent-output-verification');
  assert.equal(main.name,'Check AI citations against source excerpts');
  assert.match(main.description,/^Find missing citations, unknown source IDs and mismatched quotes/);
  assert.equal(main.tags.length,8);
  assert.ok(main.examples.includes('Show a one-claim citation check'));
  const intents = output.x_agenda_intelligence.catalog_onboarding.evaluation_intents
    .filter(item => item.skill_id === main.id).map(item => item.text);
  assert.ok(intents.some(text => text.includes('citations in an AI report')));
  assert.ok(intents.some(text => text.includes('missing citations and quote mismatches')));
  assert.ok(intents.some(text => text.includes('quoted passage appears in the supplied source excerpt')));
  assert.ok(intents.every(text => !main.examples.includes(text)));
  assert.match(output.description,/Not a fact check/);
  assert.match(output.x_agenda_intelligence.evaluation_boundary,/mandatory human review/);
});

test('trade cards lead with distinct shipment, voyage and counterparty jobs', async () => {
  const middleCorridor = await card('kazakhstan');
  const gulf = await card('gulf_maritime_exposure');
  const assistant = await card('corridor_sanctions_assistant');

  assert.match(middleCorridor.description, /^Before signature or shipment/);
  assert.match(middleCorridor.description, /missing customs, carrier and counterparty evidence/);
  assert.ok(middleCorridor.skills[0].tags.includes('shipment-dossier'));
  assert.match(gulf.description, /^Before chartering or fixture/);
  assert.match(gulf.description, /No live vessel tracking or ownership verification/);
  assert.ok(gulf.skills[0].tags.includes('pre-fixture'));
  assert.match(assistant.description, /^Describe your shipment or trade counterparty and the decision ahead/);
  assert.ok(assistant.skills[0].tags.includes('trade-counterparty'));
  const intents = assistant.x_agenda_intelligence.catalog_onboarding.evaluation_intents;
  assert.ok(intents.some(item => item.skill_id === 'corridor-sanctions-orientation' && item.text.includes('re-export file')));
});
