# @agenda-intelligence/client

TypeScript client for the Agenda Intelligence MD HTTP shell. Types are generated
from `schemas/v1`; CI regenerates and compares them against the contract.

Pinned to package version `1.27.3`.

## Start here

- **See a result without installing anything:** [one-claim review](https://output-verification.agendamcp.dpdns.org/#one-claim-review)
  shows a saved fictional example (draft: 120 participants; source: 102).
  Viewing it does not consume a trial attempt or require a wallet.
- **Run a local integration:** install this npm client and the separate Python
  HTTP shell using the example below. The client calls the shell; installing
  it alone does not start a server or run verification.
- **Try the hosted service:** follow the browser or A2A/MCP instructions below.
  The hosted service has separate access, trial and payment rules.

## First local Output Verification

Requires Node.js 18+ (global `fetch`) and Python 3.9+. Use a fresh development
directory. In one terminal, install the Python package and start the HTTP
shell:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install "agenda-intelligence-md==1.27.3"
.venv/bin/agenda-intelligence-http --host 127.0.0.1 --port 8080
```

This is a developer-only loopback instance; no account, model API key, wallet
or remote evidence retrieval is required. For a shared or remotely accessible
shell, configure an operator-issued bearer key and the
[HTTP API access controls](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/deployment/http-api.md#access-control)
before exposing it.

In a second terminal, install the client and run this self-contained
synthetic evidence check from a new npm project directory:

```sh
npm install @agenda-intelligence/client@1.27.3

node --input-type=module <<'JS'
import { AgendaIntelligenceClient } from "@agenda-intelligence/client";

const client = new AgendaIntelligenceClient({
  baseUrl: "http://127.0.0.1:8080",
  // Set only if your own shell requires an operator-issued bearer secret.
  apiKey: process.env.AGENDA_INTELLIGENCE_KEY,
});

await client.ready();

const result = await client.agentOutputVerification({
  topic: "Fictional product launch hand-off",
  claims: [
    {
      claim_id: "release-date",
      claim: "The fictional launch is planned for 15 October 2026.",
      support_level: "direct",
      evidence_ids: ["release-note"],
      supporting_quotes: [{
        evidence_id: "release-note",
        quote: "planned for 15 October 2026",
      }],
    },
    {
      claim_id: "customer-count",
      claim: "The fictional product has 100 paying customers.",
      support_level: "direct",
      evidence_ids: ["missing-sales-ledger"],
    },
  ],
  evidence: [
    {
      evidence_id: "release-note",
      source_type: "company_material",
      name: "Fictional release note",
      content: "The fictional launch is planned for 15 October 2026.",
    },
  ],
});

console.log(result.verdict);
console.log(result.evidence_gaps);
console.log(result.human_review_required);
JS
```

Expected: `block_unsafe_claims`, an evidence gap identifying
`missing-sales-ledger`, and `true` for human review. The gate checks the
supplied evidence structure and quote occurrence; it does not establish
factual truth, retrieve missing records or authorize an action.

If you already have an AI answer and retrieved chunks, the
[local Python/CLI answer review](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/integrations/rag-output.md#install-without-a-checkout)
is another no-wallet route and uses a different input/response contract.

## Hosted trial and next steps

The public [Output Verification page](https://output-verification.agendamcp.dpdns.org/#one-claim-review)
offers a saved example, an allowance check, and a form for a live trial.
For agent integrations, connect to
`https://output-verification.agendamcp.dpdns.org/mcp/agent`, discover its
tools and call `free_trial_status` with `{}` before trying `review_answer`
or `free_trial`. For A2A, read the
[agent card](https://output-verification.agendamcp.dpdns.org/.well-known/agent-card.json),
send the free-trial extension's `status_wire_request` first, then use its
[synthetic evaluation request](https://output-verification.agendamcp.dpdns.org/.well-known/examples/a2a-trial.json)
with fresh request and message IDs only if admitted. The status request
consumes no attempt.

The campaign offers 10 shared free attempts per network address per product;
shared daily service capacity also applies. Rerunning an evaluation consumes
another admitted attempt. Saved examples and the local shell are separate
from the hosted allowance. Consult the
[current access terms](https://output-verification.agendamcp.dpdns.org/terms#access)
and [operation prices](https://output-verification.agendamcp.dpdns.org/.well-known/x402)
before making a paid request. The hosted standard Output Verification
operation is listed at 0.01 USDC per admitted check on Base; payment is not
automatic and must be separately authorized against the actual challenge.
This client does not implement the hosted free-trial protocol or x402
settlement. Do not assume a bearer key or HTTP success proves payment, factual
truth or clearance.

Need a human reviewer rather than another automated check?
[Request a scoped donor-report evidence review](https://agendamcp.dpdns.org/work-with-vassiliy#donor-report-qa):
one draft, 10–20 agreed figures or claims and a discrepancy table, with scope
and pricing confirmed before work. Use redacted excerpts and do not send
confidential attachments in an initial inquiry.

## Errors and maintenance

Every call throws `AgendaIntelligenceError` on a non-2xx answer, carrying the
status, the `x-request-id` the shell echoed, and the parsed error body. `429`
throws the `RateLimitError` subclass with `retryAfterSeconds`; wait before a
deliberately authorized retry. Do not treat any failed request as a completed
evaluation.

`health()` and `ready()` answer without a key. `ready()` reports the access
policy the instance is enforcing, which is the fastest way to tell a
misconfigured deployment from a rejected key.

Do not edit `src/types.ts` or `src/client.ts`. Run
`python3 scripts/generate_ts_client.py` from the repository root.
