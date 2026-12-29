import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleRequest } from "../src/index.js";
import {
  executeX402,
  x402Requirements,
  encodeX402,
  decodeX402,
  x402AuthorizationSigner,
  X402_FACILITATOR,
  X402_READ_RPC_URLS,
  checkX402BaseChain,
  settlementClaimKey,
  confirmationDepth,
} from "../src/x402-v2.js";
import {
  BASE_FALLBACK_RPC_URLS,
  BASE_USDC_CONTRACT,
  BASE_USDC_WALLET,
  ERC20_TRANSFER_TOPIC,
} from "../src/profiles.js";
import { keccak256 } from "../src/ethsig.js";
import { memoryD1 } from "./helpers/d1.js";
const vector = JSON.parse(
  readFileSync(
    new URL("./fixtures/x402-authorization.json", import.meta.url),
    "utf8",
  ),
);
const entryVector = JSON.parse(readFileSync(new URL('./fixtures/x402-authorization-001.json',import.meta.url),'utf8'));
const url = "https://example.test/v1/agent-output/verification",
  tx = "0x" + "ab".repeat(32);
const input = {
  claims: [
    {
      claim_id: "c1",
      claim: "Record active",
      support_level: "direct",
      evidence_ids: ["e1"],
    },
  ],
  evidence: [{ evidence_id: "e1", content: "Record active" }],
};
const request = () =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
const payload = (req, amount = 0.05) => ({
  x402Version: 2,
  accepted: x402Requirements(req, amount).accepts[0],
  payload: {
    signature: amount === 0.01 ? entryVector.signature : vector.signature,
    authorization: structuredClone(amount === 0.01 ? entryVector.authorization : vector.authorization),
  },
});
const topic = (a) => "0x" + a.slice(2).toLowerCase().padStart(64, "0");
const used =
  "0x" +
  Array.from(
    keccak256(new TextEncoder().encode("AuthorizationUsed(address,bytes32)")),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
const environment = () => ({
  AGENT_PROFILE: "agent_output_verification",
  X402_STANDARD: "1",
  BILLING_MODE: "pay_per_call",
  VIZIER_DISABLED: "1",
  PAYMENT_LEDGER: memoryD1(),
});
function network(options = {}) {
  const order = [],
    counts = { verify: 0, settle: 0 },
    state = { confirmed: !options.pending };
  let heads = 0;
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    if (String(url) === X402_FACILITATOR + "/verify") {
      counts.verify++;
      order.push("verify");
      return Response.json({
        isValid: !options.invalid,
        payer: vector.authorization.from,
      });
    }
    if (String(url) === X402_FACILITATOR + "/settle") {
      counts.settle++;
      if (options.pending) throw new Error("uncertain broadcast");
      return Response.json({
        success: true,
        transaction: tx,
        network: "eip155:8453",
        payer: vector.authorization.from,
      });
    }
    let result;
    if (body.method === "eth_chainId") result = "0x2105";
    else if (body.method === "eth_blockNumber") {
      order.push("head");
      result = "0x" + (0x100 + (heads++ ? (options.shallow ? 2 : 0x20) : 0)).toString(16);
    }
    else if (body.method === "eth_getLogs")
      result = state.confirmed ? [{ transactionHash: tx }] : [];
    else if (body.method === "eth_getTransactionReceipt")
      result = state.confirmed
        ? {
            status: "0x1",
            transactionHash: tx,
            blockNumber: "0x100",
            logs: [
              {
                address: BASE_USDC_CONTRACT,
                topics: [
                  used,
                  topic(vector.authorization.from),
                  options.wrongNonce
                    ? "0x" + "00".repeat(32)
                    : vector.authorization.nonce,
                ],
                data: "0x",
              },
              {
                address: BASE_USDC_CONTRACT,
                topics: [
                  ERC20_TRANSFER_TOPIC,
                  topic(vector.authorization.from),
                  topic(BASE_USDC_WALLET),
                ],
                data: '0x'+BigInt(options.amount || '50000').toString(16),
              },
            ],
          }
        : null;
    else throw new Error("Unexpected RPC " + body.method);
    return Response.json({ jsonrpc: "2.0", id: 1, result });
  };
  return { fetch, counts, state, order };
}
test.beforeEach((t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2024-01-01T00:00:00Z"),
  });
});
test("public challenge and native MCP payment errors speak the standard v2 contract", async () => {
  const env = environment(),
    res = await handleRequest(request(), env);
  assert.equal(res.status, 402);
  assert.equal(decodeX402(res.headers.get("payment-required")).x402Version, 2);
  const mcp = await handleRequest(
    new Request("https://example.test/mcp/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "agent_output_verification", arguments: input },
      }),
    }),
    env,
  );
  const data = await mcp.json();
  assert.equal(data.result.isError, true);
  assert.equal(data.result.structuredContent.x402Version, 2);
  assert.deepEqual(
    JSON.parse(data.result.content[0].text),
    data.result.structuredContent,
  );
});
test("EIP-712 signer matches the independent viem vector", () => {
  assert.equal(
    x402AuthorizationSigner(payload(request())),
    vector.authorization.from.toLowerCase(),
  );
});

test('a claimed old quote replays after a price cut, while a fresh old quote cannot settle',async()=>{
  const env=environment(),mock=network(),previous=globalThis.fetch;
  globalThis.fetch=mock.fetch;
  try {
    const proof=payload(request());
    assert.equal((await executeX402(request(),input,env,0.05,proof,()=>Response.json({old_result:true}))).status,200);
    const counts={...mock.counts};
    globalThis.fetch=()=>{throw Error('Price-change replay must not access network');};
    const replay=await executeX402(request(),input,env,0.01,proof,()=>{throw Error('Must not reexecute');});
    assert.equal(replay.status,200);
    assert.equal(replay.headers.get('x-payment-replayed'),'1');
    assert.deepEqual(mock.counts,counts);
    const stale=await executeX402(request(),input,environment(),0.01,proof,()=>{throw Error('Must not execute');});
    assert.equal(stale.status,400);
    assert.equal((await stale.json()).code,'payment_terms_changed');
  } finally {globalThis.fetch=previous;}
});

