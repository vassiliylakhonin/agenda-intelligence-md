import { SNAPSHOT_HOST, SNAPSHOT_PATH } from "./snapshot-assets.js";

export const COUNTERPARTY_LOOKUP = "middle_corridor_counterparty_lookup";
const description = "Check one counterparty name against the published OFAC, EU and UK list snapshot. Returns possible string matches, the snapshot date and source. Resolve identity and applicable restrictions with a human reviewer.";
const boundary = "Name comparison only. Zero candidates does not establish clearance. Verify identity and review current official records before acting.";
const example = { name: "Example Corridor Logistics LLP" };

function counterpartyLookupWorkedExample() {
  // A fixed fictional fixture, run through the live response adapter. Discovery
  // never queries the snapshot; the date, digest and list record are illustrative.
  const result = counterpartyLookupResult({
    status: "success",
    snapshot_generated_at: "2026-12-01T00:00:00.000Z",
    snapshot_digest: "synthetic-fixture-not-a-snapshot-digest",
    matches: [{
      name: "Example Corridor Logistics (fictional record)",
      entity_type: "entity",
      datasets: ["Synthetic list fixture (not an official record)"]
    }]
  });
  return {
    synthetic: true,
    lookup_performed: false,
    notice: "Saved fictional example only. No official source was queried; the record, date and digest are not evidence.",
    input: { ...example }, result
  };
}

const outcomeGuidance = {
  possible_matches: "Review the candidate list, confirm the legal identity and check the current official records before acting.",
  no_candidates: "The dated snapshot returned no candidate strings. This is not clearance; confirm identity and check current official records.",
  source_unavailable: "The source could not support a search (HTTP 503 on A2A). Do not treat an unavailable search as a negative match; check current official records with a human reviewer."
};

export function counterpartyLookupEnabled(profile, env) {
  return profile === "kazakhstan" && Boolean(env.CORRIDOR_SANCTIONS_LOOKUP);
}

export function counterpartyName(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1 ||
    typeof value.name !== "string" || value.name.length > 160 || /[\p{Cc}]/u.test(value.name)) return null;
  const name = value.name.trim();
  return name.length >= 2 && /\p{L}/u.test(name) ? name : null;
}

export function counterpartyLookupTool(origin) {
  return {
    name: COUNTERPARTY_LOOKUP,
    description: "Use for an initial name-only screening of one counterparty, before building a Middle Corridor deal file. Supply {name}; returns candidate string matches and dated source information from the OFAC, EU and UK public-list snapshot. No fees or trial consumption. Zero candidates or an unavailable source is not clearance; resolve legal identity and current restrictions with a human reviewer. For a shipment with dated evidence choose middle_corridor_deal_risk.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["name"],
      properties: { name: { type: "string", minLength: 2, maxLength: 160, description: "One counterparty name." } }
    },
    annotations: { readOnlyHint: true, idempotentHint: true, destructiveHint: false },
    _meta: { "com.agenda/readiness": {
      example_arguments: { ...example }, access: "free", endpoint: origin + "/mcp/agent",
      worked_example_url: origin + "/#counterparty-lookup-guide",
      worked_example: counterpartyLookupWorkedExample(), outcome_guidance: { ...outcomeGuidance }
    } }
  };
}

export function counterpartyLookupDiscovery(origin) {
  return {
    description, payment_required: false, attempt_consumed: false,
    endpoint: origin + "/message/send", headers: { "A2A-Version": "1.0", "Content-Type": "application/json" },
    request: {
      jsonrpc: "2.0", id: "counterparty-lookup-example", method: "SendMessage",
      params: { capability: COUNTERPARTY_LOOKUP, message: {
        messageId: "replace-with-unique-id", role: "ROLE_USER", parts: [{ data: example }]
      } }
    },
    mcp_tool: COUNTERPARTY_LOOKUP,
    mcp_example: {
      endpoint: origin + "/mcp/agent",
      headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25" },
      request: { jsonrpc: "2.0", id: "counterparty-lookup-example", method: "tools/call",
        params: { name: COUNTERPARTY_LOOKUP, arguments: { ...example } } }
    },
    worked_example_url: origin + "/#counterparty-lookup-guide",
    worked_example: counterpartyLookupWorkedExample(),
    outcome_guidance: { ...outcomeGuidance }
  };
}

export function counterpartyLookupResult(raw) {
  const fresh = raw?.status === "success" && typeof raw.snapshot_generated_at === "string" &&
    Number.isFinite(Date.parse(raw.snapshot_generated_at)) && typeof raw.snapshot_digest === "string" &&
    Array.isArray(raw.matches);
  return {
    status: fresh ? raw.matches.length ? "possible_matches" : "no_candidates" : "source_unavailable",
    candidates: fresh ? raw.matches.map(match => ({
      listed_name: match.name, entity_type: match.entity_type, datasets: match.datasets
    })) : [],
    snapshot: {
      url: `https://${SNAPSHOT_HOST}${SNAPSHOT_PATH}`,
      generated_at: raw?.snapshot_generated_at || null,
      digest: fresh ? raw.snapshot_digest : null
    },
    human_review_required: true,
    authorization_granted: false,
    payment_required: false,
    attempt_consumed: false,
    boundary
  };
}
