import { SNAPSHOT_HOST, SNAPSHOT_PATH } from "./snapshot-assets.js";

export const COUNTERPARTY_LOOKUP = "middle_corridor_counterparty_lookup";
const description = "Check one counterparty name against the published OFAC, EU and UK list snapshot. Returns possible string matches, the snapshot date and source. Resolve identity and applicable restrictions with a human reviewer.";
const boundary = "Name comparison only. Zero candidates does not establish clearance. Verify identity and review current official records before acting.";
const example = { name: "Example Corridor Logistics LLP" };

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
    description,
    inputSchema: {
      type: "object", additionalProperties: false, required: ["name"],
      properties: { name: { type: "string", minLength: 2, maxLength: 160, description: "One counterparty name." } }
    },
    annotations: { readOnlyHint: true, idempotentHint: true, destructiveHint: false },
    _meta: { "com.agenda/readiness": { example_arguments: example, access: "free", endpoint: origin + "/mcp/agent" } }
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
    mcp_tool: COUNTERPARTY_LOOKUP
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
