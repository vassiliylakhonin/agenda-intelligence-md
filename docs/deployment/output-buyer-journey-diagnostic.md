# Output Verification: buyer discovery and first-call diagnostic

Scope: metadata and offline tests only. The worker's evaluation, admission,
payment, rate limits, authentication and authorization contracts are unchanged.
No external agent is invoked, no on-chain payment is signed, and no production
deployment is performed by this diagnostic.

## Observed discovery baseline (2027-01-02)

The public AgentBazaar read-only search was queried with `format=json&limit=5`.
These are point observations, not measurements of organic buyer demand or
claims about the platform's internal ranking:

| Need | Observed Output position |
| --- | --- |
| verify citations in an AI-generated report against supplied source excerpts | not in first 5 |
| check an AI-generated answer for quote mismatches and missing citations | not in first 5 |
| check that a report number matches a source excerpt | not in first 5 |
| Agent Output Verification | not in first 5 |

The same platform returned Vizier first for the separate signed agent permission
query; that service is outside the scope of this patch. An independently paid
REST test and x402 List's protocol checks are evidence of compatibility, not of
repeat organic purchases. A card/health/probe request is not a purchase.

## Proposed improvement

* Lead with report citation, quote, and supplied-evidence review rather than the
  saved fictional example. Keep human review and the factuality limitation in
  the short description; describe optional numerical checks as `review_answer`.
* Lead the first Output skill with the actual evaluation contract. Keep exact
  saved-demo and setup commands executable as before. Ordinary task intents are
  not new callable free-text evaluation commands.
* The existing MCP envelope, raw REST example and x402 offer remain unchanged.
  Free status/preflight/demos must not count as an evaluation. A valid unpaid
  standard evaluation yields a separate payment challenge; never pay or retry
  automatically. Confirm the actual current quote and required admission first.

The design is informed by the official [MCP tools specification](https://modelcontextprotocol.io/specification/2025-11-25/server/tools),
[x402 Bazaar extension](https://github.com/x402-foundation/x402/blob/main/specs/extensions/bazaar.md),
and research on [metadata selection](https://arxiv.org/abs/2610.14334) and
[description quality](https://arxiv.org/abs/2602.14878). These do not establish
that this wording will improve actual ranking or payment conversion.

## Reproducible offline cases

Run from `deploy/cloudflare-worker`:

```sh
node --test test/output-buyer-journey.test.js
```

30 fixed synthetic scenarios exercise the same in-process Worker entry point
used by MCP, REST and A2A. Twelve compact reviews validate inputs and structured
results against the advertised tool schemas; ten invalid inputs are refused
without consuming an attempt; eight setup/admission cases distinguish saved
examples, ordinary text, raw JSON and payment challenge. The test disables
network access through its fetch guard and uses an in-memory SQLite ledger.
Confirmed findings include a real preflight limitation: duplicate source IDs
and more than 200 nonempty lines are accepted by schema-only validation but
refused by runtime validation before admission. Do not interpret schema success
as complete runtime acceptance; send unique IDs and at most 200 lines.
No capability to process private documents, retrieve sources, assess semantic
support/factuality, or authorize action is added.

## Measure only after a separately approved deployment

Repeat the frozen four searches and report rank/absence, using the timestamp
and catalog snapshot. Then separately track external candidate requests,
schema-valid submissions, completed trials, confirmed paid deliveries and
repeat buyers, excluding owner, probes and replayed results. Preserve partial
coverage and unknown attribution. Zero/low counts are inconclusive; no synthetic
evaluation or self-funded settlement may be labeled a buyer. Do not change
pricing, scope or security based on ranking alone.
