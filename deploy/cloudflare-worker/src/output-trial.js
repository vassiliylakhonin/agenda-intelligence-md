import { beginTrialRecovery, abandonTrialRecovery, refundTechnicalTrial, sealTrialResult } from './trial-recovery.js';
import {technicalRemediation,REMEDIATION_PROFILES} from './remediation.js';
import { readBoundedJson, jsonInputDiagnostics, MAX_JSON_BODY_BYTES } from './request-body.js';
import { paymentTraceId, paymentTraceResponse } from './payment-trace.js';
import { tokenHash } from './payment-ledger.js';
import { trialProfile, trialPath, OUTPUT_TRIAL_PATH, MCP_TRIAL_TOOL, MCP_TRIAL_STATUS_TOOL, MCP_TRIAL_FEEDBACK_TOOL } from './trial-profiles.js';
import { recordTrialCompletion } from './trial-receipts.js';
import {evaluationAmount,financialGuardFreePilot} from './pricing-policy.js';

export { OUTPUT_TRIAL_PATH };
export const OUTPUT_REST_EXAMPLE_PATH = '/.well-known/examples/rest/agent_output_verification.json';
export const OUTPUT_MCP_EXAMPLE_PATH = '/.well-known/examples/tools/agent_output_verification.json';
export const WORKER_TRIAL_LIMIT = 10;
export const OUTPUT_TRIAL_LIMIT = WORKER_TRIAL_LIMIT;
export function trialAttemptLimit(profile) {
  return profile === 'agent_output_verification' ? OUTPUT_TRIAL_LIMIT : WORKER_TRIAL_LIMIT;
}
export const OUTPUT_TRIAL_DAILY_LIMIT = 1000;

export const OUTPUT_LOCAL_REVIEW_DOCS =
  'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/integrations/rag-output.md#install-without-a-checkout';

export function withOutputTrialLocalAlternative(response, profile, limitReason) {
  if (profile !== 'agent_output_verification' || limitReason !== 'network_allowance_exhausted') {
    return response;
  }
  return {
    ...response,
    local_alternative: {
      package: 'agenda-intelligence-md',
      tool: 'review-answer',
      documentation: OUTPUT_LOCAL_REVIEW_DOCS,
      scope: 'Review an answer against supplied source text locally using the separate answer/sources input format. This does not use or reset the hosted trial allowance.',
      example_is_synthetic: true,
      example_input: {
        answer: 'The pilot processed 120 invoices. [pilot-1]',
        sources: [{ source_id: 'pilot-1', text: 'The pilot processed 120 invoices.' }],
      },
    },
  };
}

export function outputTrialEnabled(profile, env = {}) {
  return Boolean(trialProfile(profile)) && (env.WORKER_FREE_TRIAL === '1' ||
    (profile === 'agent_output_verification' && env.OUTPUT_VERIFICATION_TRIAL === '1'));
}

