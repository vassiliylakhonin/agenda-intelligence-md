# Report-integrity review (offline opt-in example)

This companion to [report reconciliation](../report-reconciliation/README.md) asks a different question.
The existing reconciler compares mapped draft records to supplied source records, and already documents
that aggregation, semantic identity and authenticity are outside its scope. Even perfectly matched
rows can contain an internally inconsistent supplied total. No existing contract or runtime is changed.

The example only checks a **reviewer-declared** metric/period/scope/unit and a complete expected
roster. It reports repair/review actions, not decisions, source authenticity or fabricated-data findings.

## Run offline

From the repository root (Node 24, standard library only):

```sh
node examples/output-verification/report-integrity-review/test.mjs
```

The command runs the dependency-free synthetic fixtures and assertions, including the original
report reconciler, and prints JSON to stdout. Save the JSON yourself if useful. No network calls,
installation, model inference, payment, real report, client data, or website is involved. CI invokes
the same command through a focused Python test when Node is present.

To experiment locally with a synthetic mapped packet:

```js
import { check } from './examples/output-verification/report-integrity-review/check.mjs';
import { fixture } from './examples/output-verification/report-integrity-review/fixtures.mjs';
const result = check(fixture({ altered: true }));
console.log(JSON.stringify(result, null, 2));
```

## Input contract (bounded JSON-compatible object)

- `roster`: expected stable subject IDs, unique and complete as explicitly confirmed by the reviewer
  (`roster_verified_by_reviewer: true`). That assertion is input, not authenticated evidence.
- `period`, `scope`: exact reviewer-assigned identifiers; no date, scope, metric or unit inference.
- `metrics`: IDs, unit strings and `aggregation` of `sum`, `binary` or `none`. For sums use one
  `@aggregate` row and set `disjoint_and_additive_declared: true` **only** when each subject contributes
  separately to an additive total. Otherwise the aggregate remains unassessed.
- `rows`: metric ID, subject ID (or `@aggregate` for a sum), exact scope, period and unit,
  value decimal string (no floats, exponents or unit conversion) and a source locator `reference`.
  Duplicate, missing, unknown, wrong-context and invalid rows are review findings; a duplicate
  is never silently resolved. Values are parsed into scaled integers (15 integer/9 decimal digits).
- `relations`: optional reviewer-specified pairs of same-unit metric IDs with `kind` set to
  `independent` or `declared_offset`; for the latter declare the exact decimal `offset` so
  the check can compare right minus left to that rule. For an independent pair, at least six
  usable aligned observations and variation in both series are needed before checking for
  exact constant offsets or equality. No statistical inference is performed.
- This small example bounds rows and roster-by-metric entries to 500 each, metric definitions and
  relations to 20 each, and identifier/locator length to 200 characters. It is not a spreadsheet
  ingestion or arbitrary file validation API.

## Fictional scenarios and expected results

| Scenario | Bounded expected finding |
| --- | --- |
| Six schools: 18, 21, 15, 22, 17, 19; supplied total 116 | Aggregate expected 112; delta +4 (review) |
| Same values, supplied total 112, independently varying follow-up | No finding in these checks; human review remains |
| Allegedly independent metric equals first metric plus 10 at all six schools | Request provenance and independence; cannot infer fabrication |
| Exact declared +10 rule and correct total | Declared formula matches; no anomaly finding |
| Declared +10 rule, one value differs | Declared formula discrepancy |
| Six expected IDs, one missing or duplicated | Coverage unresolved; do not calculate a population total |
| Explicit binary outcome, 100 expected, 80 valid observed incl. 64 successes | Observed 64/80; population range 64/100–84/100 conditionally, no imputation |

The two fictional 13-row draft/source comparisons still produce 13 exact row matches and zero
rows requiring review in the existing reconciliation example. That is **not a defect** in the
documented row-level contract: it means matching the supplied inputs is not the same as validating
their implied calculations or coverage. The additional review flags the inconsistent total and
the exact independent-series relationship while the independent control has zero findings.
Constant series such as all-zero outcomes and small samples are explicitly marked unassessed
for the relationship check. Exact equality between two nonconstant independent series is
also an unexplained offset (zero); it may have a legitimate explanation.

For binary outcomes, the range is worst-case arithmetic conditioned on the complete, known
roster and the explicit two-outcome model. It is neither a confidence interval nor an estimate
of the missing subjects' outcomes. A mismatched or unknown subject blocks the range instead
of silently changing the denominator. A user's reported rates must be labeled with their denominator.

The result always says human review required, authorization not granted, source authenticity
and fraud not assessed. Empty repair queues are not approval or evidence of factual accuracy,
independence or absence of fraud. No automatic correction or normalization is performed.
Reviewers must validate the roster and metadata independently, define any domain-specific range
or aggregation constraints, and examine source provenance. These scenarios are synthetic,
not a benchmark of real-world accuracy or regulatory compliance.

## Research context

Two public abstracts motivated these independent synthetic tests, without use of their datasets
or replication of their methods/results:

- [Cooked Data, Clean Report: Language Models Vouch for Fabricated Research Results, 30 December 2026](https://arxiv.org/abs/2612.49090).
- [Who Writes It Down: Measuring Documentation Selection in Infrastructure Cost-Overrun Evidence, 2026](https://doi.org/10.2139/ssrn.7249581).
