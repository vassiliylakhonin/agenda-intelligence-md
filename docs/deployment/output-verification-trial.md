# Free first Output Verification evaluation

The subsequent [fleet trial extension](fleet-free-trials.md) adds `/v1/trial`
for all twelve products. Output retains this URL and its existing campaign
allowance; the 1,000/day ceiling is shared across the fleet.

The opt-in `OUTPUT_VERIFICATION_TRIAL=1` setting enables a separate REST trial
on the Output Verification deployment only. Paid REST/MCP/A2A paths retain
their admission rules and prices. Other profiles do not serve the trial.

`GET /v1/agent-output/trial` returns terms, a request-schema link and an
illustrative request. `POST /v1/agent-output/trial` accepts the same structured
claims, evidence and source excerpts as `/v1/agent-output/verification`, using
the exact same extractor, validator, evaluator and upstream provenance.
The trial performs a live evaluation of submitted redacted evidence. The
separate worked example remains a precomputed synthetic fixture.

## Browser correction and local review record

The answer form and the structured-claim form use the same network allowance.
Known exhaustion stops either form before another evaluation request. A refused
revision keeps the last completed result; free input validation checks the
currently selected form's contract (`review_answer` or `free_trial`). An unchanged
completed input is not automatically resubmitted.

The claim summary reports quote occurrence separately from unassessed meaning,
factual truth and source authenticity. Even a matching quote can accompany a
contradictory claim. A reviewer must check meaning, dates, units and qualifications.

Each form offers an explicit local JSON download after completion:

- `schema_version`: `output-review-record.v1`;
- `review_kind`: `answer_citations` or `structured_claims`;
- `completed_at`: the browser's local observation time in ISO format;
- `input`: the input associated with that completed response;
- `response`: the service response, retaining its existing verdict and scope;
- `scope`: the structural-check boundary and human-review requirement.

Later unsent edits and refused revisions do not replace this record. The download
includes the supplied source text; saving performs no upload, evaluation or
payment. It is a local review record, not an authenticated receipt or proof of
source authenticity. Page memory is cleared when the page is closed or reloaded;
download explicitly if the record is needed later.

## Response contract

- **200:** the normal verification response plus `trial`: terms,
  `attempt_consumed: true` and an explicit free-evaluation notice. Human review
  remains required. A result is not factual verification or permission to act.
- **400/413:** malformed, oversized or invalid input; no quota reservation.
  Payment or authorization headers and inline payment credentials are refused.
- **429:** `code: trial_exhausted`, explanatory `error`, and trial terms with the
  optional paid endpoint and price. This is a refusal, not a payment challenge.
- **503:** `trial_unavailable` for missing address/storage, or
  `trial_evaluation_failed` after a reserved evaluation fails. An evaluation
  failure consumes its reservation and never automatically requests payment.

Every POST response carries the existing UUID-only payment trace and attempt
headers. Responses are not cached. The existing 1 MiB JSON body limit applies.

## Limits and data

Ten attempts are reserved per hashed Cloudflare connecting address for this
trial campaign. Changing User-Agent, client labels, cookies or trace IDs does
not reset the allowance. Shared networks share the allowance; changing network
can change the quota identity. This is abuse control, not identity verification.
There is also a 1,000-attempt global UTC-day limit. One conditional D1 INSERT
checks both counts and reserves the attempt atomically. Missing or failed
storage never grants a free execution. Input validation precedes reservation.

The additive D1 table contains server-generated attempt UUIDs as reservation IDs, a SHA-256 network key
(using CALLER_HASH_SALT when configured), day and timestamp. It contains no
request text, source excerpts, wallet or raw IP. Unsalted or guessable address
hashes are not anonymization; this is private operational metadata. Reservations
persist to enforce the campaign allowance. Existing request telemetry and the
published privacy boundaries still apply. No new browser cookie or persistent
client identifier is introduced.

The free form never invokes checkout. An explicit separate paid action keeps
the existing payment confirmation and exact-request recovery. A page-local
trace links trial and optional paid attempts; it is neither a verified user
nor evidence of purchase.

## Measurement and experiment

Existing `request_received` and `request_validated` events use reason
`free_trial`. Successful free evaluations emit `preview_completed/free_trial`;
failures use bounded `preview_failed` reasons. They never emit payment_verified,
execution_completed, or a server paid execution ID. Normal usage and KV counters
record the completed domain check, with owner/probe exclusions preserved.
Vault already retains these existing preview stages and payment trace fields.

Review trial completion, within-window repeated domain fingerprints and
subsequent confirmed paid executions separately. Missing delivery, customer
identity and human usefulness remain unknown. The free-first cohort can test a
paid-entry barrier, but does not isolate price from wallet friction. No
conversion or usefulness improvement is established by shipping the trial.

## Release and rollback

Apply the additive migration to the existing payment database before enabling
the Worker setting; do not reset or modify existing payment records:

```sh
npx --yes wrangler@4.122.0 d1 execute agenda-fleet-payments \
  --env agent-output-verification --remote \
  --file migrations/0003_output_verification_trials.sql
```

Deploy the tested main commit through the existing protected Vizier gate.
Verify live terms, read-only availability, unchanged unpaid 402, and owner
exclusion. Exercise all ten attempts and the refused eleventh call against the
actual handler with local SQLite test storage. An exhausted production owner
network is not a reason to reset campaign reservations or payment records. Remove
`OUTPUT_VERIFICATION_TRIAL` or set it to `0` through the same deployment path
to disable the trial; preserve the table and existing paid records.

```sh
node --test test/output-trial.test.js
make verify-local
```


## Five-attempt campaign experiment (13 October 2026)

In that experiment, Output Verification offered five reserved attempts per network. The existing
campaign key and reservations are preserved: a network with two used attempts
has three remaining. The other eleven products then retained two attempts each. The current ten-attempt allowance supersedes this experiment without resetting reservations.
Terms, availability, landing copy, prices and OpenAPI use the serving profile's
limit. This is a campaign allowance, not a daily reset; the shared 1,000/day
ceiling and paid admission are unchanged.

A refused, invalid or failed retry preserves the last completed result and its
optional usefulness buttons. Feedback remains bound to that completed attempt,
not the refused retry. A new completed check replaces it. The result panel is
labeled “Last completed check”; failures before any completed check are labeled
“Request response”. Feedback is optional and contains no input or result.

Measure from the successful deployment time and version: D1 completions, new
versus repeated network fingerprints, network refusals, useful-next-step replies
and confirmed paid executions. Keep source discrepancies visible; more free
attempts alone do not establish usefulness or conversion.
