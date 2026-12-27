# Middle Corridor and CIS: observation before any rollout

PR #761 adds a scoped Middle Corridor REST x402 discovery route and tests the
CIS contract. Passing source tests is not a reason to change production Worker
settings. This diagnostic is a separate, manual-only, single-worker observation.
It is not deployment authorization, and does not stage or activate anything.

## Why not dispatch the existing fleet deployment?

The generic individual Middle/CIS deployment currently goes through the shared
D1 migration job and a deploy command; preserving cron in a configuration file
is not proof that a CLI never writes live triggers. The Gulf version-only path
works with an explicitly reviewed metadata shape, but is **not** interchangeable
with either target here.

- Middle Corridor uses `src/middle-corridor-entry.js` and additionally binds
  `CORRIDOR_SANCTIONS_LOOKUP` to the named `CisSnapshotLookup` entrypoint.
- CIS uses `src/cis-entry.js`, the actual named entrypoint, and a static
  `SNAPSHOT_ASSETS` binding. The public snapshot URL is a distinct route, not
  another custom domain. The existing snapshot hold and routing behavior must
  remain unchanged. A snapshot refresh can race a staged version.
- The currently reviewed dashboard shape differs: CIS has traces enabled,
  Middle Corridor does not. A visible next scheduled time is not an exact
  Cloudflare cron expression.

## Observe only after explicit owner approval

The new `Middle Corridor / CIS metadata observation (manual, GET only)`
workflow is not called by push or pull request. On reviewed `main`, dispatch it
with the exact reviewed SHA and **one** choice, `middle-corridor` or
`cis-secondary`. It requires the existing protected production environment
approval. It uses that environment's existing Cloudflare credentials for fixed
GET requests only, because the existing Trust-specific read token is not
assumed to authorize these two Workers. Do not create or broaden a token, change
any secret, rerun a denied job blindly, or dispatch a deploy workflow to obtain
metadata. If the read is denied, stop and use an authorized read-only observation
instead.

The offline verify job checks the exact immutable source and runs fixtures.
The read job repeats the SHA and script/config digest checks before credential
use; it never runs Wrangler or deploy code. The probe makes no write requests,
follows no redirects or callbacks, logs no credential or raw API response,
and uses the version UUID only after validating it. It outputs fixed assertions
and classifications about:

- active deployment and latest version consistency, sampled before and after
  the observations;
- schedule shape (none, precisely the already familiar hourly-at-17 expression,
  or unreviewed); no scheduling change;
- exact expected custom domains and CIS snapshot route representation;
- Worker subdomain/preview, observability, compatibility, and whether pinned
  Wrangler 4.176.0 would reconcile non-versioned grouping tags (without
  printing any other tag values);
- plain/resource descriptors from committed config, reviewed masked secret
  descriptor shapes, named lookup binding, named snapshot export, and EU hold.

When observation stops, a fixed stage and failure category identify the local input,
remote endpoint or deployment-state check and distinguish credential input, HTTP
authorization/availability, malformed HTTP/JSON/envelope/schema, and transport
failures. HTTP error bodies are not read or logged. No call is retried.

The [legacy Cloudflare versions-list contract](https://developers.cloudflare.com/api/workers/legacy/scripts/versions/methods/list/) permits structured informational messages in the success envelope. Only that exact fixed endpoint accepts a nonempty documented message array: success must be true, errors empty, and the result must still contain exactly one item with a valid UUID. Undocumented, missing or malformed fields still stop the observation. Fixed boolean envelope shape flags identify failed predicates and whether notices were present; no message text, URL, pointer, code, result value, or identifier is exposed. A successful observation remains non-authorizing; a notice is not proof that an eventual rollout is safe.

The fixed metadata observation accepts the explicitly present pair `errors: null` and `messages: null` only when success is true and the endpoint-specific result shape and identity checks pass. This differs from the published schema: [Cloudflare API schema issue #47](https://github.com/cloudflare/api-schemas/issues/47) reports the same representation on a versions endpoint. In the approved Middle run 52078311323 both the legacy versions-list and domains GET returned this exact pair with an otherwise valid success result. The pinned Wrangler 4.176.0 and successful Gulf wrapper use success/result when reading metadata. Missing/mixed/null-and-array pairs, arbitrary falsy values, nonempty errors, unsuccessful or structurally malformed responses still stop. The same fixed safeguards apply to all ten original endpoints, including exact deployment/version identities, version resources/compatibility, secret descriptor shapes, Worker identity and observability types, service tags, typed schedules/domains/routes/subdomain. Existing semantic mismatch and final deployment-state checks are unchanged; missing optional metadata is never imputed. All accepted-envelope assertions are fixed boolean flags with stage labels; no response values are logged. No extra reads, retries, writes, deployments, or permission changes.

No dynamic binding inventory, version identifier, secret value, raw error, or
unknown route/cron content is printed. An API shape mismatch, missing field,
unreviewed state or denial is not a grant to invent a default. The report
deliberately never claims that the snapshot asset content and routing are
verified by version metadata.

## Before a version-only deploy adapter can be approved

Review both actual outputs first. Implement scoped stage/promote adapters with
the principal-signed Vizier gate and proof of a clean immutable main commit, as
with Gulf. Require that grouping-tag reconciliation would make no write. Inspect actual
pinned Wrangler behavior for each profile, especially
named entrypoint and static assets. For CIS, separately verify the approved
public compact snapshot bytes and hash immediately before staging/activation,
preserve its source/freshness gates and asset routing, account for scheduled
snapshot races, and recheck the public bytes afterward. An intact binding alone
does not prove snapshot contents. Do not override the EU package review hold.

The final adapter must fail closed if active is not latest, if metadata or
routing changes during staging, if the staged version cannot be verified
(including asset/entrypoint contract where applicable), or if activation outcome
is ambiguous. Use a distinct minimal activation config with no routes, bindings,
observability, or triggers. Verify deployed version and metadata again after
activation, and perform free health/manifest/challenge checks. Do not pay for a
test, change wallet, update unrelated Workers, or write cron. Separate rollout
approval is still required.
