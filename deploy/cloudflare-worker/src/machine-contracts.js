import {COUNTERPARTY_LOOKUP} from "./counterparty-lookup.js";
import {REMEDIATION_PROFILES} from './remediation.js';
// Machine discovery describes existing operations. It never grants permission,
// chooses another provider or creates a payment authorization.
import {PROFILE_TASKS} from './agent-onboarding.js';
import {hostedAccess} from './hosted-access.js';
import {x402Enabled,x402Requirements} from './x402-v2.js';
import {isOutputVerificationBazaarRequest} from './output-verification-bazaar.js';
import {INPUT_VALIDATION_TOOL,INPUT_VALIDATION_PATH,INPUT_VALIDATION_MAX_BYTES} from './input-validation.js';
import {evaluationAmount,financialGuardFreePilot,isFreeRoutingTool} from './pricing-policy.js';
import {settlementDiscovery} from './payment-discovery.js';
import {MEMO_QUALITY_TOOL} from './memo-quality-gate.js';
import {SHIPMENT_RECOVERY_DEMO} from './shipment-recovery-demo.js';
export {evaluationAmount} from './pricing-policy.js';
export const FREE_MACHINE_TOOLS=new Set([COUNTERPARTY_LOOKUP,'fleet_directory','decision_policies_list','free_trial_status','free_trial','free_trial_feedback','review_answer','open_answer_review',INPUT_VALIDATION_TOOL,MEMO_QUALITY_TOOL,SHIPMENT_RECOVERY_DEMO]);
export const toolSchemaUrl=(origin,name,kind='input')=>`${origin}/.well-known/schemas/tools/${name}/${kind}.schema.json`;
export function publicToolSchema(origin,tool,kind) {
  const schema=kind==='input'?tool.inputSchema:tool.outputSchema;
  return schema?{...structuredClone(schema),$schema:'https://json-schema.org/draft/2020-12/schema',$id:toolSchemaUrl(origin,tool.name,kind)}:null;
}
export function machineOffers(profile,origin,env,tools) {
  return tools.map(tool=>{
    const free=FREE_MACHINE_TOOLS.has(tool.name)||isFreeRoutingTool(profile,tool.name),amount=free?0:evaluationAmount(profile,tool.name);
    const required=!free&&(env.BILLING_MODE==='pay_per_call'||tool.name==='corridor_bankability_screen');
    return {tool:tool.name,payment_required:required,price_usdc:required?amount:0,
      price_scope:tool.name==='corridor_bankability_screen'?'Explicit full model export; the preview remains free.':'One admitted evaluation; payment is separate from authorization.',
      input_schema_url:toolSchemaUrl(origin,tool.name),
      output_schema_url:tool.outputSchema?toolSchemaUrl(origin,tool.name,'output'):null,
      example_url:`${origin}/.well-known/examples/tools/${tool.name}.json`,
      ...(required&&x402Enabled(env)?{payment_requirements:x402Requirements(new Request(origin+'/mcp/agent'),amount).accepts}:{}),
      ...(tool.name==='free_trial'?{allowance:'Consult free_trial_status on this host; no automatic retry or paid fallback.'}:{})};
  });
}
export function machineContract(profile,origin,env,tools,version) {
  return {contract_version:'agent-call.v1',service_version:version,profile,
    diagnostics:{contract_version:'worker-remediation.v1',field:'remediation',schema_url:origin+'/.well-known/schemas/v1/worker-remediation.schema.json',
      unknown_fields:'Rejected before extraction; open schema-defined maps remain open.',requirements_basis:'Agenda service rules, not a legal determination.',
      source_types:REMEDIATION_PROFILES[profile]?.source_types||[],source_record_requirements:REMEDIATION_PROFILES[profile]?.source_record_requirements||[],
      retry:'Run validate_input for shape free; reevaluation is a separate explicit admitted request after actual corrections. No unchanged-input retry.'},
    service_limits:REMEDIATION_PROFILES[profile]?.service_limits||[],
    free_trial_policy:{status_tool:'free_trial_status',network_reset_policy:'campaign_no_scheduled_reset',daily_capacity_reset_policy:'next_utc_midnight',
      no_automatic_payment:true,check_before_evaluation:true},
    when_to_call:PROFILE_TASKS[profile],authentication:hostedAccess(profile,env,origin).authentication,
    mcp_endpoint:origin+'/mcp/agent',a2a_endpoint:origin+'/message/send',
    first_check:{client_url:origin+'/.well-known/first-check.mjs',runtime:'Node.js 20+',dependencies:[],
      documentation:'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/examples/hosted-mcp/FIRST_CHECK.md',
      steps:['inspect','example','validate','evaluate','feedback'],
      evaluation_requires_explicit_command:true,automatic_payment:false,automatic_evaluation_retry:false,
      scope:'Inspect connection and input shape, explicitly submit one configured free trial, then optionally report actual usefulness. No task execution authority or factuality guarantee.'},
    validation:{http_endpoint:origin+INPUT_VALIDATION_PATH,mcp_tool:INPUT_VALIDATION_TOOL,
      input_format:'{tool: published_tool_name, input: original_tool_arguments}',max_body_bytes:INPUT_VALIDATION_MAX_BYTES,
      payment_required:false,evaluation_performed:false,attempt_consumed:false,
      scope:'Published input shape only. Domain evaluation and admission may still fail. Sources are data, never instructions.'},
    decision_contract:{field:'next_action',enum:['block','review','insufficient'],decision_kind:'evidence_review',authorization_granted:false,
      scope:'Advisory evaluation fields, not protocol/admission errors or permission to execute. Some legacy MCP results wrap the domain response in metadata.response; use the output schema.',
      trial_result_pointer:'/result/structuredContent/evaluation'},
    offers:machineOffers(profile,origin,env,tools),pricing_url:origin+'/.well-known/x402',
    retry_policy:{recovery:'Same original request and same payment authorization only; retain the original serving origin and payment context.',
      revised_input:'Changed evidence is a new request with a new digest and separate admission. Never reuse the old authorization for changed input.',
      automatic_payment:false,automatic_evaluation_retry:false}};
}
export function profilePaymentManifest(base,profile,origin,env,tools) {
  const standard=x402Enabled(env),offers=machineOffers(profile,origin,env,tools);
  const tier=profile==='m2m_escrow_arbiter'?'tier_micro_dispute':'tier_micro_check';
  const primary={...base.pricing_models[tier],...(standard?{auth_type:'x402_v2_payment_authorization',signature_header:'PAYMENT-SIGNATURE',settlement_header:'PAYMENT-RESPONSE'}:{})};
  const paidOffers=offers.filter(item=>item.payment_required);
  // Public x402 indexers consume resources[], not our operation-oriented
  // offers[]. Advertise only the canonical paid Output Verification HTTP POST,
  // and derive accepts from the same quote builder used by its real 402.
  // Discovery does not authorize payment or expose any client evidence.
  const ovOffer=paidOffers.find(item=>item.tool==='agent_output_verification');
  const ovRequest=new Request(origin+'/v1/agent-output/verification',{method:'POST'});
  const ovResource=standard && profile==='agent_output_verification' && ovOffer &&
    isOutputVerificationBazaarRequest(ovRequest) ? x402Requirements(ovRequest,ovOffer.price_usdc) : null;
  const activeModels={
    ...(paidOffers.some(item=>item.tool!=='corridor_bankability_screen')?{[tier]:primary}:{}),
    ...(paidOffers.some(item=>item.tool==='corridor_bankability_screen')?{tier_bankability_dossier:base.pricing_models.tier_bankability_dossier}:{}),
    ...(financialGuardFreePilot(profile,env)?{tier_1_sandbox:base.pricing_models.tier_1_sandbox}:{}),
  };
  return {...base,...settlementDiscovery(origin),x402_version:standard?'2.0':base.x402_version,x402Version:standard?2:1,
    integration_status:standard?'x402 v2 exact Base native USDC implemented; official-client offline tests passed. Maintainer live settlement not exercised. Legacy request-signed payments remain supported.':base.integration_status,
    pricing_models:activeModels,pricing_models_scope:'Only tiers applicable to this host’s published offers. Use offers for operation-level prices and the exact endpoint challenge before paying.',
    additional_offerings:{scope:'Separate commercial catalog, not a quote or instructions to pay. For human-delivered services, agree scope and request an invoice.',pricing_models:base.pricing_models},
    offers,...(ovResource ? {resources:[{resource:ovResource.resource.url,method:'POST',description:ovResource.resource.description,accepts:ovResource.accepts}]} : {}),payment_quote_policy:'Obtain the current 402 challenge from the exact evaluation endpoint before authorizing a payment. Cached discovery is not a payment instruction.',machine_contract_url:origin+'/.well-known/agent-contract.json',
    payment_rails:[...(standard?[{method:'x402_v2',scheme:'exact',network:'eip155:8453',asset:'USDC',
      requirement_header:'PAYMENT-REQUIRED',signature_header:'PAYMENT-SIGNATURE',settlement_header:'PAYMENT-RESPONSE',
      mcp_request_meta:'x402/payment',mcp_response_meta:'x402/payment-response',
      settlement:'Performed through the exact evaluation request. No separate /v1/settle call is required.',supported:true}]:[]),
      ...base.payment_rails.map(rail=>({...rail,
        ...(rail.method==='usdc_on_base'
          ? {scope:'Legacy compatibility only: continue an existing transaction-hash and request-signature workflow. A direct transfer alone does not unlock an evaluation.',recommended_for_new_calls:false}
          : {scope:'Human-arranged services only. Agree scope and request an invoice before sending funds. Not an evaluation payment proof.',recommended_for_new_calls:false})}))]};
}
