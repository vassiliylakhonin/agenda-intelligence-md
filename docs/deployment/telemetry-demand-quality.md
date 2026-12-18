# Demand measurement and request diagnostics

This additive update preserves endpoints, required inputs, prices, payment
proof/binding rules, execution/replay behavior and JSON-RPC error codes. It
improves measurement and recovery from malformed inputs; it grants no new
payment or execution privileges. The vault companion documents aggregate rules
in `docs/demand-quality.md`.

## Maintainer checks

Maintainers and their assistants must label every live fleet request with
`X-Client-Id: agenda-owner-<purpose>`, including tests that otherwise reproduce
an external user's HTTP, MCP or A2A path. Preserve the official client's normal
User-Agent and existing authentication, quota and payment behavior. Browser
practice uses `?owner_test=1`. An unlabelled generic HTTP client cannot be
identified automatically as ours.

This is a maintainer-only convention: do not put an owner marker in public SDK
defaults, ordinary quickstarts or real customers' requests. Self-declared
purpose is neither authentication nor independent adoption. Historical owner
feedback belongs in an exact-event analytical overlay in the private archive;
do not rewrite source logs or classify neighbouring calls by time alone.

## Shipment and eCMR contact intent

In Workers Observability, select `agenda-intelligence-a2a` and count
`event = agenda_portfolio_engagement` by `entry` and `action` over the same
time window. For `shipment`, compare `shipment_case_view` with
`shipment_review_email_click`; for `ecmr`, compare `ecmr_case_view` with
`ecmr_review_email_click`. These are page views and mail-link activations,
not unique people, messages sent, leads, or revenue. Read actual inbound
emails separately (subjects begin `Shipment quote review` or
`eCMR handoff review`); do not infer a click-to-email match.

For a live smoke test, open the case with `?owner_test=1` (or append
`&owner_test=1` for the Chinese shipment view), then activate the review link
without sending the draft. The case view and click should appear under
`agenda_portfolio_engagement_test` with `source = owner_test`; the shipment
language switch preserves this flag but no arbitrary query values. This flag
does not exclude page views from the separate Cloudflare Web Analytics product.
Automation with `navigator.webdriver` and privacy opt-outs intentionally
does not emit. The event payload has only bounded action, source and entry;
do not log email details, cargo facts or the raw URL.

## Worker event contract

| Source | Version | Additions |
| --- | --- | --- |
| Usage (`agenda_intelligence_a2a_usage`) | 10 | `usage_category`, `authentication_status`, classification v5. |
| Payment (`agenda_intelligence_payment`) | 5 | `request_validated`, `failure_family`, `authentication_status`, bounded `input_diagnostics` and `client_surface`, classification v5. |
| Funnel (`agenda_intelligence_a2a_funnel`) | 4 | Additive classification v5; event shape otherwise retained. |

Hosted MCP discovery adds funnel v5 events for the actual parsed `initialize`,
`server/discover` and `tools/list` responses. Steps are `mcp_initialize`,
`mcp_server_discover` and `mcp_tools_list`, with `request_kind: mcp_discovery`,
bounded `mcp_method`, `rpc_outcome` (`success` or `protocol_error`), known
`rpc_error_code` or null, serving `agent_profile` and `tool_count` for successful
listing only. Existing operational caller classification/hash fields are reused.
ClientInfo, JSON-RPC IDs, request bodies and caller-provided protocol strings
are not added. Telemetry failure does not change the discovery response.
Discovery stays open and grants no evaluation or payment access. Tool usage and
payment admission retain their existing sources; HTTP 402 is not a completion.
The vault reports these observations separately from GET discovery, preserving
owner exclusions, event order, host scope and unavailable historical coverage.
The scheduled owner MCP monitor adds `X-Client-Id: agenda-owner-mcp-monitor`
to SDK and raw urllib discovery while preserving their normal User-Agent.
That spoofable purpose marker changes classification only, never access.

## Schema preflight observations

Actual POST `/v1/validate-input` and parsed hosted MCP `tools/call` for
`validate_input` record funnel v6 with `step: input_validation`. Operational
metadata is finite: `validation_transport` (`http`/`mcp`), `validation_outcome`
(`valid`/`invalid`/`rejected`), `validation_reason`, the serving `agent_profile`
and an allowlisted `validation_tool` or null, with `validation_target_kind`
(`evaluation`/`utility`/`unknown`). All carry
`evaluation_performed: false` and `attempt_consumed: false`.

Valid and invalid shapes use `schema_valid` and `schema_mismatch`. Refusals use
`invalid_validation_request`, `unknown_validation_tool`,
`validation_body_too_large`, `validation_complexity_limit`,
`invalid_validation_json`, `unauthorized`, `payment_not_applicable` or
`protocol_rejected`. Unknown tool names become null. Validator findings, input
field names, arguments, documents, protocol request IDs and evidence digests
are not added. Existing operational caller metadata remains unchanged.
Malformed MCP envelopes that cannot be identified as `validate_input` are not
invented as preflight attempts. GET/OPTIONS are not validation attempts.

