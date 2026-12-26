# Agenda catalogue release separation — review-only, not deployable

This draft is an offline protocol model, not a new production deployment
authorization. The existing Output Verification and fleet deployment workflows,
Vizier gate, signing and cloud configuration remain byte-for-byte unchanged.
The new PR-only workflow has no environment, secrets, dispatch or push trigger.
The script's CLI exits 2 regardless of inputs. Do not merge or dispatch a
production release using this draft.

## Scope that was reviewed

Catalogue PR #738 is based on main
`8c5f46d1561304642e8c1f84759c0c79eec36c5f` and its reviewed head is
`d14f4c40e59d6ea274330b3c6c16b86071b23516`. Seven file statuses and blob IDs
are checked exactly; other source changes never qualify. The classifier
prototype is deliberately not connected to Output's workflow. Ordinary sends
and explicit Output manual dispatch retain the current Output behavior.
A candidate with wrong ancestry, unexpected diff or incomplete metadata halts.

The current Output workflow watches the shared Worker src directory, so a plain
merge of #738 starts Output deployment even though its catalogue is Agenda-only.
Changing that existing workflow in an intermediate main merge would also start
the same workflow. This separate draft changes no paths watched by it. After
reviewing a working root-only release adapter, a separately approved #738
amendment would be needed to implement a one-time, exact-scope decision job
in the same merge, with an independently reviewed control-file allowlist.
Check actual final main ancestry and source blobs; do not allow free-form
commit messages or mutable labels to select production scope. No override,
disabled workflow, CI skip, or broad path exclusion is a substitute.

## Evidence and proposed release protocol

Read-only Wrangler status identified Agenda root's active deployment
`0e2eee65-ab1c-42c4-b98c-17640a984ee7` as version
`9a686f47-8e08-479a-9c6f-31cf409f4e43` at 100%, created 25 December 2026
10:50 UTC. Its 19 binding names/types include both D1 databases, the research
Workflow and AI, KV, Vizier and two redacted secret bindings. The separately
observed current domain, cron, previews and observability must remain unchanged.

