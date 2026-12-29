import { readBoundedJson } from "./request-body.js";
import { withCanonicalBazaar } from "./canonical-bazaar.js";
import {isMcpClientPath} from './mcp-client-path.js';
// x402 v2 exact / EIP-3009, Base native USDC, HTTP and MCP transports.
// Payment authorizes only a transfer, not an action or evidence clearance.
import {
  BASE_USDC_CONTRACT,
  BASE_USDC_WALLET,
  BASE_FALLBACK_RPC_URLS,
  ERC20_TRANSFER_TOPIC,
} from "./profiles.js";
import { keccak256, hexToBytes, recoverDigestAddress } from "./ethsig.js";
import { jcs } from "./jws.js";
import {
  tokenHash,
  paymentLedger,
  claimPayment,
  readPayment,
} from "./payment-ledger.js";
import {
  paidRequestHash,
  withPaidContext,
  seal,
  unseal,
  boundedResponse,
  restored,
} from "./paid-execution.js";
const NETWORK = "eip155:8453",
  TTL = 86400000,
  LEASE = 120000;
// Reorg safety (arXiv 2605.11781 Corollary 10): wait for k blocks above the
// settlement block before releasing a paid result. Base blocks are ~2 s.
export const CONFIRMATION_DEPTH_SMALL = 3n,
  CONFIRMATION_DEPTH_LARGE = 12n,
  LARGE_VALUE_ATOMIC = 10000000n; // 10 USDC, 6 decimals
export const confirmationDepth = (value) =>
  BigInt(value) >= LARGE_VALUE_ATOMIC
    ? CONFIRMATION_DEPTH_LARGE
    : CONFIRMATION_DEPTH_SMALL;
// One USDC transfer authorization is identified by (tx, payer, nonce), so two
// authorizations settled inside one transaction each keep their own claim.
export const settlementClaimKey = (tx, a) =>
  tx.toLowerCase() + ":" + a.from.toLowerCase() + ":" + a.nonce.toLowerCase();
export const X402_FACILITATOR = "https://facilitator.payai.network";
export const x402Enabled = (env) => env?.X402_STANDARD === "1";
const hex = (bytes) =>
  "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const hash = (text) => keccak256(new TextEncoder().encode(text));
const word = (value) =>
  hexToBytes("0x" + BigInt(value).toString(16).padStart(64, "0"));
const address = (value) =>
  hexToBytes("0x" + value.slice(2).toLowerCase().padStart(64, "0"));
const concat = (...parts) => {
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    bytes.set(p, offset);
    offset += p.length;
  }
  return bytes;
};
const addressOK = (value) =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
const txOK = (value) =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const topicAddress = (value) =>
  "0x" + value.slice(2).toLowerCase().padStart(64, "0");
