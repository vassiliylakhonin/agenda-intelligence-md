// Public landing copy only: describe an existing buyer decision and a saved
// synthetic example. The runtime route is read from that exact fixture.
import { reviewSummary } from './product-workflows.js';

const BUYER_GUIDES = Object.freeze({
  agent_output_verification: {
    question: 'Can I release an AI report when a cited quotation is missing from its source?',
    input: 'One claim about a fictional 15 October launch, its source excerpt, and a claimed 10 October quotation.',
    finding: 'The quoted words are absent from the supplied excerpt: returns the claim to the reviewer for correction or removal.',
    boundary: 'Checks supplied evidence structure and quote occurrence; no source retrieval, semantic or factual verification.'
  },
  agentic_interaction_trust: {
    question: 'What evidence is missing before an external agent can act on my checkout or tool?',
    input: 'A fictional shopping agent requests a restricted-delivery purchase; only its declared identity header is supplied.',
    finding: 'Escalates the request to human review; authorization, signed manifest, scope and session evidence are missing.',
    boundary: 'No identity verification, access enforcement or permission to execute.'
  },
  kazakhstan: {
    question: 'Which shipment documents are missing before we sign a Middle Corridor freight contract?',
    input: 'A fictional industrial-equipment shipment via Aktau–Baku; the only dated record is a port-operator notice.',
    finding: 'Escalates before signature; registry, ownership, customs, insurance and carrier evidence still need review.',
    boundary: 'Checks declared evidence references, not current traffic, actual sanctions status or shipment clearance.'
  },
  cis_secondary_sanctions: {
    question: 'What documentary gaps remain before we onboard a CIS trading counterparty?',
    input: 'A fictional Kazakhstan trading company declares two ownership layers and supplies a dated list reference.',
    finding: 'Escalates before onboarding; ownership, EU list and banking evidence remain missing.',
    boundary: 'Not a sanctions screen or clearance. Separate possible name matching, where enabled, does not verify identity.'
  },
  gulf_maritime_exposure: {
    question: 'What vessel and insurance evidence is missing before a Gulf chartering decision?',
    input: 'A fictional tanker crossing Hormuz names an unknown insurer and supplies an AIS-track reference.',
    finding: 'Escalates before fixture; vessel registry, ownership, insurance and transfer history are missing.',
    boundary: 'No live AIS tracking, insurance quote, ownership verification or permission to sail.'
  },
  market_entry_readiness: {
    question: 'Which documents should our team request before signing with a Kazakhstan distributor?',
    input: 'A fictional EV distribution project is at pre-signature stage with only a partner background note.',
    finding: 'Pauses for evidence; assigns registry, beneficial ownership, signatory authority and draft-contract requests.',
    boundary: 'No market sizing, partner background investigation, source authentication or signature approval.'
  },
  critical_minerals_due_diligence: {
    question: 'Is a mineral supplier dossier complete enough for an offtake review?',
    input: 'A fictional Kazakhstan lithium project declares processing in China, but the processing record has mismatched origin scope.',
    finding: 'Returns insufficient information; placeholder records and scope mismatch leave documentary gaps for supplier and counsel.',
    boundary: 'No origin certification, assay test, ESG assurance, reserve valuation or offtake authorization.'
  },
  dual_use_technology_export: {
    question: 'Is my technology shipment file ready for a qualified export-control reviewer?',
    input: 'A fictional technology shipment includes a declared classification note and end-user statement.',
    finding: 'Returns not decision ready; licence-pathway, consignee-chain and re-export references are still missing.',
    boundary: 'Does not classify goods, determine licensing law, establish end use or grant permission to export.'
  },
  corridor_sanctions_assistant: {
    question: 'Which evidence-review tool should handle my trade route question?',
    input: 'What evidence is needed before shipping industrial equipment from Aktau to Baku?',
    finding: 'Returns the Middle Corridor review gate and the fields to complete for the separate dossier check.',
    boundary: 'Free orientation only; it neither evaluates the shipment nor sends the draft to a specialist.'
  },
  agent_financial_guard: {
    question: 'What local transaction risk flags should I review before signing an agent-proposed payment?',
    input: 'A fictional USDC token approval declares a spending cap but requests an unlimited allowance.',
    finding: 'Reject recommendation; flags the unlimited approval and unverified spending history and policy.',
    boundary: 'No wallet keys, signature, fund movement or verification of current sanctions and authoritative history.'
  },
  m2m_escrow_arbiter: {
    question: 'Does an agent-delivered artifact match the agreed hash and deadline?',
    input: 'A fictional JSON artifact is submitted with a changed hash and a caller-reported time one hour after the deadline.',
    finding: 'Hash fails, schema passes, timing is reported late but unverified; recommends HOLD for the dispute reviewer.',
    boundary: 'No independent timing or SLO proof and no custody, arbitration authority or payout.'
  }
});

export function workerBuyerGuideHtml(profile, fixture, escape, consoleId) {
  const guide = BUYER_GUIDES[profile];
  const summary = reviewSummary(fixture?.response);
  if (!guide || !summary) return '';
  return `<section class="card" id="worker-buyer-guide" aria-labelledby="worker-buyer-question">
    <h2 id="worker-buyer-question">${escape(guide.question)}</h2>
    <p><strong>Input in the saved fictional example:</strong> ${escape(guide.input)}</p>
    <p><strong>Saved result:</strong> <code>${escape(summary.route)}</code>. ${escape(guide.finding)}</p>
    <p><strong>Limits:</strong> ${escape(guide.boundary)} Human review is required.</p>
    <p><a href="/landing-examples.json">Inspect the complete saved input and result</a> (free to view; no check or trial attempt) · <a href="#${escape(consoleId)}">Prepare your own authorized input</a> (see current access terms above).</p>
  </section>`;
}