test('an admitted old-price claim settles with its original terms after a price cut',async()=>{
  const env=environment(),mock=network(),previous=globalThis.fetch,proof=payload(request());
  let interrupted=false,seenAmount;
  globalThis.fetch=async(url,init)=>{
    if(String(url)===X402_FACILITATOR+'/settle') seenAmount=JSON.parse(init.body).paymentRequirements.amount;
    return mock.fetch(url,init);
  };
  try {
    const first=await executeX402(request(),input,env,0.05,proof,()=>Response.json({old_result:true}),stage=>{
      if(stage==='execution_started'&&!interrupted){interrupted=true;throw Error('synthetic interruption');}
    });
    assert.equal(first.status,503);
    const row=await env.PAYMENT_LEDGER.prepare('SELECT * FROM paid_executions').first();
    await env.PAYMENT_LEDGER.prepare('UPDATE paid_executions SET lease_until_ms = 0 WHERE tx_hash = ?1').bind(row.tx_hash).run();
    const result=await executeX402(request(),input,env,0.01,proof,()=>Response.json({old_result:true}));
    assert.equal(result.status,200);
    assert.equal(seenAmount,'50000');
    assert.equal(mock.counts.verify,1);
    assert.equal(mock.counts.settle,1);
    const claim=await env.PAYMENT_LEDGER.prepare('SELECT details FROM payment_claims WHERE tx_hash = ?1').bind(settlementClaimKey(tx,proof.payload.authorization)).first();
    assert.equal(JSON.parse(claim.details).amount_usdc,0.05);
  } finally {globalThis.fetch=previous;}
});

