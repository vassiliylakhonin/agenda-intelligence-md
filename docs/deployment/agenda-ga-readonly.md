# Agenda GA exact-version read-only capability check

This diagnostic contains only fixed GETs, not a deploy workflow, and not part of the
draft catalogue release model (#739). No version upload, promotion, domain,
schedule, binding, billing, or worker configuration can be written by this
probe. The official endpoint is
[Get Worker Version](https://developers.cloudflare.com/api/workers/versions/methods/get/),
with `include=modules,sourcemaps`. The path identifies only the independently
reviewed Agenda root worker and exact version 9a686f47-8e08-479a-9c6f-31cf409f4e43.

## Preconditions and owner action

- Preserve the separate `agenda-ga-readonly` GitHub environment: only main
  branch, no tags; required owner reviewer; administrator bypass disabled.
  Self-review is permitted solely so the owner of this individual repository
  can manually approve their own dispatch. That is manual approval, not a
  four-eyes rule. Never reuse the production environment or production token.
- The two environment secrets are `CLOUDFLARE_AGENDA_READ_TOKEN` and
  `CLOUDFLARE_AGENDA_ACCOUNT_ID`. The first must be a short-lived
  account-owned token, scoped only to agenda-intelligence-a2a,
  Individual Workers Content Read-Only, no write/admin permissions.
  Scope is verified by the owner at issuance; the probe cannot independently
  infer token permissions or prove no broader access. The second identifies
  the one authorized account, matched to a fixed digest without publishing
  the identifier. Missing/wrong account or token format stops before GET.
- Merge this separate PR only after reviewed CI, then separately authorize
  dispatch on main with `reviewed_sha` equal to the immutable reviewed merge
  commit. The secret-free verify job pins the checkout, script digest and
  offline tests. The protected job requires the owner's manual approval,
  checks the SHA/digest again, and exposes secrets only to one probe step.
  Do not approve a changed SHA, workflow, token, or environment.
- The GitHub environment approval may look like a deployment object in
  GitHub. It is only a GitHub Actions review gate, never a Cloudflare
  deployment. No other action, permission, artifact or cache is needed.

The original #740 shape probe used one TLS-verified HTTPS GET. The historical
comparison extension adds four exact-resource reads, and blocks proxies and redirects. It
limits input size and timeout. It never retries, logs HTTP body/error
details, account identifier, token, source code, source map, or plaintext
binding values. It emits only fixed booleans and status fields, and does not
write credential or response files. The isolated runner is temporary.

The original `GA_READ_SHAPE_PASS` verified HTTP 200, exact version identity and
the reviewed response-shape assertions. It does not establish semantic
source-map equivalence, complete resource/configuration equality, authorization
of a release, or concurrency safety. `GA_READ_SHAPE_REVIEW` means the
GET reached the exact version but shape assertions were incomplete or differed.
Any other error blocks. `deployment_ready` is always false.
No release action is enabled, and #739 remains a distinct disabled draft.
Revoke the short-lived credential after the diagnostic separately, at owner
direction; no automatic revocation or secret deletion is performed.

## Review

The PR-only fixture review runs without credentials or a protected environment:
```sh
python3 -B -m unittest discover -s tests -p test_agenda_ga_readonly.py -v
python3 -I -B scripts/agenda_ga_readonly.py  # blocked, exit 2 outside dispatch
```
The production dispatch workflow is intentionally not executed on a PR or push.

## Historical active-version comparison

The actual successful deployment job 160055073523 in GitHub run 51772996735
used Wrangler 4.153.0 and commit
ad8a6d3cd4f7b5ea9f9d2aef4ccaa07e792bbeb4, returned the active version
9a686f47-8e08-479a-9c6f-31cf409f4e43 and reported 11521.67 KiB total upload.
A credential-free strict dry-run of this exact clean checkout reproduced
11521.67 KiB (11,798,191 JS bytes, SHA256
82aca5cc1b7fd028d09fcfa16d5caa0ffacb2a76ad2ff539a1852062183ef570).
The source map had 167 unique repository source suffixes, 127,090 generated
lines and 796,592 segments. Every suffix resolved to a file in that exact
historical checkout. The historical normalized mapping digest was
1cdeb6eb2c372c88f340aa046084d2b47becd79e4f7e86f6f63b4edcecf15413.

Cloudflare documents that stored source maps are semantically equivalent but
not necessarily byte-identical. The local map also includes an absolute
build-directory sourceRoot and relative checkout paths. Comparison permits
only a different build-directory prefix while preserving each unique
canonical repository-relative suffix in four known source groups, generated
line/column, original line/column, source identity and symbol; exact source
paths, tables and mapping are otherwise digest-bound. It does not claim
byte equality or equivalence under arbitrary renames. Unknown sources,
indexed maps or changed mappings fail. No source content or raw path leaves
the process. The historical source TOML is obtained through a separately
pinned checkout and checked against SHA256 before reading data; no code is
executed from that checkout. Compare known nonsecret binding values/IDs
in memory only; secret bindings must be represented by names/types with no
value fields, never secret-value reads or hashes in logs. Unsupported or
unreviewed version config is flagged.

The owner-reviewed main workflow makes exactly these five GETs on
api.cloudflare.com, under the same separately scoped read-only token:
- Get exact worker version including modules and sourcemaps
  ([official](https://developers.cloudflare.com/api/workers/versions/methods/get/)).
- List exact worker deployments, page 1/per_page 1; the first is the active
  deployment ([official](https://developers.cloudflare.com/api/workers/deployments/methods/list/)).
- Get exact Worker metadata including references/domains, logging, preview
  and subdomain settings ([official](https://developers.cloudflare.com/api/workers/methods/get/)).
- Get this worker's schedules ([official](https://developers.cloudflare.com/api/workers/scripts/schedules/methods/get/)).
- Get the one bound agenda-corridor-research Workflow
  ([official](https://developers.cloudflare.com/api/workflows/methods/get/)).

The documented HTTP permissions include Individual Workers Content
Read-Only; actual linked-workflow reachability and retention fields may
differ. If denied/missing, flag without retry or broadening credentials.
The exact-version GET must succeed before the other reads. The result is
fixed redacted booleans and statuses, with no raw responses, account IDs,
source maps, configuration values or token. A historical match is a
diagnostic outcome only; unsupported config or unavailable fields stay
unverified, and full_configuration_verified/deployment_ready remain false.
No writes, deployment or preview/config mutation. The live job still requires
separately approved immutable main dispatch and manual owner review. #739
remains a separate disabled draft.
