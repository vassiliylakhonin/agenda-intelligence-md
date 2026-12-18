import assert from "node:assert/strict";
import test from "node:test";
import worker from "../src/index.js";

const origin = "https://agenda-synthetic.example.test";
const syntheticAudit = {
  claims: [{
    claim_id: "c1", claim: "The test warehouse has three doors.",
    support_level: "direct", evidence_ids: ["e1"],
  }],
  evidence: [{ evidence_id: "e1", source_type: "official_document",
    name: "Synthetic inventory excerpt", content: "The test warehouse has three doors." }],
};
const env = { AGENT_PROFILE: "agent_output_verification", BILLING_MODE: "pay_per_call", VIZIER_DISABLED: "1", X402_STANDARD: "1" };

// These requests are hand-authored from public contracts, never derived from request bodies.
function post(path, payload) {
  return worker.fetch(new Request(origin + path, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "node:test" },
    body: JSON.stringify({ jsonrpc: "2.0", id: "synthetic", ...payload }),
  }), env);
}

test("discovery_only: advertised MCP tools remain readable without payment", async () => {
  const response = await post("/mcp/agent", { method: "tools/list" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.has("payment-required"), false);
  const body = await response.json();
  assert.equal(body.id, "synthetic");
  const tool = body.result.tools.find(({ name }) => name === "agent_output_verification");
  assert.ok(tool?.inputSchema, "discovery must expose the tool and its input schema");
});

test("unsupported_method: A2A returns a correlated method error, not an admission challenge", async () => {
  const response = await post("/message/send", { method: "SyntheticUnsupportedMethod" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.has("payment-required"), false);
  const body = await response.json();
  assert.equal(body.id, "synthetic");
  assert.equal(body.error?.code, -32601);
  assert.equal(body.result, undefined);
});

test("nonpayment: a valid paid MCP request cannot return an evaluation without payment", async () => {
  const response = await post("/mcp/agent", {
    method: "tools/call",
    params: {
      name: "agent_output_verification",
      arguments: syntheticAudit,
    },
  });
  const body = await response.json();
  assert.equal(response.status, 200, "hosted MCP maps admission to an MCP result");
  assert.equal(body.id, "synthetic");
  assert.equal(body.result?.isError, true);
  assert.ok(response.headers.get("payment-required"));
  assert.equal(response.headers.has("payment-response"), false);
  assert.equal(body.result._meta?.["com.agenda/admission"]?.evaluated, false);
});

test("wrong_argument_location: missing MCP arguments gives a repair hint, not a pay prompt", async () => {
  const response = await post("/mcp", {
    method: "tools/call",
    params: { name: "agent_output_verification", input: syntheticAudit },
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers.has("payment-required"), false);
  const body = await response.json();
  assert.equal(body.id, "synthetic");
  assert.equal(body.error?.code, -32602);
  assert.equal(body.request_hint?.example_request?.params?.name, "agent_output_verification");
  assert.ok(body.request_hint?.example_request?.params?.arguments);
});