export function outputTrialTerms(profile = 'agent_output_verification', env = {}) {
  const config = trialProfile(profile);
  const standardFree = financialGuardFreePilot(profile, env);
  const evaluationEndpoint = config.route || '/mcp';
  const evaluationTransport = config.route ? 'rest' : 'mcp';
  return { endpoint: trialPath(profile), agent_profile: profile, tool: config.tool,
    mcp_tool: MCP_TRIAL_TOOL, mcp_status_tool: MCP_TRIAL_STATUS_TOOL,
    service_limits:REMEDIATION_PROFILES[profile]?.service_limits||[],
    source_type_keys:REMEDIATION_PROFILES[profile]?.source_types||[],
    source_record_requirements:REMEDIATION_PROFILES[profile]?.source_record_requirements||[],
    feedback:{mcp_tool:MCP_TRIAL_FEEDBACK_TOOL,endpoint:'/telemetry/trial-feedback',
      responses:['useful_next_step','still_blocked'],optional:true,requires_recent_completion:true,
      scope:'Same network and product as trial.attempt_id; no evaluation or allowance consumption. Do not send input or result text.'},
    follow_up:{mcp_tool:MCP_TRIAL_TOOL,consumes_another_attempt:true,
      guidance:profile==='critical_minerals_due_diligence'
        ? 'Review dossier_review.owner_actions, obtain the missing authorized source excerpts and rerun with the updated dossier. Keep project, commodity and scope consistent. Do not retry unchanged input just to raise the score; illustrative evidence remains insufficient.'
        : 'Review the evidence gaps and rerun only after updating your supplied input. Each admitted rerun consumes another attempt; no automatic retry.'},
    a2a: {endpoint:'/message/send',method:'SendMessage',metadata_key:'com.agenda/free-trial',operations:['status','evaluate','feedback'],shared_allowance:true},
    input_preflight:{endpoint:'/v1/validate-input',mcp_tool:'validate_input',target_tool:MCP_TRIAL_TOOL,
      input_mode:'same_raw_fields_as_trial',evaluation_performed:false,attempt_consumed:false,
      guidance:'Check {tool:free_trial,input:your_request} without evaluating or restoring allowance. Existing production authentication applies.'},
    exhausted_next_steps:{saved_example:'/?example=1#worked-example',automatic_retry:false,automatic_payment:false,
      guidance:standardFree
        ? 'Keep your input and last completed result. Validate the input, inspect the saved example, or use the standard free evaluation within the hosted quota. The trial campaign allowance does not reset daily.'
        : 'Keep your input and last completed result. Validate input free, inspect the saved example, or explicitly choose a separately priced evaluation. The network campaign allowance does not reset daily.'},
    availability_endpoint: trialPath(profile) + '?availability=1',
    worked_example_url: '/?example=1#worked-example',
    evaluation_kind: config.kind || 'evidence_review', attempts_per_network: trialAttemptLimit(profile),
    daily_service_limit: OUTPUT_TRIAL_DAILY_LIMIT, payment_required: false,
    network_reset_policy:"campaign_no_scheduled_reset",
    recovery:{header:'Idempotency-Key',format:'32-128 random ASCII letters/digits/_/- (use at least 128 random bits)',
      ttl_seconds:86400,same_network_product_and_input:true,encrypted_result:true,automatic_retry:false,
      technical_refund_network_cap:2,technical_refund_fleet_daily_cap:100,
      scope:'Only technical evaluation or completion-storage failure can return an attempt, within the additional refund caps. Evidence gaps and adverse findings remain consumed. Keep the exact key private. Pending concurrent calls return 409; changed input returns 409. Expired keys return 410, never reexecute.'},daily_capacity_reset_policy:"next_utc_midnight",
    scope: `${trialAttemptLimit(profile)} attempts per network address per product for this trial campaign; shared networks share the allowance. Daily capacity is shared across all products.`,
    ...(profile === 'agent_output_verification' && env.BILLING_MODE === 'pay_per_call' ? {paid_continuation:{
      operation:'agent_output_verification',endpoint:evaluationEndpoint,method:'POST',transport:'rest',
      price_usdc:evaluationAmount(profile,config.tool),network:'eip155:8453',
      input_schema_url:'/.well-known/schemas/tools/agent_output_verification/input.schema.json',
      example_url:OUTPUT_REST_EXAMPLE_PATH,example_format:'raw_json_body',example_is_synthetic:true,
      mcp_example_url:OUTPUT_MCP_EXAMPLE_PATH,pricing_url:'/.well-known/x402',
      input_preflight:{mcp_tool:'validate_input',endpoint:'/v1/validate-input',target_tool:'agent_output_verification',
        input_format:'{tool: agent_output_verification, input: your structured claims/evidence object}',payment_required:false},
      same_input_schema:true,explicit_payment_required:true,automatic_payment:false,automatic_retry:false,
      scope:'Review caller-declared claims and supplied evidence, including evidence gaps and quote mismatches. Not independent fact-checking, semantic verification or authorization. Human review stays required.',
      guidance:'You do not need to pay to view this completed result. Use another free attempt for a genuinely revised request if available. To choose a separate paid structured review, validate the canonical claims/evidence input free first (normalize any legacy aliases and supply source_type). The REST example is the raw JSON body; for MCP use only arguments from the separate MCP example. Then use the paid REST endpoint and its current payment requirements only after explicit payment approval. Do not send payment credentials to a trial. A valid REST request without payment or entitlement returns a payment challenge without evaluation.'
    }} : {}),
    paid_endpoint: standardFree ? null : evaluationEndpoint,
    paid_transport: standardFree ? null : evaluationTransport,
    paid_price_usdc: standardFree ? 0 : evaluationAmount(profile,config.tool),
    ...(standardFree ? {standard_evaluation:{
      endpoint:evaluationEndpoint,transport:evaluationTransport,payment_required:false,price_usdc:0,
      consumes_trial_attempt:false,subject_to_hosted_quota:true
    }} : {}) };
}

