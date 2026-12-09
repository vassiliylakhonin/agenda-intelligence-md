import {WORKER_TRIAL_LIMIT} from '../src/output-trial.js';
import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/index.js";
import { memoryD1 } from "./helpers/d1.js";
import { TRIAL_PROFILES } from "../src/trial-profiles.js";
import { A2A_TRIAL_URI } from "../src/a2a-trial.js";
import { OUTPUT_TRIAL_LIMIT, reserveOutputTrial } from "../src/output-trial.js";
const key = "com.agenda/free-trial";
const envFor = (profile) => ({
  AGENT_PROFILE: profile,
  WORKER_FREE_TRIAL: "1",
  BILLING_MODE: "pay_per_call",
  VIZIER_DISABLED: "1",
  OPENSANCTIONS_DISABLED: "1",
  PAYMENT_LEDGER: memoryD1(),
});
const origin = "https://example.test";
const headers = {
  "content-type": "application/json",
  "a2a-version": "1.0",
  "cf-connecting-ip": "192.0.2.25",
  "x-client-id": "agenda-owner-a2a-tests",
};
function envelope(operation, input = {}) {
  return {
    jsonrpc: "2.0",
    id: "trial-test",
    method: "SendMessage",
    params: {
      message: {
        messageId: crypto.randomUUID(),
        role: "ROLE_USER",
        metadata: { [key]: { operation } },
        parts:
          operation === "status"
            ? [{ text: "Check free trial availability" }]
            : [{ data: input, mediaType: "application/json" }],
      },
    },
  };
}
async function call(env, body, extraHeaders = {}) {
  const res = await handleRequest(
    new Request(origin + "/message/send", {
      method: "POST",
      headers: { ...headers, ...extraHeaders },
      body: JSON.stringify(body),
    }),
    env,
  );
  return { res, body: await res.json() };
}
async function example(env) {
  const res = await handleRequest(new Request(origin + "/v1/trial"), env);
  return (await res.json()).example_request;
}
test("served A2A extension directly supplies actionable status and evaluation messages", async () => {
  const env = envFor("agent_output_verification");
  const card = await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json();
  const extension = card.capabilities.extensions.find((item) => item.uri === A2A_TRIAL_URI);
  assert.equal(extension.required, false);
  assert.equal(extension.params.metadata_key, key);
  assert.equal(extension.params.endpoint, "/message/send");
  const callMessage = async (message) => call(env, {
    jsonrpc: "2.0", id: "discovered-trial", method: extension.params.method,
    params: { message: { ...message, messageId: crypto.randomUUID() } },
  });
  const status = await callMessage(extension.params.status_message);
  assert.equal(status.res.status, 200);
  assert.equal(status.body.result.task.metadata.trial_status.availability.attempt_consumed, false);
  assert.equal(status.body.result.task.metadata.trial_status.local_alternative, undefined);
  const result = await callMessage(extension.params.evaluation_message);
  assert.equal(result.res.status, 200);
  assert.equal(result.body.result.task.metadata.trial.completion_recorded, true);
  assert.equal(result.body.result.task.artifacts[0].parts[0].data.authorization_granted, false);
  const disabled = await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"),
    { ...env, WORKER_FREE_TRIAL: "0" })).json();
  assert.equal(disabled.capabilities.extensions.some((item) => item.uri === A2A_TRIAL_URI), false);
});
test("A2A form errors offer the same executable free status request as discovery", async () => {
  const env = envFor("dual_use_technology_export");
  const card = await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json();
  const discovered = card.capabilities.extensions.find(item => item.uri === A2A_TRIAL_URI).params.status_wire_request;
  const rejected = await handleRequest(new Request(origin + "/message/send", {
    method: "POST", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ method: "SendMessage", message: "private user input" }),
  }), env);
  assert.equal(rejected.status, 400);
  const data = (await rejected.json()).error.data;
  assert.equal(data.input_diagnostics.media_type, "form_urlencoded");
  assert.deepEqual(data.free_status_request, discovered);
  assert.ok(discovered);
  assert.equal(discovered.headers["Content-Type"], "application/json");
  assert.equal(discovered.headers["A2A-Version"], "1.0");
  assert.equal(discovered.url, origin + "/message/send");
  assert.equal(discovered.body.includes("private user input"), false);
  const repaired = await handleRequest(new Request(discovered.url, {
    method: discovered.method,
    headers: { ...discovered.headers, "cf-connecting-ip": headers["cf-connecting-ip"], "x-client-id": headers["x-client-id"] },
    body: discovered.body,
  }), env);
  const response = await repaired.json();
  assert.equal(repaired.status, 200, JSON.stringify(response.error));
  const task = response.result.task;
  assert.equal(task.metadata.evaluation_performed, false);
  assert.equal(task.metadata.trial_status.availability.attempt_consumed, false);
  assert.equal(task.metadata.trial_status.availability.remaining_attempts, WORKER_TRIAL_LIMIT);
});

