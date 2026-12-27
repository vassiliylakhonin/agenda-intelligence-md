import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/index.js";
import { decodeX402, X402_FACILITATOR } from "../src/x402-v2.js";
import { BASE_USDC_CONTRACT, BASE_USDC_WALLET } from "../src/profiles.js";

const origin = "https://output-verification.agendamcp.dpdns.org";
const endpoint = origin + "/v1/agent-output/verification";
const env = {
  AGENT_PROFILE: "agent_output_verification",
  X402_STANDARD: "1",
  BILLING_MODE: "pay_per_call",
  VIZIER_DISABLED: "1",
};
const read = async (path, environment = env, host = origin) => {
  const response = await handleRequest(new Request(host + path), environment);
  assert.equal(response.status, 200);
  return response.json();
};

// Compatibility fixture following the published Agent402 seller format:
// https://agent402.tools/sell (not a claim to run their private crawler).
function parseSellerManifest(manifest, sellerOrigin) {
  const resources = manifest.resources ?? manifest.tools ?? manifest.endpoints ??
    manifest.services ?? manifest.items ?? manifest.resourceCatalog ??
    (manifest.resource && manifest.accepts ? [manifest] : []);
  return resources.flatMap(entry => {
    const item = typeof entry === "string" ? { resource: entry } : entry;
    const raw = item.resource ?? item.url ?? item.endpoint ?? item.path;
    const path = typeof raw === "object" ? raw.url : raw;
    if (typeof path !== "string") return [];
    const url = new URL(path, sellerOrigin);
    if (url.origin !== sellerOrigin) return [];
    return [{ url: url.href, method: item.method ?? "GET", accepts: item.accepts }];
  });
}

test("Agent402 documented resources contract indexes only the canonical POST; quote matches live entry-point contract", async t => {
  t.mock.method(globalThis, "fetch", () => { throw Error("No external requests in discovery tests"); });
  const manifest = await read("/.well-known/x402");
  assert.equal(manifest.x402Version, 2);
  assert.equal(manifest.resources.length, 1);
  assert.equal(manifest.resources[0].resource, endpoint);
  assert.match(manifest.resources[0].description, /human review required/i);
  const discovered = parseSellerManifest(manifest, origin);
  assert.equal(discovered.length, 1);
  const [route] = discovered;
  assert.equal(route.url, endpoint);
  assert.equal(route.method, "POST");
  const empty = await handleRequest(new Request(route.url, { method: route.method }), env);
  assert.equal(empty.status, 402);
  const quote = decodeX402(empty.headers.get("payment-required"));
  assert.deepEqual(route.accepts, quote.accepts);
  assert.equal(quote.accepts[0].amount, "10000");
  assert.equal(quote.accepts[0].scheme, "exact");
  assert.equal(quote.accepts[0].network, "eip155:8453");
  assert.equal(quote.accepts[0].asset, BASE_USDC_CONTRACT);
  assert.equal(quote.accepts[0].payTo, BASE_USDC_WALLET);
  assert.equal(X402_FACILITATOR, "https://facilitator.payai.network");
  assert.ok(quote.extensions.bazaar);
  assert.equal((await empty.json()).attempt_consumed, false);
  const synthetic = await handleRequest(new Request(route.url, {
    method: route.method, headers: {"content-type":"application/json"},
    body: JSON.stringify(quote.extensions.bazaar.info.input.body),
  }), env);
  assert.equal(synthetic.status, 402);
  assert.deepEqual(decodeX402(synthetic.headers.get("payment-required")), quote);

  const alias = await read("/.well-known/x402.json");
  assert.deepEqual(alias.resources, manifest.resources);
  // Preserve the established payment-document and offer contracts for clients.
  const compatibility = await read("/.well-known/payment-manifest");
  assert.deepEqual(compatibility.offers, manifest.offers);
  assert.deepEqual(manifest.offers.find(o => o.tool === "agent_output_verification").payment_requirements, quote.accepts);
  assert.equal(manifest.offers.find(o => o.tool === "free_trial")?.payment_required ?? false, false);
  assert.equal(parseSellerManifest({ resources: [manifest.resources[0]] }, "https://other.example").length, 0);
  const { resources, ...oldStyle } = manifest;
  assert.equal(parseSellerManifest(oldStyle, origin).length, 0);
});

test("resource advertisements stay absent on aliases, other profiles, and nonstandard or free configurations", async () => {
  for (const [host, environment] of [
    ["https://agent-output-verification-a2a.vassiliy-lakhonin.workers.dev", env],
    ["https://agendamcp.dpdns.org", env],
    [origin, {...env, AGENT_PROFILE:"agentic_interaction_trust"}],
    [origin, {...env, X402_STANDARD:"0"}],
    [origin, {...env, BILLING_MODE:"freemium"}],
    ["https://middle-corridor-deal-risk-gate-a2a.vassiliy-lakhonin.workers.dev", {...env, AGENT_PROFILE:"kazakhstan"}],
    ["https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org", {...env, AGENT_PROFILE:"kazakhstan", BILLING_MODE:"freemium"}],
  ]) {
    const manifest = await read("/.well-known/x402", environment, host);
    assert.equal(manifest.resources, undefined, host + JSON.stringify(environment));
    assert.equal(parseSellerManifest(manifest, host).length, 0);
    assert.ok(Array.isArray(manifest.offers));
  }
});
