import assert from "node:assert/strict";
import test from "node:test";
import { cardExtensionParams } from "../src/card-extension.js";
import { COUNTERPARTY_LOOKUP } from "../src/counterparty-lookup.js";
import { handleRequest } from "../src/index.js";

const origin = "https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org";
const path = "/message/send";
const post = (pathname, data, headers = {}) => new Request(origin + pathname, {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data)
});
const a2a = input => ({ jsonrpc: "2.0", id: "lookup", method: "SendMessage", params: {
  capability: COUNTERPARTY_LOOKUP, message: { messageId: "lookup-1", role: "ROLE_USER", parts: [{ data: input }] }
}});
const mcp = (input, meta) => ({ jsonrpc: "2.0", id: "lookup", method: "tools/call", params: {
  name: COUNTERPARTY_LOOKUP, arguments: input, ...(meta ? { _meta: meta } : {})
}});
const snapshot = matches => ({ status: "success", snapshot_generated_at: "2026-12-01T01:00:00.000Z",
  snapshot_digest: "snapshot-fixture", matches });
const candidate = { name: "Synthetic Transport", entity_type: "entity", datasets: ["US OFAC / SDN"] };
const baseEnv = { AGENT_PROFILE: "kazakhstan", BILLING_MODE: "pay_per_call", X402_STANDARD: "1" };

test("Middle Corridor publishes a free lookup and returns the dated candidates through A2A and MCP", async () => {
  const queries = [];
  const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { async lookup(name) {
    queries.push(name);
    return snapshot([candidate]);
  }} };
  const card = cardExtensionParams(await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json());
  const discovery = card.x_agenda_intelligence.counterparty_lookup;
  const manifest = await (await handleRequest(new Request(origin + "/.well-known/x402"), env)).json();
  assert.equal(manifest.offers.find(offer => offer.tool === COUNTERPARTY_LOOKUP).price_usdc, 0);
  assert.equal(manifest.offers.find(offer => offer.tool === "middle_corridor_deal_risk").price_usdc, 0.01);
  const response = await handleRequest(post(path, discovery.request, discovery.headers), env);
  assert.equal(response.status, 200);
  const { result: { task } } = await response.json();
  const result = task.artifacts[0].parts[0].data;
  assert.equal(result.status, "possible_matches");
  assert.equal(result.snapshot.generated_at, "2026-12-01T01:00:00.000Z");
  assert.equal(result.candidates[0].listed_name, candidate.name);
  assert.equal(result.human_review_required, true);
  assert.equal(result.authorization_granted, false);
  assert.equal(result.attempt_consumed, false);
  assert.equal(response.headers.get("payment-required"), null);
  const mcpResponse = await handleRequest(post("/mcp/agent", mcp({ name: queries[0] })), env);
  assert.equal(mcpResponse.status, 200);
  assert.deepEqual((await mcpResponse.json()).result.structuredContent, result);
  assert.equal(queries.length, 2);
});

test("an unavailable source never appears as an empty successful lookup", async () => {
  for (const raw of [{ status: "stale" }, { status: "degraded" }, null]) {
    const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { lookup: async () => raw } };
    const response = await handleRequest(post(path, a2a({ name: "Fictional Transport" })), env);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.data.status, "source_unavailable");
  }
  const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { lookup: async () => snapshot([]) } };
  const response = await handleRequest(post(path, a2a({ name: "Fictional Transport" })), env);
  assert.equal(response.status, 200);
  const result = (await response.json()).result.task.artifacts[0].parts[0].data;
  assert.equal(result.status, "no_candidates");
  assert.match(result.boundary, /does not establish clearance/);
});

test("the lookup does not accept payment proof, batch input, or calls on other profiles", async () => {
  let lookups = 0;
  const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { lookup: async () => { lookups++; return snapshot([]); } } };
  const input = { name: "Fictional Transport" };
  assert.equal((await handleRequest(post(path, a2a(input), { "payment-signature": "not-applicable" }), env)).status, 400);
  assert.equal((await handleRequest(post(path, a2a({ ...input, second_name: "other" })), env)).status, 400);
  assert.equal((await handleRequest(post(path, a2a(input)), { ...env, AGENT_PROFILE: "cis_secondary_sanctions" })).status, 404);
  const response = await handleRequest(post("/mcp/agent", mcp(input, { "x402/payment": {} })), env);
  assert.equal((await response.json()).result.structuredContent.code, "payment_not_applicable");
  assert.equal(lookups, 0);
});