Telemetry failures never change the real response. Preflight still performs no
evaluation, payment verification, usage/KV write or trial reservation. No
public schema or client changes are required. The telemetry event version
changes independently of the service/package version.

The private vault reports outcomes separately for owner/probe, candidate and
unknown callers. It counts same-host/profile/caller pairs with a valid evaluation-tool preflight and a later completed
domain evaluation within 30 minutes inside the same UTC day. This bounded
sequence is not the same input, unique people, usefulness or causal conversion;
shared or spoofed fingerprints can join unrelated requests. Missing usage
sources leave linkage null; absent historical preflight instrumentation stays
unmeasured. 402, catalog lookups and runtime failures are not evaluations.

`usage_category` is `catalog` for a nonempty normalized module list containing
only `fleet_directory` / `decision_policies_list`, `domain` for other nonempty
lists, or `unclassified` for no modules. Categories do not assert outcome or
usefulness. Raw module names and existing outcomes remain available.

`authentication_status` is `deployment_key_validated` only when a configured
production key for the serving profile matches the existing Bearer or
X-Production-Key gate. Open deployments, user agents and claimed origin headers
remain `unverified`. `origin_verification` remains unverified: a shared access
key establishes access, not independent customer identity. No key is logged.

`request_validated` is emitted after the existing paid-operation input checks
and before payment admission. Free catalog calls and heartbeats do not become
paid attempts. Free bankability previews may validate but are still previews,
not paid executions. Payment/header refusals and quota behavior are unchanged.

`failure_family` is bounded to input validation, payment admission, trial admission or execution
failure; non-failure stages carry null. Input categories also include
`invalid_json` and `body_too_large`. Malformed/over-limit paid-candidate bodies
now emit `request_received` and `payment_rejected` with one server attempt UUID.
Request bodies, outputs, wallet data, signatures and validator error text are
not added to telemetry. No customer/revenue assertion is inferred from stages.

Free-trial refusals before evaluation (`trial_exhausted`, `trial_unavailable`,
`trial_credentials_not_applicable`) use `trial_admission`; evaluator and receipt
write failures remain `execution`. Additive v4 `trial_limit_reason` is non-null
only for exhausted admission and is bounded to `network_allowance_exhausted`
or `daily_capacity_exhausted`. Reports classify old refusals from stage/reason
without changing raw events; missing historical quota detail stays unmeasured.

HTTP 429 preserves `code: trial_exhausted` and adds `trial.limit_reason` and
`trial.attempt_consumed: false`. Network allowance is ten attempts per eligible product
for the campaign, shared by a network, with no daily reset or Retry-After.
Daily capacity adds `trial.retry_after_seconds` and the matching `Retry-After`
header until the next UTC midnight. Quotas, prices and explicit paid actions
are unchanged; one transactional D1 batch identifies the reason and reserves.

## Error and correlation contract

HTTP 400 `invalid_paid_request` retains existing fields and adds bounded
`validation: {category, error_count}` and a `request_hint`:

- REST: schema path, required fields and the endpoint's illustrative example.
- MCP: the published `tools/list` inputSchema, required fields, protocol header
  and its illustrative example arguments wrapped in `tools/call`. Tools needing
  a real receipt have no fabricated example.
- A2A: the serving profile's AgentCard example and matching version headers.

Hints describe input shape; illustrative evidence must be replaced by actual
supplied evidence. Following a valid hint may yield 402. It does not bypass
payment or validate downstream usefulness. Malformed JSON keeps JSON-RPC
`-32700`; structured MCP input refusals keep `-32602`.

Responses for observed paid attempts expose both `X-Payment-Trace-Id` and
`X-Payment-Attempt-Id` through CORS. The former can be client-declared and reused
for correction/retry; the latter is server-generated for each HTTP attempt.
Neither is a customer or paid execution ID. Server `execution_id` remains tied
to the payment binding and is retained on replay.

The REST test console propagates `?owner_test=1` as the existing owner-manual
header, reuses the response trace while correcting input, and clears it after
success. The bankability console does the same for every screen request,
including the free screen it auto-runs on page load: a browser visit to
`/corridor-bankability?owner_test=1` labels that automatic request
`X-Client-Id: agenda-owner-manual`, so UI verification stops consuming
"external" previews. This browser trace is page-local, with no cookie or
persistent store.
Shared telemetry headers are sent only to the same origin. Named
`owner-feedback-synthetic/` and `Agenda-Fleet-Site-Verification/` clients are
consistently excluded as owner synthetic tests. Labels are spoofable purpose
signals and never waive payment.

First-party browser helpers also send `X-Agenda-Client-Surface: web-console-v1`
only to their own origin. Payment v5 events add `client_surface` with exactly
`web_console_claim` for that value, or `unclaimed` for absent/other values.
Arbitrary header values are discarded. This spoofable claim distinguishes
future declared UI requests for diagnosis; it does not identify or verify a
sender, change caller hashes/classification, authenticate a request, reserve a
trial, or waive payment. Older events lacking the field remain unmeasured;
neither absence nor `unclaimed` proves that a request came from an external user.
No body, raw header or persistent browser identifier is added. Historical
malformed A2A inputs cannot be attributed retroactively from this addition.

