import assert from "node:assert/strict";
import test from "node:test";
import { CARD_EXTENSION_PATH, CARD_EXTENSION_URI, cardExtensionParams } from "../src/card-extension.js";
import { handleRequest } from "../src/index.js";
import { jcs } from "../src/jws.js";
import { memoryD1 } from "./helpers/d1.js";

const origin = "https://output-verification.agendamcp.dpdns.org";
const cardPath = "/.well-known/agent-card.json";
const read = async (path, env) => {
  const response = await handleRequest(new Request(origin + path), env);
  assert.equal(response.status, 200);
  return response.text();
};

async function signingKey() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"],
  );
  return JSON.stringify({ ...await crypto.subtle.exportKey("jwk", pair.privateKey), kid: "card-fixture" });
}

async function assertValidSignature(card, env) {
  const { signatures: [signature], ...unsigned } = card;
  const { keys: [jwk] } = JSON.parse(await read("/.well-known/jwks.json", env));
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"],
  );
  const payload = Buffer.from(jcs(unsigned)).toString("base64url");
  const verified = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(signature.signature, "base64url"),
    Buffer.from(`${signature.protected}.${payload}`),
  );
  assert.equal(verified, true);
}

test("published card bytes match across concurrent requests, aliases and later times", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 1) });
  const env = {
    AGENT_PROFILE: "agent_output_verification",
    BILLING_MODE: "pay_per_call",
    X402_STANDARD: "1",
    PAYMENT_LEDGER: memoryD1(),
    AGENT_CARD_SIGNING_KEY: await signingKey(),
  };
  const [first, concurrent] = await Promise.all([read(cardPath, env), read(cardPath, env)]);
  t.mock.timers.tick(60_000);
  const later = await read(cardPath, env);
  const alias = await read("/.well-known/agent.json", env);
  assert.ok(first === concurrent && first === later && first === alias, "stable cards must be byte-identical");
  await assertValidSignature(JSON.parse(first), env);
  const reference = cardExtensionParams(JSON.parse(first)).x_agenda_intelligence.operational_health;
  assert.equal(reference.url, origin + "/health");
  assert.equal(reference.checked_at, undefined);
  assert.equal(JSON.parse(await read("/health", env)).checked_at, new Date().toISOString());

  const rotated = { ...env, AGENT_CARD_SIGNING_KEY: await signingKey() };
  const afterRotation = JSON.parse(await read(cardPath, rotated));
  assert.notEqual(afterRotation.signatures[0].signature, JSON.parse(first).signatures[0].signature);
  await assertValidSignature(afterRotation, rotated);
});

test("card stays signed when the shared signature store is unavailable", async () => {
  const env = {
    AGENT_PROFILE: "agent_output_verification",
    AGENT_CARD_SIGNING_KEY: await signingKey(),
    PAYMENT_LEDGER: { prepare() { throw new Error("unavailable"); } },
  };
  await assertValidSignature(JSON.parse(await read(cardPath, env)), env);
});

test("specialist cards list exact offers without the root bankability UI or legacy dossier price", async () => {
  for (const profile of ["agent_output_verification", "agentic_interaction_trust", "kazakhstan",
    "cis_secondary_sanctions", "gulf_maritime_exposure", "market_entry_readiness"]) {
    const env = { AGENT_PROFILE: profile, BILLING_MODE: "pay_per_call", X402_STANDARD: "1" };
    const { x402 } = cardExtensionParams(JSON.parse(await read(cardPath, env))).x_agenda_intelligence;
    const manifest = JSON.parse(await read("/.well-known/x402", env));
    assert.deepEqual(x402.offers, manifest.offers, profile);
    assert.equal(x402.interactive_web3_ui, undefined, profile);
    assert.equal(x402.pricing_tiers.tier_bankability_dossier_usdc, undefined, profile);
  }
});

test("public vendor extension is fetchable and the reader accepts the previous URI", async () => {
  const env = { AGENT_PROFILE: "agenda" };
  const fetchRoot = async path => {
    const response = await handleRequest(new Request("https://agendamcp.dpdns.org" + path), env);
    assert.equal(response.status, 200);
    return response.json();
  };
  const card = await fetchRoot(cardPath);
  const contract = await fetchRoot(CARD_EXTENSION_PATH);
  assert.equal(contract.uri, CARD_EXTENSION_URI);
  assert.equal(contract.live_health, "/health");
  const extension = card.capabilities.extensions.find(entry => entry.uri === contract.uri);
  assert.ok(extension);
  assert.equal(extension.required, false);
  assert.equal(extension.params.provider.legalEntity.type, "individual");
  assert.equal(card.provider.legalEntity, undefined);
  const { interactive_web3_ui, pricing_tiers } = extension.params.x_agenda_intelligence.x402;
  assert.equal(interactive_web3_ui, "https://agendamcp.dpdns.org/corridor-bankability");
  assert.equal(pricing_tiers.tier_bankability_dossier_usdc, 25);
  extension.uri = "https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev" + CARD_EXTENSION_PATH;
  assert.deepEqual(cardExtensionParams(card), extension.params);
});