for (const [profile, filename] of [
  ["critical_minerals_due_diligence", "critical-minerals-a2a.json"],
  ["kazakhstan", "a2a-trial.json"],
  ["agent_output_verification", "a2a-trial.json"],
  ["agentic_interaction_trust", "a2a-trial.json"],
  ["gulf_maritime_exposure", "a2a-trial.json"],
  ["dual_use_technology_export", "a2a-trial.json"],
]) {
  test(profile + " publishes and accepts its raw JSON A2A trial example", async () => {
    const env = envFor(profile);
    const card = await (await handleRequest(new Request(origin + "/.well-known/agent-card.json"), env)).json();
    const trial = card.capabilities.extensions.find((item) => item.uri === A2A_TRIAL_URI).params;
    const wire = trial.evaluation_wire_request;
    const response = await handleRequest(new Request(wire.body_url),env);
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),JSON.parse(wire.body));
    const page = await handleRequest(new Request(origin,{headers:{Accept:"text/html"}}),env);
    const html = await page.text();
    assert.ok(html.includes(wire.body_url));
    assert.ok(html.includes("--data-binary @" + filename));
    assert.ok(wire.body_url.endsWith("/" + filename));
    const malformed = await handleRequest(new Request(wire.url, {
      method: "POST", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({message: "caller data must stay private"}),
    }), env);
    assert.equal(malformed.status, 400);
    const guidance = (await malformed.json()).error.data;
    assert.equal(guidance.free_trial_example_url, wire.body_url);
    assert.equal(JSON.stringify(guidance).includes("caller data must stay private"), false);
    const disabled = await handleRequest(new Request(wire.body_url), {...env, WORKER_FREE_TRIAL:"0"});
    assert.equal(disabled.status, 404);
    const status = await call(env, JSON.parse(trial.status_wire_request.body));
    assert.equal(status.body.result.task.metadata.trial_status.availability.attempt_consumed,false);
    const run = await handleRequest(new Request(wire.url,{method:wire.method,
      headers:{...wire.headers,"cf-connecting-ip":headers["cf-connecting-ip"],"x-client-id":headers["x-client-id"]},
      body:wire.body}),env);
    assert.equal(run.status,200);
    const task = (await run.json()).result.task;
    assert.equal(task.metadata.trial.completion_recorded,true);
    assert.equal(task.artifacts[0].parts[0].data.authorization_granted,false);
  });
}

test("A2A status and evaluation share the existing allowance for every fleet profile", async () => {
  for (const profile of Object.keys(TRIAL_PROFILES)) {
    const env = envFor(profile);
    const status = await call(env, envelope("status"));
    assert.equal(status.res.status, 200, profile);
    assert.equal(
      status.body.result.task.status.state,
      "TASK_STATE_COMPLETED",
      profile,
    );
    assert.equal(
      status.body.result.task.metadata.trial_status.availability
        .attempt_consumed,
      false,
    );
    const result = await call(env, envelope("evaluate", await example(env)));
    assert.equal(result.res.status, 200, profile);
    const task = result.body.result.task;
    assert.equal(task.status.state, "TASK_STATE_COMPLETED", profile);
    assert.equal(task.metadata.trial.completion_recorded, true);
    assert.equal(task.artifacts[0].parts[0].data.authorization_granted, false);
    assert.equal(
      (
        await env.PAYMENT_LEDGER.prepare(
          "SELECT COUNT(*) AS n FROM output_verification_trials",
        ).first()
      ).n,
      1,
    );
  }
});
test("A2A cannot escape a product allowance already used through HTTP", async () => {
  const env = envFor("agentic_interaction_trust"),
    input = await example(env);
  const first = await handleRequest(
    new Request(origin + "/v1/trial", {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    }),
    env,
  );
  assert.equal(first.status, 200);
  assert.equal((await call(env, envelope("evaluate", input))).res.status, 200);
  for(let i=2;i<WORKER_TRIAL_LIMIT;i++) {
    assert.equal((await call(env, envelope("evaluate", input))).res.status, 200);
  }
  const exhausted = await call(env, envelope("evaluate", input));
  assert.equal(exhausted.res.status, 429);
  assert.equal(exhausted.body.error.data.code, "trial_exhausted");
  assert.equal(exhausted.body.error.data.trial.attempt_consumed, false);
  assert.equal(exhausted.body.error.data.local_alternative, undefined);
  const status = await call(env, envelope("status"));
  assert.equal(status.body.result.task.metadata.trial_status.local_alternative, undefined);
});

