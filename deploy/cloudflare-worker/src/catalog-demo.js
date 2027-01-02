import { WORKED_EXAMPLES, FOCUSED_WORKED_EXAMPLES } from './worked-examples.js';
import { reviewSummary } from './product-workflows.js';
import { CATALOG_CASES } from './catalog-cases.js';

export const CATALOG_DEMO_PROMPT = 'Show a free worked example';
export const CATALOG_INPUT_PROMPT = 'Show input requirements';
const PACKAGED_ONLY_SKILLS = new Set([
  'agenda-audit-claims', 'agenda-source-coverage', 'agenda-quote-verification', 'agenda-signals'
]);
export const CATALOG_STARTERS = Object.freeze([
  {prompt: CATALOG_DEMO_PROMPT, operation: 'worked_example'},
  {prompt: CATALOG_INPUT_PROMPT, operation: 'catalog_input_requirements'},
  {prompt: 'Show free trial options', operation: 'catalog_trial_options'}
]);

// Explicit read-only setup. Never reinterpret a case, context, capability,
// attachment or task continuation as a request for setup.
export function catalogOperation(body, profile) {
  if (!body || body.jsonrpc !== '2.0' ||
      !['SendMessage', 'message/send', 'tasks/send'].includes(body.method) ||
      Object.keys(body).some(key => !['jsonrpc', 'id', 'method', 'params'].includes(key)) ||
      !['string', 'number'].includes(typeof body.id) ||
      (typeof body.id === 'number' && !Number.isFinite(body.id))) return null;
  const params = body.params;
  if (!params || Object.keys(params).some(key => !['message', 'configuration'].includes(key))) return null;
  // The upstream A2A SDK sends an empty configuration object even when
  // the caller requests no options. No non-empty configuration is setup.
  if (Object.hasOwn(params, 'configuration') &&
      (body.method !== 'SendMessage' || !params.configuration ||
        typeof params.configuration !== 'object' || Array.isArray(params.configuration) ||
        Object.keys(params.configuration).length !== 0)) return null;
  const message = params.message;
  if (!message || Object.keys(message).some(key => !['messageId', 'message_id', 'role', 'parts', 'kind'].includes(key)) ||
      !['ROLE_USER', 'user'].includes(message.role) || !Array.isArray(message.parts) || message.parts.length !== 1) return null;
  const part = message.parts[0];
  if (!part || Object.keys(part).some(key => !['kind', 'text'].includes(key)) ||
      (part.kind && part.kind !== 'text') || typeof part.text !== 'string') return null;
  const command = part.text.trim().toLowerCase();
  if (CATALOG_CASES[profile]?.[0]?.toLowerCase() === command) return 'focused_worked_example';
  return CATALOG_STARTERS.find(item => item.prompt.toLowerCase() === command)?.operation || null;
}

export function isCatalogDemo(body) {
  return catalogOperation(body) === 'worked_example';
}

export function addCatalogOnboarding(card, profile, origin) {
  if (!WORKED_EXAMPLES[profile] || !card.skills.length) return card;
  const isJsonExample = value => {
    try {JSON.parse(value); return true;}
    catch {return false;}
  };
  // Catalogue consoles send these strings as a single text part. Preserve
  // valid JSON-as-text evaluation examples, but keep ordinary paid intent
  // descriptions out of the clickable starter list.
  const intents = card.skills.flatMap(skill => (skill.examples || [])
    .filter(value => !isJsonExample(value) && !CATALOG_STARTERS.some(item => item.prompt === value))
    .map(text => ({skill_id: skill.id, text})));
  card.skills = card.skills.map(skill => ({
    ...skill,
    description: PACKAGED_ONLY_SKILLS.has(skill.id)
      ? 'Local packaged MCP handoff; the hosted A2A endpoint does not run this tool. ' + skill.description
      : skill.description,
    examples: (skill.examples || []).filter(isJsonExample)
  }));
  const focus = CATALOG_CASES[profile];
  const starters = focus ? [{prompt: focus[0], operation: 'focused_worked_example'}, ...CATALOG_STARTERS] : CATALOG_STARTERS;
  // For Output, a marketplace may index only the start of a skill description.
  // Keep the real evaluation contract first; exact demo starters stay distinct.
  const focusedCopy = focus ? focus[1] + ' Send "' + focus[0] + '" alone for a free saved case. ' : '';
  const skillCopy = profile === 'agent_output_verification'
    ? (card.skills[0].description + ' ' + focusedCopy).trimEnd()
    : focusedCopy + card.skills[0].description;
  card.skills[0] = {
    ...card.skills[0],
    description: skillCopy +
      ` Send "${CATALOG_DEMO_PROMPT}", "Show input requirements" or "Show free trial options" alone for read-only setup without payment or a trial attempt. These commands do not evaluate your input. Check access separately before an evaluation; do not pay automatically.`,
    inputModes: [...new Set([...(card.skills[0].inputModes || card.defaultInputModes || []), 'text/plain'])],
    examples: [...starters.map(item => item.prompt), ...card.skills[0].examples]
  };
  card.x_agenda_intelligence.catalog_demo = {
    operation: 'worked_example', prompt: CATALOG_DEMO_PROMPT,
    endpoint: `${origin}/message/send`, method: 'SendMessage',
    input: 'One text part containing only the exact prompt; no case data, metadata or continuation.',
    result: 'A saved synthetic input, findings and repair example where available, with a link to review your own input.',
    evaluation_performed: false, attempt_consumed: false, authorization_granted: false,
    authentication: 'The serving deployment authorization still applies.'
  };
  const profileContract = card.x_agenda_intelligence;
  const firstRouting = profileContract.onboarding?.first_call;
  const freeTrial = profileContract.a2a_free_trial;
  const nextAfterSetup = firstRouting ? {
    kind: 'free_orientation',
    tool: firstRouting.tool,
    input_part: 'text',
    payment_required: false,
    attempt_consumed: false,
    result_boundary: 'This routes a question; it does not perform a specialist evaluation or authorize action.'
  } : freeTrial ? {
    kind: 'optional_trial',
    extension_uri: freeTrial.uri,
    status_key: 'status_wire_request',
    evaluation_message_key: 'evaluation_message',
    check_status_first: true,
    fallback_prompt: CATALOG_DEMO_PROMPT,
    fallback_is_live_evaluation: false,
    on_unavailable: 'Stop or use the saved example. If status offers a local alternative, use it without submitting another hosted evaluation.'
  } : {
    kind: 'inspect_admission',
    pricing_url: `${origin}/.well-known/x402`,
    fallback_prompt: CATALOG_DEMO_PROMPT,
    fallback_is_live_evaluation: false
  };
  profileContract.catalog_onboarding = {
    schema_version: 1, endpoint: `${origin}/message/send`, method: 'SendMessage',
    commands: starters,
    first_wire_request: {
      url: `${origin}/message/send`,
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'A2A-Version': '1.0'},
      body: JSON.stringify({jsonrpc: '2.0', id: 'catalog-input-requirements', method: 'SendMessage',
        params: {message: {messageId: 'catalog-input-requirements', role: 'ROLE_USER',
          parts: [{text: CATALOG_INPUT_PROMPT}]}, configuration: {}}}),
      expected_result_kind: 'catalog_input_requirements',
      instruction: 'Replace both IDs for a new request. Send the body as raw JSON. Honor configured authentication; do not attach evidence or payment.'
    },
    next_after_setup: {
      ...nextAfterSetup,
      automatic_payment: false,
      automatic_evaluation_retry: false
    },
    optional_journey: {
      header: 'X-Agenda-Journey-Id',
      format: 'fresh random UUIDv4',
      scope: 'Repeat only on this origin for card discovery, requirements and the first evaluation; discard afterward.',
      affects_admission: false
    },
    input: 'Send one exact command as a single text part, without case data, metadata or continuation.',
    evaluation_performed: false, attempt_consumed: false, authorization_granted: false,
    evaluation_intents: intents,
    evaluation_intents_note: 'Illustrative task descriptions, not text-only starters. Submit your own authorized input using the published contract and normal admission.'
  };
  return card;
}

