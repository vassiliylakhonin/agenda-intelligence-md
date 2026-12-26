# Agenda GA exact-version read-only capability check

This is a single diagnostic GET, not a deploy workflow, and not part of the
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

The probe uses one TLS-verified HTTPS GET, blocks proxies and redirects, and
limits input size and timeout. It never retries, logs HTTP body/error
details, account identifier, token, source code, source map, or plaintext
binding values. It emits only fixed booleans and status fields, and does not
write credential or response files. The isolated runner is temporary.

A `GA_READ_SHAPE_PASS` verifies HTTP 200, exact version identity and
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
