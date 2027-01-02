import { A2A_TRIAL_URI } from './a2a-trial.js';
import { CATALOG_INPUT_PROMPT } from './catalog-demo.js';

// Task-first card copy. Admission details below are derived from serving config.
export const CARD_DESCRIPTIONS = Object.freeze({
  "agenda": "Before sharing a strategic-risk memo, open Docs for a free saved example: the memo says a plan was provided but cites no evidence. See what to fix before human review. Viewing it does not run a check. The hosted memo gate flags missing references and weak follow-up; it does not independently verify sources. Free question routing collects evidence needs and suggests a specialist; routing is not an evaluation.",
  "agent_output_verification": "Check AI-generated reports for missing citations, mismatched quotes and evidence gaps against supplied source excerpts. Return findings and repair steps before a person reviews; optional numeric comparison in review_answer. Not a fact check. Saved fictional example: draft 120 participants, source 102; no wallet or trial attempt to view it.",
  "agentic_interaction_trust": "Review an external agent request before granting access. Supply identity claims, target action and delegation records; get the missing scope and authorization checklist. Saved checkout example: identity claimed but no operator grant, so human review is required. Not identity verification, authentication or authorization.",
  "kazakhstan": "Before signature or shipment, inspect missing customs, carrier and counterparty evidence in one Middle Corridor dossier. Supply route, cargo, counterparties and dated records. Saved Aktau–Baku example: escalate before signature when only a port notice is supplied. Separate option, where enabled: possible name matches from dated list snapshots, not verified identity. Neither operation clears a shipment.",
  "cis_secondary_sanctions": "Prepare a CIS, Caucasus or Central Asia counterparty file before onboarding. Supply company, disclosed ownership and dated screening records; get missing identity, ownership and banking evidence. Saved trading-company example: escalates before onboarding with no ownership chain proof. Where enabled, list matching returns possible names for human review, not verified identities. Not sanctions clearance.",
  "gulf_maritime_exposure": "Before chartering or fixture, review a Gulf voyage's P&I cover, registry and owner evidence. Supply vessel, route, voyage dates and dated records. Saved Hormuz example: P&I club unknown, no P&I certificate; escalates before fixture. Get a document-request checklist for a maritime reviewer. No live vessel tracking or ownership verification.",
  "market_entry_readiness": "Before signing with a Kazakhstan partner, submit project, partner, decision stage and dated documents. Get evidence gaps with suggested owners for legal, project and commercial review. Saved distributor example: one background note leaves registry, signatory authority and contract gaps. No market sizing, partner verification or launch approval.",
  "corridor_sanctions_assistant": "Describe your shipment or trade counterparty and the decision ahead. Get a specialist endpoint and draft list of required fields. Saved Aktau–Baku example selects the Middle Corridor dossier gate. Routing is free and does not assess the file. Specialist checks have separate access terms. For eCMR or CIM/SMGS version comparison, this routes to a paid person-led review. No document upload or automatic comparison.",
  "critical_minerals_due_diligence": "Review a mineral supplier dossier before offtake. Supply commodity, origin, processing, target market and dated records; get missing traceability and origin evidence with owner tasks. Saved lithium example: mismatched processing-document scope leaves gaps. Compare updates for the same decision. No mineral origin verification or sourcing certification.",
  "dual_use_technology_export": "Prepare a technology shipment dossier for a qualified export reviewer. Supply declared classification, destination, dated records and decision question; get missing-reference flags. Saved export-file example: licence-pathway and consignee-chain evidence absent. Does not classify goods, determine licensing requirements or clear exports.",
  "agent_financial_guard": "Review a proposed agent transaction before signing. Supply transaction fields, intent and declared limits; get local risk flags and missing policy evidence. Saved token-approval example: unlimited approval triggers reject recommendation. No verification of delegated authority, signature, fund movement or submission.",
  "m2m_escrow_arbiter": "Review whether an agent-delivered artifact matches the agreed specification before dispute review. Supply actual artifact, expected hash/schema and deadline. Saved JSON delivery example: hash fails, schema passes, reported time is late; recommends hold. No independent timing proof, arbitration authority, settlement or movement of funds."
});

// Bounded, historical observations for the named independent paid REST test, not
// free A2A/MCP admission, an endorsement or a promise of future delivery.
const PAID_REST_TEST_COPY = Object.freeze({
  "agent_output_verification": {
    origin: "https://output-verification.agendamcp.dpdns.org",
    text: "Independent paid REST test (0.01 USDC on Base; not A2A): https://resolvebots.com/x402-trust-index/resources/paid-vassiliy-lakhonin-agent-output-verification"
  },
  "agentic_interaction_trust": {
    origin: "https://interaction-trust.agendamcp.dpdns.org",
    text: "Independent paid REST test (0.01 USDC on Base; not A2A): https://settled.tools/e/14272471"
  }
});

// Describe the task and its result before trial instructions. Output
// Verification already leads with the result and has its own two-tool guide.
export function cardDescription(profile, access, fallback = '') {
  const taskCopy = CARD_DESCRIPTIONS[profile];
  if (!taskCopy) return fallback;
  const proof = PAID_REST_TEST_COPY[profile];
  // Place the link before long setup guidance so a short marketplace preview
  // preserves it, while keeping the original task and admission text intact.
  const base = proof && access?.pricing_url === `${proof.origin}/.well-known/x402` ? `${taskCopy} ${proof.text} (historical test, not endorsement).` : taskCopy;
  const firstRequest = `A2A setup: send "${CATALOG_INPUT_PROMPT}" alone as one text part to see inputs and access without evaluating or using a trial attempt.`;
  const browserStart = profile === 'kazakhstan' && access?.free_trial
    ? ' In a browser, open Docs to reach the free sample run. The link itself uses no attempt.' : '';
  const terms = access?.pricing_url ? ` Current operation prices and admission: ${access.pricing_url}. Inspect before choosing any paid check; viewing a saved example uses no trial attempt.` : '';
  const localGuide = profile === 'agent_output_verification'
    ? ' Local Node review, no account or wallet. For review_answer, use unique source IDs and at most 200 nonempty answer lines; schema preflight does not guarantee runtime acceptance.' : '';
  const description = `${base} ${firstRequest}${browserStart}${terms}${localGuide}`;
  if (!access?.free_trial || access.free_routing) return description;
  const a2aTrial = `For A2A, find ${A2A_TRIAL_URI} in capabilities.extensions and send its params.status_wire_request first. Status uses no attempt; evaluation uses a shared attempt if admitted. Standard evaluations have separate admission; do not pay automatically.`;
  const statusTool = access.free_trial.mcp_status_tool;
  const trialTool = access.free_trial.mcp_tool;
  if (profile !== 'agent_output_verification') {
    return `${description} No-wallet trial: call MCP ${statusTool}, then ${trialTool} with its inputSchema arguments. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  }
  const trial = `No-wallet trial: call MCP ${statusTool}, then review_answer for findings by line or ${trialTool} for a structured claim audit. If the network allowance is exhausted, the status tool links to local review-answer. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  return `${description} ${trial}`;
}