Cloudflare's official [version documentation](https://developers.cloudflare.com/workers/versions-and-deployments/)
distinguishes versions from traffic deployment. Its newer
[Create Worker Version API](https://developers.cloudflare.com/api/workers/versions/methods/create/)
supports explicit binding inheritance from an exact previous version UUID and
creation with deployment false. The legacy Wrangler script-version endpoint
instead inherits from the latest uploaded version, which may not be active.
[Create Worker Deployment](https://developers.cloudflare.com/api/workers/deployments/methods/create/)
can promote a particular version to 100 percent. Earlier offline Wrangler tests
also showed that an upload or promotion can issue automatic nonversioned
settings PATCH requests; the candidate therefore models only two exact POST
operations to the Agenda root and never invokes Wrangler live.

The fixture adapter exercises this prospective sequence:

1. Verify exact source and fixture bundle digest, existing signed Vizier grant
   and matching ALLOW receipt using the unchanged gate, with target
   `worker:agenda-intelligence-a2a` only.
2. Verify an independently reviewed complete active-version config and
   nonversioned snapshot; stop on any unknown/mismatched fields, binding,
   active deployment or source. Never read secret values.
3. Create a version with deploy false and all 19 bindings inherited from
   the exact verified active version, not from "latest"; no new resource IDs,
   secrets, vars or migration fields.
4. Verify the returned version, independently obtained module SHA-256,
   preserved binding payloads and current live state again before promotion.
5. Promote exactly the new version UUID to 100 percent; verify post-state and
   never automatically retry a partial or uncertain outcome. A failure after
   version upload may leave an unpromoted version. A failure after promotion
   requires human investigation; it is not reported as success or auto-rolled
   back.

## Production blockers (not waived)

- The new GA endpoint's actual authenticated response, config types and
  permissions have not been verified on this account. The local fixture shape
  is based on public documentation, not a live response from that new route.
  Existing legacy CLI read-only access was used; no auth header was extracted
  or intercepted.
- A strict dry-run using the actual pinned Wrangler 4.153.0 and exact #738
  checkout succeeded in a temporary HOME with no API credentials. It produced
  one ESM entry, research-entry.js, 11,835,544 bytes (SHA-256
  7f6a50c4ebec2703e182699eef137bd2251012e377d4db9f6f8b61687d304b07),
  containing both the catalogue path and CorridorResearchWorkflow, plus one
  15,570,694-byte application/source-map module. Metadata contained 17
  declared bindings and keep_bindings, with both active secrets omitted from
  source metadata. This is NOT proof that the newer API can round-trip that
  real bundle. In particular source maps may be returned semantically
  equivalent rather than byte-identical; the narrower one-module fixture
  deliberately rejects the observed extra source-map module. Preserve it,
  don't drop it: independently verify actual source-map semantics, exact
  entrypoint exports, runtime bindings and package metadata before enabling
  a production adapter. Exports, migrations, assets, containers, placement,
  package dependencies and unknown configuration remain blockers.
- Live transport, protected environment wiring and exact final main release
  identity are absent deliberately. The fixture calls the unchanged Vizier
  validator, not a real signer. An operational implementation must derive
  the clean immutable main commit and actual digest from Git, not caller data,
  and bind the exact compiled artifact and configuration to that decision.
- Fresh read-only full settings and binding comparison from authoritative
  endpoints must be proven (including actual domain, cron, observability,
  subdomain, all vars and bindings, active version and available secrets
  by name only). Never log credential values, never re-create resources.
- The two-write protocol is not an atomic compare-and-swap. A concurrent
  external deployment between the final GET and the promotion can race it.
  Require verified conditional deployment or a separately authorized exclusive
  change window plus independent protected-state checks; fixture tests cannot
  prove external concurrency control. Do not promote if this remains unresolved.
- Read-only capability verification, artifact build, exact-scope workflow
  integration and actual deployment each remain separate reviewed steps.
  No production adapter or auto-deploy exception is enabled by this draft.

## Reproduce the review

From the Worker directory:
```sh
node --test test/agenda-catalogue-release-review.test.js test/vizier-gated-deploy.test.js
node scripts/agenda-catalogue-release-review.js --deploy  # expected exit 2
```

All transport responses are synthetic, including the Vizier decision.
No production payment, Cloudflare write, live credential or rollout is involved.

## Read-only GA diagnostic preparation

GitHub's existing production environment permits only the main branch but
has no reviewer rule. Its Cloudflare deployment credential has write
capability, and no distinct read-only credential was found in secret-name
metadata. Do not repurpose the deployment token. No actual token value has
been accessed.

The additional offline diagnostic models exactly one GET to
`/accounts/{account_id}/workers/workers/agenda-intelligence-a2a/versions/9a686f47-8e08-479a-9c6f-31cf409f4e43?include=modules,sourcemaps`
on api.cloudflare.com, with redirects forbidden. This is the official
[GA Get Worker Version](https://developers.cloudflare.com/api/workers/versions/methods/get/)
endpoint. Only fixed redacted assertions leave the fixture, never the response
body, account ID, plaintext bindings, secret values, source code, map contents,
or exception details. Its fixture-shape PASS explicitly cannot prove live
authorization, source-map semantic equivalence or readiness to deploy.

The diagnostic has no network transport, credential reader, workflow_dispatch
or production job. It remains disabled. A future separately approved protected
main-only dispatch requires an independently verified, user-managed, distinct
read-only Cloudflare credential (prefer Individual Workers Content Read-Only
scoped to the Agenda root; no edit/write permissions), stored as a dedicated
protected secret. Review actual token scope and owner authorization without
copying any secret into chat or logs. Require explicit immutable reviewed source,
one GET allowlist, no redirects, no raw response logging, no uploads/artifacts,
bounded response and runtime, and a separate approval before running it. Do not
treat the existing main-only environment rule as human approval or wire a
write-capable token into this diagnostic. Even a real GA GET PASS would only
verify the capability/shape; release-gate, nonversioned settings and concurrent
deployment protection remain separate blockers.
