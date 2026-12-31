// Allowlist of public, paid REST discovery contracts. Metadata is synthetic and
// server-owned; the caller's body, response and extension objects never enter it.
import { WORKED_EXAMPLES } from "./worked-examples.js";
import { isOutputVerificationBazaarRequest, withOutputVerificationBazaar } from "./output-verification-bazaar.js";

const OV = {
  publicRest: true,
  profile: "agent_output_verification",
  url: "https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification",
};
const SPECIALISTS = [
  {
    profile: "kazakhstan",
    tool: "middle_corridor_deal_risk",
    url: "https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/v1/middle-corridor/deal-risk",
    serviceName: "Agenda Middle Corridor Deal-Risk Review",
    description: "Review supplied shipment and counterparty evidence for documentation gaps before qualified human review; not sanctions clearance, authorization or live route guidance.",
    tags: ["middle-corridor", "shipment-evidence", "evidence-review"],
  },
  {
    publicRest: true,
    profile: "agentic_interaction_trust",
    url: "https://interaction-trust.agendamcp.dpdns.org/v1/agentic-interaction/trust",
    serviceName: "Agenda Interaction Trust",
    description: "Review supplied agent-interaction evidence before execution; not identity verification or action authorization. Human review required.",
    tags: ["agent-interaction", "evidence-review", "authority-evidence"],
  },
  {
    publicRest: true,
    profile: "gulf_maritime_exposure",
    url: "https://gulf-maritime-exposure.agendamcp.dpdns.org/v1/gulf-maritime/exposure",
    serviceName: "Agenda Gulf Maritime Exposure",
    description: "Review supplied commercial voyage and maritime exposure evidence; not sanctions clearance or vessel-identity verification. Human review required.",
    tags: ["maritime", "voyage-evidence", "evidence-review"],
  },
  {
    publicRest: true,
    profile: "market_entry_readiness",
    tool: "kazakhstan_market_entry_readiness",
    url: "https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org/v1/market-entry/readiness",
    serviceName: "Agenda Kazakhstan Market Entry Readiness",
    description: "Review caller-supplied Kazakhstan market-entry evidence for readiness gaps before human review; not legal advice or launch authorization.",
    tags: ["market-entry", "kazakhstan", "evidence-review"],
    outputFields: ["gate_decision", "readiness_label", "human_review_required", "authorization_granted"],
  },
  {
    publicRest: true,
    profile: "critical_minerals_due_diligence",
    url: "https://critical-minerals-due-diligence.agendamcp.dpdns.org/v1/critical-minerals/due-diligence",
    serviceName: "Agenda Critical Minerals Due Diligence",
    description: "Review supplied mineral dossier evidence and gaps before human review; not legal clearance, live retrieval, assay testing or ESG certification.",
    tags: ["critical-minerals", "due-diligence", "evidence-review"],
  },
  {
    profile: "cis_secondary_sanctions",
    tool: "cis_secondary_sanctions_exposure",
    url: "https://cis-secondary-sanctions.agendamcp.dpdns.org/v1/cis-secondary-sanctions/exposure",
    serviceName: "Agenda CIS Secondary Sanctions Exposure",
    description: "Triage supplied CIS counterparty evidence before human compliance review; not legal or sanctions clearance. Source freshness and coverage remain separately assessed.",
    tags: ["counterparty-evidence", "cis", "evidence-review"],
  },
  {
    publicRest: true,
    profile: "dual_use_technology_export",
    url: "https://dual-use-technology-export.agendamcp.dpdns.org/v1/dual-use/technology-export",
    serviceName: "Agenda Dual Use Export Evidence Review",
    description: "Review supplied export-control documentation for evidence gaps before qualified human review. Not a classification, license, clearance or operational export instruction.",
    tags: ["trade-compliance", "documentation", "evidence-review"],
    outputFields: ["next_action", "decision_kind", "authorization_granted"],
    outputSection: ["export_risk_triage", ["status", "factual_verification_performed", "human_review_required"]],
  },
  {
    publicRest: true,
    profile: "m2m_escrow_arbiter",
    tool: "m2m_escrow_arbitration_ruling",
    url: "https://m2m-escrow-arbiter.agendamcp.dpdns.org/v1/m2m-escrow/evaluate-dispute",
    serviceName: "Agenda Escrow Dispute Evidence Review",
    description: "Evaluate supplied fictional or redacted dispute evidence and delivery records for human review. Read-only advisory evaluation; does not move escrow funds or authorize payout.",
    tags: ["dispute-evidence", "delivery-review", "evidence-review"],
    outputFields: ["next_action", "decision_kind", "authorization_granted"],
    outputSection: ["arbitration_ruling", ["settlement_authorized", "human_review_required", "authorization_granted"]],
  },
];
const CANONICAL = [OV, ...SPECIALISTS];

