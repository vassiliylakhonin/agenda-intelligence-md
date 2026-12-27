# Interaction Trust production metadata diagnostic

This manual check investigates the [strict upload refusal](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/51992731750/job/160755106065).
It never deploys, edits settings, runs Wrangler, signs a request or invokes a paid service.

## Approval boundary

- Use only the existing `agenda-ga-readonly` environment. Confirm the owner remains
  the sole required reviewer, administrator bypass stays disabled and the only
  allowed deployment branch is main. The environment is a GitHub approval gate.
- PR CI exercises synthetic fixtures only. The manual workflow requires a separate
  decision after merge, a fresh dispatch from main and the full reviewed commit
  SHA. Both jobs verify the checkout, workflow SHA, script and TOML digests.
  A changed pin needs review. The protected job uses a fresh hosted runner.
- Before approving, verify that the existing credential is still authorized for
  this purpose. It was originally scoped to the Agenda root Worker and may be
  expired or exclude Trust. Never substitute a production token. Only the final
  isolated Python process gets the two existing environment secrets.
- A 401 or 403 stops immediately. The fixed scope label describes the minimum
  documented metadata permission for the denied endpoint. It cannot distinguish
  expiration from authorization failure. Any permission change needs separate
  owner approval outside this workflow. The probe never requests or applies one.

## Exact network boundary

All requests use GET over direct HTTPS to `api.cloudflare.com`. Below,
`A` is `/client/v4/accounts/{pinned-account}/workers` and `W` is the fixed
`agentic-interaction-trust-a2a` name. Neither is a dispatch input.

| Order | Path | Assertion |
| --- | --- | --- |
| 1, 6 | [A/scripts/W/deployments?per_page=1&page=1](https://developers.cloudflare.com/api/workers/deployments/methods/list/) | First deployment serves traffic. Require one version at 100%. Compare full deployment and version UUIDs and time in memory across both reads. Compare time to the reviewed Dashboard observation. |
| 2 | [A/workers/W](https://developers.cloudflare.com/api/workers/methods/get/) | Confirm identity, one domain reference, workers.dev and preview flags, log capture, sampling, redaction, traces, issues and exports. |
| 3 | [A/scripts/W/schedules](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/) | Require exactly the reviewed hourly schedule. A missing or additional schedule blocks. |
| 4 | [A/scripts/W/settings](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/) | Compare D1 and KV identifiers to the pinned TOML, metadata and production service descriptors, plain bindings and compatibility. No secret value, code or source-map endpoint. |
| 5 | [A/domains?service=W&environment=production](https://developers.cloudflare.com/api/workers/domains/methods/list/) | Match the single filtered domain, zone and IDs against the Worker reference. Check routing enabled and custom-domain previews disabled independently of workers.dev previews. |

The first four unique endpoints accept **Individual Workers Metadata Read-Only**
for Trust. Cloudflare lists **Workers Metadata Read-Only** at account level
for the filtered domain endpoint. The service filter limits the query, not
the permission. Stop on denial. Do not grant account-wide access for this PR.

There are no retries, redirects, proxy discovery, automatic pagination, fallback
credentials, raw response logs, artifacts or caches. Inputs and API fields never
become request paths. The script emits fixed enums and booleans only.

## Interpretation

[Ordinary Worker routes](https://developers.cloudflare.com/api/workers/routes/methods/list/)
are listed by **zone**. This would enumerate unrelated scripts and require
Workers Routes Read for the zone. The probe excludes that endpoint and
undocumented dashboard paths. `zone_routes_verified` and `deployment_ready`
remain false. Even if every scoped check matches, `zone_routes_unverified`
exits 2. The manual read job is intentionally non-green until coverage is
resolved separately. `mismatch` indicates a failed comparison. `unverified`
identifies a response that could not establish the required facts. Missing
fields, ambiguous lists and malformed responses cannot yield approval.

The two deployment reads detect a change between samples. They cannot prove
atomicity, historical version identity from a timestamp, or equivalence of all
settings. Secret inventory and values are outside the comparison. A successful
offline test is evidence about the diagnostic only.

Run the same isolated fixtures locally with Python 3.11 or newer.

```sh
python3 -I -B -S tests/test_trust_readonly.py
```