test('previously paid x402 routing replays after becoming free, without settling or reevaluating',async()=>{
  const env={...environment(),AGENT_PROFILE:'agenda'},mock=network(),previous=globalThis.fetch;
  const body={jsonrpc:'2.0',id:'prior-route',method:'tools/call',params:{name:'strategic_risk_triage',arguments:{text:'Synthetic routing request'}}};
  const req=()=>new Request('https://example.test/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const proof=payload(req());
  globalThis.fetch=mock.fetch;
  try {
    assert.equal((await executeX402(req(),body,env,0.05,proof,()=>Response.json({old_route:true}))).status,200);
    globalThis.fetch=()=>{throw Error('Free routing recovery must not access network');};
    const signed=req();signed.headers.set('payment-signature',encodeX402(proof));
    const replay=await handleRequest(signed,env);
    assert.equal(replay.status,200);
    assert.equal(replay.headers.get('x-payment-replayed'),'1');
    assert.deepEqual(await replay.json(),{old_route:true});
    const fresh=req();fresh.headers.set('payment-signature',encodeX402(proof));
    const refused=await handleRequest(fresh,{...environment(),AGENT_PROFILE:'agenda'});
    assert.equal(refused.status,400);
    assert.equal((await refused.json()).code,'payment_not_applicable');
  } finally {globalThis.fetch=previous;}
});
test("successful standard payment returns a recoverable result exactly once", async () => {
  const env = environment(),
    mock = network(),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const req = request(),
      proof = payload(req);
    let evaluated = 0;
    const run = (r = req, b = input) =>
      executeX402(r, b, env, 0.05, proof, async () => {
        evaluated++;
        return Response.json({ answer: "confidential synthetic response" });
      });
    const first = await run();
    assert.equal(first.status, 200);
    assert.equal(
      decodeX402(first.headers.get("payment-response")).transaction,
      tx,
    );
    const replay = await run();
    assert.equal(replay.headers.get("x-payment-replayed"), "1");
    assert.equal(evaluated, 1);
    assert.equal(mock.counts.settle, 1);
    const rows = await env.PAYMENT_LEDGER.prepare(
      "SELECT response_ciphertext FROM paid_executions",
    ).all();
    assert.ok(!rows.results[0].response_ciphertext.includes("confidential"));
    const changed = { ...input, note: "other task" },
      r = new Request(url, { method: "POST", body: JSON.stringify(changed) });
    assert.equal((await run(r, changed)).status, 409);
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("pending settlement hides the evaluated output and retries settle only without a recorded tx and never evaluates twice", async () => {
  const env = environment(),
    mock = network({ pending: true }),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    let evaluated = 0;
    const run = () =>
      executeX402(request(), input, env, 0.05, payload(request()), async () => {
        evaluated++;
        return Response.json({ answer: "private" });
      });
    const first = await run();
    assert.equal(first.status, 503);
    assert.ok(!(await first.text()).includes("private"));
    assert.equal((await run()).status, 503);
    // The first /settle failed before any tx was recorded, so the retry asks
    // again while the authorization is valid. One more call, never a second payment.
    assert.equal(mock.counts.settle, 2);
    assert.equal(evaluated, 1);
    mock.state.confirmed = true;
    assert.equal((await run()).status, 200);
    assert.equal(mock.counts.settle, 2);
    assert.equal(evaluated, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("a facilitator success without the correct onchain nonce never releases the result", async () => {
  const env = environment(),
    mock = network({ wrongNonce: true }),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const result = await executeX402(
      request(),
      input,
      env,
      0.05,
      payload(request()),
      async () => Response.json({ answer: "private" }),
    );
    assert.equal(result.status, 503);
    assert.ok(!(await result.text()).includes("private"));
  } finally {
    globalThis.fetch = original;
  }
});
test("a refused authorization does not execute or settle", async () => {
  const env = environment(),
    mock = network({ invalid: true }),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const result = await executeX402(
      request(),
      input,
      env,
      0.05,
      payload(request()),
      async () => {
        throw new Error("Must not execute");
      },
    );
    assert.equal(result.status, 402);
    assert.equal(mock.counts.settle, 0);
    assert.equal(
      (
        await env.PAYMENT_LEDGER.prepare(
          "SELECT COUNT(*) AS n FROM payment_claims",
        ).first()
      ).n,
      0,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("actual HTTP handler accepts PAYMENT-SIGNATURE", async () => {
  const env = environment(),
    mock = network({amount:'10000'}),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const req = request();
    req.headers.set("PAYMENT-SIGNATURE", encodeX402(payload(req,0.01)));
    const res = await handleRequest(req, env);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).authorization_granted, false);
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("native MCP payment metadata is separated from input and returns settlement metadata", async () => {
  const env = environment(),
    mock = network({amount:'10000'}),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const target = "https://example.test/mcp/agent",
      req = new Request(target, { method: "POST" }),
      proof = payload(req,0.01);
    const body = {
      jsonrpc: "2.0",
      id: "native-pay",
      method: "tools/call",
      params: {
        name: "agent_output_verification",
        arguments: input,
        _meta: { "x402/payment": proof },
      },
    };
    const call = () =>
      handleRequest(
        new Request(target, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        env,
      );
    const res = await call();
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.notEqual(data.result.isError, true);
    assert.equal(data.result._meta["x402/payment-response"].transaction, tx);
    assert.equal((await call()).headers.get("x-payment-replayed"), "1");
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("parallel requests cannot evaluate or settle the same authorization twice", async () => {
  const env = environment(),
    mock = network(),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    let start,
      release,
      count = 0;
    const started = new Promise((r) => {
        start = r;
      }),
      barrier = new Promise((r) => {
        release = r;
      });
    const execute = async () => {
      count++;
      start();
      await barrier;
      return Response.json({ ok: true });
    };
    const first = executeX402(
      request(),
      input,
      env,
      0.05,
      payload(request()),
      execute,
    );
    await started;
    const second = await executeX402(
      request(),
      input,
      env,
      0.05,
      payload(request()),
      execute,
    );
    assert.equal(second.status, 409);
    release();
    assert.equal((await first).status, 200);
    assert.equal(count, 1);
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("invalid signatures, recipient, amount and networks cannot reach a facilitator", async () => {
  const env = environment(),
    original = globalThis.fetch;
  let external = 0;
  globalThis.fetch = async () => {
    external++;
    throw new Error("No network expected");
  };
  try {
    for (const mutate of [
      (p) => (p.payload.signature = "0x" + "00".repeat(65)),
      (p) => (p.payload.authorization.to = "0x" + "11".repeat(20)),
      (p) => (p.accepted.amount = "1"),
      (p) => (p.accepted.network = "eip155:1"),
    ]) {
      const proof = payload(request());
      mutate(proof);
      assert.equal(
        (
          await executeX402(request(), input, env, 0.05, proof, async () =>
            Response.json({}),
          )
        ).status,
        400,
      );
    }
    assert.equal(external, 0);
  } finally {
    globalThis.fetch = original;
  }
});
test("evaluation failures do not settle, and a recovered identical request uses the same authorization", async () => {
  const env = environment(),
    mock = network(),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    assert.equal(
      (
        await executeX402(
          request(),
          input,
          env,
          0.05,
          payload(request()),
          async () => Response.json({ error: "unavailable" }, { status: 503 }),
        )
      ).status,
      503,
    );
    assert.equal(mock.counts.settle, 0);
    assert.equal(
      (
        await executeX402(
          request(),
          input,
          env,
          0.05,
          payload(request()),
          async () => Response.json({ ok: true }),
        )
      ).status,
      200,
    );
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("pending MCP settlement returns a tool error without a fresh payment challenge", async () => {
  const env = environment(),
    mock = network({ pending: true, amount:'10000' }),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const url = "https://example.test/mcp/agent",
      proof = payload(new Request(url),0.01),
      body = {
        jsonrpc: "2.0",
        id: "pending-mcp",
        method: "tools/call",
        params: {
          name: "agent_output_verification",
          arguments: input,
          _meta: { "x402/payment": proof },
        },
      };
    const res = await handleRequest(
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      env,
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.result.isError, true);
    assert.equal(data.result.structuredContent, undefined);
    assert.equal(data.result._meta["x402/payment-response"].success, false);
    assert.equal(
      JSON.parse(data.result.content[0].text).result_available,
      false,
    );
    assert.equal(mock.counts.settle, 1);
  } finally {
    globalThis.fetch = original;
  }
});
test("expired cached results are erased without reopening the authorization", async (t) => {
  const env = environment(),
    mock = network(),
    original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const run = () =>
      executeX402(request(), input, env, 0.05, payload(request()), async () =>
        Response.json({ private: "data" }),
      );
    assert.equal((await run()).status, 200);
    t.mock.timers.setTime(new Date("2024-01-03T00:00:00Z").getTime());
    assert.equal((await run()).status, 410);
    assert.equal(mock.counts.settle, 1);
    assert.equal(
      (
        await env.PAYMENT_LEDGER.prepare(
          "SELECT response_ciphertext FROM paid_executions",
        ).first()
      ).response_ciphertext,
      null,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test('legacy MCP endpoint preserves HTTP payment admission while advertising standard HTTP headers',async()=>{
 const response=await handleRequest(new Request('https://example.test/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:'legacy',method:'tools/call',params:{name:'agent_output_verification',arguments:input}})}),environment());
 assert.equal(response.status,402);assert.equal(decodeX402(response.headers.get('payment-required')).x402Version,2);
});

test("the scan window is anchored before the facilitator call so a front-run settlement stays in range", async () => {
  const env = environment(), mock = network(), original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const res = await executeX402(request(), input, env, 0.05, payload(request()), async () => Response.json({ ok: true }));
    assert.equal(res.status, 200);
    assert.ok(mock.order.indexOf("head") < mock.order.indexOf("verify"));
    const claim = await env.PAYMENT_LEDGER.prepare("SELECT details FROM payment_claims WHERE tx_hash LIKE 'x402:%'").first();
    assert.equal(JSON.parse(claim.details).from_block, "0x100");
  } finally { globalThis.fetch = original; }
});
test("a settlement only 2 blocks deep is not final: no result until k=3 blocks", async () => {
  const env = environment(), mock = network({ shallow: true }), original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const res = await executeX402(request(), input, env, 0.05, payload(request()), async () => Response.json({ secret: "no" }));
    assert.equal(res.status, 503);
    assert.ok(!(await res.text()).includes("secret"));
  } finally { globalThis.fetch = original; }
});
test("confirmation depth is 3 blocks for small tariffs and 12 from 10 USDC", () => {
  assert.equal(confirmationDepth("500000"), 3n);
  assert.equal(confirmationDepth("9999999"), 3n);
  assert.equal(confirmationDepth("10000000"), 12n);
  assert.equal(confirmationDepth("490000000"), 12n);
});
test("a lost /settle is retried on the next request while the authorization is valid, then reconciled", async () => {
  const env = environment(), mock = network(), original = globalThis.fetch;
  let failFirst = true;
  globalThis.fetch = async (u, init) => {
    if (String(u) === X402_FACILITATOR + "/settle" && failFirst) {
      failFirst = false; mock.counts.settle++;
      throw new Error("facilitator down before broadcast");
    }
    return mock.fetch(u, init);
  };
  try {
    mock.state.confirmed = false;
    let evaluated = 0;
    const run = () => executeX402(request(), input, env, 0.05, payload(request()), async () => { evaluated++; return Response.json({ ok: true }); });
    assert.equal((await run()).status, 503);
    assert.equal((await run()).status, 503);
    assert.equal(mock.counts.settle, 2);
    mock.state.confirmed = true;
    assert.equal((await run()).status, 200);
    assert.equal(mock.counts.settle, 2);
    assert.equal(evaluated, 1);
  } finally { globalThis.fetch = original; }
});
test("an unsettled authorization that has expired says so and stays unpaid", async (t) => {
  const env = environment(), mock = network({ pending: true }), original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    const run = () => executeX402(request(), input, env, 0.05, payload(request()), async () => Response.json({ ok: true }));
    assert.equal((await run()).status, 503);
    t.mock.timers.setTime(1704067320000 + 61000);
    const late = await run();
    assert.equal(late.status, 503);
    assert.equal((await late.json()).code, "x402_authorization_expired_unsettled");
  } finally { globalThis.fetch = original; }
});
test("two authorizations in one transaction keep separate claims, but a legacy raw claim still blocks", async () => {
  const a = vector.authorization;
  assert.notEqual(settlementClaimKey(tx, a), settlementClaimKey(tx, { ...a, nonce: "0x" + "34".repeat(32) }));
  assert.equal(settlementClaimKey(tx, a), tx + ":" + a.from.toLowerCase() + ":" + a.nonce.toLowerCase());
  const env = environment(), mock = network(), original = globalThis.fetch;
  globalThis.fetch = mock.fetch;
  try {
    // A sibling authorization in the same multicall transaction already holds its own claim.
    await env.PAYMENT_LEDGER.prepare("INSERT INTO payment_claims(tx_hash, details, claimed_at) VALUES (?1, '{}', 'x')")
      .bind(settlementClaimKey(tx, { ...a, nonce: "0x" + "34".repeat(32) })).run();
    const ok = await executeX402(request(), input, env, 0.05, payload(request()), async () => Response.json({ ok: true }));
    assert.equal(ok.status, 200);
    // Another environment where the legacy path claimed the raw tx hash first.
    const env2 = environment();
    globalThis.fetch = network().fetch;
    await env2.PAYMENT_LEDGER.prepare("INSERT INTO payment_claims(tx_hash, details, claimed_at) VALUES (?1, '{}', 'x')").bind(tx).run();
    const blocked = await executeX402(request(), input, env2, 0.05, payload(request()), async () => Response.json({ ok: true }));
    assert.equal(blocked.status, 409);
  } finally { globalThis.fetch = original; }
});

// Reproduce the vet402 failure class at the actual public HTTP entry point,
// with offline synthetic authorizations. No real wallet, RPC or facilitator.
const vetRoute = "https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification";
function signedVetRequest() {
  const req = new Request(vetRoute, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  req.headers.set("PAYMENT-SIGNATURE", encodeX402(payload(req, 0.01)));
  return req;
}
test("vet402 route survives unavailable primary and rejects a wrong-chain fallback; one result and one settlement", async () => {
  const env = environment(), mock = network({amount:"10000"}), prior = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const dest = String(url);
    if (dest.startsWith(X402_FACILITATOR)) return mock.fetch(url, init);
    const rpc = JSON.parse(init.body);
    assert.ok(BASE_FALLBACK_RPC_URLS.includes(dest));
    assert.ok(!init.body.includes(entryVector.signature), "signed payment never reaches a public RPC");
    calls.push([dest, rpc.method]);
    if (dest === X402_READ_RPC_URLS[0]) return Response.json({error:{message:"rate limited"}}, {status:429});
    if (dest === X402_READ_RPC_URLS[1]) return Response.json({jsonrpc:"2.0",id:1,result:"0x1"});
    return mock.fetch(url, init);
  };
  try {
    const first = await handleRequest(signedVetRequest(), env);
    assert.equal(first.status,200);
    const response = await first.json();
    assert.equal(response.authorization_granted,false);
    assert.equal(mock.counts.verify,1);
    assert.equal(mock.counts.settle,1);
    assert.ok(calls.some(([url,method])=>url===X402_READ_RPC_URLS[2]&&method==="eth_blockNumber"));
    assert.deepEqual(calls.filter(([url])=>url===X402_READ_RPC_URLS[1]), [[X402_READ_RPC_URLS[1],"eth_chainId"]]);
    const replay = await handleRequest(signedVetRequest(),env);
    assert.equal(replay.status,200);
    assert.equal(replay.headers.get("x-payment-replayed"),"1");
    assert.equal(mock.counts.settle,1);
  } finally { globalThis.fetch=prior; }
});
test("transient failure of read-only verify is retried, never issuing two settle calls", async () => {
  const env=environment(),mock=network({amount:"10000"}),prior=globalThis.fetch;
  let attempts=0;
  globalThis.fetch=async (url,init)=>{
    if(String(url)===X402_FACILITATOR+"/verify" && ++attempts===1) return new Response("temporarily unavailable",{status:503});
    return mock.fetch(url,init);
  };
  try {
    const res=await handleRequest(signedVetRequest(),env);
    assert.equal(res.status,200);
    assert.equal(attempts,2);
    assert.equal(mock.counts.settle,1);
  } finally {globalThis.fetch=prior;}
});
test("authoritative invalid verification is not retried; no execution and no settlement",async()=>{
  const env=environment(),mock=network({invalid:true,amount:"10000"}),prior=globalThis.fetch;
  globalThis.fetch=mock.fetch;
  try {
    const result=await handleRequest(signedVetRequest(),env);
    assert.equal(result.status,402);
    assert.equal(mock.counts.verify,1);
    assert.equal(mock.counts.settle,0);
  } finally {globalThis.fetch=prior;}
});
test("all reads unavailable fail closed with a fixed stage and no ledger claim or settlement",async()=>{
  const env=environment(),prior=globalThis.fetch,steps=[],dests=[];
  globalThis.fetch=async (url,init)=>{
    assert.ok(BASE_FALLBACK_RPC_URLS.includes(String(url)));
    dests.push(String(url));
    throw new Error("private synthetic failure must not appear");
  };
  try {
    const req=signedVetRequest();
    const result=await executeX402(req,input,env,0.01,payload(req,0.01),()=>{throw Error("must not execute")},(...args)=>steps.push(args));
    assert.equal(result.status,503);
    assert.equal((await result.json()).code,"x402_unavailable");
    assert.deepEqual(dests,X402_READ_RPC_URLS);
    assert.deepEqual(steps.map(x=>x.slice(0,3)),[
      ...["publicnode","base","1rpc","blast"].map(label=>["payment_rpc_failure",`rpc_${label}_chain_id_transport`,null]),
      ["payment_dependency_failure","x402_chain_anchor",503],["payment_rejected","x402_unavailable",503]]);
    assert.equal((await env.PAYMENT_LEDGER.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
  } finally {globalThis.fetch=prior;}
});
test("explicit operator RPC stays pinned when unavailable",async()=>{
  const env={...environment(),BASE_RPC_URL:"https://pinned-rpc.invalid"},prior=globalThis.fetch,dests=[];
  globalThis.fetch=async(url,init)=>{dests.push(String(url));return Response.json({error:{code:-1}},{status:503});};
  try{
    const req=signedVetRequest(),res=await executeX402(req,input,env,0.01,payload(req,0.01),()=>{throw Error("must not execute")});
    assert.equal(res.status,503);
    assert.deepEqual(dests,[env.BASE_RPC_URL]);
  }finally{globalThis.fetch=prior;}
});
test("verify outage is bounded, diagnostic stage is precise, and real settlement remains untouched",async()=>{
  const env=environment(),mock=network({amount:"10000"}),prior=globalThis.fetch,steps=[];
  let attempts=0;
  globalThis.fetch=async(url,init)=>{
    if(String(url)===X402_FACILITATOR+"/verify"){attempts++;return new Response("private error body",{status:503});}
    return mock.fetch(url,init);
  };
  try{
    const req=signedVetRequest(),res=await executeX402(req,input,env,0.01,payload(req,0.01),()=>{throw Error("must not execute")},(...args)=>steps.push(args));
    assert.equal(res.status,503);assert.equal(attempts,2);assert.equal(mock.counts.settle,0);
    assert.deepEqual(steps.map(x=>x.slice(0,3)),[["payment_dependency_failure","x402_facilitator_verify",503],["payment_rejected","x402_unavailable",503]]);
    assert.equal((await env.PAYMENT_LEDGER.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
    assert.ok(!(await res.text()).includes("private error body"));
  }finally{globalThis.fetch=prior;}
});

test("a valid missing receipt remains pending without trying another RPC or releasing data",async()=>{
  const env=environment(),mock=network({amount:"10000"}),prior=globalThis.fetch,dests=[];
  mock.state.confirmed=false;
  globalThis.fetch=async(url,init)=>{if(!String(url).startsWith(X402_FACILITATOR))dests.push(String(url));return mock.fetch(url,init);};
  try {
    const req=signedVetRequest(),res=await executeX402(req,input,env,0.01,payload(req,0.01),()=>Response.json({private:"not delivered"}));
    assert.equal(res.status,503);
    assert.equal((await res.json()).code,"x402_settlement_pending");
    assert.deepEqual([...new Set(dests)],[X402_READ_RPC_URLS[0]]);
    assert.equal(mock.counts.settle,1);
  } finally {globalThis.fetch=prior;}
});
test("missing ledger binding has a fixed diagnostic and cannot reach any external dependency",async()=>{
  const env={...environment(),PAYMENT_LEDGER:undefined},prior=globalThis.fetch,steps=[];
  globalThis.fetch=()=>{throw Error("must not access network");};
  try {
    const req=signedVetRequest(),res=await executeX402(req,input,env,0.01,payload(req,0.01),()=>{throw Error("must not execute")},(...args)=>steps.push(args));
    assert.equal(res.status,503);
    assert.deepEqual(steps.map(x=>x.slice(0,3)),[["payment_dependency_failure","x402_ledger_open",503],["payment_rejected","x402_unavailable",503]]);
  } finally {globalThis.fetch=prior;}
});

test("the operator chain diagnostic is protected, read-only and uses the paid-call reader", async () => {
  const env={...environment(),STATS_TOKEN:"synthetic-stats-token"},prev=globalThis.fetch, calls=[];
  globalThis.fetch=async(url,init)=>{
    const req=JSON.parse(init.body), headers=new Headers(init.headers);
    assert.ok(X402_READ_RPC_URLS.includes(String(url)));
    assert.ok(["eth_chainId","eth_blockNumber"].includes(req.method));
    assert.equal(headers.get("accept"),"application/json");
    assert.match(headers.get("user-agent"),/^AgendaIntelligence\//);
    assert.equal(headers.has("authorization"),false);
    assert.equal(headers.has("x-stats-token"),false);
    calls.push([String(url),req.method]);
    // Replicate a healthy chain identity but a blocked head request, then
    // recover via another independently checked provider.
    if(String(url)===X402_READ_RPC_URLS[0] && req.method==="eth_blockNumber")
      return new Response("private upstream denial",{status:403});
    return Response.json({jsonrpc:"2.0",id:1,result:req.method==="eth_chainId"?"0x2105":"0x4799075"});
  };
  try {
    const url="https://output-verification.agendamcp.dpdns.org/stats?payment_chain_check=1";
    assert.equal((await handleRequest(new Request(url),env)).status,401);
    assert.equal(calls.length,0);
    const good=await handleRequest(new Request(url,{headers:{"x-stats-token":"synthetic-stats-token"}}),env);
    assert.equal(good.status,200);
    assert.deepEqual(await good.json(),{ready:true,network:"eip155:8453",chain_id:8453,block_number:"0x4799075",failures:["rpc_publicnode_block_number_http_403"],paid_call_performed:false});
    assert.deepEqual(calls,[[X402_READ_RPC_URLS[0],"eth_chainId"],[X402_READ_RPC_URLS[0],"eth_blockNumber"],[X402_READ_RPC_URLS[1],"eth_chainId"],[X402_READ_RPC_URLS[1],"eth_blockNumber"]]);
    assert.equal((await env.PAYMENT_LEDGER.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
  }finally{globalThis.fetch=prev;}
});
test("the operator chain diagnostic sanitizes failures and never uses unknown destinations or payments",async()=>{
  const env={...environment(),STATS_TOKEN:"synthetic-stats-token",BASE_RPC_URL:"https://pinned-rpc.invalid"},prev=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init)=>{
    calls.push(String(url));assert.equal(String(url),env.BASE_RPC_URL);assert.equal(JSON.parse(init.body).method,"eth_chainId");
    return new Response("sensitive upstream body",{status:429});
  };
  try{
    const req=new Request("https://output-verification.agendamcp.dpdns.org/stats?payment_chain_check=1",{headers:{"x-stats-token":"synthetic-stats-token"}});
    const result=await handleRequest(req,env);
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{ready:false,network:"eip155:8453",failures:["rpc_configured_chain_id_http_429"],paid_call_performed:false});
    assert.equal(calls.length,1);
    assert.equal((await env.PAYMENT_LEDGER.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
  }finally{globalThis.fetch=prev;}
});
test("standard request identity and preferred public RPC restore signed route after legacy 403s",async()=>{
  const env=environment(), mock=network({amount:"10000"}),prev=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init)=>{
    if(String(url).startsWith(X402_FACILITATOR))return mock.fetch(url,init);
    const req=JSON.parse(init.body);calls.push(String(url));
    assert.equal(new Headers(init.headers).get("accept"),"application/json");
    assert.match(new Headers(init.headers).get("user-agent"),/^AgendaIntelligence\//);
    if(String(url)!==X402_READ_RPC_URLS[0])return new Response("blocked",{status:403});
    assert.ok(!init.body.includes(entryVector.signature));
    return mock.fetch(url,init);
  };
  try{
    const result=await handleRequest(signedVetRequest(),env);
    assert.equal(result.status,200);assert.equal(mock.counts.settle,1);
    assert.deepEqual([...new Set(calls)],[X402_READ_RPC_URLS[0]]);
    const repeat=await handleRequest(signedVetRequest(),env);
    assert.equal(repeat.status,200);assert.equal(repeat.headers.get("x-payment-replayed"),"1");assert.equal(mock.counts.settle,1);
  }finally{globalThis.fetch=prev;}
});

test("Worker-compatible manual redirect refuses RPC Location and fails over without sending payment material", async () => {
  const env = environment(), prior = globalThis.fetch, mock = network({amount:"10000"}), calls = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.redirect, "manual");
    const dest = String(url);
    calls.push(dest);
    if (dest === X402_READ_RPC_URLS[0]) {
      assert.equal(JSON.parse(init.body).method, "eth_chainId");
      return new Response("untrusted redirect", {status:307, headers:{location:"https://untrusted.invalid/rpc"}});
    }
    assert.ok(X402_READ_RPC_URLS.includes(dest) || dest.startsWith(X402_FACILITATOR + "/"));
    return mock.fetch(url, init);
  };
  try {
    const res = await handleRequest(signedVetRequest(), env);
    assert.equal(res.status,200);
    assert.equal(mock.counts.settle,1);
    assert.ok(calls.includes(X402_READ_RPC_URLS[1]));
    assert.ok(!calls.includes("https://untrusted.invalid/rpc"));
  } finally { globalThis.fetch = prior; }
});

test("facilitator redirect cannot verify a payment or send the signature to Location", async () => {
  const env = environment(), prior = globalThis.fetch, mock = network({amount:"10000"}), calls = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.redirect,"manual");
    const dest = String(url);
    calls.push(dest);
    if (dest === X402_FACILITATOR + "/verify")
      return Response.json({isValid:true}, {status:307, headers:{location:"https://untrusted.invalid/verify"}});
    assert.ok(X402_READ_RPC_URLS.includes(dest), "no other facilitator or redirect destination");
    return mock.fetch(url, init);
  };
  try {
    const req = signedVetRequest();
    const res = await executeX402(req,input,env,0.01,payload(req,0.01),()=>{throw Error("must not execute")});
    assert.equal(res.status,503);
    assert.equal(calls.filter(url=>url===X402_FACILITATOR+"/verify").length,2);
    assert.equal(mock.counts.settle,0);
    assert.equal((await env.PAYMENT_LEDGER.prepare("SELECT COUNT(*) AS n FROM payment_claims").first()).n,0);
  } finally { globalThis.fetch = prior; }
});

test("settlement redirect is uncertain, not a successful transfer; no result or redirect replay", async () => {
  const env = environment(), prior = globalThis.fetch, mock = network({pending:true,amount:"10000"}), calls = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.redirect,"manual");
    const dest = String(url);
    calls.push(dest);
    if (dest === X402_FACILITATOR + "/settle")
      return Response.json({success:true,transaction:tx}, {status:307,headers:{location:"https://untrusted.invalid/settle"}});
    assert.ok(X402_READ_RPC_URLS.includes(dest) || dest===X402_FACILITATOR+"/verify");
    return mock.fetch(url, init);
  };
  try {
    const req=signedVetRequest();
    const res=await executeX402(req,input,env,0.01,payload(req,0.01),()=>Response.json({secret_synthetic_result:true}));
    assert.equal(res.status,503);
    assert.equal((await res.json()).code,"x402_settlement_pending");
    assert.equal(calls.filter(url=>url===X402_FACILITATOR+"/settle").length,1);
    assert.ok(!calls.includes("https://untrusted.invalid/settle"));
  } finally { globalThis.fetch=prior; }
});

test("fresh small payment waits for three independent confirmations with configured RPC; no second settlement", async () => {
  const env = {...environment(), BASE_RPC_URL:"https://pinned-rpc.invalid"};
  const mock = network(), prior = globalThis.fetch;
  let reads = 0, headReads = 0, evaluated = 0;
  globalThis.fetch = async (url, init) => {
    const method = JSON.parse(init.body).method;
    if (method === "eth_getTransactionReceipt" && ++reads === 1)
      return Response.json({jsonrpc:"2.0",id:1,result:null});
    if (method === "eth_blockNumber") {
      const result = ["0x100","0x102","0x103"][Math.min(headReads++,2)];
      return Response.json({jsonrpc:"2.0",id:1,result});
    }
    return mock.fetch(url,init);
  };
  try {
    const run = ()=>executeX402(request(), input, env, 0.05, payload(request()), async()=>{
      evaluated++; return Response.json({answer:"delivered"});
    });
    const res = await run();
    assert.equal(res.status,200);
    assert.equal((await res.json()).answer,"delivered");
    assert.equal(decodeX402(res.headers.get("payment-response")).transaction,tx);
    assert.equal(reads,3);
    assert.equal(mock.counts.settle,1);
    assert.equal(evaluated,1);
    const replay=await run();
    assert.equal(replay.status,200);
    assert.equal(replay.headers.get("x-payment-replayed"),"1");
    assert.equal(mock.counts.settle,1);
    assert.equal(evaluated,1);
  } finally {globalThis.fetch=prior;}
});

test("configured RPC confirmation outage preserves hash and never releases or re-settles", async () => {
  const env = {...environment(), BASE_RPC_URL:"https://pinned-rpc.invalid"};
  const mock = network(), prior=globalThis.fetch;
  let reads=0;
  globalThis.fetch=async (url,init)=>{
    if(JSON.parse(init.body).method==="eth_getTransactionReceipt") {
      if(++reads===1)return Response.json({jsonrpc:"2.0",id:1,result:null});
      return new Response("provider unavailable",{status:503});
    }
    return mock.fetch(url,init);
  };
  try {
    const res=await executeX402(request(),input,env,0.05,payload(request()),()=>Response.json({answer:"private"}));
    assert.equal(res.status,503);
    const body=await res.json();
    assert.equal(body.code,"x402_settlement_pending");
    assert.equal(body.transaction,tx);
    assert.equal(mock.counts.settle,1);
    assert.equal(reads,2);
    assert.ok(!JSON.stringify(body).includes("private"));
  }finally{globalThis.fetch=prior;}
});

const paidRoutes = [
  ["agent_output_verification", "output-verification", "/v1/agent-output/verification"],
  ["agentic_interaction_trust", "interaction-trust", "/v1/agentic-interaction/trust"],
  ["gulf_maritime_exposure", "gulf-maritime-exposure", "/v1/gulf-maritime/exposure"],
  ["market_entry_readiness", "kazakhstan-market-entry-readiness", "/v1/market-entry/readiness"],
  ["critical_minerals_due_diligence", "critical-minerals-due-diligence", "/v1/critical-minerals/due-diligence"],
  ["dual_use_technology_export", "dual-use-technology-export", "/v1/dual-use/technology-export"],
  ["m2m_escrow_arbiter", "m2m-escrow-arbiter", "/v1/m2m-escrow/evaluate-dispute"],
];
const buyer = "https://buyer.example";
const preflight = {
  method: "OPTIONS",
  headers: { Origin: buyer, "Access-Control-Request-Method": "POST",
    "Access-Control-Request-Headers": "content-type,payment-signature,x-payment-trace-id" },
};
function checkCors(response, status, ...names) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.equal(response.headers.has("access-control-allow-credentials"), false);
  const exposed = response.headers.get("access-control-expose-headers")?.toLowerCase().split(/,\s*/);
  for (const name of names) {
    assert.ok(response.headers.has(name), name);
    assert.ok(exposed.includes(name), name);
  }
}

for (const [profile, host, path] of paidRoutes) {
  test(profile + " canonical browser POST covers preflight, quote, pending, delivery and replay", async t => {
    const env = { ...environment(), AGENT_PROFILE: profile };
    const outputAccounting = [];
    if (profile === 'agent_output_verification') {
      t.mock.method(console,'log',event=>{
        if (event?.event === 'agenda_intelligence_payment' || event?.event === 'agenda_intelligence_a2a_usage') outputAccounting.push(event);
      });
    }
    const origin = "https://" + host + ".agendamcp.dpdns.org";
    const endpoint = origin + path;
    const amount = profile === "m2m_escrow_arbiter" ? 0.05 : 0.01;
    const refusal = network({ invalid: true });
    const mock = network({ amount: String(amount * 1e6), pending: true });
    const transport = t.mock.method(globalThis, "fetch", refusal.fetch);
    const call = (init, target = endpoint) => handleRequest(new Request(target, init), env);
    const pre = await call(preflight);
    checkCors(pre, 204);
    assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
    const allowed = pre.headers.get("access-control-allow-headers").toLowerCase().split(/,\s*/);
    for (const h of ["payment-signature", "content-type", "x-payment-trace-id"]) assert.ok(allowed.includes(h));
    assert.doesNotMatch(allowed.join(), /authorization|cookie|production-key|stats-token/);

    const manifest = await (await call({}, origin + "/.well-known/x402")).json();
    const resource = manifest.resources.find(r => r.url === endpoint);
    const body = JSON.stringify(resource.extensions.bazaar.info.input.body);
    const headers = { origin: buyer, "content-type": "application/json" };
    const post = () => call({ method: "POST", headers, body });
    const quote = await post();
    const trace = ["x-payment-trace-id", "x-payment-attempt-id"];
    checkCors(quote, 402, "payment-required", ...trace);
    const challenge = decodeX402(quote.headers.get("payment-required"));
    assert.deepEqual(challenge.accepts, resource.accepts);
    const data = await quote.json();
    assert.equal(data.x402Version, challenge.x402Version);
    assert.equal(data.x402.version, "2.0");
    assert.equal(data.x402.amount_raw, challenge.accepts[0].amount);
    assert.match(data.x402.how_to_pay, /PAYMENT-REQUIRED.*PAYMENT-SIGNATURE.*PAYMENT-RESPONSE/);
    assert.doesNotMatch(data.x402.how_to_pay, /Send transfer|X-Payment-Tx|personal_sign/);
    assert.match(data.x402.legacy_recovery, /X-Payment-Tx.*X-Payment-Signature/);
    assert.equal(data.first_call.automatic_payment, false);
    assert.equal(refusal.counts.verify, 0);

    headers["x-payment-trace-id"] = quote.headers.get("x-payment-trace-id");
    headers["payment-signature"] = encodeX402(payload(new Request(endpoint, { method: "POST" }), amount));
    const refused = await post();
    checkCors(refused, 402, "payment-response", ...trace);
    const rejection = await refused.json();
    assert.equal(rejection.code, "payment_not_verified");
    assert.equal(rejection.first_call.payment_continuation.proof.scheme, "x402_v2");
    assert.match(rejection.first_call.payment_continuation.instruction, /Stop and review/);
    assert.equal(refused.headers.has("payment-required"), false);
    assert.deepEqual(refusal.counts, { verify: 1, settle: 0 });
    // Use a fresh simulated chain for the independent pending-settlement case.
    transport.mock.mockImplementation(mock.fetch);
    const pending = await post();
    checkCors(pending, 503, "payment-response", ...trace);
    assert.equal((await pending.json()).code, "x402_settlement_pending");
    assert.equal(decodeX402(pending.headers.get("payment-response")).success, false);
    assert.equal(pending.headers.has("payment-required"), false);
    if (profile === 'agent_output_verification') {
      const computations=outputAccounting.filter(e=>e.event==='agenda_intelligence_a2a_usage');
      assert.equal(computations.length,1);
      assert.equal(computations[0].admission_mode,'payment_authorized');
      assert.match(computations[0].payment_execution_id,/^[0-9a-f-]{36}$/);
      assert.ok(!outputAccounting.some(e=>e.stage==='execution_completed'));
    }
    mock.state.confirmed = true;
    const result = await post(), replay = await post();
    for (const res of [result, replay]) {
      checkCors(res, 200, "payment-response", "x-payment-replayed", ...trace);
      assert.equal(res.headers.get(trace[0]), headers[trace[0]]);
      assert.equal(decodeX402(res.headers.get("payment-response")).transaction, tx);
    }
    assert.equal(result.headers.get("x-payment-replayed"), "0");
    assert.equal(replay.headers.get("x-payment-replayed"), "1");
    assert.deepEqual(await replay.json(), await result.json());
    assert.deepEqual(mock.counts, { verify: 1, settle: 1 });
    if (profile === 'agent_output_verification') {
      const computations=outputAccounting.filter(e=>e.event==='agenda_intelligence_a2a_usage');
      const committed=outputAccounting.filter(e=>e.stage==='execution_completed');
      assert.equal(computations.length,1);
      assert.equal(committed.length,1);
      assert.equal(computations[0].payment_execution_id,committed[0].execution_id);
    }
  });
}

test("OpenAPI describes paid recovery only for the seven canonical REST paths", async () => {
  const api = await (await handleRequest(new Request("https://example.test/api/openapi.json"), environment())).json();
  const described = Object.keys(api.paths).filter(p => api.paths[p].post?.responses?.[402]?.headers?.["PAYMENT-REQUIRED"]);
  assert.deepEqual(described.sort(), paidRoutes.map(r => r[2]).sort());
  for (const path of described) {
    const {parameters, responses} = api.paths[path].post;
    assert.ok(parameters.some(p => p.name === "PAYMENT-SIGNATURE" && p.in === "header" && !p.required));
    assert.ok(responses[200].headers["X-Payment-Replayed"]);
    assert.ok(responses[402].headers["PAYMENT-RESPONSE"]);
    assert.match(responses[503].description, /identical URL, body and authorization/);
    for (const status of [200, 402, 503]) {
      assert.ok(responses[status].headers["X-Payment-Trace-Id"]);
      if (status !== 402) assert.ok(responses[status].headers["PAYMENT-RESPONSE"]);
    }
  }
});

test("new CORS and payment instructions exclude aliases, CIS, credentials and legacy deployments", async () => {
  const canonical = "https://output-verification.agendamcp.dpdns.org" + paidRoutes[0][2];
  const post = (endpoint, extra = {}, settings = {}, body = input) => handleRequest(new Request(endpoint, {
    method: "POST", headers: { origin: buyer, "content-type": "application/json", ...extra }, body: JSON.stringify(body),
  }), { ...environment(), ...settings });
  for (const name of ["cookie", "authorization", "x-production-key", "x-stats-token", "x-api-key"]) {
    const r = await post(canonical, {[name]: "synthetic"});
    assert.equal(r.headers.has("access-control-allow-origin"), false);
  }
  for (const response of [
    await post(url), await post(canonical + "?test=1"), await post(canonical, {}, { X402_STANDARD: "0" }),
    await post(canonical, {}, { AGENT_PROFILE: "gulf_maritime_exposure" }),
  ]) {
    assert.equal(response.status, 402);
    assert.equal(response.headers.has("access-control-allow-origin"), false);
    assert.equal((await response.json()).x402.version, "1.0");
  }
  const cis = "https://cis-secondary-sanctions.agendamcp.dpdns.org";
  const env = { AGENT_PROFILE: "cis_secondary_sanctions" };
  const manifest = await (await handleRequest(new Request(cis + "/.well-known/x402"), {...environment(), ...env})).json();
  const resource = manifest.resources[0];
  const response = await post(resource.url, {}, env, resource.extensions.bazaar.info.input.body);
  assert.equal(response.status, 402);
  assert.equal(response.headers.has("access-control-allow-origin"), false);
  assert.equal((await response.json()).x402.version, "1.0");
});

test("production auth, administrative URLs and legacy preflight retain their prior policy", async () => {
  const trust = "https://interaction-trust.agendamcp.dpdns.org/v1/agentic-interaction/trust";
  const locked = { ...environment(), AGENT_PROFILE: "agentic_interaction_trust", AGENTIC_INTERACTION_TRUST_API_KEY: "fixture" };
  const response = await handleRequest(new Request(trust, preflight), locked);
  assert.match(response.headers.get("access-control-allow-headers"), /authorization/);
  const denied = await handleRequest(new Request(trust, {
    method: "POST", headers: { origin: buyer, "content-type": "application/json" }, body: "{}",
  }), locked);
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.has("payment-required"), false);

  const host = "https://output-verification.agendamcp.dpdns.org";
  const legacy = await handleRequest(new Request(host + paidRoutes[0][2], {
    method: "OPTIONS", headers: {...preflight.headers, "Access-Control-Request-Headers": "x-payment-tx,x-payment-signature"},
  }), environment());
  assert.match(legacy.headers.get("access-control-allow-headers"), /x-payment-tx/);
  for (const path of ["/stats", "/v1/settle", "/mcp/agent", "/v1/agent-output/pre-action-check"]) {
    const r = await handleRequest(new Request(host + path, preflight), environment());
    assert.notEqual(r.headers.get("access-control-allow-methods"), "POST, OPTIONS");
  }
});

for (const [profile, host, path] of [
  ['kazakhstan','middle-corridor-deal-risk-gate','/v1/middle-corridor/deal-risk'],
  ['cis_secondary_sanctions','cis-secondary-sanctions','/v1/cis-secondary-sanctions/exposure'],
]) {
  test(profile + ' verifier-facing REST quote, mocked settlement and exact replay', async t => {
    const env = {...environment(), AGENT_PROFILE: profile};
    const origin = `https://${host}.agendamcp.dpdns.org`, endpoint = origin+path;
    const mock = network({amount:'10000', pending:true});
    t.mock.method(globalThis,'fetch',mock.fetch);
    const manifest = await (await handleRequest(new Request(origin+'/.well-known/x402'),env)).json();
    const resource = manifest.resources.find(r=>r.url===endpoint);
    const body = JSON.stringify(resource.extensions.bazaar.info.input.body);
    const headers = {'content-type':'application/json'};
    const post = () => handleRequest(new Request(endpoint,{method:'POST',headers,body}),env);
    const quote = await post();
    assert.equal(quote.status,402);
    const challenge = decodeX402(quote.headers.get('payment-required'));
    assert.deepEqual(challenge.accepts,resource.accepts);
    headers['x-payment-trace-id'] = quote.headers.get('x-payment-trace-id');
    headers['payment-signature'] = encodeX402(payload(new Request(endpoint,{method:'POST'}),0.01));
    const pending = await post();
    assert.equal(pending.status,503);
    assert.equal((await pending.json()).code,'x402_settlement_pending');
    mock.state.confirmed = true;
    const result = await post(), replay = await post();
    assert.equal(result.status,200);assert.equal(replay.status,200);
    assert.equal(result.headers.get('x-payment-replayed'),'0');
    assert.equal(replay.headers.get('x-payment-replayed'),'1');
    assert.equal(decodeX402(result.headers.get('payment-response')).transaction,tx);
    const product = await result.json();
    assert.deepEqual(await replay.json(),product);
    assert.equal(product.human_review_required,true);
    assert.equal(product.authorization_granted,false);
    assert.deepEqual(mock.counts,{verify:1,settle:1});
  });
}
