// Presentation-only follow-through to existing, individually scoped human services.
// Never pass the visitor's input, result, wallet, counterparty, or identifiers.
const PROFILE_HUMAN_REVIEW = Object.freeze({
  cis_secondary_sanctions: Object.freeze({
    heading: 'Need help preparing one counterparty file?',
    scope: 'Request a scoped evidence desk review of ownership records, screening dates and missing documents for your compliance reviewer.',
    first: 'Describe the jurisdiction, onboarding stage, evidence gap and deadline; do not send customer names or raw screening exports.',
    boundary: 'This is evidence organization, not a sanctions decision, legal advice or clearance.',
    anchor: 'central-asia-research',
    link: 'Discuss a counterparty evidence review'
  }),
  agentic_interaction_trust: Object.freeze({
    heading: 'Need to check your delegated-action workflow?',
    scope: 'Discuss one bounded MCP/A2A integration review, focusing on missing authority records, action scope and the handoff to the accountable operator.',
    first: 'Describe the protocol, proposed action, test setup and suspected approval mismatch without credentials or production logs.',
    boundary: 'This is integration QA, not action authorization, penetration testing or security certification.',
    anchor: 'mcp-a2a-review',
    link: 'Discuss an agent permission workflow review'
  }),
  gulf_maritime_exposure: Object.freeze({
    heading: 'Need help preparing a voyage evidence file?',
    scope: 'Ask whether an independent document review is a fit for one voyage, with vessel identity, ownership and P&I evidence gaps for your maritime reviewer.',
    first: 'Describe the route, dossier gap and decision deadline; do not send vessel counterparties, contracts or private records yet.',
    boundary: 'No vessel tracking, brokerage, insurance quotation, cover determination or sailing permission.',
    anchor: 'contact',
    link: 'Discuss a voyage document review'
  }),
  market_entry_readiness: Object.freeze({
    heading: 'Need help preparing one Kazakhstan entry decision?',
    scope: 'Discuss a scoped Central Asia research assignment to organize one partner and project file, including registration, ownership and document requests for your decision team.',
    first: 'Describe the entry stage, decision, geography and deadline without confidential counterparties or agreements.',
    boundary: 'No partner finding, market guarantee, legal advice or launch authorization.',
    anchor: 'central-asia-research',
    link: 'Discuss a Kazakhstan entry evidence review'
  }),
  critical_minerals_due_diligence: Object.freeze({
    heading: 'Need help organizing one supplier or offtake file?',
    scope: 'Ask whether a scoped research assignment is a fit to reconcile declared mineral origin, processing and documentary scope, and organize missing records for the dossier owner and qualified reviewer.',
    first: 'Describe the commodity, origin and processing jurisdictions, decision stage and evidence gap; no supplier names or confidential records yet.',
    boundary: 'No geology, ESG or conflict-minerals certification, investment advice or offtake approval.',
    anchor: 'contact',
    link: 'Discuss a mineral dossier evidence review'
  }),
  dual_use_technology_export: Object.freeze({
    heading: 'Need help organizing an export evidence pack?',
    scope: 'Discuss bounded document QA to identify missing end-user, end-use, route and supplied classification evidence for your qualified export-control reviewer.',
    first: 'Describe the review stage, type of documentary gap and deadline; do not send technical specifications, customer details or confidential documents yet.',
    boundary: 'No HS or ECCN classification decision, license determination, export advice or clearance.',
    anchor: 'contact',
    link: 'Discuss an export dossier evidence review'
  }),
  agent_financial_guard: Object.freeze({
    heading: 'Need to test a proposed payment workflow?',
    scope: 'Discuss one scoped bank or fintech agent-readiness review using a synthetic or approved redacted pre-sign scenario, its policy limits and human approval boundary.',
    first: 'Describe the workflow, proposed action type, approver and pilot date, not wallet addresses, keys, private logs or live transaction data.',
    boundary: 'No funds are moved, held, signed or blocked, and the human assignment is separate from the free evaluation pilot.',
    anchor: 'bank-agent-readiness',
    link: 'Discuss a payment workflow readiness review'
  }),
  m2m_escrow_arbiter: Object.freeze({
    heading: 'Need to test a delivery-evidence workflow?',
    scope: 'Discuss bounded MCP/A2A integration QA for one test setup, covering supplied hash/schema evidence and the reviewer handoff when delivery evidence is incomplete.',
    first: 'Describe the test protocol, artifact type, evidence gap and intended reviewer, without real funds, wallet secrets or confidential deal records.',
    boundary: 'No arbitration, payout allocation decision, custody, fund movement or settlement authorization.',
    anchor: 'mcp-a2a-review',
    link: 'Discuss delivery-evidence workflow QA'
  })
});

export function profileHumanReview(profile) {
  return Object.hasOwn(PROFILE_HUMAN_REVIEW, profile) ? PROFILE_HUMAN_REVIEW[profile] : null;
}

export function profileHumanReviewHtml(profile, escape) {
  const offer = profileHumanReview(profile);
  if (!offer) return '';
  const href = 'https://agendamcp.dpdns.org/work-with-vassiliy#' + offer.anchor;
  return `<section class="card" id="profile-human-next-step" aria-labelledby="profile-human-review-title">
    <h2 id="profile-human-review-title">${escape(offer.heading)}</h2>
    <p>${escape(offer.scope)}</p>
    <p><strong>First contact.</strong> ${escape(offer.first)} ${escape(offer.boundary)}</p>
    <p>Scope, availability and price are agreed separately in writing. An automated check does not purchase human work. This link carries no supplied evidence.</p>
    <p><a class="primary-action" href="${escape(href)}">${escape(offer.link)}</a></p>
  </section>`;
}
