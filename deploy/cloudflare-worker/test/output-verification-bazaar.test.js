import test from "node:test";
import assert from "node:assert/strict";
import Ajv2020 from "ajv/dist/2020.js";
import { handleRequest } from "../src/index.js";
import { decodeX402, x402Requirements, X402_FACILITATOR } from "../src/x402-v2.js";
import { withOutputVerificationBazaar } from "../src/output-verification-bazaar.js";
import { BASE_USDC_CONTRACT, BASE_USDC_WALLET } from "../src/profiles.js";

const url = "https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification";
const env = {
  AGENT_PROFILE: "agent_output_verification",
  X402_STANDARD: "1",
  BILLING_MODE: "pay_per_call",
  VIZIER_DISABLED: "1",
};
const headers = { "content-type": "application/json" };
const input = {
  claims: [{ claim_id: "caller-only", claim: "PRIVATE-CALLER-CONTENT", support_level: "direct", evidence_ids: ["e"] }],
  evidence: [{ evidence_id: "e", content: "PRIVATE-CALLER-CONTENT" }],
};
const request = (body, endpoint = url) => new Request(endpoint, {
  method: "POST", headers, body: JSON.stringify(body),
});

test("canonical unpaid HTTP response advertises a valid, static Bazaar contract with unchanged payment terms", async (t) => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("discovery must not access the network"); });
  const response = await handleRequest(request(input), env);
  assert.equal(response.status, 402);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const wire = response.headers.get("payment-required");
  assert.ok(wire.length < 4096, "keep discovery within ordinary HTTP header budgets");
  const required = decodeX402(wire);
  assert.deepEqual(required.accepts, x402Requirements(request(input), 0.01).accepts);
  assert.equal(required.accepts[0].amount, "10000");
  assert.equal(required.accepts[0].network, "eip155:8453");
  assert.equal(required.accepts[0].asset, BASE_USDC_CONTRACT);
  assert.equal(required.accepts[0].payTo, BASE_USDC_WALLET);
  assert.equal(required.resource.url, url);
  assert.equal(X402_FACILITATOR, "https://facilitator.payai.network");
  assert.equal(required.resource.description, x402Requirements(request(input), 0.01).resource.description);
  const { info, schema } = required.extensions.bazaar;
  const ajv = new Ajv2020({ strict: true });
  const validate = ajv.compile(schema);
  assert.equal(validate(info), true, JSON.stringify(validate.errors));
  assert.equal(validate({ ...info, input: { ...info.input, method: "GET" } }), false);
  assert.equal(validate({ ...info, input: { type: "mcp" } }), false);
  assert.equal(JSON.stringify(required).includes("PRIVATE-CALLER-CONTENT"), false);

  // Market's suggested probe must itself be valid at the real entry point.
  const probe = await handleRequest(request(info.input.body), env);
  assert.equal(probe.status, 402);
  assert.deepEqual(decodeX402(probe.headers.get("payment-required")), required);
  // Check only the published synthetic response fields, in a LOCAL free
  // configuration. There is no live payment, authorization or settlement.
  const evaluated = await handleRequest(request(info.input.body), { ...env, BILLING_MODE: "freemium" });
  assert.equal(evaluated.status, 200);
  const result = await evaluated.json();
  for (const [key, value] of Object.entries(info.output.example)) assert.deepEqual(result[key], value);
});

test("all other URLs/methods retain the exact pre-existing challenge object", () => {
  for (const req of [
    request(input, url + "?test=1"),
    request(input, url.replace("output-verification.", "")),
    request(input, new URL("/v1/agent-output/pre-action-check", url)),
    request(input, new URL("/mcp/agent", url)),
    request(input, new URL("/message/send", url)),
    new Request(url, { method: "GET" }),
  ]) {
    const original = x402Requirements(req, 0.01);
    assert.equal(withOutputVerificationBazaar(req, original), original);
  }
  // Settlement validation continues to call the undecorated requirements.
  assert.equal(x402Requirements(request(input), 0.01).extensions, undefined);
});

test("standard x402 disabled and invalid submissions do not advertise Bazaar", async () => {
  const invalid = await handleRequest(request({}), env);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.headers.has("payment-required"), false);
  const legacy = await handleRequest(request(input), { ...env, X402_STANDARD: "0" });
  assert.equal(legacy.status, 402);
  assert.equal(legacy.headers.has("payment-required"), false);
});
