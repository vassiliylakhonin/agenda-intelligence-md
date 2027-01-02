import test from 'node:test';
import assert from 'node:assert/strict';
import { agentCard, toSpecWireCard, mcpServerCard } from '../src/index.js';
import { CARD_DESCRIPTIONS } from '../src/card-descriptions.js';
import { A2A_TRIAL_URI } from '../src/a2a-trial.js';
import { TRIAL_PROFILES } from '../src/trial-profiles.js';
import { routingToolForProfile } from '../src/pricing-policy.js';
import { validateAgentCard } from '../scripts/verify-agent-card.js';

const request = new Request('https://example.test/.well-known/agent-card.json');
for (const profile of Object.keys(TRIAL_PROFILES)) {
  test(`${profile}: published result precedes trial guidance and guidance is conditional`, () => {
    const base = { AGENT_PROFILE: profile, BILLING_MODE: 'pay_per_call' };
    for (const enabled of [undefined, '0', '1']) {
      const env = { ...base, WORKER_FREE_TRIAL: enabled };
      const card = agentCard(request, env);
      const original = CARD_DESCRIPTIONS[profile];
      const advertised = enabled === '1' && !routingToolForProfile(profile);
      assert.equal(card.description.includes('No-wallet trial:'), advertised);
      if (advertised) {
        if (profile === 'agent_output_verification') {
          assert.match(original, /^Check AI-generated reports for missing citations, mismatched quotes and evidence gaps against supplied source excerpts/);
          assert.ok(card.description.startsWith(original + ' A2A setup:'));
          assert.ok(card.description.indexOf('No-wallet trial:') > original.length);
          assert.match(original, /no wallet or trial attempt to view it/);
          assert.match(card.description, /MCP free_trial_status, then review_answer for findings by line or free_trial for a structured claim audit/);
          assert.match(card.description, /status tool links to local review-answer/);
          const review = card.x_agenda_intelligence.onboarding.first_evaluation.simple_answer_review;
          assert.equal(review.status_tool, 'free_trial_status');
          assert.equal(review.input_check_tool, 'validate_input');
          assert.match(review.local_fallback, /local_alternative/);
        } else {
          assert.ok(card.description.startsWith(original + ' A2A setup:'));
          assert.match(card.description, /No-wallet trial:/);
          assert.match(card.description, /MCP free_trial_status, then free_trial with its inputSchema arguments/);
        }
        assert.ok(card.description.includes(A2A_TRIAL_URI));
        assert.match(card.description, /capabilities\.extensions.*params\.status_wire_request first/);
        assert.ok(card.capabilities.extensions.some(extension => extension.uri === A2A_TRIAL_URI));
        assert.equal(card.x_agenda_intelligence.onboarding.first_evaluation.a2a.wire_card_extension_uri,A2A_TRIAL_URI);
        assert.match(card.description, /Shared-network limits and configured authentication apply/);
      } else assert.ok(card.description.startsWith(original + ' A2A setup:'));
      assert.match(card.description, /send "Show input requirements" alone/);
      assert.doesNotMatch(card.description, /x_agenda_intelligence\.a2a_free_trial/);
      assert.equal(mcpServerCard(request, env).description, card.description);
      assert.deepEqual(validateAgentCard(toSpecWireCard(card)), []);
    }
  });
}

test('Output Verification legacy enable flag and configured Bearer stay honest', () => {
  const output = agentCard(request, { AGENT_PROFILE: 'agent_output_verification', OUTPUT_VERIFICATION_TRIAL: '1' });
  assert.match(output.description, /No-wallet trial:/);
  assert.match(output.description, /Not a fact check/);
  const cis = agentCard(request, { AGENT_PROFILE: 'cis_secondary_sanctions', WORKER_FREE_TRIAL: '1',
    CIS_SECONDARY_SANCTIONS_API_KEY: 'synthetic-test-key' });
  assert.match(cis.description, /configured authentication apply/);
  assert.equal(cis.x_agenda_intelligence.onboarding.authentication, 'bearer_required');
  assert.ok(cis.securityRequirements.length > 0);
  assert.doesNotMatch(cis.description, /no authentication|unlimited|daily reset|guaranteed/i);
});
