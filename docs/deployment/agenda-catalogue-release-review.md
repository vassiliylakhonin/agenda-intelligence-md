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

## GA read capability proven; upload-only fixture (26 December 2026)

The separately approved, manually reviewed GET in #740, run 51925236193,
returned HTTP 200 / GA_READ_SHAPE_PASS for the exact active Agenda version.
It confirmed all 19 binding names and types, compatibility date/flags, the
main module and a source map with valid basic shape. It explicitly reported
source_map_semantics_verified=false and deployment_ready=false.

A second strict Wrangler 4.153.0 dry-run from exact #738 candidate
d14f4c40e59d6ea274330b3c6c16b86071b23516, empty HOME, no credential, reproduced
11,835,544-byte JavaScript SHA256
7f6a50c4ebec2703e182699eef137bd2251012e377d4db9f6f8b61687d304b07.
The generated map (15,620,278 bytes) had 169 sources, 893 names, 127,584
generated lines and 799,134 segments. A local TraceMap comparison passed
8/8 synthetic equivalent/altered variants. The map byte size differed from
the earlier build; do not assume map bytes reproducible across workspaces.
Bind the actual final reviewed artifact's raw and semantic digests.

The new upload-only fixture strictly models one GA version creation request
(`POST /accounts/{account_id}/workers/workers/agenda-intelligence-a2a/versions?deploy=false`),
with exact code and map modules and all 19 bindings inherited from the exact
active version, never latest. The query parameter is explicit; no config or
deployment request is part of this model. It binds candidate commit, exact
source diff, active version, full normalized reviewed snapshot and
deployment IDs/digests, code bytes, raw uploaded map and semantic map digests
to the extended Vizier request. The unchanged existing response validator
must validate its complete request hash and owner-signed ALLOW provenance;
a separate exact upload-plan approval is required. Fixtures do not establish
that the live Vizier service accepts these extended action parameters.

Stack-trace semantic comparison decodes regular v3 base64 VLQ mappings into
each generated line and column, mapped source string, original line/column
and optional symbol; sourceRoot is compared exactly. JSON formatting,
equivalent source/name table reordering, and omitted sourcesContent are
accepted. Unexpected map extensions, indexed maps, altered mappings, paths
or symbols are refused. This is a deliberately conservative comparison:
Cloudflare documents equivalent rather than byte-identical returned maps,
not every permitted normalization. No provider map round-trip has been
performed.

The upload-only fixture rejects unknown config, exact snapshot/receipt
drift, dirty or changed source, missing approval, preview-enabled settings,
unexpected preview URL or post-upload changes. It re-reads full reviewed
version/deployment and nonversioned snapshots immediately before and after
fixture upload; the workflow snapshot must also include name, class, bound
worker, retention and scheduled triggers. Only the explicit fixture
transport can run; no live client, credential lookup, workflow dispatch,
production upload, promotion, retry, cleanup or rollback exists in this
model. The older two-write model above is retained as an offline protocol
illustration, not an actionable path.

**Actual production still blocked:** Agenda has workers.dev and preview URLs
enabled. A version with deploy=false may still be routable through a
version preview and bound to real resources. Do not disable existing preview
settings or infer that no active traffic means no access. The model refuses
this real configuration before any upload. We have not proved a way to
suppress preview access for just the candidate without mutating existing
settings. The complete authoritative normalized root version, all binding
values/identities (secret values never read), nonversioned settings and
workflow snapshot are not yet independently compared through the new API.
The old source classifier remains tied to the originally reviewed main
parent; #740 changed main. Final source review, exact new main identity and
one-time catalogue-only auto-deploy exclusion are separate steps. A staging
worker would not prove the production bindings or race; it is not required
for this review and has not been created.

Do not merge or activate #738 on the basis of a fixture pass. If a safe
preview isolation method and exact existing invariants are proven, review
the final immutable main/artifact and one exact upload-only operation,
request owner approval for the new write and separately verify the actual
unpromoted version before considering any promotion. Promotion remains a
different authorization and still needs an exclusive change window or
documented conditional deployment guard. No current live writes.

The new fixture comparator was independently cross-checked on the actual
15.6 MB dry-run map using cached TraceMap-decoded mutations: 8/8 checks
passed (127,584 generated lines). This remains local evidence only.
