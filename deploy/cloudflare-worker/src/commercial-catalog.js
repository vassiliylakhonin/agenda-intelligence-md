import {financialGuardFreePilot} from './pricing-policy.js';
// Public commercial terms. No SLA or certification is implied by an evaluation.
import { TIER_PRO_USDC_AMOUNT, TIER_DOSSIER_USDC_AMOUNT, TIER_MICRO_CHECK_USDC_AMOUNT, TIER_MICRO_DISPUTE_USDC_AMOUNT, TIER_BANKABILITY_DOSSIER_USDC_AMOUNT } from "./profiles.js";
export const PRICING_MODELS = {
  tier_1_sandbox: { id: "tier-1-sandbox", name: "Community Sandbox", price: 0, billing_scheme: "per_hour", rate_limit: "50 queries/hour", auth_required: false, terms: "Evaluation only. Best-effort per-IP limit; no availability SLA." },
  tier_2_pro: { id: "tier-2-pro", name: "Pro API Access", price: TIER_PRO_USDC_AMOUNT, billing_scheme: "monthly", quota: "10,000 queries/month", auth_required: true, auth_type: "Bearer", terms: "API access. Support, custom policies and any SLA require a separate written agreement." },
  tier_micro_check: { id: "tier-micro-check", name: "Pre-sign evidence review", price: TIER_MICRO_CHECK_USDC_AMOUNT, billing_scheme: "per_call", auth_required: true, auth_type: "payer_signature", signature_header: "X-Payment-Signature", settlement_header: "X-Payment-Tx", terms: "Local risk evaluation; no transaction authorization or sanctions clearance. Payment does not improve evidence quality or guarantee a receipt." },
  tier_micro_dispute: { id: "tier-micro-dispute", name: "Escrow evidence review", price: TIER_MICRO_DISPUTE_USDC_AMOUNT, billing_scheme: "per_call", auth_required: true, auth_type: "payer_signature", signature_header: "X-Payment-Signature", settlement_header: "X-Payment-Tx", terms: "Evidence evaluation only. No settlement execution or clearance receipt." },
  tier_3_deal_dossier: { id: "tier-3-dossier", name: "Evidence Review Pilot", price: TIER_DOSSIER_USDC_AMOUNT, pilot_price: TIER_DOSSIER_USDC_AMOUNT, billing_scheme: "per_deal", terms: "Confirm scope and delivery date by email before payment. Human-reviewed evidence gaps; no legal opinion, certification or bank acceptance guarantee.", deliverables: ["Source and evidence-gap review within agreed scope", "Human-review handoff; no guaranteed JWS attestation"] },
  tier_bankability_dossier: { id: "tier-bankability-dossier", name: "Corridor financial-model export", price: TIER_BANKABILITY_DOSSIER_USDC_AMOUNT, billing_scheme: "per_deal", terms: "Illustrative model export based on supplied assumptions; no lender approval or investment advice." }
};
export function pricingHtml(profile, access) {
  const quota = access.quota_per_hour
    ? ` A best-effort limit of ${access.quota_per_hour} calls per network address and profile per UTC hour applies. At the limit, wait for the next UTC hour.`
    : '';
  const auth = access.authentication === 'bearer_required' ? ' This profile requires a configured bearer key.' : '';
  if (access.free_routing) {
    const included = profile === 'agenda' ? 'Question routing and memo quality checks are free.' : 'Question routing is free.';
    return `<p><strong>${included}</strong> Routing consumes no trial or Pro allowance.${quota}${auth}</p>
    <p>Specialist checks have their own admission. The Bankability preview is free and the full model export is ${TIER_BANKABILITY_DOSSIER_USDC_AMOUNT} USDC.</p>`;
  }
  if (financialGuardFreePilot(profile, {BILLING_MODE:access.billing_mode})) {
    return `<p><strong>Financial Guard standard evaluation — 0 USDC during the pilot.</strong> Use the standard endpoint within the hosted quota. The separate trial uses its own campaign allowance.${quota}${auth}</p>`;
  }
  if (access.billing_mode === 'pay_per_call') {
    const amount = profile === 'm2m_escrow_arbiter' ? TIER_MICRO_DISPUTE_USDC_AMOUNT : TIER_MICRO_CHECK_USDC_AMOUNT;
    return `<p><strong>Standard paid evaluation — ${amount} USDC per admitted request on Base.</strong>${auth} See the serving endpoint’s published offers for individual tools.</p>`;
  }
  return `<p><strong>Standard evaluation is free.</strong> Some named operations have separate prices.${quota}${auth}</p>`;
}
