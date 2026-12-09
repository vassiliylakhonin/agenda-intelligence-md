import { A2A_TRIAL_URI } from './a2a-trial.js';
import { CATALOG_INPUT_PROMPT } from './catalog-demo.js';

// Task-first card copy. Admission details below are derived from serving config.
export const CARD_DESCRIPTIONS = Object.freeze({
  "agenda": "Check a strategic-risk memo before handoff. Send the memo and its source references to get missing citations and weak follow-up actions for a person to review. For a new question, use free routing to get an evidence plan and a matching specialist. Start with the saved memo example.",
  "agent_output_verification": "Find missing citations and mismatched quotes in an AI answer using the source excerpts you supply; start with the saved one-claim example, no wallet needed. Send an answer and excerpts to get the line, mismatch and evidence gap to fix before a person reviews the answer for sharing. Not a fact check.",
  "agentic_interaction_trust": "Before accepting an external agent's request, send its claimed identity, requested action and any delegation records. Get the missing documents to request before human review. Start with the saved delegation example. Not identity verification or authorization.",
  "kazakhstan": "Before signature or shipment, send the route, cargo, counterparties and dated records. Get missing customs, carrier and counterparty evidence, with requests a reviewer can follow up. Open the saved Aktau–Baku dossier without a wallet or trial attempt. This is not shipment clearance.",
  "cis_secondary_sanctions": "Prepare a CIS, Caucasus or Central Asia counterparty file before onboarding. Send the company name and available dated records to get missing identity, ownership and screening evidence for a human reviewer. Start with the saved ownership example. A name match is not verified identity. Not sanctions clearance.",
  "gulf_maritime_exposure": "Before chartering or fixture, send the vessel, voyage dates, route and available records. Get a list of missing vessel, ownership and P&I documents for human maritime review. Start with the saved voyage example. No live vessel tracking or ownership verification.",
  "market_entry_readiness": "Find the missing documents before signing with a Kazakhstan partner or launching. Send the partner, decision stage and dated records to get a checklist with suggested evidence owners. Start with the saved market-entry example. The tool does not approve a launch or a partner.",
  "corridor_sanctions_assistant": "Describe your shipment or trade counterparty and the decision ahead; routing is free and needs no wallet. Get a matching specialist, missing input fields and a draft request to complete. Start with the saved routing example. Specialist evaluations have separate access and payment terms. For comparing eCMR or CIM/SMGS versions, get a link to a paid, person-led review. No document upload or automatic comparison.",
  "critical_minerals_due_diligence": "Find origin, ownership and traceability gaps in a mineral supplier or offtake dossier. Send dated records to get evidence requests, or compare a previous and updated dossier for the same decision. Start with the saved supplier example. The tool does not verify mineral origin.",
  "dual_use_technology_export": "Check whether an export file has the documents needed for an authorized human review. Send the supplied records and decision context to get a missing-document checklist. Start with the saved fictional file. The tool does not classify goods, determine licensing requirements or clear exports.",
  "agent_financial_guard": "Review a proposed agent transaction before signing. Send the proposed action and its declared limits to get local risk flags and missing policy evidence for a human reviewer. Start with the saved signing example. The tool does not verify delegated authority, sign or submit a transaction.",
  "m2m_escrow_arbiter": "Check delivery evidence against agreed acceptance criteria. Send the expected and reported artifact hash, supported schema and timing records to get mismatches for a reviewer. Start with the saved delivery example. The tool does not arbitrate, settle or move funds."
});

// Describe the task and its result before trial instructions. Output
// Verification already leads with the result and has its own two-tool guide.
export function cardDescription(profile, access, fallback = '') {
  const base = CARD_DESCRIPTIONS[profile];
  if (!base) return fallback;
  const firstRequest = `A2A setup: send "${CATALOG_INPUT_PROMPT}" alone as one text part to see inputs and access without evaluating or using a trial attempt.`;
  const description = `${base} ${firstRequest}`;
  if (!access?.free_trial || access.free_routing) return description;
  const a2aTrial = `For A2A, find ${A2A_TRIAL_URI} in capabilities.extensions and send its params.status_wire_request first. Status uses no attempt; evaluation uses a shared attempt if admitted. Standard evaluations have separate admission; do not pay automatically.`;
  const statusTool = access.free_trial.mcp_status_tool;
  const trialTool = access.free_trial.mcp_tool;
  if (profile !== 'agent_output_verification') {
    return `${description} No-wallet trial: call MCP ${statusTool}, then ${trialTool} with its inputSchema arguments. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  }
  const end = description.indexOf('. ');
  const first = end < 0 ? description : description.slice(0, end + 1);
  const rest = end < 0 ? '' : description.slice(end + 2);
  const trial = `No-wallet trial: call MCP ${statusTool}, then review_answer for findings by line or ${trialTool} for a structured claim audit. If the network allowance is exhausted, the status tool links to local review-answer. ${a2aTrial} Shared-network limits and configured authentication apply.`;
  return [first, trial, rest].filter(Boolean).join(' ');
}
