# CIS asset retention: read-only proof before considering a rollout

No deployment is authorized by this candidate. The prior approved CIS
metadata run 52081069199 observed stable active/latest state, matching bindings,
EU hold, named `CisSnapshotLookup` export, one custom domain and the distinct
snapshot route, but correctly did not establish asset content and routing.

## Real blocking evidence, 27 Dec 2026

A credential-free public GET to the exact canonical snapshot route observed
3,304,357 bytes, approved SHA-256
`73aabad08ad13988c55c056b2a0ce01824d435303fba1e7fe9604f2bae25a601`,
Worker Static Assets origin, and the EU package 22 verification-pending header.
The compact schema, four-source count, 91,719-entry count and canaries match.
However the public generation date is **22 Dec 2026 11:19:58 UTC** (4.9 days old
on 27 Dec); the existing 72-hour freshness gate fails. Do not stage, republish,
refresh the timestamp, clear the EU hold, or treat negative screening as reliable.
The generation date and digest match the last successful publisher
[51044122247](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/51044122247).
Daily publishers on Dec 23–26 failed; Dec 26
[51937430343](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/51937430343)
rejected the official EU feed's generation date of Dec 16, before the Dec 17
package chronology bound, and wrote no new output. The Dec 26 watchdog also
failed both freshness and rebuild. At 09:04 UTC Dec27 both schedules were active,
but no Dec27 run yet appeared (historically actual scheduled runs were delayed).
The Worker hourly cron is unrelated: it clears expired payment recovery data,
not sanctions source data. No cron change could repair this source gate.

Only a fresh official four-source rebuild, passing chronology, completeness,
canaries and drift gates, may justify a separate publication approval. A newer
EU generation date alone does not verify package coverage; the hold remains
until that evidence has been expressly reviewed. The existing publisher is not
changed or called here.

## Why a new read-only observation is required

Pinned Wrangler 4.176.0 always initiates the asset upload session when an
assets directory is configured, even if the server requires zero file uploads.
It exposes no reviewed code-upload flag to retain the existing entire asset
bundle without that session. Cloudflare's official
[direct asset upload](https://developers.cloudflare.com/workers/static-assets/direct-upload/)
and [multipart metadata](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/)
document a potential alternative: `keep_assets: true` on the Version Upload
API copies the most recently uploaded version's entire asset bundle **and**
`assets.config`, without an asset token; supplied asset config is ignored.
This depends on active==latest and an exclusive change window. Do not assume
that latest means active. A future rollout would need an independently reviewed
transport, explicit approval, exact current bytes and freshness, verified
routing metadata, stable pre/post versions, and preserve the EU hold.

The legacy version GET cannot prove asset routing config. The newer
[Get Worker Version](https://developers.cloudflare.com/api/workers/versions/methods/get/)
returns modern `assets.config`. This candidate adds exactly one new metadata
GET to that exact existing CIS Worker and UUID, only after confirming the
active and latest version are equal. It requests no `include` parameter,
modules, source, arbitrary paths, or secret values. It requires explicit
`run_worker_first=true`, both handling modes `none`, and base path root
(explicit `/` or omitted documented default), with no other unexpected asset
config fields. No guess, permission change or fallback if denied or absent.
It verifies the existing route and custom domain, exact legacy active binding
and named export, EU hold, canonical public bytes/headers, then samples the
active/latest state again. Results are fixed boolean assertions and stage/status
classes, never raw private metadata, version IDs or credential values. An exact
but stale snapshot may still yield the independent routing assertions, but the
job fails with `asset_config_observed_snapshot_blocked` and authorizes nothing.

**Pre-activation byte-proof limitation:** the public snapshot handler checks
that the request Host is exactly `sanctions-index.agendamcp.dpdns.org`. A
workers.dev version URL is not the canonical asset route. Therefore a preview
GET to that same path is not independent proof of the staged snapshot bytes.
Cloudflare version overrides apply to versions in the deployed rollout, not an
unactivated version. Documented retention plus stable state is not a verified
staged-byte retrieval. The report explicitly sets
`independent_staged_byte_proof: false`; do not represent it as a passed test.

## Dispatch scope

After separate explicit owner approval of this **read-only** probe and exact
main SHA, manually dispatch `cis-asset-config-readonly.yml` with `reviewed_sha`.
The existing protected environment must separately approve its fixed GET
reads. It shares the existing fleet/publisher concurrency group. No grant,
Wrangler execution, migration, asset session, upload, PATCH, cron, wallet or
publication exists in this workflow. The verify job runs offline fixtures and
pins both read scripts, original configuration and source freshness/sanity gate
implementations. Stop on any refusal or mismatch; never broaden token rights.

## Independent offline build evidence (not a publication)

Pinned Wrangler 4.176.0 credential-free `versions upload --dry-run --strict`
against the actual checked-in CIS entrypoint/config ran successfully with a
**temporary synthetic local asset fixture**, never the stale production bytes.
Multipart checks confirmed the named `CisSnapshotLookup` export, exact
`SNAPSHOT_ASSETS` descriptor, EU hold, secret-kind inheritance, and no asset JWT,
fixture bytes, migrations or non-versioned settings payload. No live upload or
asset session occurred. This proves a local code package can be made, not that
production assets or routing can safely be inherited or activated.