const USED_TOPIC = hex(hash("AuthorizationUsed(address,bytes32)"));
export function encodeX402(value) {
  return btoa(
    String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))),
  );
}
export function decodeX402(value) {
  if (
    typeof value !== "string" ||
    value.length > 16384 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
  )
    throw new Error("invalid_payment_payload");
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(atob(value), (c) => c.charCodeAt(0)),
    ),
  );
}
export function x402Requirements(request, minimum) {
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: request.url,
      mimeType: "application/json",
      description: "Supplied-evidence review; human review required",
    },
    accepts: [
      {
        scheme: "exact",
        network: NETWORK,
        amount: String(Math.round(minimum * 1e6)),
        asset: BASE_USDC_CONTRACT,
        payTo: BASE_USDC_WALLET,
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
  };
}
export function x402RequiredResponse(request, body, minimum, legacyResponse, trial = null, trialLimitReason = null) {
  const required = withCanonicalBazaar(request, x402Requirements(request, minimum)),
    headers = new Headers(legacyResponse.headers);
  headers.set("PAYMENT-REQUIRED", encodeX402(required));
  headers.set(
    "access-control-expose-headers",
    "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Payment-Trace-Id, X-Payment-Attempt-Id",
  );
  headers.set("cache-control", "no-store");
  if (
    isMcpClientPath(new URL(request.url).pathname) &&
    body?.method === "tools/call"
  ) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id: body.id,
        result: {
          isError: true,
          structuredContent: required,
          content: [{ type: "text", text: JSON.stringify(required) }],
          _meta: {
            "com.agenda/admission": {
              evaluated: false,
              admission_status: 402,
              // Trial availability is derived from the live trial configuration
              // passed by the dispatcher, never asserted unconditionally.
              next_step: trialLimitReason
                ? "This network has used its free trial allowance for this tool. Review the current quote with the wallet owner before choosing a paid evaluation. Use validate_input to check the input for free."
                : trial
                ? `A free trial for ${trial.tool} is available before payment: call MCP ${trial.mcp_status_tool}, then ${trial.mcp_tool} with that tool's inputSchema arguments, or GET ${trial.endpoint} for terms, the input schema and an example. HTTP, MCP and A2A share the campaign allowance; other tools are not included. Inspect any separate paid price with the wallet owner; payment must not be automatic without an authorized budget.`
                : "This deployment does not advertise a free trial for this product. Use the free validate_input preflight to repair the request shape, and review any separate paid price with the wallet owner; payment must not be automatic without an authorized budget.",
              ...(trial
                ? {
                    free_trial: {
                      available: !trialLimitReason,
                      payment_required: false,
                      tool: trial.tool,
                      endpoint: trial.endpoint,
                      mcp_status_tool: trial.mcp_status_tool,
                      mcp_tool: trial.mcp_tool,
                      attempts_per_network: trial.attempts_per_network,
                      ...(trialLimitReason ? { unavailable_reason: trialLimitReason } : {}),
                    },
                  }
                : {}),
            },
          },
        },
      },
      { status: 200, headers },
    );
  }
  return new Response(legacyResponse.body, {
    status: legacyResponse.status,
    headers,
  });
}
export function x402AuthorizationSigner(payload) {
  const a = payload.payload.authorization;
  const domain = keccak256(
    concat(
      hash(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)",
      ),
      hash("USD Coin"),
      hash("2"),
      word(8453),
      address(BASE_USDC_CONTRACT),
    ),
  );
  const message = keccak256(
    concat(
      hash(
        "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)",
      ),
      address(a.from),
      address(a.to),
      word(a.value),
      word(a.validAfter),
      word(a.validBefore),
      hexToBytes(a.nonce),
    ),
  );
  return recoverDigestAddress(
    keccak256(concat(new Uint8Array([25, 1]), domain, message)),
    payload.payload.signature,
  );
}
export function validateX402Payload(payload, required) {
  const a = payload?.payload?.authorization,
    r = required.accepts[0],
    accepted = payload?.accepted;
  if (
    payload?.x402Version !== 2 ||
    !accepted ||
    jcs(accepted) !== jcs(r) ||
    (payload.resource && payload.resource.url !== required.resource.url) ||
    !a ||
    !addressOK(a.from) ||
    !addressOK(a.to) ||
    a.to.toLowerCase() !== r.payTo.toLowerCase() ||
    a.value !== r.amount ||
    !txOK(a.nonce) ||
    !["value", "validAfter", "validBefore"].every(
      (k) =>
        typeof a[k] === "string" &&
        /^(0|[1-9][0-9]{0,77})$/.test(a[k]) &&
        BigInt(a[k]) < 2n ** 256n,
    ) ||
    !/^0x[0-9a-fA-F]{130}$/.test(payload.payload.signature || "")
  )
    throw new Error("invalid_payment_payload");
  if (x402AuthorizationSigner(payload) !== a.from.toLowerCase())
    throw new Error("invalid_payment_signature");
  return a;
}
// Only read-only chain queries fail over. Never send signed payment material
// to RPC endpoints or automatically retry settlement via a new facilitator.
// Explicit operator-configured RPC stays pinned; otherwise use the existing
// public Base allowlist. Stick to a verified provider within this execution.
const READ_RPC_METHODS = new Set(["eth_chainId", "eth_blockNumber", "eth_getLogs", "eth_getTransactionReceipt"]);
const rpcHex = (value) => typeof value === "string" && /^0x[0-9a-fA-F]+$/.test(value);
function validRpcResult(method, value) {
  if (method === "eth_chainId" || method === "eth_blockNumber") return rpcHex(value);
  if (method === "eth_getLogs") return Array.isArray(value);
  return value === null || (typeof value === "object" && !Array.isArray(value));
}
// Prefer the independently responding PublicNode and official Base endpoints.
// The legacy receipt-validation order is unchanged. Only these pre-existing
// allowlisted public endpoints are used, and a configured operator RPC remains pinned.
export const X402_READ_RPC_URLS = Object.freeze([
  "https://base-rpc.publicnode.com",
  "https://mainnet.base.org",
  "https://1rpc.io/base",
  "https://base-mainnet.public.blastapi.io",
].filter(url => BASE_FALLBACK_RPC_URLS.includes(url)));
const RPC_READ_TIMEOUT_MS = 10000;
const SMALL_CONFIRMATION_WAIT_MS = 9000;
const SMALL_CONFIRMATION_POLL_MS = 1800;
const SMALL_CONFIRMATION_POLLS = 4;
const RPC_USER_AGENT = "AgendaIntelligence/1.9 (+https://github.com/vassiliylakhonin/agenda-intelligence-md)";
const RPC_LABELS = ["publicnode", "base", "1rpc", "blast"];
const rpcFailure = (code) => Object.assign(new Error("chain_unavailable"), { rpcCode: code });
// Cloudflare Workers with compatibility_date=2026-05-22 do not accept
// redirect:"error" without the fetch_redirect_error flag. Use manual and
// explicitly refuse every redirect; signed material must never reach Location.
const isRedirect = (response) => response.status >= 300 && response.status < 400;
async function discardRedirect(response) {
  try { await response.body?.cancel(); } catch { /* refusal still applies */ }
}
function createBaseReader(env, onFailure = () => {}) {
  const endpoints = env.BASE_RPC_URL ? [env.BASE_RPC_URL] : [...X402_READ_RPC_URLS];
  const checked = new Set();
  let preferred = endpoints[0];
  function report(endpoint, method, error) {
    const label = env.BASE_RPC_URL ? "configured" : RPC_LABELS[X402_READ_RPC_URLS.indexOf(endpoint)] || "unknown";
    const code = error?.rpcCode || (error?.name === "TimeoutError" || error?.name === "AbortError" ? "timeout" : "transport");
    onFailure(`rpc_${label}_${method === "eth_chainId" ? "chain_id" : method === "eth_blockNumber" ? "block_number" : method === "eth_getLogs" ? "logs" : "receipt"}_${code}`);
  }
  async function read(endpoint, method, params, timeoutMs = RPC_READ_TIMEOUT_MS) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "accept": "application/json", "user-agent": RPC_USER_AGENT },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "manual",
    });
    if (isRedirect(res)) {
      await discardRedirect(res);
      throw rpcFailure("redirect_refused");
    }
    if (!res.ok) {
      const status = [401,403,404,429,500,502,503,504].includes(res.status) ? String(res.status) : "other";
      throw rpcFailure("http_" + status);
    }
    let value;
    try { value = await readBoundedJson(res); }
    catch { throw rpcFailure("invalid_json"); }
    if (value?.error) throw rpcFailure("rpc_error");
    if (!value || !Object.hasOwn(value, "result") || !validRpcResult(method, value.result))
      throw rpcFailure("invalid_result");
    return value.result;
  }
  return async (method, params, timeoutMs = RPC_READ_TIMEOUT_MS) => {
    if (!READ_RPC_METHODS.has(method)) throw new Error("rpc_method_not_allowed");
    for (const endpoint of [preferred, ...endpoints.filter((value) => value !== preferred)]) {
      let probeMethod = method;
      try {
        if (!checked.has(endpoint) || method === "eth_chainId") {
          probeMethod = "eth_chainId";
          const chain = await read(endpoint, "eth_chainId", [], timeoutMs);
          if (BigInt(chain) !== 8453n) throw rpcFailure("wrong_chain");
          checked.add(endpoint);
          if (method === "eth_chainId") { preferred = endpoint; return chain; }
        }
        probeMethod = method;
        const result = await read(endpoint, method, params, timeoutMs);
        preferred = endpoint;
        // A valid null receipt or empty log list isn't a transport failure.
        return result;
      } catch (error) {
        checked.delete(endpoint);
        report(endpoint, probeMethod, error);
      }
    }
    throw new Error("chain_unavailable");
  };
}
// Operator-only diagnostic uses the very same chain reader and verifies both
// chain identity and a current head without any payment authorization.
export async function checkX402BaseChain(env, onFailure = () => {}) {
  const rpc = createBaseReader(env, onFailure);
  const chain = await rpc("eth_chainId", []);
  const head = await rpc("eth_blockNumber", []);
  return { network: "eip155:8453", chain_id: Number(BigInt(chain)), block_number: head };
}

