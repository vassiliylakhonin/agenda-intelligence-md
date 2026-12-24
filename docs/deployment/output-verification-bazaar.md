# Output Verification: x402 Bazaar discovery

The canonical, paid HTTP POST endpoint at
`https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification`
advertises a Bazaar v2 discovery object in its base64 `PAYMENT-REQUIRED` header.
This is limited to the exact canonical URL and POST method, when the existing
standard x402 challenge is emitted. Other hosts, aliases, query-bearing URLs,
MCP/A2A, nonempty invalid inputs and legacy payment responses are unchanged. The example
is fictional, static, and not derived from the caller's evidence. Its output
shows selected representative result fields, not a full response.

The discovery data follows the
[x402 Bazaar specification](https://github.com/x402-foundation/x402/blob/main/specs/extensions/bazaar.md).
The existing Base USDC price, merchant recipient, exact-request admission,
PayAI facilitator, settlement/replay validation and privacy boundary are
unchanged. An unauthenticated canonical POST with no bytes or an empty JSON
object now returns a quote only, without evaluation or consuming a trial.
Malformed bodies and invalid authenticated/payment-bearing requests are still
rejected. The quote does not authorize payment.

[PayAI Bazaar](https://docs.payai.network/x402/facilitators/bazaar) requires a
successful settlement to first list POST resources. Only the existing
canonical settlement call carries the locally generated public resource and
Bazaar extension; verification and other routes retain the prior envelope.
No caller-provided metadata, claims, evidence or result contents are forwarded.
No first settlement is generated here. A successful local probe does not prove
catalog listing.

[Agentic Market seller setup](https://agentic.market/validate/setup/prompt)
states that Coinbase's catalog requires a first successful CDP facilitator
verify and settle. The current PayAI integration is intentionally not switched
to CDP here. A separate reviewed integration would be required to evaluate
that requirement; do not infer Coinbase listing, change facilitators or
generate a payment on the basis of this patch. The [CDP validator](https://docs.cdp.coinbase.com/api-reference/v2/rest-api/x402-facilitator/validate-x402-endpoint) is read-only; a successful live check can only be attempted after an authorized deployment. No deployment or paid call is
needed to run the local tests.

Offline:
```sh
cd deploy/cloudflare-worker
node --test test/output-verification-bazaar.test.js test/x402-v2.test.js test/x402-official-client.test.js
```

## Agent402 manifest discovery

The [Agent402 seller format](https://agent402.tools/sell) reads
`resources[]` at `/.well-known/x402` (or certain named alternative arrays).
The canonical Output Verification manifest adds exactly one same-origin HTTP
POST resource with the existing standard x402 `accepts` data. The operation
price remains sourced from the existing published offer and the common
`x402Requirements` builder. Other profiles, free configurations and host
aliases do not advertise a resource. The existing `offers[]`, legacy pricing
and payment contracts remain intact; use the exact endpoint's current 402
before authorizing payment. The optional Bazaar input/output example stays
in the 402, not duplicated in this manifest.

The compatibility test models the published parser contract rather than
claiming access to Agent402's internal crawler. This is not a seller
registration, payment, live listing or proof of actual sales.

## Additional specialist allowlist (draft)

Interaction Trust and Gulf each declare one exact canonical REST POST:

- `https://interaction-trust.agendamcp.dpdns.org/v1/agentic-interaction/trust`
- `https://gulf-maritime-exposure.agendamcp.dpdns.org/v1/gulf-maritime/exposure`

Each uses the existing USD Coin / Base $0.01 requirement. Empty anonymous
POSTs return quote-only metadata, not an evaluation, and authenticated or
payment-bearing invalid requests remain rejected. A configured Interaction
Trust bearer key still blocks unauthorized callers; the paid route is not
advertised in the marketplace resource manifest when such a key is required.

Bazaar examples come from the precomputed synthetic fixtures tested by the
existing local generators. They are not live sanctions screening, identity
verification, transaction authorization or maritime clearance. Only these
public static examples and metadata accompany a successful evaluation's
settlement request; no client-supplied data or metadata is forwarded. Other
routes and profiles retain their existing contracts. Production deployments
and marketplace registration require separate approval.

## Market Entry and Critical Minerals (draft)

Add two same-origin paid REST routes to the existing canonical allowlist:

- `https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org/v1/market-entry/readiness`
- `https://critical-minerals-due-diligence.agendamcp.dpdns.org/v1/critical-minerals/due-diligence`

Each uses the existing $0.01 native Base USDC quote and the corresponding
published tool offer. Market Entry's published tool name
`kazakhstan_market_entry_readiness` is explicitly mapped to its deployment
profile `market_entry_readiness`; no pricing or tool names change. The
examples are saved fictional evidence dossiers, checked against offline
handlers; they do not attest real supplier, assay, sanctions, legal or
investment clearance. Empty unsigned probes are quote-only. Other routes,
authorization, payment verification, single-use settlement/recovery and
previous discovery metadata are unchanged. No deployment or listing is
authorized by this draft.

## CIS, Dual Use and Escrow (dependent draft)

Add three exact canonical paid REST routes only:

- `https://cis-secondary-sanctions.agendamcp.dpdns.org/v1/cis-secondary-sanctions/exposure` ($0.01)
- `https://dual-use-technology-export.agendamcp.dpdns.org/v1/dual-use/technology-export` ($0.01)
- `https://m2m-escrow-arbiter.agendamcp.dpdns.org/v1/m2m-escrow/evaluate-dispute` ($0.05)

The manifest uses the existing offer names and price builder, not new
pricing. Empty anonymous POSTs quote only, and the existing configured CIS
bearer requirement suppresses the public paid resource and rejects unauthenticated
evaluation. Live source freshness, coverage, HOLD behavior and screening
rules are untouched. Dual Use is documentary evidence review, not a license
or operational export instruction. Escrow is a paid read-only evidence
evaluation; the synthetic response explicitly reports
`settlement_authorized:false`, `authorization_granted:false` and
`human_review_required:true`. No escrow funds are moved, no payout is
authorized, and service fee settlement/recovery behavior is unchanged.

All examples are precomputed fictional evidence, not buyer data or live
clearance. Existing paid REST routes, batch, other aliases, free MCP and
separate authorization workflows are not newly advertised. This draft
depends on the preceding Market Entry/Critical Minerals discovery change;
do not merge or deploy either based on this document.