test("the card, MCP discovery and landing share a fictional worked result without calling a source", async () => {
  let calls = 0;
  const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { async lookup() { calls++; throw new Error("unexpected lookup"); } } };
  const cardResponse = await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env);
  const card = cardExtensionParams(await cardResponse.json());
  const lookup = card.x_agenda_intelligence.counterparty_lookup;
  assert.equal(lookup.worked_example_url, origin + "/#counterparty-lookup-guide");
  assert.equal(lookup.worked_example.synthetic, true);
  assert.equal(lookup.worked_example.lookup_performed, false);
  assert.equal(lookup.worked_example.result.status, "possible_matches");
  assert.equal(lookup.worked_example.result.candidates.length, 1);
  assert.match(lookup.worked_example.notice, /No official source was queried/);
  assert.match(lookup.worked_example.result.candidates[0].listed_name, /fictional record/);
  assert.match(lookup.outcome_guidance.no_candidates, /not clearance/);
  assert.match(lookup.outcome_guidance.source_unavailable, /Do not treat.*as a negative match/);
  assert.equal(lookup.worked_example.result.authorization_granted, false);
  assert.equal(lookup.worked_example.result.human_review_required, true);
  assert.equal(lookup.worked_example.result.payment_required, false);
  assert.equal(lookup.worked_example.result.attempt_consumed, false);
  const toolsResponse = await handleRequest(post("/mcp/agent", { jsonrpc: "2.0", id: "list", method: "tools/list" }), env);
  const tools = (await toolsResponse.json()).result.tools;
  const readiness = tools.find(tool => tool.name === COUNTERPARTY_LOOKUP)._meta["com.agenda/readiness"];
  assert.equal(readiness.worked_example_url, lookup.worked_example_url);
  assert.deepEqual(readiness.worked_example, lookup.worked_example);
  assert.deepEqual(readiness.outcome_guidance, lookup.outcome_guidance);
  const html = await (await handleRequest(new Request(origin + "/", { headers: { accept: "text/html" } }), env)).text();
  assert.match(html, /Worked result: fictional example/);
  assert.match(html, /No official source was queried/);
  assert.match(html, /1 candidate: Example Corridor Logistics \(fictional record\)/);
  assert.match(html, /does not send a request/);
  assert.match(html, /Copy MCP or A2A JSON-RPC request/);
  assert.match(html, /source_unavailable/);
  assert.ok(Buffer.byteLength(html) < 60000);
  assert.equal(calls, 0);
});

test("both published wire examples replay the exact synthetic result with a stubbed source", async () => {
  const raw = {
    status: "success", snapshot_generated_at: "2026-12-01T00:00:00.000Z",
    snapshot_digest: "synthetic-fixture-not-a-snapshot-digest",
    matches: [{ name: "Example Corridor Logistics (fictional record)", entity_type: "entity",
      datasets: ["Synthetic list fixture (not an official record)"] }]
  };
  const queries = [];
  const env = { ...baseEnv, CORRIDOR_SANCTIONS_LOOKUP: { async lookup(name) { queries.push(name); return raw; } } };
  const card = cardExtensionParams(await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json());
  const lookup = card.x_agenda_intelligence.counterparty_lookup;
  const a2aResponse = await handleRequest(post(path, lookup.request, lookup.headers), env);
  const mcpResponse = await handleRequest(post("/mcp/agent", lookup.mcp_example.request, lookup.mcp_example.headers), env);
  assert.equal(a2aResponse.status, 200);
  assert.equal(mcpResponse.status, 200);
  assert.deepEqual((await a2aResponse.json()).result.task.artifacts[0].parts[0].data, lookup.worked_example.result);
  assert.deepEqual((await mcpResponse.json()).result.structuredContent, lookup.worked_example.result);
  assert.deepEqual(queries, [lookup.worked_example.input.name, lookup.worked_example.input.name]);
  assert.equal(a2aResponse.headers.get("payment-required"), null);
  assert.equal(mcpResponse.headers.get("payment-required"), null);
});

test("the lookup example is not advertised when the service is disabled or on other profiles", async () => {
  const stub = { async lookup() { throw new Error("unexpected lookup"); } };
  for (const env of [baseEnv, { ...baseEnv, AGENT_PROFILE: "cis_secondary_sanctions", CORRIDOR_SANCTIONS_LOOKUP: stub }]) {
    const card = cardExtensionParams(await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json());
    assert.equal(card.x_agenda_intelligence.counterparty_lookup, undefined);
    const html = await (await handleRequest(new Request(origin + "/", { headers: { accept: "text/html" } }), env)).text();
    assert.doesNotMatch(html, /id="counterparty-lookup-guide"/);
  }
});
