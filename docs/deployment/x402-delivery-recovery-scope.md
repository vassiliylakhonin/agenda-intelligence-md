# x402 delivery recovery: current observed scope

This is an offline compatibility **diagnostic**, not an x402 Foundation certification,
live customer-payment result, or claim to implement the optional
[`payment-identifier` extension](https://github.com/x402-foundation/x402/blob/263719706042a1472d96b04ff0bc202bf4c60035/specs/extensions/payment_identifier.md).
It compares the actual Agenda recovery core with the scenarios in draft
[x402 PR #4921](https://github.com/x402-foundation/x402/pull/4921), pinned at
[`af9240a9425309b256c5b954d37ab1bbddec4d1b`](https://github.com/ronnikc/x402/tree/af9240a9425309b256c5b954d37ab1bbddec4d1b).
The independent [discussion #4774](https://github.com/x402-foundation/x402/issues/4774)
separates these scopes. No endorsement is implied.

## Reproduce locally

From `deploy/cloudflare-worker/`, with Node 24 and the existing locked test dependencies:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node --test scripts/review-x402-delivery-recovery-scope.mjs
```

The diagnostic runs production `executeX402`, genuine local EIP-3009 signature
validation with temporary synthetic keys, and actual SQLite migrations through
the existing in-memory D1 test helper. It replaces `fetch` before each case;
facilitator, RPC and fulfillment are simulated, and unexpected destinations
never reach the network. It performs no on-chain or live HTTP payments.
Fresh keys, authorization nonces and receipt digests differ per run; only
equality within a run is asserted. No keys, signatures, addresses, transaction IDs
or raw settlement headers are printed. The output lines prefixed
`RECOVERY_SCOPE` contain sanitized counts, statuses and digest observations,
not replayable authorization material.

The diagnostic is explicit, not an automatic release or deployment check. Its
assertions protect stable replay/non-disclosure and count invariants; its
observations of unsupported profiles do not enforce today's exact status or
require duplicate settlement on a future opt-in identifier implementation.
A passing local diagnostic means only its assertions ran successfully.

## Observed behavior (synthetic, current implementation)

Measured against Agenda commit
[`f10342896b320b926a0e426a51b3bbbbac442a87`](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/f10342896b320b926a0e426a51b3bbbbac442a87).
The first six rows are **analogs**, not complete runs of the upstream vectors.

| Upstream scenario | Local observation | Scope boundary |
| --- | --- | --- |
| V6-01: dropped paid response / same authorization | Two exact retries returned identical artifact and decoded payment-response digests; one simulated settlement attempt, one handler start; zero fetch attempts on replay even with facilitator/RPC and fulfillment unavailable | Saved-credential recovery only; fixture-specific upstream receipt digest not satisfied |
| V6-02: fresh authorization with same ID | Same buyer's second, independently signed authorization returned a distinct result; two simulated settlements and two handler starts, original proof still recovered | No payment-identifier idempotency policy; don't present fresh authorization as a retry |
| V6-03: changed body / stale digest | Changed semantic body produced 409; formatting-only JSON recovered the original result; separately signed changed request was a new operation | Parsed JSON binding, not exact raw-body bytes or same-ID conflict under new authorization |
| V6-04: canonical equivalence / bound-field mutations | Path, method and query mutations returned 409, including query order; altered scheme, network, asset, amount or payTo returned 400; original replay unchanged | No 12-field canonical fingerprint or tenant/merchant/optional-profile coverage |
| V6-05: another identifier during pending and completed phases | Same authorization returned 503 while confirmation unavailable, without fresh challenge; after simulated confirmation and recovery, returning bytes remained stable; one settlement/handler before separate signed authorization, then two | Nonce-bound recovery, not declared payment-identifier timing profile |
| V6-06: buyer entitlement | Wrong signature/payer and transaction-only probes returned 400 without artifact or receipt; independently signed second payer's purchase distinct; original payer still recovered with saved proof | Credential possession is the measured access boundary; sponsor, tenant, identity-only and opaque-404 probes are not covered |
| Separate retention check | After 25h, saved proof returned 410 and cached ciphertext was cleared; no additional settlement/handler | No post-expiry content recovery or independently authenticated settlement-evidence-only recovery claim |

All seven local diagnostic cases passed. The reference upstream simulator
passed six of six, but a separate partial strict mapped observation at the same
upstream revision graded **0 pass, 6 fail, 0 undecided**: V6-01's actual stable
receipt digest differed from the vector's fixed synthetic receipt digest;
V6-02–06 were omitted and the evaluator marked them missing. No expected digest
was copied to force a pass, and the normative upstream output was not changed.
The local analogs above deliberately do not fill missing full-vector fields or
turn a partial observation into an upstream conformance assertion.

## Proposed opt-in compatibility design (not implemented)

1. Define an explicit opt-in extension and scope the idempotency key by a
   **verified** payer plus merchant/resource/tenant scope and payment identifier.
   A client-supplied ID is not an authorization or bearer credential.
2. Independently recompute the request-intent fingerprint across payment terms
   (scheme, network, asset, amount and payTo), method, route, application-level
   operation ID and body binding. Choose and publish exact-byte or clearly
   declared canonical semantics; never accept an asserted stale digest as proof.
3. Atomically persist the first scoped binding before execution or settlement.
   Same original signed proof recovers the same stored result. A fresh signed
   authorization for the same existing binding requires explicit review:
   default to conflict without settlement, unless an independently entitled,
   opt-in stored-answer profile is deliberately supported. Never imply that a
   fresh signature is needed for a pending ambiguous settlement.
4. Separately grade unauthorized disclosure, owner completion after another
   caller's failures, original recovery after another payer's authorized
   independent purchase, and stranger-attempt cost. Validate payer scope
   before consuming capacity. Do not return an artifact simply because an
   external user knows an ID or a public transaction hash.
5. Maintain distinct outcomes for retained-proof recovery, authenticated
   buyer-identity rediscovery, content integrity, settlement evidence without
   deliverable, unavailable facilitator, unavailable fulfillment and expiry.
   Buyer-identity rediscovery requires an authenticated account binding created
   before credentials were lost; an example should not invent that capability.
6. Only after those invariants and negative controls pass against the actual
   implementation should the extension be advertised. Run exact upstream vectors
   and report fixture-specific versus independently measured receipt equality
   separately; verify any real externally funded observation independently.
   Until then retain current proof-based behavior and never claim conformance.

No payment price, main runtime code, live settings, card or discovery
capabilities are changed by this diagnostic. A future change to payment
semantics requires separate review, migration, compatibility and security tests.