export async function trialClientKey(request, env, profile) {
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip || !env.PAYMENT_LEDGER?.prepare) throw new Error('trial_store_unavailable');
  // Preserve the already shipped Output campaign keys; all other profiles have
  // independent allowances in the same table and the same fleet-wide daily cap.
  const namespace = profile === 'agent_output_verification' ? 'output-trial-v1:' : 'worker-trial-v1:' + profile + ':';
  return tokenHash(namespace + (env.CALLER_HASH_SALT || '') + ':' + ip.trim().toLowerCase());
}

// Advisory, read-only snapshot for this request's network. It reserves nothing;
// only the atomic POST admission below can grant an evaluation.
export async function outputTrialAvailability(request, env, profile) {
  const client = await trialClientKey(request, env, profile);
  const now = new Date().toISOString();
  const state = await env.PAYMENT_LEDGER.prepare(`SELECT
    (SELECT COUNT(*) FROM output_verification_trials WHERE client_hash = ?1) AS network_used,
    ((SELECT COUNT(*) FROM output_verification_trials WHERE reserved_day = ?2) + (SELECT COUNT(*) FROM trial_technical_refunds WHERE reserved_day = ?2)) AS daily_used`)
    .bind(client, now.slice(0, 10)).first();
  if (!state || ![state.network_used, state.daily_used].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('trial_store_unavailable');
  }
  const status = state.network_used >= trialAttemptLimit(profile) ? 'network_allowance_exhausted'
    : state.daily_used >= OUTPUT_TRIAL_DAILY_LIMIT ? 'daily_capacity_exhausted' : 'available';
  return { status, remaining_attempts: Math.max(0, trialAttemptLimit(profile) - state.network_used),
    checked_at: now, reset_at: status === 'daily_capacity_exhausted'
      ? new Date(Date.parse(now.slice(0, 10) + 'T00:00:00Z') + 86400000).toISOString() : null,
    advisory: true, attempt_consumed: false };
}

// One INSERT serializes both limits. Client-controlled labels, cookies and UA
// never create another allowance. Only Cloudflare's connecting address is used.
export async function reserveOutputTrial(request, env, attempt = crypto.randomUUID(), profile = 'agent_output_verification') {
  if (!env.PAYMENT_LEDGER?.batch) throw new Error('trial_store_unavailable');
  const client = await trialClientKey(request, env, profile);
  const now = new Date().toISOString();
  // D1 batch is one transaction: observe the exact pre-reservation limits and
  // perform the unchanged atomic INSERT without another caller interleaving.
  // Network exhaustion takes precedence when both limits are reached: waiting
  // until tomorrow does not restore this product's campaign allowance.
  const [state, inserted] = await env.PAYMENT_LEDGER.batch([
    env.PAYMENT_LEDGER.prepare(`SELECT CASE
      WHEN (SELECT COUNT(*) FROM output_verification_trials WHERE client_hash = ?1) >= ?3
        THEN 'network_allowance_exhausted'
      WHEN ((SELECT COUNT(*) FROM output_verification_trials WHERE reserved_day = ?2) + (SELECT COUNT(*) FROM trial_technical_refunds WHERE reserved_day = ?2)) >= ?4
        THEN 'daily_capacity_exhausted'
      ELSE NULL END AS limit_reason`).bind(client, now.slice(0, 10), trialAttemptLimit(profile), OUTPUT_TRIAL_DAILY_LIMIT),
    env.PAYMENT_LEDGER.prepare(`
    INSERT INTO output_verification_trials(reservation_id, client_hash, reserved_day, reserved_at)
    SELECT ?1, ?2, ?3, ?4
    WHERE (SELECT COUNT(*) FROM output_verification_trials WHERE client_hash = ?2) < ?5
      AND ((SELECT COUNT(*) FROM output_verification_trials WHERE reserved_day = ?3) + (SELECT COUNT(*) FROM trial_technical_refunds WHERE reserved_day = ?3)) < ?6
    RETURNING reservation_id
  `).bind(attempt, client, now.slice(0, 10), now,
    trialAttemptLimit(profile), OUTPUT_TRIAL_DAILY_LIMIT)
  ]);
  const limit = state?.results?.[0]?.limit_reason;
  const reserved = inserted?.results?.[0]?.reservation_id === attempt;
  if (state?.success !== true || inserted?.success !== true ||
      ![null, 'network_allowance_exhausted', 'daily_capacity_exhausted'].includes(limit) ||
      reserved !== (limit === null)) throw new Error('trial_store_unavailable');
  return { reserved, limit_reason: limit,
    reset_at: limit === 'daily_capacity_exhausted' ? Date.parse(now.slice(0, 10) + 'T00:00:00Z') + 86400000 : null };
}

