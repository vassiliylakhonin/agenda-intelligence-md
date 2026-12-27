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
- Only the final protected step receives `CLOUDFLARE_TRUST_READ_TOKEN` and the
  existing `CLOUDFLARE_AGENDA_ACCOUNT_ID`. Missing credentials stop the check
  before network access. There is no fallback to Agenda or production tokens.
- A 401 or 403 stops the check. The scope label identifies the documented
  permission. Check expiry and the selected Worker before considering a new
  token. A denial does not establish its cause or authorize broader access.

## Owner setup

1. In Cloudflare, open [Account API tokens](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)
   under Manage account → Settings → Access management. Create a token from
   scratch with a single **Specified Workers** policy. Select only
   `agentic-interaction-trust-a2a` and [Individual Workers → Metadata Read-only](https://developers.cloudflare.com/workers/authorization/workers/).
2. Select **7 days** for expiration. Review the summary. Remove any other
   policies or permissions, including those under Other selected permissions.
   The owner verifies scope and expiry at issuance. The probe cannot attest to them.
3. In the repository, open Settings → Environments → `agenda-ga-readonly` →
   [Environment secrets → Add secret](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-environment).
   Enter the one-time value directly into the secret field for
   `CLOUDFLARE_TRUST_READ_TOKEN`. Keep existing environment secrets and
   protection rules unchanged. Never put the value in chat, PRs, workflow
   inputs, shell commands or logs. Setup does not authorize a run.

## Exact network boundary

All requests use GET over direct HTTPS to `api.cloudflare.com`. Below,
`A` is `/client/v4/accounts/{pinned-account}/workers` and `W` is the fixed
`agentic-interaction-trust-a2a` name. Neither is a dispatch input.

| Order | Path | Assertion |
| --- | --- | --- |
| 1, 5 | [A/scripts/W/deployments?per_page=1&page=1](https://developers.cloudflare.com/api/workers/deployments/methods/list/) | First deployment serves traffic. Require one version at 100%. Compare full deployment and version UUIDs and time in memory across both reads. Compare time to the reviewed Dashboard observation. |
| 2 | [A/workers/W](https://developers.cloudflare.com/api/workers/methods/get/) | Confirm identity, one domain reference, workers.dev and its preview flag, log capture, sampling, redaction, traces, issues and exports. |
| 3 | [A/scripts/W/schedules](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/) | Require exactly the reviewed hourly schedule. A missing or additional schedule blocks. |
| 4 | [A/scripts/W/settings](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/) | Compare D1 and KV identifiers to the pinned TOML, metadata and production service descriptors, plain bindings and compatibility. No secret value, code or source-map endpoint. |

All four paths accept **Individual Workers Metadata Read-Only** for Trust.
The deployment read brackets the other three checks, for at most five GETs.
The probe excludes account-wide domain and zone route lists.

There are no retries, redirects, proxy discovery, automatic pagination, fallback
credentials, raw response logs, artifacts or caches. Inputs and API fields never
become request paths. The script emits fixed enums and booleans only.

## Interpretation

The Worker domain reference checks hostname and zone only. It cannot establish
whether custom-domain routing or custom-domain previews are enabled.
[Ordinary Worker routes](https://developers.cloudflare.com/api/workers/routes/methods/list/)
also remain unknown. Every result sets `domain_routing_verified`,
`domain_previews_verified`, `zone_routes_verified` and `deployment_ready`
to false. These flags describe coverage, not the state of the remote switches.
Even if every scoped check matches, `zone_routes_unverified`
exits 2. The manual read job is intentionally non-green until coverage is
resolved separately.

Each fixed comparison reports a boolean for an observed match or mismatch.
Unknowns use the fixed labels `absent`, `null`, `malformed` or `ambiguous`.
For example, the [Worker schema](https://developers.cloudflare.com/api/workers/methods/get/)
allows a null Issues object. That leaves the Issues check unknown. The probe
does not infer disabled logging, empty exports or a default sampling rate.
A field-level unknown yields `unverified` even if another comparison returned
false. An observed difference with no unknowns yields `mismatch`.

After confirming the Worker identity, missing or mistyped metadata affects
only the relevant comparisons. The probe can still check schedules, bindings
and the final active deployment. A missing or ambiguous binding list leaves
the binding group unverified. The compatibility checks remain independent.
Transport failures, redirects, invalid JSON or envelopes, ambiguous active
deployments, unexpected payloads on secret descriptors and invalid Worker
identity halt the sequence. An authorization denial stops all further reads
and discards earlier observations. No result authorizes deployment.

The two deployment reads detect a change between samples. They cannot prove
atomicity, historical version identity from a timestamp, or equivalence of all
settings. A successful offline test is evidence about the diagnostic only.

## Binding diagnostics

The [script settings response](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/)
can contain descriptors beyond the reviewed bindings. The aggregate
`binding_shapes_match` now includes the required comparisons below.
Read the individual checks even when another check is unknown.

| Check | Meaning of a false result |
| --- | --- |
| `expected_nonsecret_match` | A required resource or plain binding differs, including unexpected fields on a known descriptor. |
| `no_extra_plain_descriptors` | A plain binding falls outside the pinned variables. |
| `no_extra_resource_descriptors` | An additional descriptor outside the plain and secret text groups falls outside the reviewed resources. |
| `binding_types_reviewed` | A type falls outside this Worker's reviewed set, even if the API supports it. |
| `no_unreviewed_secret_names` | An observed secret descriptor falls outside the existing allowlist or overlaps a required nonsecret binding. |
| `secret_descriptor_shapes_valid` | An unexpected payload on a secret descriptor halted further reads. |

These checks cover only returned metadata. Passing membership and shape checks
cannot prove the presence or completeness of secrets. Missing items and
duplicate names remain unverified. No names, identifiers, values or counts
are emitted. An unfamiliar descriptor requires review before any change to
the allowlist. Missing Issues or destination fields remain independent unknowns.

Run the same isolated fixtures locally with Python 3.11 or newer.

```sh
python3 -I -B -S tests/test_trust_readonly.py
```
