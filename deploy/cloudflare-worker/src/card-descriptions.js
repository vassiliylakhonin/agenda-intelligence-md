import { A2A_TRIAL_URI } from './a2a-trial.js';
import { CATALOG_INPUT_PROMPT } from './catalog-demo.js';

// Task-first card copy. Admission details below are derived from serving config.
export const CARD_DESCRIPTIONS = Object.freeze({
  "agenda": "Before sharing a strategic-risk memo, open Docs for a free saved example: the memo says a plan was provided but cites no evidence. See what to fix before human review. Viewing it does not run a check. The hosted memo gate flags missing references and weak follow-up; it does not independently verify sources. Free question routing collects evidence needs and suggests a specialist; routing is not an evaluation.",
  "agent_output_verification": "Check one report number before sharing: draft 120 participants, source 102. Revise the line or supply the evidence. Open Docs for the saved fictional example; no wallet or trial attempt to view it. AI report acceptance: flag numbers, quotes or citations before a person reviews. Local Node check, no account or wallet. Not a fact check.",
  "agentic_interaction_trust": "Start with the saved delegation example. For a new external agent request, send its claimed identity, requested action and delegation records. Get a list of what is missing for the human reviewer before granting access. Not identity verification, authentication or authorization.",
  "kazakhstan": "Before signature or shipment, open the saved Aktau–Baku dossier to see missing customs, carrier and counterparty evidence. The dossier review uses your route, cargo, counterparties and dated records. Separate option, where enabled: check one name against a dated public-list snapshot. A possible match does not verify identity, and neither operation clears a shipment.",
  "cis_secondary_sanctions": "Prepare a CIS, Caucasus or Central Asia counterparty file before onboarding. Start with the saved ownership example. Send the company name and dated records to get a list of missing identity, ownership and screening evidence. Where enabled, list matching returns possible names for a person to review, not verified identities. Not sanctions clearance.",
  "gulf_maritime_exposure": "Before chartering or fixture, open the saved voyage example. For your own file, supply the vessel, voyage dates, route and dated records to get missing vessel, ownership and P&I evidence for maritime review. No live vessel tracking or ownership verification.",
  "market_entry_readiness": "Start with the saved Kazakhstan partner example. Before signature or launch, send the project, proposed partner, decision stage and dated records. Get a checklist of missing evidence and suggested owners for the next human review. No launch or partner approval.",
  "corridor_sanctions_assistant": "Describe your shipment or trade counterparty and the decision ahead. Start with the saved routing example to see a specialist, missing inputs and a draft request. The router does not assess the file. There is no charge for routing. Specialist checks have separate access terms. For eCMR or CIM/SMGS version comparison, this routes to a paid person-led review. No document upload or automatic comparison.",
  "critical_minerals_due_diligence": "Start with the saved mineral supplier example. Send dated records for one sourcing or offtake decision to see missing origin, ownership and traceability evidence. You can also compare previous and updated dossiers for that same decision. This does not verify mineral origin.",
  "dual_use_technology_export": "Start with the saved fictional export file example. Send the shipment records and decision context you already have to see what is missing for a human export-control review. The tool does not classify goods, determine licensing requirements or clear exports.",
  "agent_financial_guard": "Start with the saved signing example. For a proposed agent transaction, supply the action and its declared limits to see local risk flags and missing policy evidence before a human reviews it. No verification of delegated authority, signature or submission.",
  "m2m_escrow_arbiter": "Start with the saved delivery example. Compare reported delivery evidence with agreed acceptance criteria using the expected and reported artifact hash, supported schema and timing records. The reviewer gets discrepancies and, when appropriate, a recommendation to hold. No arbitration, settlement or movement of funds."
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
  const description = `${base} ${firstRequest}${browserStart}`;
  if (!access?.free_trial || access.free_routing) return description;
  const a2aTrial = `For A2A, find ${A2A_TRIAL_URI} in capabilities.extensions and send its params.status_wire_request first. Status uses no attempt; evaluation uses a shared attempt if admitted. Standard evaluations have separate admission; do not pay automatically.`;
  const statusTool = access.free_trial.mcp_status_tool;
  const trialTool = access.free_trial.mcp_tool;
  if (profile !== 'agent_output_verification') {
    return `${description} No-wallet trial: call MCP ${statusTool}, then ${trialTool} with its inputSchema arguments. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  }
  const trial = `No-wallet trial: call MCP ${statusTool}, then review_answer for findings by line or ${trialTool} for a structured claim audit. If the network allowance is exhausted, the status tool links to local review-answer. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  return `${base} ${firstRequest} ${trial}`;
}