export function catalogDemoContent(profile, origin, trial, focused = false) {
  const general = WORKED_EXAMPLES[profile];
  const focus = FOCUSED_WORKED_EXAMPLES[profile];
  const example = general ? structuredClone(focused && focus ? {kind: general.kind, ...focus} : general) : null;
  if (!example) return null;
  const caseDescription = focused ? CATALOG_CASES[profile]?.[1] : null;
  const summary = reviewSummary(example.response);
  const followUp = reviewSummary(example.follow_up?.response);
  const next = {
    review_url: `${origin}/`,
    ...(profile === 'kazakhstan' && trial
      ? {live_sample_url: `${origin}/?source=agenstry#shipment-example-run`} : {}),
    ...(profile === 'm2m_escrow_arbiter' && focused ? {agenstry_example_url: `${origin}/?source=agenstry#worked-example`} : {}),
    ...(trial ? { trial_terms_url: `${origin}${trial.endpoint}` } : {}),
    instruction: trial ? 'Open the product page, replace the illustrative input with your own authorized evidence, and deliberately run a free check. Shared allowance limits apply.'
      : 'Open the product page and read its input and access requirements before submitting your own evidence.'
  };
  const markdown = [
    focused ? '# ' + CATALOG_CASES[profile][0] : '# Saved worked example',
    ...(caseDescription ? [caseDescription] : []),
    'Precomputed synthetic example. Your own material has not been evaluated. No payment or trial attempt was consumed.',
    ...(next.live_sample_url ? [`[Run a free sample check](${next.live_sample_url}). Opening the link does not run a check; select the sample button to use one available trial attempt.`] : []),
    ...(next.agenstry_example_url ? [`[Open the Escrow walkthrough from Agenstry](${next.agenstry_example_url}) to continue to the delivery form.`] : []),
    '## Illustrative input',
    '```json\n' + JSON.stringify(example.request, null, 2) + '\n```',
    ...(summary ? [
      `## Saved findings\nReturned route: **${summary.route}**`,
      ...summary.gaps.slice(0, 6).map(gap => '- ' + gap),
      ...(summary.gaps.length > 6 ? [`The structured example contains all ${summary.gaps.length} reported gaps.`] : []),
      ...(summary.actions.length ? ['## Next steps for this example', ...summary.actions.slice(0, 3).map(action => '- ' + action)] : [])
    ] : ['The structured example contains the saved result and its review boundaries.']),
    ...(followUp ? [`## Saved follow-up\nAfter the illustrated correction or change: **${followUp.route}**. This is another saved fixture, not a new evaluation.`] : []),
    `## Review your own material\n[Open the product page](${next.review_url}). ${next.instruction}`,
    ...(trial ? [`[Read the free-trial input and limits](${next.trial_terms_url}).`] : []),
    'Human review is required. This example does not verify factual truth or authorize an action.'
  ].join('\n\n');
  return { markdown, data: {
    schema_version: 1, kind: 'precomputed_synthetic_fixture', product_profile: profile,
    evaluation_performed: false, attempt_consumed: false, authorization_granted: false,
    human_review_required: true, ...(caseDescription ? {case_description:caseDescription} : {}), example, next
  } };
}
