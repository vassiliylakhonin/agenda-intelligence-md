// Public, static profile for explicitly requested human help. No input,
// caller data, mail address, network work, evaluation, or side effects.
import { FREIGHT_REVIEW_URL } from "./freight-handoff-orientation.js";

const origin = "https://agendamcp.dpdns.org";
const profileUrl = `${origin}/work-with-vassiliy`;

export const HUMAN_ENGAGEMENT_URI = "agenda://provider/vassiliy-lakhonin";
export const HUMAN_ENGAGEMENT_CONTACT = `${profileUrl}#contact`;
export const HUMAN_ENGAGEMENT_RESOURCE = Object.freeze({
  uri: HUMAN_ENGAGEMENT_URI,
  name: "Vassiliy Lakhonin: human services, hiring and research",
  description: "Public scope, evidence samples and email contact page for an independent Central Asia researcher and programme/MEL practitioner. Use when looking for human support, not as tool output.",
  mimeType: "application/json"
});

const text = JSON.stringify({
  schema_version: "1.0",
  provider: {
    name: "Vassiliy Lakhonin",
    based_in: "Almaty, Kazakhstan",
    profile_url: profileUrl,
    experience: "Coordinated programme delivery across five Central Asian countries at DAI and led regional monitoring and evaluation across four for USAID's Resilient Communities Activity."
  },
  pricing: "On request for all paid engagements. Scope, fee and timing are agreed with the person before any work or payment.",
  engagements: [
    {
      kind: "paid_project",
      area: "freight_document_review",
      what_to_ask_for: "Independent review of one anonymized before-and-after eCMR or CIM/SMGS handoff against agreed rules. Receive a discrepancy table and repeatable acceptance checks.",
      scope_url: FREIGHT_REVIEW_URL,
      samples: [{url: `${origin}/research/ecmr-d25a-handoff#carrier-evidence`, basis: "Synthetic XML handoff example, not a client shipment."}]
    },
    {
      kind: "paid_project",
      area: "donor_report_evidence_review",
      what_to_ask_for: "For one draft, compare agreed claims with redacted source records and return a discrepancy table. The programme team owns the final report.",
      scope_url: `${profileUrl}#donor-report-qa`,
      samples: []
    },
    {
      kind: "paid_project",
      area: "central_asia_research",
      what_to_ask_for: "A source-linked brief for a specific Central Asian transport, infrastructure or market-entry decision. Agree scope and fee separately.",
      scope_url: `${profileUrl}#central-asia-research`,
      samples: [{url: `${origin}/research/aktau-port-financing`, basis: "Public-source infrastructure financing case."}]
    },
    {
      kind: "paid_project",
      area: "mcp_a2a_integration_review",
      what_to_ask_for: "Review one agreed server or test setup: discovery, schemas, representative permitted read-only calls, error responses and documented access boundaries. Receive an evidence-backed findings table, prioritized fixes and a retest plan. Integration QA, not penetration testing or certification.",
      scope_url: `${profileUrl}#mcp-a2a-review`,
      samples: [{url: "https://mcpcheckup.com/check/vassiliylakhonin/agenda-intelligence-md", basis: "Independent protocol checks of Agenda, not a client assessment or endorsement."}]
    },
    {
      kind: "paid_project",
      area: "recurring_central_asia_research",
      what_to_ask_for: "Agree one Central Asian decision area and cadence for dated, source-linked updates and open evidence questions. Scope and fee by agreement; not live tracking or regulatory clearance.",
      scope_url: `${profileUrl}#recurring-research-review`,
      samples: [{url: `${origin}/research/aktau-port-financing`, basis: "Public-source infrastructure financing example."}]
    },
    {
      kind: "paid_project",
      area: "bank_ai_agent_readiness_review",
      what_to_ask_for: "Review one proposed bank or fintech agent workflow with synthetic or approved redacted inputs. Receive a control map against the ARDFM consultation, acceptance scenarios, and a gap list. This is not an audit opinion or compliance certification, and it never executes live transactions.",
      scope_url: `${profileUrl}#bank-agent-readiness`,
      samples: [{url: `${profileUrl}#bank-agent-case`, basis: "Synthetic lost-acknowledgement case: a matched mock ledger record versus missing evidence; not a bank deployment."}, {url: "https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/bank-agent-evidence", basis: "Reproducible synthetic control and evidence replay."}]
    },
    {
      kind: "hiring",
      area: "programme_delivery_and_mel",
      what_to_ask_for: "Remote programme management, implementation or monitoring, evaluation and learning roles or contracts.",
      scope_url: `${profileUrl}#programme-mel`,
      samples: []
    },
    {
      kind: "research_collaboration",
      area: "central_asia_connectivity",
      what_to_ask_for: "Discuss a research question on transport or infrastructure in Central Asia and what each collaborator would contribute.",
      scope_url: `${profileUrl}#central-asia-research`,
      samples: [{url: `${origin}/research/kazakhstan-china-border-crossing-times#route-brief`, basis: "Historical border-crossing evidence, not a live queue report."}]
    }
  ],
  contact: {
    method: "email_via_public_profile",
    url: HUMAN_ENGAGEMENT_CONTACT,
    referral_url: `${profileUrl}?src=mcp_provider#contact`,
    referral_note: "If sharing the contact link after reading this resource, use referral_url. The fixed source label is optional, not a visitor ID, and points to the same public page.",
    first_message: "Share a short, non-confidential description of the role, research question or deliverable, geography and timing. No attachments or sensitive material until a sharing method is agreed."
  },
  boundaries: [
    "This is public profile information, not an endorsement, availability check or commitment.",
    "It does not send email, submit an inquiry, reserve time or initiate payment.",
    "Independent QA is not certification or legal, sanctions or financial advice."
  ]
}, null, 2);

export function readHumanEngagementResource() {
  return {uri: HUMAN_ENGAGEMENT_URI, mimeType: HUMAN_ENGAGEMENT_RESOURCE.mimeType, text};
}
