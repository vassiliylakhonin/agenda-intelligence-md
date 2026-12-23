# Sanctions snapshot publication

The CIS worker reads the canonical public machine URL:
`https://sanctions-index.agendamcp.dpdns.org/sanctions-name-index-compact.json`.
The existing CIS Worker serves this exact GET/HEAD path from its own Static
Assets binding. No request-time fetch or proxy to Pages is involved. The
screening adapter and dependency health read the same binding directly when
the canonical URL is configured, avoiding same-zone Worker Route fetch limits.
A missing/refused binding degrades without a network fallback; the existing
isolate cache, provenance digest and72-hour runtime freshness gate remain.
The
separate `sanctions-name-index` Pages project retains the full and compact
compatibility publications; its `pages.dev` default-urllib access is not claimed
fixed.

Cloudflare case02390282 traced the customer's BIC-only Skip as applied despite
HTTP403/error1010. Support attributes the remaining signature-dependent block
to Pages-side processing, outside our zone rules. The machine host's existing
BIC exceptions remain scoped to GET/HEAD of this one public file. Other zone
protections, authentication, quotas and API behavior are preserved.

## Temporary CIS screening hold: EU listings announced 17 December 2026

The [Council announcement](https://www.consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package-of-sanctions-eu-extends-sanctions-for-three-more-years-and-cuts-off-russia-s-financial-networks-revenue-streams-and-access-to-the-eu/)
reports new listings. The previously published snapshot predates that
announcement, and the official consolidated feed could not be refreshed.
`SNAPSHOT_EU_PACKAGE_22_HOLD = "1"` in the existing CIS Worker marks live
snapshot screening as stale/not assessed, even for a file whose index build
date is within 72 hours. The dependency endpoint returns 503 with the reason.
The canonical raw GET/HEAD still serves the original bytes and adds
`X-Agenda-Snapshot-Coverage: eu_package_22_verification_pending` and a link to
the Council announcement; the raw file remains only an archival input.
This does not remove prior downloads or mark the separate Pages copy.

Release the hold only after retrieving the full official EU consolidated feed
and verifying it reflects the relevant listings and changes in the Council's
official acts, rebuilding all four required inputs, and verifying the
published candidate and digest. Record this review and then remove the CIS
config flag in a reviewed deployment. A later index build time, unchanged
record totals, or four declared source names do not prove EU coverage.

Audit on 23 December 2026: the configured DG FISMA feed returned valid XML
(HTTP 200) but its own `generationDate` was
`2026-12-16T17:36:34.526+01:00` (globalFileId `267728`,
SHA-256 `017f85628642bc94cd036eb357071b28ac92e7974df2e2a49f086817ed7dd8f5`).
The served compact file had a newer *build* timestamp
`2026-12-22T11:19:58+00:00` and the coverage-pending header.
Thus a successful download and a recent build are insufficient.

The generator now preserves the official feed generationDate, globalFileId
and source SHA-256 in the full and compact candidate. A generation before
17 December 2026, missing provenance, or a future generation is rejected;
the publication gate independently checks compact provenance, including
`--publish-prepared`. Legacy published files remain readable as baseline
archives, not as new candidates. A generation on/after 17 December is
**necessary, not sufficient**: official asset-freeze identities and
modifications under [EU 2026/2829](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602829)
and relevant [EU 2026/2843](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602843)
must be reconciled with the full feed before a reviewed HOLD release.
Economic, transaction, vessel and dual-use restrictions under separate
[EU 2026/2846](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=OJ:L_202602846)
are not proved by an asset-freeze name list or a press-release count.
This change does not remove the hold or certify coverage.
The existing freshness, four-feed, publication and Vizier deployment gates
still apply. Keep the hold in any rollback until that review is done; do not
redeploy an earlier version that lacks it.

Rehearse all four official-source, canary, shape, timestamp and 10% drift gates:

```
python3 scripts/publish_sanctions_index.py
```

The protected `Publish gated sanctions snapshot` workflow on immutable clean
main runs daily at04:05 UTC and supports manual dispatch. It first rebuilds and
gates the candidate, then mints a ten-minute owner grant in a separate signer
step. `--publish-prepared` rechecks the candidate gates, publishes Pages with the
existing Pages-only credential, and deploys only the compact asset with the
existing Worker credential through `vizier-gated-deploy.js`. It requires both
credentials and the signed grant before either upload; neither credential is a
fallback for the other. The asset SHA-256 is included in the Vizier request and
deployment message and rechecked before Wrangler runs. Publication succeeds only
when unchanged default urllib receives the exact canonical bytes. HTTP401/403
stops verification without retry, redirect or changed identity. A partial failure
is reported as a failed release; Pages and Worker are separate deployments.

Normal fleet deployments restore the canonical compact bytes using default
urllib, then verify freshness (72h), shape, name count and canaries. The generated
`deploy/snapshot-worker-assets/` directory may contain only the single compact
file; metadata, full indexes, symlinks and other files are refused. Only the CIS
environment has the assets binding; Worker-first routing prevents static assets
from bypassing the hostname/method/path contract. The dashboard-managed exact
route to `cis-secondary-sanctions-a2a` is:
`https://sanctions-index.agendamcp.dpdns.org/sanctions-name-index-compact.json`.
Existing dashboard-managed CIS custom domains must remain attached.

For the one-time origin migration, the existing fleet workflow's explicit
`bootstrap_snapshot=true` restores only the compact recovery artifact from
successful main watchdog run39755543609, generated2026-10-22T09:28:05Z,
88633 names/four sources, raw SHA-256
`82464686b3209b877202b31a22f3223bc4f75718d6fec3b69d5c310e6f4cee86`.
It still passes the canary, count and72-hour gates. A different artifact, stale
file or absent provenance fails; there is no automatic bootstrap fallback after
a canonical refusal. Ordinary releases use the default false value. Snapshot
publication and fleet deployment share a concurrency group so an older restored
asset cannot race a new daily snapshot.

The independent daily watchdog checks the canonical default-urllib URL and72h
freshness, rebuilds all four sources and compares name-count drift when possible.
A temporary source outage warns while production remains fresh; stale production
fails and a successful rebuild is preserved for seven days. `generated_at_utc`
is the screening freshness bound; a name match remains a possible string match,
not entity identity or a sanctions determination. Human review remains required.

The dedicated `agenda-cis-snapshot-pages` token retains only Account / Cloudflare
Pages / Edit for the owned account, expiring2027-01-19 at23:59 Asia/Almaty.
Cloudflare scopes it to Pages in the account. `CLOUDFLARE_PAGES_API_TOKEN` remains
separate from the existing Worker token; neither is widened. The Pages project
GET authentication checks the expected project/subdomain, a bounded response,
explicit account and no redirects. Local OAuth authentication still requires
exactly one account. Store no credential or grant value in source or artifacts.

Rollback: redeploy a reviewed earlier Worker and its verified asset through the
same Vizier gate; preserve its snapshot age limit. Removing the exact dashboard
route returns that machine URL to Pages (which may return403), so it is not a
successful compatibility fix. The original Pages URL remains available to its
existing consumers. Never replace a failed deployment with ungated Wrangler or
weaken additional security products to make a probe pass.
