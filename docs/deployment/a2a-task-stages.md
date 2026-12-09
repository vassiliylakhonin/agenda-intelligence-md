# A2A response-stage observations

Known hosted SendMessage execution, catalogue setup and native-trial dispatches
add `metadata.task_progress` to their task result:

```json
{
  "version": 1,
  "stage": "routing",
  "evaluation_performed": false,
  "scope": "response_stage_only",
  "human_review_required": true
}
```

| Stage | Meaning | evaluation_performed |
|---|---|---|
| setup | Read-only catalogue, trial status/feedback or utility response | false |
| routing | Orientation or next-step plan only | false |
| input_required | Execution asks for missing input | false |
| evaluation_completed | A known evaluation dispatch completed | true |
| failed | Instrumented dispatch failed/refused | null |
| unmeasured | Dispatch does not establish an evaluation stage | null |

The stamp is server-derived, never copied from caller metadata or inferred from
HTTP 200. A completed evaluation can still report adverse findings, REVIEW or
BLOCK. It is not factual truth, action authorization, payment or human acceptance.

Each instrumented response emits one `agenda_intelligence_a2a_funnel` event with
`event_version=7`, `step=a2a_task_stage`, `task_stage_version=1`, finite
`agent_profile`, `a2a_stage`, matching `evaluation_performed` and `http_status`.
Existing origin/owner/probe classification remains separate. No task IDs,
filenames, excerpts, input text or findings are added to the stage event.
Telemetry failure cannot change admission or cause an evaluation retry.

Coverage is a lower bound: authentication, malformed protocol, quotas/payment
admission before dispatch and some storage failures may have no stage event.
GetTask replays do not emit another event for a prior evaluation. Missing legacy
instrumentation stays unmeasured; old HTTP successes are never backfilled into
evaluations. Event counts are not unique people, tasks or conversion. Keep stage
counts separate from usage, payments and durable trial-completion reconciliation.
Existing request schemas, admission and response outcome contracts remain intact.

## Opt-in A2A first-result journey

`trace_id` is a request identifier, not a user identifier. When no valid
caller trace was supplied, one server-generated identifier is reused throughout
the HTTP request, including catalogue/trial response metadata and stage logs.
A new request without a caller trace gets a new identifier.

To measure the optional first-result journey, a native client may generate a
fresh random UUIDv4, then send the same `X-Agenda-Journey-Id` header on the Agent
Card GET, `Show input requirements` A2A request, and first evaluation request on
the same origin/product. Do not use an account ID, IP, email, fingerprint,
deterministic identifier, or credential; discard the UUID after that journey.
This header is separate from `X-Trace-Id`; it never affects admission,
authentication or the result. The same optional header is allowed by the public browser preflight; never persist it as a browser or customer ID.

The Worker records only a scoped digest, not this header's raw value.
Version 1 divides tags by host, product and UTC day. Its only journey stages
are card discovery, read-only requirements and an observed genuine completed
evaluation (excluding native trial replays). One-tag ordering can be calculated
offline by running `node scripts/summarize-a2a-journeys.js events.json` from
`deploy/cloudflare-worker` with a private authorized JSON array of flattened
Worker event objects. Never publish that input file. The script emits counts
only, requires a card → requirements → completed sequence in 30 minutes,
deduplicates the tag, splits owner tests/probes/external candidates/unknown and
rejects mixed classifications. No existing Vault rollups automatically consume
these new fields. A traffic label can be self-declared; even an ordered external
tag is not a person, customer, payment or proof of adoption. Missing or untagged
journeys remain unlinked, not zero conversions.
