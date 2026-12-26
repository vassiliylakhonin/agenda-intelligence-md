# Hosted payment execution v2

## Start with the x402 v2 quote

For Output Verification, Interaction Trust, Gulf Maritime Exposure, Kazakhstan
Market Entry, Critical Minerals, Dual Use and Escrow, select the exact public
POST URL from `resources[].url` in that host's `/.well-known/x402`. The OpenAPI
operations in `/api/openapi.json` describe the headers and recovery responses.
Use the offer on the serving host to determine whether payment is enabled.

1. Send the original JSON input without payment. On HTTP 402, decode the
   base64 JSON `PAYMENT-REQUIRED` header. Check version 2, exact resource URL,
   scheme, network, asset, recipient, amount and timeout against your policy.
   An empty discovery quote does not validate your input. Stop if the quote is
   missing or unexpected. A rejected proof may return 402
   `payment_not_verified` with `PAYMENT-RESPONSE` instead of a fresh quote.
   Stop and review the refusal. Never fall back to a token transfer automatically.
2. Only with explicit approval, use a compatible x402 client to send the same
   POST with `PAYMENT-SIGNATURE`. Preserve the original request, authorization
   and `X-Payment-Trace-Id` privately. Each attempt has its own
   `X-Payment-Attempt-Id`. Neither trace header grants payment access.
3. On HTTP 200 verify the result and the base64 JSON `PAYMENT-RESPONSE`
   receipt. `X-Payment-Replayed: 1` identifies a cached delivery.
4. On HTTP 503 inspect the error code and any `PAYMENT-RESPONSE`. For pending
   or uncertain settlement, or a lost response, recover only with the same
   URL, body, context and original authorization. Never sign or pay again
   automatically. If the server explicitly confirms expiration without
   settlement, stop and obtain separate approval before any new quote.
   A changed input requires separate admission.

Cross-origin browser clients use `credentials: "omit"` and JSON content type.
The public CORS policy covers these exact URLs on their canonical paid hosts
with standard x402 enabled and no production authentication. It grants no
cookie or Bearer access. Never expose payment proofs to an unrelated origin.

## Pricing and access

Check `/.well-known/x402` and its `x_agenda_access` on the serving host. Deployed
evaluation uses `pay_per_call`; discovery and text-only specialist routing are free.
Normal evaluation is 0.01 USDC, escrow evidence evaluation is 0.05 USDC, and the
bankability full dossier is 25
USDC. Pro is a separate signed 49 USDC activation for 30 days and 10,000 checks
(0.0049 USDC/check at full use, 51% below ordinary 0.01 USDC checks).
Pass `tier: "tier_2_pro"` explicitly: the 49 USDC dossier is a different product.
Existing tokens retain their original quota and expiry. Historical omitted-tier
activation keeps its original amount routing; it is not a current price quote. Fees purchase evaluation, not
a favourable verdict, factual guarantee, transaction authorization or payout.

## Legacy transaction-hash recovery

Use the following protocol only for an existing legacy integration or a
transfer already started. Never combine it with a v2 authorization or use it
as an automatic fallback. For an existing transfer, resume at step 2 with the
original hash and keep the original signature if already obtained.

1. Validate your input and serving URL before transferring. Transfer the native
   USDC amount on Base (chain 8453) to the published recipient. The server verifies
   the receipt, token contract, recipient, amount and block time (within 7 days).
2. POST your original JSON with `X-Payment-Tx`. HTTP 401
   `payer_signature_required` returns `challenge_message` and `request_hash`.
   This challenge request does not claim or consume payment.
3. The funding EOA signs that exact message with EIP-191 `personal_sign`. Submit
   the original request with `X-Payment-Tx` and `X-Payment-Signature`.
4. Save the transaction hash, original URL/body/protocol/task headers and exact
   signature privately. HTTP 200 returns the evaluation. An identical retry
   returns the same saved response for 24 hours with `X-Payment-Replayed: 1`.
   A retry must also retain its original JSON-RPC ID. Changed request/URL/task
   context returns `payment_request_mismatch` and cannot reuse completed credit.

The signed digest is SHA-256 of RFC 8785 canonical JSON:
`{method, url, body, task_token_hash, a2a_version, mcp_protocol_version}`. Empty
protocol headers are empty strings; the empty task header is also hashed.
The challenge is exactly:

```text
Agenda Intelligence MD paid request v2
tx_hash: <lowercase transaction hash>
request_sha256: <lowercase SHA-256 hex>
```

Optional non-Pro `/v1/settle` takes `tx_hash`, explicit `tier` and
`payer_signature`. First obtain the returned activation challenge and sign it.
Success returns `{status: "activated", execution_credit: 1, tier, receipt,
instructions}`. Activation is idempotent for that payer and tier and does not
replace the later exact-request signature. Direct signed execution needs no
separate activation call.

Routing through `strategic_risk_triage` (Agenda) and `corridor_sanctions_assistant`
uses no trial or Pro allowance. Configured authentication and hourly limits still
apply. Other named operations, including HS-code screening, retain their own
prices. Bankability retains its free preview and optional 25 USDC full export.

After a price change, an identical proof for an already completed request can
recover its original result within the existing 24-hour window. A new, unclaimed
x402 authorization must match the current challenge; a stale quote returns
`payment_terms_changed` without settlement. Now-free routing accepts old proof
only for cached recovery, never a new payment or paid execution.

## Legacy errors and recovery

| HTTP | Code | Action |
|---|---|---|
| 400 | invalid_paid_request / payment_headers_required | Correct input before paying; no new claim created. |
| 401 | payer_signature_required | Sign the returned exact-request challenge. |
| 403 | payer_signature_invalid | Use the funding EOA; strangers cannot claim a public hash. |
| 402 | payment_required / insufficient_payment | Inspect the actual operation price; underpayment is not consumed. |
| 409 | payment_execution_pending | Retry the original request after the indicated interval. |
| 409 | payment_request_mismatch | Completed payment belongs to another request; inspect your original input. |
| 409 | original_payment_signature_required | Recover with the original signature, not a newly generated one. |
| 410 | paid_result_expired | Contact support; do not automatically send another transfer. |
| 503 | paid_execution_unavailable | Retry the original payment/request/signature; no second transfer. |

Legacy browser checkout asks for explicit payment confirmation and wallet approval. A
pending checkout retains the original input, hash and signature in page memory;
keep them before closing or refreshing. It will reuse that pending request even
if the form is edited. Closing the page does not schedule automatic recovery.

Payment claims are permanent. Completed encrypted response payloads have a
24-hour recovery window; hourly cleanup removes expired ciphertext. At most 1
MiB of response bytes are cached. Invalid requests are checked before reserving
payment; execution errors retain the exact binding for retry. This service
does not execute the user's transfer, refund or escrow settlement. Expired or
legacy consumed claims and Pro activation delivery failures need manual support.

Configured deployment access keys still apply. Send `X-Production-Key` when a
Pro token occupies `Authorization`. A Pro entitlement and a transaction header
cannot be used together. Protocol discovery and task retrieval need no new
payment, while task capabilities and deployment access remain required.

## Payment stage observability

### Correlating retries

An admitted evaluation response carries `X-Payment-Trace-Id`, a random UUID.
Echo that header on the original request's signature challenge, signed retry and
response recovery. The browser checkout retains it in the pending recovery
record. A valid client-supplied UUID is accepted and lowercased; other values
are replaced. CORS exposes the response header and permits it on requests.
Discovery, authentication rejects and malformed JSON before admission remain
outside this measurement. Free preview and Pro requests are not paid purchases.

Logs retain `payment_trace_id` alongside each HTTP-specific `attempt_id`.
The trace is optional, client-declared correlation, not an authenticated session,
customer identity, payment proof or idempotency key. It does not enter the signed
request digest and cannot change price, request binding, execution leases or
entitlements. A client can merge or split traces, so aggregate chains are not
buyers or purchases. Legacy events without this field remain unlinked; do not
fabricate historical chains. Retained-window boundaries may hide earlier stages.

Run `node --test test/payment-journey.test.js` for a transfer-free
REST/MCP/A2A 402 → 401 → signed execution → cached replay test using independent
synthetic EIP-191 vectors and mocked RPC receipts. Run
`node scripts/check-paid-client-path.js` to probe public discovery, unpaid
challenge and unsigned synthetic-hash challenge without sending a transfer.
These are contract checks, not proof of a settled production payment.

