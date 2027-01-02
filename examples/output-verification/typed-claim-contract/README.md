# One optional typed-claim review contract

This local prototype supplements, not replaces, the existing [citation text
review](../README.md), [numeric report reconciliation](../report-reconciliation/README.md)
and the [scope-decoy replay](../scope-decoy-audit/README.md). A literal source
reference or matching number does not establish that the text has the same
scope, time, relationship, polarity or strength as its evidence. Use an
independent reviewer-selected mapping of the original evidence and a separate
mapping of the actual draft's declarations; check the two side by side.

The module reuses the existing report reconciliation function for exact decimal
comparison. No runtime, API, hosted UI, price, package or schema contract has
changed. No model, dependencies, source retrieval, network, or authorization.

## Run

From the repository root (Node 20+):

```sh
node examples/output-verification/typed-claim-contract/cli.mjs --example
node examples/output-verification/typed-claim-contract/cli.mjs --example-gtta
node examples/output-verification/typed-claim-contract/cli.mjs --example-vizier4dev
node --test deploy/cloudflare-worker/test/typed-claim-contract.test.js
```

All examples are fictional. The CLI takes one compact JSON file or `-` for
standard input; produce it with `JSON.stringify(packet)` (a final newline is
allowed). The compact round-trip check refuses duplicate keys and alternative
lexical encodings deliberately, not a general JSON Schema or canonicalization
standard. At most 500 KB input, 100 claims and 100 evidence declarations, with
bounded strings. `matched_declarations` exits **3** (hold for human review);
`hold` exits **2** (resolve listed issues, rerun). Neither permits release.
The JSON includes stable claim/evidence IDs, draft and source references and
findings, never source text. Keep any real packet and result locally; the tool
does not fetch, mutate, transmit or authenticate either file. Programmatic
callers can import `reviewTypedClaims(packet)` for an already parsed plain
JSON-data object and preserve its result fields.

## Input contract

A versioned packet has three keys: `contract: "agenda.typed-claim.v1"`,
`claims: [...]`, and `evidence: [...]`. All keys below are required;
undocumented keys are refused. IDs are case-sensitive bounded ASCII identifiers
(letters/digits plus dot, underscore, colon, dash), text fields are exact
case-sensitive labels, dates are valid ISO calendar dates (`YYYY-MM-DD`).
See the complete [worked declarations](fixture.mjs).

| Both sides | Meaning supplied by reviewer |
|---|---|
| `assertion_id`, `entity_id`, `scope` | Canonical asserted relationship/subject ID, target entity, and population or coverage; compare exactly. An assertion ID is not extracted from prose. |
| `period_start`, `period_end` | Period described by the claim, exact dates; not the publication or review date. |
| `relationship`, `polarity` | Caller-defined relationship ID (e.g. descriptive vs association vs causal); polarity `positive` or `negative`. No inferred entailment or causality hierarchy. |
| `metric_id`, `unit`, `value` | All null for nonnumeric assertions; otherwise explicit ID, same unit and ungrouped decimal string (15 integer and 9 fractional digits maximum). Same metric/entity/scope/period/unit checked before exact numeric comparison. No conversion, rounding, aggregation or imputation. |
| `evidence_id`, `source` | Reference to an explicitly reviewed declaration; `source` is exactly `{source_id,revision_id,locator}`. IDs/locator are inert labels, not cryptographic evidence or a verified URL. |

The claim adds `claim_id`, `draft_locator` (actual draft page/row/paragraph),
`as_of` (date for which support is requested), and `modality`. Allowed
modality labels are `possible`, `qualified`, `asserted`; the tool never
infers which may be weakened or strengthened. The evidence declaration
instead has `allowed_modalities`, a nonempty list of those explicit
reviewer-permitted labels; `review_status` (`reviewed`, `superseded`,
`uncertain`); `published_on`, `valid_from`, `valid_through`.
The latter interval is the reviewer's explicit coverage/validity decision,
not a computed date or proof of a source's current status. Unknown dates,
missing IDs, malformed declarations, ambiguous duplicate IDs, superseded
or uncertain sources, unpublished-at-as-of or outside reviewed validity
all hold. An evidence declaration can be reused by multiple distinct
claims, but the tool will not automatically choose another source if one
fails. A matching selected declaration cannot establish completeness or
absence of conflicting unselected evidence.

## Three mappings, one engine

- **Output Verification:** use the real claim line's ID/locator and actual
  source reference from the existing citation review; map the draft and the
  source independently. Add metric fields from the existing reconciliation
  CSV when applicable. The example describes eight fictional workshops, not
  a real report.
- **GTTA:** keep the existing [MemoArtifact / evidence packet handoff](https://github.com/vassiliylakhonin/global-think-tank-analyst/blob/main/docs/evidence-packet-handoff.md)
  and run its normal Agenda citation check. For externally checkable claims,
  copy the stable claim ID and actual `source_refs` / source catalog ID to
  the local packet. Reviewer adds revision, locator, covered period,
  as-of date and typed semantics independently. Do not recast inference,
  judgment or reasoning-only scenarios as externally established claims.
  The worked memo mapping permits only a possible pilot under a fictional
  notice; changing its modality to asserted holds.
- **Vizier4Dev:** use its [programme and partner-return contract](https://github.com/vassiliylakhonin/vizier4dev/blob/main/docs/programme-file.md).
  Map the programme ID to entity, indicator code to metric, reporting
  period dates, declared unit/value, and specific partner coverage to scope;
  take the real return-round locator and evidence revision from a reviewer
  with the source. An exported partner digest/attestation is not independent
  truth or proof of full consortium coverage. The worked mapping checks
  one partner's 41 commissioned points and refuses extrapolation to all
  partners; don't convert partial or blank values to zero. This is a
  companion packet, not a new field added to imported programme files.

The examples and tests exercise the common function, not live integrations
or adapters installed inside those repositories. Do not paste synthetic
IDs or guessed metadata into a real review. Incomplete evidence stays a hold.

## Research context and limits

Recent research motivates the *shape* of the separable review:

- [ForceBench / evidence force](https://aclanthology.org/2026.findings-emnlp.1577/)
  distinguishes multiple ways a relevant citation can under-warrant a claim.
- [Vera-Life / evidence lifecycle](https://aclanthology.org/2026.groundlm-1.18/)
  highlights that a supporting citation may be stale or superseded.
- [Claim-locked reporting](https://aclanthology.org/2026.emnlp-main.357/)
  explores binding reportable content before prose generation.

These are design references, not reproduced evaluations. The local check
only compares supplied declarations. It does not parse or bind the draft
prose to the mapping; does not infer entity identity, scope, modality,
causality or freshness; does not assess semantic support, source authenticity
or factuality; and cannot know whether a reviewer omitted a source or claim.
A person must verify the draft against the selected mapping and inspect
actual sources and lifecycle evidence. Never let a drafting model silently
supply both sides or substitute a clean result for reviewer approval.