// A refused input never reaches reservation or evaluation. Offer only discovery
// and validation, not a runnable evaluation with substituted evidence.
function trialInputRecovery(request, terms, parseError = null) {
  const target = terms.mcp_tool;
  const diagnostics = parseError ? jsonInputDiagnostics(request,parseError) : null;
  const instruction = diagnostics?.failure === 'body_too_large'
    ? `Reduce the request to at most ${MAX_JSON_BODY_BYTES} UTF-8 bytes.`
    : diagnostics?.failure === 'invalid_utf8'
      ? 'Encode your JSON request in UTF-8.'
      : diagnostics?.failure === 'empty_body'
        ? 'The request body is empty. Serialize your own input object once.'
        : diagnostics && ['form_urlencoded','multipart'].includes(diagnostics.media_type)
          ? 'Send a JSON object, not form fields or multipart data.'
          : diagnostics
            ? 'Serialize your input as a complete JSON object once; do not send shell quoting or a JSON string containing JSON.'
            : 'Correct the rejected fields against the published schema; do not invent missing evidence.';
  const path = new URL(request.url).pathname;
  const schema_inspection = terms.endpoint ? {method:'GET',path:terms.endpoint}
    : {method:'POST',path,headers:{'Content-Type':'application/json','MCP-Protocol-Version':'2025-11-25'},
        body:{jsonrpc:'2.0',id:'inspect-trial-schema',method:'tools/list'}};
  return {
    evaluation_performed:false,attempt_consumed:false,payment_required:false,automatic_retry:false,automatic_payment:false,
    input_recovery:{
      target_tool:target,schema_inspection,
      preflight:{endpoint:'/v1/validate-input',method:'POST',mcp_tool:'validate_input',target_tool:target,
        instruction:'Send {tool: target_tool, input: your corrected input object}. Production authentication still applies. This validates shape only.'},
      ...(diagnostics?{input_diagnostics:diagnostics}:{}),
      instruction:instruction+' Inspect the public example and replace illustrative values with your own authorized evidence. Validation consumes no attempt and does not evaluate. Submit a corrected trial explicitly only if you choose to.',
    },
  };
}