The Output one-claim form additionally claims `X-Agenda-Review-Flow:
one-claim-v1` only on that submission. Additive payment v5 `review_flow` is
`one_claim_claim` for that value on the Output profile, or `unclaimed` otherwise.
The advanced editor does not inherit this label; arbitrary values are discarded.
Historical absence remains unmeasured. This spoofable flow label is not user
identity, verified body provenance, human participation or evidence of benefit;
owner exclusions and admission remain unchanged.

## Five-session pilot protocol (prepared, not run)

Use one real workflow: review an agent's proposed reporting answer against its
actual supplied excerpts with Output Verification, before a human publishes it.
Recruitment, consent and actual sessions must be performed separately; no
messages, real payments or pilot participants are created by this code change.

1. Before starting, select five sessions over seven days and fix the task type,
   rubric and comparison method. Use distinct consenting participants or mark
   repeats explicitly; do not infer identities from fingerprints.
2. For each task, have the reviewer first assess the original answer using the
   same evidence. Record review minutes and confirmed issues before inspecting
   the service response. Counterbalance order or use a second reviewer when
   comparing assisted/unassisted review to reduce learning bias.
3. Send that exact request using the published input contract. Preserve the
   error, correction, trace and attempt sequence privately. For paid operation,
   use the existing explicit payment and recovery client; a 402 is an admission
   result, not a failed wallet purchase. Owner practice sessions use owner_test
   and are excluded from candidate adoption.
4. Have a human mark each finding as useful, false hold or unresolved, and record
   the corrected answer, review time and whether any finding changed the work.
   Keep private input/outputs outside public telemetry aggregates.
5. Revisit the same task with the participant on a later day; record voluntary
   repeat use directly. Count request shape correction, known domain outcomes
   and server-witnessed paid completion separately from human-assessed benefit.

Use this record per session; absent values stay null, not zero:

```json
{
  "session_label": null,
  "consent_recorded": null,
  "utc_date": null,
  "workflow": "report-answer-evidence-review",
  "owner_practice": null,
  "input_admitted": null,
  "domain_outcome_observed": null,
  "paid_completion_observed": null,
  "human_confirmed_useful_findings": null,
  "human_confirmed_false_holds": null,
  "review_minutes_before": null,
  "review_minutes_assisted": null,
  "finding_changed_output": null,
  "voluntary_repeat_session": null
}
```

After five sessions, inspect cases, not a statistical conversion estimate. If
input recovery fails, fix onboarding first. If admitted results do not improve
the human-reviewed task, revise the workflow/value proposition before buying
traffic. These are prospective decision rules, not measured traction.

## Verification and rollout

`make verify-local` covers existing Python/runtime contracts and Worker tests.
New fixtures cover malformed/oversized JSON, REST/MCP/A2A correction hints,
configured authentication, owner exclusion and browser correction traces. The
vault accepts payment v3/v4 together; missing old authentication and validation
measurements stay unmeasured. Deploy via the existing fleet deployment gate and
then inspect version coverage in the next archive. Production deploy and the
real-user pilot are separate from creating this tested patch.

## Provider-to-contact measurement

`resources/list` on Agenda Root records `mcp_resources_list` after a successful
parsed response with a bounded resource count and `provider_listed` boolean.
`resources/read` records `mcp_provider_read` only when the server actually
returns the public provider resource. Refused reads, other resources and
specialist workers do not produce provider-read events. No resource text,
caller URI, payload, credentials or new identifier is collected; existing
funnel caller classification is reused. Opening a list is not reading a
profile, reading a profile is not contacting the author.

The provider resource retains its canonical contact URL and additionally
offers the optional fixed `?src=mcp_provider#contact` referral link. It
identifies a declared source, not a person/session: the browser may discard
the tag, and anyone may reuse it. Portfolio contact actions now additionally
separate programme/MEL, donor-report, sanctions-feed and bank readiness
email links; the browser still honors opt-outs and never logs email contents.

The private read-only operator summary is
`node scripts/commercial-funnel.js 24` in the Worker directory, using only
`CF_ACCOUNT_ID` and an existing read-only `AGENDA_OBSERVABILITY_TOKEN`.
It separates successful MCP listings, provider reads, external-candidate
domain completions (known outcome and non-probe caller), synthetic shipment
demo completions, portfolio visits, contact-link clicks, and email-link
activations. The demo is synthetic even when invoked by a non-owner. The
rollup does not join caller identifiers, print raw logs, count HTTP 402 as
evaluation, or treat links or requests as orders. It reads three distinct
event populations; no click-to-read or click-to-mail identity is claimed.
Capped or sampled windows are split, and remaining incomplete coverage is
explicitly labelled. Historical events before instrumentation are not
backfilled; absence is not proof of no usage. Actual inquiries and revenue
need independent verification. Existing Vizier-specific events remain
separate from the Agenda rollup.