// Browser access is a separate opt-in. New listings stay discovery-only.
const publicRest = CANONICAL.filter(item => item.publicRest);
export const publicRestProfile = url => publicRest.find(item => item.url === url)?.profile;

// Cross-host directory for the five canonical REST routes in the published
// ForgeMesh seller record. These are references, not resources or quotes
// served by the Agenda root. Each host determines its own payment terms.
const FORGEMESH_LISTED_PROFILES = new Set([
  'agentic_interaction_trust',
  'gulf_maritime_exposure',
  'market_entry_readiness',
  'critical_minerals_due_diligence',
  'dual_use_technology_export',
]);
export function forgeMeshListedRestRoutes() {
  return publicRest.filter(item => FORGEMESH_LISTED_PROFILES.has(item.profile)).map(item => ({
    url: item.url,
    method: 'POST',
    manifest: new URL(item.url).origin + '/.well-known/x402.json',
  }));
}

const publicRestPaths = new Set(publicRest.map(item => new URL(item.url).pathname));
export const isPublicRestPath = path => publicRestPaths.has(path);

export function canonicalBazaarProfile(request) {
  if (isOutputVerificationBazaarRequest(request)) return OV.profile;
  if (request.method !== "POST") return null;
  return SPECIALISTS.find(item => item.url === request.url)?.profile ?? null;
}

export function canonicalBazaarRequest(profile, origin) {
  const item = CANONICAL.find(item => item.profile === profile && new URL(item.url).origin === origin);
  return item ? new Request(item.url, { method: "POST" }) : null;
}

export function canonicalBazaarTool(profile) {
  const item = CANONICAL.find(item => item.profile === profile);
  return item ? item.tool ?? item.profile : null;
}

function publicExample(spec) {
  // Generated precomputed fixtures are checked against local handlers by the
  // existing generator tests. They never claim to be live retrieved evidence.
  const fixture = WORKED_EXAMPLES[spec.profile];
  const fields = spec.outputFields ?? ["triage_recommendation", "decision_readiness_label", "human_review_required", "authorization_granted"];
  const example = Object.fromEntries(fields.map(key => [key, fixture.response[key]]));
  if (spec.outputSection) {
    const [section, sectionFields] = spec.outputSection;
    example[section] = Object.fromEntries(sectionFields.map(key => [key, fixture.response[section][key]]));
  }
  return {
    input: { type: "http", method: "POST", bodyType: "json", body: structuredClone(fixture.request) },
    output: {
      type: "json",
      format: "Representative fields from a saved synthetic evidence review; not the full response or a real-world clearance.",
      example,
    },
  };
}

function schema() {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    properties: {
      input: {
        type: "object",
        properties: {
          type: { type: "string", const: "http" },
          method: { type: "string", enum: ["POST"] },
          bodyType: { type: "string", enum: ["json"] },
          body: { type: "object" },
        },
        required: ["type", "method", "bodyType", "body"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          type: { type: "string", const: "json" },
          format: { type: "string" },
          example: { type: "object" },
        },
        required: ["type", "example"],
        additionalProperties: false,
      },
    },
    required: ["input", "output"],
    additionalProperties: false,
  };
}

export function withCanonicalBazaar(request, required) {
  if (isOutputVerificationBazaarRequest(request)) return withOutputVerificationBazaar(request, required);
  if (request.method !== "POST") return required;
  const spec = SPECIALISTS.find(item => item.url === request.url);
  if (!spec) return required;
  return {
    ...required,
    resource: { ...required.resource, serviceName: spec.serviceName, description: spec.description, tags: [...spec.tags] },
    extensions: { ...required.extensions, bazaar: { info: publicExample(spec), schema: schema() } },
  };
}
