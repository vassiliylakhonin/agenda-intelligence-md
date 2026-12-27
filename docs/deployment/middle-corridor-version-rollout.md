# Middle Corridor only: guarded version upload and activation

This is a deployment candidate, not authorization. The owner-approved read-only
run [52080506317](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/52080506317)
completed on the previously reviewed main and reported matching bindings,
compatibility, custom domain and observability; stable active/latest version,
one `17 * * * *` cron, no script routes, enabled subdomain and previews, and
ordered grouping tags for which Wrangler would not reconcile any change. The
named lookup service and entrypoint must remain unchanged. This workflow does
not deploy CIS, other Workers, or the website.

## Explicit approval and exclusive window required

After review, green CI, and explicit owner approval of the exact main SHA and
**exclusive change window**, manually dispatch only
`middle-corridor-version-deploy.yml` on `main` with `reviewed_sha` equal to the
current reviewed commit and `exclusive_change_window=true`. The protected
production environment must also approve the job. Do not use the older generic
fleet workflow for this rollout: its shared D1 migration is outside this scope.
There is no push, schedule, PR trigger, signing bootstrap or migration here.
The workflow uses the existing fleet concurrency group, principal-signed
short-lived Vizier grant, exact Worker target and protected credentials;
no permission expansion is requested.

**Residual tag race:** the reviewed Wrangler 4.176.0 source performs its own
service GET during pre-upload checks and, after the upload, may PATCH grouping
tags if the fetched order differs from `applyServiceAndEnvironmentTags`. No
supported no-tag-sync flag was found for `versions upload`. The adapter checks
exact tag order before staging, immediately before stage, and after staging and
activation. Matching tags cause pinned Wrangler to skip the PATCH. This is not
an absolute no-PATCH guarantee against concurrent dashboard/API changes
between our GET and Wrangler's internal GET; the owner must expressly confirm
no other actor will edit Middle's configuration or tags through the run. If an
exclusive window cannot be established, stop rather than run or claim that
cron/tag state is guaranteed. The adapter does not alter Wrangler or bypass its
strict validation. Its own Cloudflare reads are fixed GET requests. Wrangler's
internal API behavior may include a retry of version-upload errors; the adapter
never retries an ambiguous stage/activation or adds a write after failure.

## Immutable package and live-state checks

The full committed configuration digest is pinned to the exact reviewed source.
The generated upload config contains only the Middle environment with the
`middle-corridor-entry.js` entrypoint, current plain variables, custom domain,
worker/preview configuration, existing D1/KV/version metadata, Vizier and the
`CORRIDOR_SANCTIONS_LOOKUP` service with its exact `CisSnapshotLookup` named
entrypoint. It does not include assets, extra resources, new secret values or
other environments. The current schedule is present solely for Wrangler's
strict configuration comparison; neither `versions upload` nor `versions
deploy` invokes the cron trigger API. The independent activation config has
only exact Worker name and compatibility date, so pinned Wrangler's
`maybePatchSettings` skips non-versioned settings sync.

The unprivileged verify job runs full tests and actual pinned Wrangler 4.176.0
`versions upload --strict --dry-run`, then checks the serialized multipart
package contains the exact local bindings, named lookup, main module,
compatibility date, and secret-kind inheritance, and no assets, migration or
non-versioned settings metadata. The same actual dry-run and package validator
were run locally without Cloudflare credentials; package generated successfully.
This is not evidence of an actual live upload or a guarantee of remote acceptance.

Inside the existing signed Vizier ALLOW callback the adapter requires one
active deployment at 100%, equal latest and active version, exact runtime and
masked secret descriptors and full selected metadata fingerprint. It accepts
only the known successful empty-array or explicit-null envelopes and refuses
unreviewed notices or errors. The inactive version upload is strict and targets
only Middle; exact structured version ID and staged version descriptor checks
are required. Reobserve metadata and active/latest state before promotion.
Activate only that staged version at 100% via the separate minimal version
activation config; verify activation/deployed/latest IDs and staged bindings
again, and compare selected metadata fingerprint in final checks. No raw remote
response, tag values or secret values are printed. A mismatch, ambiguous
write, race or API refusal is a stop, not automatic repair or retry. No paid
request is made. After success, independently check the public health, discovery
and unpaid challenge routes and capture the unchanged schedule result; treat
unpaid challenge as availability evidence, not as a paid-delivery claim.
