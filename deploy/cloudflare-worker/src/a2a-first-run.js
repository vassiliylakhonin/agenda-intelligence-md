// The tasks in this small discovery contract are opt-in, not a default router.
import { CARD_EXTENSION_URI } from './card-extension.js';
import { A2A_TRIAL_URI } from './a2a-trial.js';

const requirements = { id: 'requirements', extension_uri: CARD_EXTENSION_URI,
  path: ['x_agenda_intelligence', 'catalog_onboarding', 'first_wire_request'] };
const status = { id: 'free_status', extension_uri: A2A_TRIAL_URI,
  path: ['status_wire_request'] };
const evaluate = { id: 'free_evaluate', extension_uri: A2A_TRIAL_URI,
  path: ['evaluation_wire_request'] };

export const A2A_FIRST_RUN = {
  version: 1,
  select_by: 'requested_operation_not_subject',
  resolve_url: 'match_profile_then_copy_onboarding_card_from_same_gate',
  unknown_or_ambiguous_intent: 'ask_for_intent',
  intents: {
    verify_quote: {
      use_when: 'Compare a quote or numerical claim already written in a draft with a supplied source excerpt. This applies to any topic, including rail, maritime and minerals.',
      profile: 'agent_output_verification',
      steps: [requirements, status, evaluate],
      free_evaluate_requires: {
        caller_opt_in: true,
        availability_status: 'available',
        minimum_remaining_attempts: 1,
        input: 'one_draft_quote_and_one_source_excerpt',
      },
      result_scope: 'Find a discrepancy in the supplied material. Does not independently verify the source or authorize relay.',
    },
    route_corridor_sanctions: {
      use_when: 'Route an actual Middle Corridor sanctions question and learn what evidence is needed. Do not choose just because a draft quote mentions a corridor.',
      profile: 'corridor_sanctions_assistant',
      steps: [requirements],
      result_scope: 'First-run setup only. Does not screen a counterparty or execute an evaluation.',
    },
  },
  payment_fallback: false,
  evaluation_retry: false,
};