test("A2A Output trial reports a local review option when the network quota is exhausted", async () => {
  const profile = "agent_output_verification";
  const env = envFor(profile);
  const request = new Request(origin + "/message/send", { headers });
  for (let attempt = 0; attempt < OUTPUT_TRIAL_LIMIT; attempt++) {
    const reservation = await reserveOutputTrial(request, env, crypto.randomUUID(), profile);
    assert.equal(reservation.reserved, true);
  }

  const status = await call(env, envelope("status"));
  assert.equal(status.res.status, 200);
  const task = status.body.result.task;
  const trialStatus = task.metadata.trial_status;
  assert.equal(task.metadata.evaluation_performed, false);
  assert.equal(trialStatus.availability.status, "network_allowance_exhausted");
  assert.equal(trialStatus.availability.attempt_consumed, false);
  assert.equal(trialStatus.availability.reset_at, null);
  const alternative = trialStatus.local_alternative;
  assert.equal(alternative.package, "agenda-intelligence-md");
  assert.equal(alternative.tool, "review-answer");
  assert.match(alternative.documentation, /\/rag-output\.md#install-without-a-checkout$/);
  assert.equal(alternative.example_is_synthetic, true);
  assert.deepEqual(alternative.example_input, {
    answer: "The pilot processed 120 invoices. [pilot-1]",
    sources: [{ source_id: "pilot-1", text: "The pilot processed 120 invoices." }],
  });
  assert.deepEqual(task.artifacts[0].parts[0].data.local_alternative, alternative);

  const refused = await call(env, envelope("evaluate", await example(env)));
  assert.equal(refused.res.status, 429);
  assert.equal(refused.res.headers.get("retry-after"), null);
  assert.equal(refused.body.error.code, -32002);
  assert.equal(refused.body.error.data.trial.limit_reason, "network_allowance_exhausted");
  assert.equal(refused.body.error.data.trial.attempt_consumed, false);
  assert.deepEqual(refused.body.error.data.local_alternative, alternative);
  const reservations = await env.PAYMENT_LEDGER.prepare(
    "SELECT COUNT(*) AS n FROM output_verification_trials",
  ).first();
  assert.equal(reservations.n, OUTPUT_TRIAL_LIMIT);
});
test("invalid selector, notification, input, disabled trial and credentials reserve nothing", async () => {
  for (const mutate of [
    (body) => {
      body.params.message.metadata[key] = { operation: "paid" };
    },
    (body) => {
      delete body.id;
    },
    (body) => {
      body.params.message.parts = [{ text: "Not structured evidence" }];
    },
    (body) => {
      body.params.message.taskId = crypto.randomUUID();
    },
  ]) {
    const env = envFor("agent_output_verification"),
      body = envelope("evaluate");
    mutate(body);
    const result = await call(env, body);
    assert.ok(result.body.error);
    assert.equal(
      (
        await env.PAYMENT_LEDGER.prepare(
          "SELECT COUNT(*) AS n FROM output_verification_trials",
        ).first()
      ).n,
      0,
    );
  }
  const env = envFor("agent_output_verification");
  for (const credential of [
    "x-payment-tx",
    "x-payment-signature",
    "payment-signature",
  ]) {
    const result = await call(env, envelope("evaluate", await example(env)), {
      [credential]: "not-a-proof",
    });
    assert.ok(result.body.error);
  }
  const disabled = await call(
    { ...env, WORKER_FREE_TRIAL: "0" },
    envelope("status"),
  );
  assert.ok(disabled.body.error);
  const auth = await call(
    {
      ...env,
      AGENT_PROFILE: "cis_secondary_sanctions",
      CIS_SECONDARY_SANCTIONS_API_KEY: "expected",
    },
    envelope("status"),
  );
  assert.equal(auth.res.status, 401);
  assert.equal(
    (
      await env.PAYMENT_LEDGER.prepare(
        "SELECT COUNT(*) AS n FROM output_verification_trials",
      ).first()
    ).n,
    0,
  );
});
test("legacy A2A dialect gets a task, and ordinary unpaid evaluation remains gated", async () => {
  const env = envFor("agent_output_verification"),
    input = await example(env),
    body = envelope("evaluate", input);
  body.method = "message/send";
  body.params.message.role = "user";
  body.params.message.parts[0].kind = "data";
  const result = await call(env, body, { "a2a-version": "0.3" });
  assert.equal(result.res.status, 200);
  assert.equal(result.body.result.status.state, "completed");
  const paid = envelope("evaluate", input);
  delete paid.params.message.metadata;
  const result2 = await call(env, paid);
  assert.equal(result2.res.status, 402);
});

test('the advertised extension URI resolves to its read-only contract',async()=>{
 const response=await handleRequest(new Request('https://example.test/extensions/free-trial/v1'),envFor('agenda'));
 assert.equal(response.status,200);const contract=await response.json();assert.equal(contract.metadata_key,key);assert.deepEqual(contract.selector_schema.properties.operation.enum,['status','evaluate','feedback']);
});
