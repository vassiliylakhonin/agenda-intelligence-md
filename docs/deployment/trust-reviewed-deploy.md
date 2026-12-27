# Interaction Trust: reviewed strict redeployment

The current production Worker was last versioned through the Dashboard when
an existing Base RPC secret was added. The previous fleet deployment correctly
stopped on a Wrangler strict configuration conflict; the API itself remained
available. The diagnostic #758 subsequently verified ordinary bindings and
identified a secret-name allowlist mismatch. The owner's dashboard showed three
masked secret descriptors (including the Base RPC configuration), four resource
bindings, a production custom domain and one existing hourly cron. No secret
values were read.

The individual `interaction-trust` target now uses a narrowly scoped deployment
adapter, leaving the shared source TOML, Output Verification automatic deployment
workflow, and every other target untouched. It builds a private temporary
configuration that matches the reviewed custom domain, Worker preview settings,
service environment, database ID, observability and (only when explicitly
requested) the existing schedule. Local D1 migration metadata remains in the
source file and is omitted only from the temporary upload configuration.

The adapter requires the same protected workflow, exact owner account and
immutable clean main commit; it reuses the existing principal-signed Vizier
ALLOW gate, the deployment credential already configured in the protected
environment, and Wrangler `--strict`. Wrangler 4.176.0 is already pinned for
Output Verification. No credential changes, secret rotation, pricing changes,
change of grant scope or new permissions are implied. The adapter performs exact, bounded
GET checks of the reviewed Worker, schedule, one custom domain, absence of
ordinary routes, previews, binding descriptors (including the three masked
secret names) and observability before deployment and again after any attempted
deployment. Read failure, missing required fields, unexpected names or values,
or changed post-deployment metadata stops the workflow. The observed optional
observability fields are compared without inventing defaults. This is not an
atomic Cloudflare transaction; a post-deploy failure must not be reported as
success. It is not proof of secret values or all internal account settings.

The existing schedule is `17 * * * *`. A regular preserve dispatch omits cron
configuration and can still be rejected by strict mode if the Dashboard
configuration requires an explicit cron. The initial repair needs separate
owner authorization to choose `interaction-trust` and
`apply_cron_triggers=true`, **reasserting only the already-existing schedule**.
Wrangler may PUT that identical schedule; this is not a change in cadence. The
other targets keep their existing code paths. Do not broaden permissions or
disable strict mode if the exact checks fail. The existing fleet migration
step remains unchanged; the repair introduces no migration.

## Verification (no live transactions)

- Focused unit tests use fake Cloudflare metadata and reject missing or changed
  schedules, domain/preview/routes, unexpected secret descriptors, resources,
  compatibility and observability. They prove temporary file cleanup and
  protected individual dispatch constraints.
- Local offline characterization of Wrangler 4.176.0's real configuration
  parser and strict comparator passed the six known drift fields with a
  synthetic Dashboard fixture; six independent mutations were rejected.
  The exact existing cron was selected only in explicit reassert mode.
  Wrangler 4.122.0 still disagreed on the service descriptor's optional
  entrypoint field. This is an offline fixture result, not a live full
  configuration comparison or proof that a future deployment succeeds. To reproduce
  with the already-installed, official pinned package, run from the Worker
  directory: `CI=1 WRANGLER_SEND_METRICS=false node scripts/review-trust-strict-config.cjs . /path/to/wrangler`.
  Worker tests passed 1,802/1,802 on Node 24.24.0 and Node 26.5.0.

A live deployment is **not** part of this PR. Review CI and obtain the owner's
separate approval before merge/dispatch. Verify the resulting public health,
version, discovery, and an unsigned HTTP 402 request; do not spend funds or
change pricing to check deployment.