A separate `agenda_intelligence_payment` Workers Logs event records valid operation attempts, payment-required 402 and signature-required 401 responses, bounded verification failures, verified request admission, execution start/completion/failure, and encrypted-response replay. Events carry an opaque random attempt ID, transport, profile, minimum price, code version and actual deployment ID. They never contain payment hashes, wallet addresses, signatures, tokens, query strings, or input/output documents. Logging failures cannot change payment authorization.

Stage events are HTTP-attempt measurements, not unique customers or settled revenue. Reverification/replay must not count as a new purchase. Discovery is outside this payment-path stream; free bankability preview attempts close with preview_completed/preview_failed and do not count as paid execution; deployment authorization rejects before operation admission and Pro calls outside this signed-payment path remain separate. The telemetry archive preserves source quality and actual deployment IDs.

Declared `Agenda-urllib-client/` and `Agenda-Plugin-Client-Path/` clients are classified as verification probes based on their declared integration-check convention, not authenticated owner identity. Other generic clients retain unverified external status.

## Free worked examples and protocol liveness

The landing button **Run a worked example** reveals a precomputed synthetic request/result pair. It does not read the edited form, call an evaluation endpoint, ask for a wallet, or transfer funds. `deploy/cloudflare-worker/scripts/generate-worked-examples.js` regenerates pairs from published MCP example inputs under the local, upstream-disabled runtime. Live form submission remains paid.

A version-valid A2A `SendMessage` (or the corresponding 0.3 message method) carrying only one text part equal to `ping`, `heartbeat`, `A2A conformance heartbeat` or `A2A liveness probe` is a free technical no-op. No request/capability/data/file/continuation fields are admitted; no domain handler, task store, paid ledger or upstream retrieval runs. Its task metadata declares `operation: heartbeat` and `evaluation_performed: false`. User-Agent does not grant evaluation access. A generic payment/error response on MCP/A2A carries a JSON-RPC error with the original ID and the payment challenge in `error.data`; existing payment extension fields are retained for signed clients.

These changes fix our endpoint and examples. A third-party conformance score requires that catalog to re-probe; no score or registry identity is fabricated.

## Example journey telemetry

`POST /telemetry/worked-example` accepts only an empty same-origin browser request and returns 204 with no-store. It records `worked_example` in the existing funnel stream, without evaluation or payment admission. An optional `X-Example-Trace-Id` must be a UUID; all other values are omitted. The page creates one random ID on first example open, attaches it to same-origin paid requests and discards it on reload. No cookie or local storage is used. Both streams expose `demo_trace_id` for same-host, same-UTC-day aggregate joins. These client-declared events can be spoofed and are not verified users.

Free bankability responses close the payment-path attempt with `preview_completed` (2xx) or `preview_failed` (other than 402). They never claim `payment_verified` or paid execution. Payment refusals retain `payment_required`. Historical missing terminal events cannot be repaired into proven outcomes.
## Operator tests and input diagnostics

Open a landing page with `?owner_test=1` when testing your own fleet. The page
marks its worked-example event and same-origin evaluation calls with
`X-Client-Id: agenda-owner-manual`. For manual API checks, send that header
explicitly. Ordinary visitors are never automatically labeled as owner tests.
These labels are self-declared, unverified telemetry only: authorization, prices,
payment verification and request validation still apply.

Payment telemetry event v2 records a bounded validation category and error count
for `invalid_paid_request`, with the deployment profile preserved even on early
protocol errors. No validator messages or request bodies are logged. Old events
without categories remain unmeasured. A rejected input is not a failed transfer.

## Adoption telemetry (payment event v3)

Payment binding stores an optional random `telemetry_execution_id`. The server
emits it as `execution_id` on verified/started/completed/replayed stage events,
alongside a bounded `caller_hash` produced by the existing fingerprint function.
The ID is not an access capability and does not replace signature, ledger or
lease checks. It is never taken from request headers or arguments. Existing
claims without it remain unlinked; no past purchase identities are fabricated.

Only `execution_completed` after the conditional ledger commit witnesses new
completed paid execution. `payment_verified` alone may precede an execution
failure; `execution_replayed` returns the existing result and is not a new sale.
Logs omit transaction hashes, payer addresses, proofs and request contents.
Fingerprint changes can split repeat callers; a fingerprint is not an identified
customer. Missing logs remain a measurement gap. KV `paid_calls` remains a
compatibility alias for `payment_header_calls`; confirmed counts must come from
these separately archived payment stages.
