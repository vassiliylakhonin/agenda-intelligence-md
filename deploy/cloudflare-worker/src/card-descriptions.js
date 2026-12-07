// Task-first card copy. Admission details below are derived from serving config.
export const CARD_DESCRIPTIONS = Object.freeze({
  "agenda": "Check a strategic-risk memo before handoff. Find missing source references and weak follow-up actions, or turn a question into an evidence plan and specialist review request.",
  "agent_output_verification": "Find missing citations and mismatched quotes in an AI answer using the source excerpts you supply; start with the saved one-claim example, no wallet needed. Send an answer and excerpts to get the line, mismatch and evidence gap to fix before a person reviews the answer for sharing. Not a fact check.",
  "agentic_interaction_trust": "Before accepting an external agent's request, review its claimed identity, action and authority evidence. Get the missing delegation records to request from the tool owner. Not identity verification or authorization.",
  "kazakhstan": "Before signature or shipment, send the route, cargo, counterparties and dated records. Get missing customs, carrier and counterparty evidence, with requests a reviewer can follow up. Open the saved Aktau–Baku dossier without a wallet or trial attempt. This is not shipment clearance.",
  "cis_secondary_sanctions": "Prepare a CIS, Caucasus or Central Asia counterparty file before onboarding. Identify gaps in legal-entity, disclosed-ownership and dated screening records for compliance review. Not sanctions clearance.",
  "gulf_maritime_exposure": "Before chartering or fixture, review the vessel, voyage dates and route. Get the missing identity, ownership and P&I records to request for a human maritime review. No live vessel tracking or ownership verification.",
  "market_entry_readiness": "Find the missing documents before signing with a Kazakhstan partner or launching. Supply the project, partner, decision stage and dated records for a brief with suggested evidence owners.",
  "corridor_sanctions_assistant": "Describe your shipment or trade counterparty and the decision ahead. Get a matching specialist, missing input fields and a draft request to complete. Routing is free; specialist evaluations have separate admission.",
  "critical_minerals_due_diligence": "Find origin, ownership and traceability gaps in a mineral supplier or offtake dossier. Get draft evidence requests and compare the follow-up dossier for the same decision. Records are not independently verified.",
  "dual_use_technology_export": "Find evidence gaps in a technology export file using its declared HS code, supplied ECCN, end user, route and dated records. Get reference hints for a qualified classification and licensing reviewer.",
  "agent_financial_guard": "Review a proposed agent transaction against declared limits, approval patterns and a local denylist. Get risk flags and missing context before human signing review. No transaction is submitted or authorized.",
  "m2m_escrow_arbiter": "Compare delivered artifacts with agreed hashes, supported schemas and reported timing. Give the dispute reviewer a structured evidence comparison. The parties decide settlement; the service does not execute it."
});

// Describe the task and its result before trial instructions. Output
// Verification already leads with the result and has its own two-tool guide.
export function cardDescription(profile, access, fallback = '') {
  const description = CARD_DESCRIPTIONS[profile] || fallback;
  if (!access?.free_trial || access.free_routing) return description;
  const statusTool = access.free_trial.mcp_status_tool;
  const trialTool = access.free_trial.mcp_tool;
  if (profile !== 'agent_output_verification') {
    return `${description} No-wallet trial: call MCP ${statusTool}, then ${trialTool} with its inputSchema arguments; for A2A use x_agenda_intelligence.a2a_free_trial. Shared-network limits and configured authentication apply.`;
  }
  const end = description.indexOf('. ');
  const first = end < 0 ? description : description.slice(0, end + 1);
  const rest = end < 0 ? '' : description.slice(end + 2);
  const trial = `No-wallet trial: call MCP ${statusTool}, then review_answer for findings by line or ${trialTool} for a structured claim audit. If the network allowance is exhausted, the status tool links to local review-answer. For A2A use x_agenda_intelligence.a2a_free_trial. Shared-network limits and configured authentication apply.`;
  return [first, trial, rest].filter(Boolean).join(' ');
}
