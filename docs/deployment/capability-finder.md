# Capability finder and missing-capability experiment

The canonical Agenda hub exposes a free selection surface:

- `/find-capability`: human-facing operation chooser, synthetic examples, input contracts and published standard evaluation prices.
- `GET /find-capability.json`: published primary operations and lookup contract.
- `POST /find-capability.json`: lookup an exact tool name, not a free-text question. For example (after deployment):

  ```sh
  curl -sS https://agendamcp.dpdns.org/find-capability.json \
    -H 'Content-Type: application/json' \
    -d '{"operation":"agent_output_verification"}'
  ```

A primary match includes task, expected result, preparation, the serving host,
input schema, example, machine contract and pricing confirmation URL. Exact
secondary operations named in the fleet directory return the corresponding
contract links. Inspect the serving host for actual availability, admission
and price; the directory is not a live health check. An unmatched identifier
returns `no_match`, not a claim that no external service provides the operation.
Neither lookup nor operation selection performs an evaluation, consumes a
trial, signs or sends a payment, records demand, or calls another provider.

Only the separate missing-capability form (explicit “None of these fit” and
consent) submits the existing `POST /v1/request-capability`. An agent must
deliberately make that separate request after inspecting its GET contract.
Describe the missing operation and non-sensitive intended output; do not send
documents, credentials, identities, personal data or payment material. The new
form does not collect contact details or callback URLs. Existing intake limits
(5/hour per address, 100/day fleet-wide) and 90-day retention apply. Submitted
requests are prospective, not guaranteed work or paid orders.

## Operator review

Continue the existing authenticated daily capability-request collection. Do
not count page views, GET discovery, JSON lookups, verification probes, or
owner synthetic traffic as missing-capability demand. Treat self-declared
caller classification, frequency and budget as unverified signals, not buyer
identity or purchase intent. Deduplicate repeated text and consider whether
the requested deliverable is actually missing before building anything.
Review clusters of concrete output, input format, frequency, and optional
indicative budget. Prioritize recurring feasible jobs that can be delivered
with evidence review and explicit user approval. Measure actual independently
paid delivery separately from requests.

## Safety and rollout

No changes to pricing, payment engine, evaluator, quota, worker count, or
intake storage. The new lookup/page/scripts are served only on the canonical
Agenda hub, with no automatic forwarding, callback or execution. The homepage,
AI catalog, sitemap and llms guide link them. Existing specialists only gain
honest links to the hub when subsequently deployed; no route is exposed on
specialist hosts.

Local tests exercise the real request entry point, exact primary and secondary
matches, false-match prevention, invalid input, payment rejection, canonical
scope, discovery, browser consent and owner synthetic non-storage through the
existing intake handler. They do not establish purchases, live availability,
or organic demand. Hold deployment until separately approved and verified.
