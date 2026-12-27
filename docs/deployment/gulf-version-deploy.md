# Gulf Maritime Exposure: version-only rollout

On 27 December 2026 the owner's Cloudflare dashboard showed production
version c95015c7 (last changed through the dashboard when the Base RPC
secret was added), one functioning hourly cron (`17 * * * *`, recent runs
successful), one production custom domain, enabled worker.dev and Worker
previews, four reviewed resource bindings, and three masked secret
descriptors. No secret values were read. The existing public health and
card were reachable; an unsigned example returned HTTP 402 for 0.01 USDC
on Base. This is not a paid purchase or a live post-update test.

The earlier Trust rollout showed why an identical cron PUT is not safe
under the free account quota: its new version deployed, but the redundant
schedule operation received 10072. Gulf must leave the existing schedule
and connections alone.

## Individual Gulf only (no shared trigger changes)

The existing protected fleet workflow uses the Gulf adapter **only** when
`target=gulf-maritime` and requires `apply_cron_triggers=false`,
`initialize_card_signing=false`. The ordinary Trust, Output Verification
and other target code paths are unchanged. No change to source runtime,
shared TOML, prices, migrations, secrets, account permissions or cron is
proposed. The existing fleet migration job is unchanged; the PR introduces
no migration.

The adapter preserves the existing immutable main check, owner-account
pin, signed grant and Vizier ALLOW. It compares all expected binding
descriptors, compatibility, domain and Worker preview settings, absence
of ordinary routes, exact cron and observed telemetry configuration using
bounded GETs with the existing deployment credential. The active version
must be the single 100% deployment and latest uploaded version; its
version-detail read must match before even an inactive upload. Unexpected
secret descriptor fields stop the workflow. No raw API responses, secret
values or credential values are emitted.

Within the existing gate's ALLOW callback, it uses these distinct
documented [version commands](https://developers.cloudflare.com/workers/wrangler/commands/workers/)
and [deployment model](https://developers.cloudflare.com/workers/versions-and-deployments/):

1. `wrangler versions upload --strict` against a private temporary config
   aligned with the one reviewed cron and domain. This creates an inactive
   version. The cron in this config is comparison-only; no trigger deploy
   command is invoked. A fresh, private Wrangler structured output file
   must identify exactly one new Gulf version. Abort on any upload error.
2. Read the exact inactive version's binding and runtime descriptors (including
   the masked secret names), read the current deployment and latest version,
   and verify the live configuration again. Stop if anything differs or
   the active deployment has changed.
3. `wrangler versions deploy <verified-version-id>@100% --yes` using a
   separate minimal configuration containing only the Gulf Worker name and
   compatibility date. It includes no non-versioned settings, routes, cron,
   images or bindings. The exact version ID and traffic are supplied,
   never a prompt-selected version. No trigger deployment, force or
   implicit fallback is used. The structured activation output must identify
   the Gulf Worker and one deployment ID; an independent GET must confirm
   that exact deployment serves 100% from the verified version.
4. Recheck exact live settings and observed telemetry fingerprint after the
   attempt. If activation is ambiguous, do not retry, roll back, or claim
   success; inspect active deployment history. There is no atomic lock
   against out-of-band Dashboard changes, so this is a fail-closed guarded
   deployment, not a transaction.

## Offline checks

The official pinned Wrangler 4.176.0 parser/strict comparator was exercised
against a synthetic fixture matching the known metadata fields. Six
individual mutations were blocked. The real versions-upload pre-upload
function accepted equal cron, rejected changed cron using mocked GETs;
it omits the custom-domain read, hence the additional independent exact
domain/route guard. The real Wrangler parser also verified that the minimal
activation config supplies no non-versioned settings or triggers. See
`scripts/review-gulf-version-safety.cjs` for reproduction using the already
installed official package; no live HTTP is allowed by that comparison.

Unit tests cover metadata changes, active/latest mismatch, denial before
upload, malformed structured output, staged-secret mismatch, racing
deployments, single explicit activation and post-check or ambiguous
activation failure. They use fake responses and do not upload or activate
a Worker. This does not prove that Cloudflare accepts a future live
deployment; the existing permission boundary remains intact.

**No live rollout in this PR.** After CI is green, obtain the owner's
separate approval to merge and dispatch the individual Gulf target with
the cron-preserve flag. Verify the live active version, public health,
card and unsigned payment challenge; do not buy a test or upgrade plan.