export async function handleOutputTrial(request, env, { validate, evaluate, emit, respond, originGroup = () => 'unknown_origin', profile = 'agent_output_verification', readInput = readBoundedJson, allowProductionAuthorization = false, terms = outputTrialTerms(profile, env) }) {
  const attempt = crypto.randomUUID();
  const trace = paymentTraceId(request);
  const log = (stage, reason, status, validation = null, trial_limit_reason = null) => emit({ stage, reason, status, validation, trial_limit_reason,
    attempt_id: attempt, payment_trace_id: trace, minimum_usdc: 0 });
  const reply = (body, status = 200, headers = {}) => paymentTraceResponse(respond(body, status,
    { 'cache-control': 'no-store', ...headers }), trace, attempt);
  log('request_received', 'free_trial', null);
  if (request.headers.has('x-payment-tx') || request.headers.has('x-payment-signature') || request.headers.has('payment-signature') || request.headers.has('x-payment') ||
      (request.headers.has('authorization') && !allowProductionAuthorization)) {
    log('preview_failed', 'trial_credentials_not_applicable', 400);
    return reply({ code: 'trial_credentials_not_applicable', error: 'Do not send payment credentials to the free trial. Only configured production authentication is accepted.', trial: terms }, 400);
  }
  let checked;
  try { checked = validate(await readInput(request)); }
  catch (error) {
    const status = error.status === 413 ? 413 : 400;
    log('payment_rejected', 'invalid_paid_request', status,
      { category: status === 413 ? 'body_too_large' : 'invalid_json', error_count: 1 });
    return reply({ code: 'invalid_trial_request', error: status === 413 ? 'Request body is too large.' : 'Send a valid JSON object.',
      ...trialInputRecovery(request,terms,error) }, status);
  }
  if (checked.errors.length) {
    log('payment_rejected', 'invalid_paid_request', 400, { category: 'schema_validation_failed', error_count: checked.errors.length });
    return reply({ code: 'invalid_trial_request', errors: checked.errors, ...(checked.remediation?{remediation:checked.remediation}:{}), trial: terms,
      ...trialInputRecovery(request,terms) }, 400);
  }
  log('request_validated', 'free_trial', null);
  let recovery, client;
  try {
    client = await trialClientKey(request,env,profile);
    recovery = await beginTrialRecovery(request,env,client,attempt,checked.value,terms.tool);
    if (recovery?.error) return reply({code:recovery.error,attempt_consumed:false,automatic_payment:false},recovery.status);
    if (recovery?.replayed) return paymentTraceResponse(respond(recovery.replayed,200,
      {'cache-control':'no-store','x-trial-replayed':'1'}),trace,recovery.attempt);
  } catch { return reply({code:'trial_unavailable',attempt_consumed:false},503); }
  const releaseUnreserved = () => abandonTrialRecovery(env,recovery,attempt).catch(()=>{});
  const technicalFailure = async code => {
    let refunded = false;
    try { refunded = await refundTechnicalTrial(env,client,attempt,recovery); } catch { /* Fail closed: never promise an unconfirmed refund. */ }
    log('preview_failed',code,503);
    return reply({code,remediation:technicalRemediation(profile,code),attempt_consumed:!refunded,
      technical_refund:refunded,automatic_payment:false,
      error:refunded ? 'Technical failure; the reserved attempt was returned. Retry explicitly with the same Idempotency-Key.'
        : 'Technical failure. Refund is unavailable or its bounded allowance is exhausted; keep the same Idempotency-Key for result recovery. No payment was requested.',
      trial:{...terms,attempt_consumed:!refunded,technical_refund:refunded}},503);
  };
  let admission;
  try { admission = await reserveOutputTrial(request, env, attempt, profile); }
  catch {
    await releaseUnreserved();
    log('preview_failed', 'trial_unavailable', 503);
    return reply({ code: 'trial_unavailable', remediation:technicalRemediation(profile,'trial_store_unavailable'), attempt_consumed:false, error: 'Free trial is temporarily unavailable. No payment was requested.', trial: terms }, 503);
  }
  if (!admission.reserved) {
    await releaseUnreserved();
    const daily = admission.limit_reason === 'daily_capacity_exhausted';
    const retry = Math.max(1, Math.ceil((admission.reset_at - Date.now()) / 1000));
    log('preview_failed', 'trial_exhausted', 429, null, admission.limit_reason);
    const freeNextSteps = ` Free next steps: check your input's format at ${terms.input_preflight.endpoint} (format check only; no evaluation, payment or trial attempt; existing production authentication applies) and inspect the saved worked example at ${terms.worked_example_url}.` +
      (terms.standard_evaluation ? ` The standard evaluation at ${terms.standard_evaluation.endpoint} is free within the hosted quota.` : '');
    return reply({ code: 'trial_exhausted', error: daily
      ? 'Today\'s free-trial capacity is full. Retry after the next UTC midnight. No trial attempt was consumed.' + freeNextSteps
      : `This network address has used this product's ${terms.attempts_per_network} campaign attempts. Shared networks share the allowance; it does not reset daily.${freeNextSteps}${terms.paid_endpoint ? ' You can choose a separate paid evaluation.' : ' No automatic retry or paid continuation.'}`,
      trial: { ...terms, limit_reason: admission.limit_reason, attempt_consumed: false,
        ...(daily ? { retry_after_seconds: retry } : {}) } }, 429, daily ? { 'retry-after': String(retry) } : {});
  }
  let result;
  try {
    result = await evaluate(checked.value);
  } catch {
    return technicalFailure('trial_evaluation_failed');
  }
  const completed = { ...result, trial: { ...terms, admission:'free_trial', attempt_id:attempt,
    attempt_consumed:true,completion_recorded:true,
    note:'Free evaluation; not a paid execution. Human review is required.' } };
  try { await recordTrialCompletion(env, attempt, profile, originGroup(checked.value),recovery,
    recovery ? await sealTrialResult(completed,recovery) : null); }
  catch { return technicalFailure('trial_recording_unavailable'); }

  log('preview_completed', 'free_trial', 200);
  return reply(completed);
}