async function facilitator(path, payload, required, discovery = {}) {
  const res = await fetch(X402_FACILITATOR + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      x402Version: 2,
      paymentPayload: {
        x402Version: 2,
        accepted: required.accepts[0],
        ...discovery,
        payload: {
          signature: payload.payload.signature,
          authorization: Object.fromEntries(
            ["from", "to", "value", "validAfter", "validBefore", "nonce"].map(
              (key) => [key, payload.payload.authorization[key]],
            ),
          ),
        },
      },
      paymentRequirements: required.accepts[0],
    }),
    signal: AbortSignal.timeout(15000),
    redirect: "manual",
  });
  if (isRedirect(res)) {
    await discardRedirect(res);
    throw new Error("facilitator_redirect_refused");
  }
  // A verification HTTP error is not a valid payment denial. Preserve the
  // status even if its response body is malformed, so retries stay bounded.
  let value;
  try { value = await readBoundedJson(res); } catch (error) {
    if (path !== "/verify" || res.ok) throw error;
    value = {};
  }
  return { ok: res.ok, status: res.status, value };
}
async function verifyWithRetry(payload, required) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await facilitator("/verify", payload, required);
      if (result.status === 429 || result.status >= 500 ||
          (result.ok && typeof result.value?.isValid !== "boolean"))
        throw new Error("verification_unavailable");
      return result; // An authoritative invalid authorization is never retried.
    } catch {
      if (attempt === 1) throw new Error("verification_unavailable");
    }
  }
}
// The receipt must still be checked by our own reader, even when the
// facilitator reports success. Distinguish a not-yet-visible/shallow receipt
// from a receipt that cannot establish this authorization.
async function confirmationStatus(rpc, tx, a, fromBlock) {
  const receipt = await rpc("eth_getTransactionReceipt", [tx]);
  if (!receipt) return "waiting";
  if (
    receipt.status !== "0x1" ||
    !txOK(receipt.transactionHash) ||
    receipt.transactionHash.toLowerCase() !== tx.toLowerCase() ||
    BigInt(receipt.blockNumber) < BigInt(fromBlock)
  ) return "invalid";
  const logs = (receipt.logs || []).filter(
    (log) => !log.removed && log.address?.toLowerCase() === BASE_USDC_CONTRACT.toLowerCase(),
  );
  const matches = logs.some(
      (log) => log.topics?.[0]?.toLowerCase() === USED_TOPIC &&
        log.topics?.[1]?.toLowerCase() === topicAddress(a.from) &&
        log.topics?.[2]?.toLowerCase() === a.nonce.toLowerCase(),
    ) && logs.some(
      (log) => log.topics?.[0]?.toLowerCase() === ERC20_TRANSFER_TOPIC &&
        log.topics?.[1]?.toLowerCase() === topicAddress(a.from) &&
        log.topics?.[2]?.toLowerCase() === topicAddress(BASE_USDC_WALLET) &&
        BigInt(log.data || "0x0") === BigInt(a.value),
    );
  if (!matches) return "invalid";
  const head = BigInt(await rpc("eth_blockNumber", []));
  return head < BigInt(receipt.blockNumber) + confirmationDepth(a.value) ? "waiting" : "confirmed";
}
async function confirmed(rpc, tx, a, fromBlock, waitForSmallPayment) {
  let status = await confirmationStatus(rpc, tx, a, fromBlock);
  if (status !== "waiting" || !waitForSmallPayment || confirmationDepth(a.value) !== CONFIRMATION_DEPTH_SMALL)
    return status === "confirmed";
  // Only a known hash on an explicitly configured reader is polled, and
  // only for a fresh settlement. Each poll revalidates the nonce, transfer,
  // chain and depth; polling never sends a second settlement request.
  const deadline = performance.now() + SMALL_CONFIRMATION_WAIT_MS;
  for (let i = 0; i < SMALL_CONFIRMATION_POLLS && status === "waiting"; i++) {
    if (deadline - performance.now() < SMALL_CONFIRMATION_POLL_MS + 100) break;
    await new Promise(resolve => setTimeout(resolve, SMALL_CONFIRMATION_POLL_MS));
    const boundedRead = (method, params) => {
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) throw new Error("confirmation_wait_elapsed");
      return rpc(method, params, Math.min(remaining, 1500));
    };
    try { status = await confirmationStatus(boundedRead, tx, a, fromBlock); }
    catch { break; } // Preserve the known pending transaction and replay path.
  }
  return status === "confirmed";
}
async function findSettlement(rpc, a, fromBlock) {
  const latest = BigInt(await rpc("eth_blockNumber", [])),
    start = BigInt(fromBlock),
    end = latest < start + 5000n ? latest : start + 5000n;
  const logs = await rpc("eth_getLogs", [
    {
      address: BASE_USDC_CONTRACT,
      fromBlock: "0x" + start.toString(16),
      toBlock: "0x" + end.toString(16),
      topics: [USED_TOPIC, topicAddress(a.from), a.nonce],
    },
  ]);
  if (
    !Array.isArray(logs) ||
    logs.length !== 1 ||
    logs[0].removed ||
    !txOK(logs[0].transactionHash)
  )
    return null;
  return logs[0].transactionHash.toLowerCase();
}
async function deliver(request, row, signature, details, replay) {
  const settlement = {
    success: true,
    transaction: details.transaction,
    network: NETWORK,
    payer: details.payer,
  };
  const stored = await unseal(row.response_ciphertext, signature);
  if (new URL(request.url).pathname.startsWith("/mcp")) {
    const body = JSON.parse(stored.body);
    if (body.result) {
      body.result._meta = {
        ...body.result._meta,
        "x402/payment-response": settlement,
      };
      stored.body = JSON.stringify(body);
    }
  }
  const response = restored(stored, replay),
    headers = new Headers(response.headers);
  headers.set("PAYMENT-RESPONSE", encodeX402(settlement));
  headers.set(
    "access-control-expose-headers",
    "PAYMENT-RESPONSE, X-Payment-Replayed, X-Payment-Trace-Id, X-Payment-Attempt-Id",
  );
  return new Response(response.body, { status: response.status, headers });
}
export async function executeX402(
  request,
  body,
  env,
  minimum,
  payload,
  execute,
  emit = () => {},
  {replayOnly = false} = {},
) {
  const fail = (status, code, extra = {}) => {
    emit("payment_rejected", code, status);
    return Response.json(
      { code, error: code, ...extra },
      { status, headers: { "cache-control": "no-store" } },
    );
  };
  let db, key, lease, details, row;
  let failureStep = "ledger_open";
  const rpc = createBaseReader(env, reason => emit("payment_rpc_failure", reason, null));
  const required = x402Requirements(request, minimum);
  // PayAI catalogs POST offers only on settlement. Send locally generated,
  // public synthetic metadata; never echo client resource/extension objects.
  const decorated = withCanonicalBazaar(request, required);
  const settlementDiscovery = decorated === required ? {} : {
    resource: decorated.resource, extensions: decorated.extensions,
  };
  // Validate signed terms independently of today's price, then bind them to
  // an existing claim. Only a new authorization must match the current quote.
  // This preserves exact-request recovery after a price change without
  // settling an unclaimed, stale quote.
  const offered = {...required,accepts:[{...required.accepts[0],
    amount:payload?.accepted?.amount ?? required.accepts[0].amount}]};
  let a;
  try {
    a = validateX402Payload(payload, offered);
  } catch (error) {
    return fail(400, error.message);
  }
  const signature = payload.payload.signature.toLowerCase(),
    requestHash = await paidRequestHash(request, body);
  try {
    db = paymentLedger(env);
    key =
      "x402:" +
      (await tokenHash(
        NETWORK +
          ":" +
          BASE_USDC_CONTRACT.toLowerCase() +
          ":" +
          a.from.toLowerCase() +
          ":" +
          a.nonce.toLowerCase(),
      ));
    const proofHash = await tokenHash(jcs({ authorization: a, signature }));
    failureStep = "ledger_read";
    details = await readPayment(env, key);
    if (!details) {
      if (replayOnly) return fail(400,'payment_not_applicable');
      if (a.value !== required.accepts[0].amount) return fail(400,'payment_terms_changed',{
        instruction:'Obtain the current challenge for this exact request before authorizing a payment.'});
      const now = BigInt(Math.floor(Date.now() / 1000));
      if (
        BigInt(a.validAfter) >= now ||
        BigInt(a.validBefore) <= now ||
        BigInt(a.validBefore) > now + 150n
      )
        return fail(400, "payment_window_invalid");
      // Anchor the scan window BEFORE the facilitator call: anyone who sees the
      // signature header can settle it first, and that block must stay in range.
      failureStep = "chain_anchor";
      if (BigInt(await rpc("eth_chainId", [])) !== 8453n)
        return fail(503, "chain_unavailable");
      const fromBlock = await rpc("eth_blockNumber", []);
      failureStep = "facilitator_verify";
      const verify = await verifyWithRetry(payload, required);
      if (
        !verify.ok ||
        verify.value.isValid !== true ||
        (verify.value.payer &&
          verify.value.payer.toLowerCase() !== a.from.toLowerCase())
      )
        return fail(402, "payment_not_verified");
      details = {
        settled_via: "x402_v2",
        phase: "verified",
        request_hash: requestHash,
        proof_hash: proofHash,
        payer: a.from.toLowerCase(),
        amount_usdc: minimum,
        from_block: fromBlock,
        transaction: null,
        telemetry_execution_id: crypto.randomUUID(),
      };
      failureStep = "ledger_claim";
      await claimPayment(env, key, details);
      details = await readPayment(env, key);
    }
    if (
      details.settled_via !== "x402_v2" ||
      details.request_hash !== requestHash ||
      details.proof_hash !== proofHash
    )
      return fail(409, "payment_request_mismatch");
    failureStep = "ledger_execution";
    if (!replayOnly) await db
      .prepare(
        "INSERT OR IGNORE INTO paid_executions(tx_hash, request_hash, payer, state, created_ms) VALUES (?1, ?2, ?3, 'ready', ?4)",
      )
      .bind(key, requestHash, a.from.toLowerCase(), Date.now())
      .run();
    row = await db
      .prepare("SELECT * FROM paid_executions WHERE tx_hash = ?1")
      .bind(key)
      .first();
    if (!row) return fail(409,'paid_result_unavailable');
    if (row.response_expires_ms && row.response_expires_ms <= Date.now()) {
      await db
        .prepare(
          "UPDATE paid_executions SET response_ciphertext = NULL WHERE tx_hash = ?1",
        )
        .bind(key)
        .run();
      return fail(410, "paid_result_expired", {
        instruction:
          "The authorization remains claimed. Contact the operator; do not pay again automatically.",
      });
    }
    if (row.state === "completed") {
      emit("execution_replayed", null, 200, details.telemetry_execution_id);
      failureStep = "saved_result";
      return await deliver(request, row, signature, details, true);
    }
    if (replayOnly) return fail(409,'paid_result_unavailable',{
      instruction:'Routing is now free. This prior payment remains claimed; do not pay again automatically.'});
    lease = crypto.randomUUID();
    const lock = await db
      .prepare(
        "UPDATE paid_executions SET state = 'running', lease_nonce = ?1, lease_until_ms = ?2 WHERE tx_hash = ?3 AND (state = 'ready' OR (state = 'running' AND lease_until_ms < ?4))",
      )
      .bind(lease, Date.now() + LEASE, key, Date.now())
      .run();
    if (lock.meta.changes !== 1)
      return fail(409, "payment_execution_pending", { retry_after_seconds: 5 });
    const phase = async (name, extra = {}) => {
      const next = { ...details, ...extra, phase: name };
      const result = await db
        .prepare(
          "UPDATE payment_claims SET details = ?1 WHERE tx_hash = ?2 AND details = ?3",
        )
        .bind(JSON.stringify(next), key, JSON.stringify(details))
        .run();
      if (result.meta.changes !== 1) throw new Error("payment_state_changed");
      details = next;
    };
    if (details.phase === "verified") {
      if (row.response_ciphertext) await phase("evaluated");
      else {
        const now = BigInt(Math.floor(Date.now() / 1000));
        if (BigInt(a.validBefore) <= now)
          return fail(400, "payment_expired_before_evaluation");
        emit("execution_started", null, null, details.telemetry_execution_id);
        failureStep = "evaluation";
        const response = await withPaidContext(
          request,
          {
            valid: true,
            amount_usdc: details.amount_usdc,
            payer: details.payer,
            request_hash: requestHash,
            x402_authorized: true,
            telemetry_execution_id: details.telemetry_execution_id,
          },
          execute,
        );
        const saved = await boundedResponse(response);
        let value;
        try {
          value = JSON.parse(saved.body);
        } catch {}
        if (
          saved.status >= 400 ||
          !value ||
          value.error ||
          value.result?.isError
        )
          return fail(503, "evaluation_failed", {
            instruction:
              "No settlement requested. Retry the same authorization while valid.",
          });
        failureStep = "result_store";
        const stored = await db
          .prepare(
            "UPDATE paid_executions SET response_ciphertext = ?1, response_expires_ms = ?2 WHERE tx_hash = ?3 AND lease_nonce = ?4 AND state = 'running'",
          )
          .bind(await seal(saved, signature), Date.now() + TTL, key, lease)
          .run();
        if (stored.meta.changes !== 1) throw new Error("lease_lost");
        await phase("evaluated");
      }
    }
    failureStep = "settlement";
    let settleCalled = false;
    if (details.phase === "evaluated") {
      settleCalled = true;
      // Commit ambiguity BEFORE sending any state-changing facilitator request.
      await phase("settling");
      try {
        const settled = await facilitator("/settle", payload, offered, settlementDiscovery);
        if (txOK(settled.value.transaction))
          await phase("pending", {
            transaction: settled.value.transaction.toLowerCase(),
          });
        else await phase("pending");
      } catch {
        await phase("pending");
      }
    }
    if (details.phase === "settling") await phase("pending");
    failureStep = "chain_confirm";
    let tx = details.transaction;
    if (!tx) tx = await findSettlement(rpc, a, details.from_block);
    // An earlier /settle may have failed before broadcasting. The nonce is
    // single-use on chain, so re-asking while the authorization is still valid
    // cannot pay twice; the confirmation below is still independent.
    if (!tx && !settleCalled && details.phase === "pending") {
      const now = BigInt(Math.floor(Date.now() / 1000));
      if (now + 5n < BigInt(a.validBefore)) {
        try {
          const retry = await facilitator("/settle", payload, offered, settlementDiscovery);
          if (txOK(retry.value.transaction)) {
            tx = retry.value.transaction.toLowerCase();
            await phase("pending", { transaction: tx });
          }
        } catch {}
        if (!tx) tx = await findSettlement(rpc, a, details.from_block);
      } else if (now > BigInt(a.validBefore) + 60n)
        return fail(503, "x402_authorization_expired_unsettled", {
          instruction:
            "The signed authorization expired and no settlement was found on chain, so no funds moved. Request a new challenge for the same request and sign again.",
        });
    }
    if (!tx || !(await confirmed(rpc, tx, a, details.from_block, settleCalled && Boolean(env.BASE_RPC_URL))))
      return fail(503, "x402_settlement_pending", {
        instruction:
          "Retry the identical request with the same payment authorization. Settlement is uncertain; do not sign or pay again.",
        transaction: tx || null,
      });
    failureStep = "ledger_finalize";
    const txClaim = {
      settled_via: "x402_call",
      reservation: key,
      payer: details.payer,
      amount_usdc: details.amount_usdc,
      request_hash: requestHash,
    };
    // A raw transaction-hash claim belongs to the legacy settlement path (or an
    // earlier x402 release); never double-spend a transfer already claimed there.
    if (await readPayment(env, tx)) return fail(409, "payment_already_claimed");
    const claimKey = settlementClaimKey(tx, a);
    await claimPayment(env, claimKey, txClaim);
    const claimed = await readPayment(env, claimKey);
    if (claimed?.reservation !== key)
      return fail(409, "payment_already_claimed");
    await phase("completed", { transaction: tx });
    const done = await db
      .prepare(
        "UPDATE paid_executions SET state = 'completed', response_expires_ms = COALESCE(response_expires_ms, ?1), lease_until_ms = 0 WHERE tx_hash = ?2 AND lease_nonce = ?3 AND state = 'running'",
      )
      .bind(Date.now() + TTL, key, lease)
      .run();
    if (done.meta.changes !== 1) throw new Error("lease_lost");
    row = await db
      .prepare("SELECT * FROM paid_executions WHERE tx_hash = ?1")
      .bind(key)
      .first();
    emit("payment_verified", null, null, details.telemetry_execution_id);
    emit("execution_completed", null, 200, details.telemetry_execution_id);
    failureStep = "saved_result";
    return await deliver(request, row, signature, details, false);
  } catch {
    // Content-free, fixed vocabulary. Keep the existing client error and
    // identical-authorization recovery instruction; no upstream error text.
    emit("payment_dependency_failure", `x402_${failureStep}`, 503);
    return fail(503, "x402_unavailable", {
      instruction:
        "Retry the identical request and authorization. Do not pay again automatically.",
    });
  } finally {
    if (db && key && lease) {
      try {
        await db
          .prepare(
            "UPDATE paid_executions SET state = 'ready', lease_nonce = NULL, lease_until_ms = 0 WHERE tx_hash = ?1 AND lease_nonce = ?2 AND state = 'running'",
          )
          .bind(key, lease)
          .run();
      } catch {}
    }
  }
}

// Pending settlement is a tool error, not another request for a payment.
export async function x402ExecutionResponse(request, body, response, payload) {
  if (response.ok) return response;
  const data = await response.json();
  const settlement = {
    success: false,
    errorReason: data.code || "x402_unavailable",
    transaction: data.transaction || "",
    network: NETWORK,
    payer: payload?.payload?.authorization?.from || "",
  };
  const headers = new Headers(response.headers);
  headers.set("PAYMENT-RESPONSE", encodeX402(settlement));
  headers.set("access-control-expose-headers", "PAYMENT-RESPONSE");
  if (
    isMcpClientPath(new URL(request.url).pathname) &&
    body?.method === "tools/call"
  ) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id: body.id,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: JSON.stringify({
                ...data,
                evaluated: false,
                result_available: false,
                admission_status: response.status,
              }),
            },
          ],
          _meta: { "x402/payment-response": settlement },
        },
      },
      { status: 200, headers },
    );
  }
  return Response.json(data, { status: response.status, headers });
}
