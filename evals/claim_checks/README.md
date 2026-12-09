# Small evidence-check diagnostic suite

This is a hand-labelled diagnostic set, not a representative accuracy benchmark.
It contains public-source snapshot checks and labelled synthetic probes. The unpublished
paper and its Annex B text are not distributed. No LLM judge or network call is used.

## Reproduce

```bash
python evals/claim_checks/run.py --repeats 25 --out /tmp/claim-check-results.json
```

The checked-in [results.json](results.json) records the suite SHA-256, package/Python
versions, platform and full-service times (including validation and indexing). One
warm-up per case is excluded. Times vary by machine, input size and corpus.
This is not a 2 ms guarantee or a comparison against another verifier.

## Recorded run

Python 3.12.15; 25 repeats per case; 14 cases.

- Review-needed cases: 6 caught, 2 missed.
- Supported cases: 4 clear, 2 false positives.

| Case | Source kind | Outcome | Median ms | p95 ms |
| --- | --- | --- | ---: | ---: |
| public-growth | public_source | clear | 12.154 | 12.274 |
| public-growth-wrong | public_source_mutation | caught | 12.029 | 12.137 |
| public-tariff-paraphrase | public_source | false_positive | 12.113 | 12.31 |
| public-no-source | public_source_question | caught | 0.374 | 0.418 |
| exact | synthetic | clear | 0.54 | 0.579 |
| negation | synthetic | caught | 0.568 | 0.602 |
| quote-absent | synthetic | caught | 0.756 | 0.815 |
| wrong-entity | synthetic | caught | 0.897 | 0.956 |
| unrelated-number | synthetic | caught | 0.837 | 0.874 |
| decimal | synthetic | clear | 0.729 | 0.767 |
| unicode | synthetic | clear | 0.779 | 0.821 |
| semantic-role-reversal | synthetic | missed | 0.496 | 0.553 |
| semantic-causality | synthetic | missed | 0.501 | 0.546 |
| valid-paraphrase | synthetic | false_positive | 0.484 | 0.521 |

The semantic role reversal and reversed causality pass despite being unsupported.
The tariff paraphrase and a synthetic valid paraphrase are flagged despite human
support. These are known limits, not cases removed to improve a score.

Expected labels mean "needs evidence review" versus "supported by this supplied
excerpt", not truth labels. Public claims are checked against frozen excerpts,
not current live documents. Each case has an annotation or kind in [cases.json](cases.json).
The prior PSD replay used a researcher translation; it is kept private and not
mixed into this public set. A source missing from the packet is a structural gap,
not proof that the claim is false.

Public excerpts come from the [EBRD release](https://www.ebrd.com/home/news-and-events/news/2025/ebrd-and-eu-help-improve-sustainability-of-transportation-throug.html)
and [TITR tariffs page](https://middlecorridor.com/en/for-clients/tariffs).
Snapshots were assembled on 2026-11-12 and the public pages rechecked on 2026-11-13.
EBRD excerpt formatting was normalized in the earlier run (EUR spelling, 2.5).
No unsupported relative-speed, production-accuracy or hallucination-prevention claims.

## Deterministic synthetic mutations

All 32 cases are synthetic: 16 altered claims and 16 paired unchanged controls.
No random sampling, LLM judge, new matching rule or claim about real-world error rates.
The generator applies one declared edit per seed: sign flip, bound-direction swap,
digit transposition, or Cyrillic/Latin homoglyph substitution in a distinct identifier.
The Unicode spelling, not a model judgment, defines identifier equality for this set.
Inequality edits change a constraint, but the two bounds can overlap at equality.

```bash
python evals/claim_checks/mutations.py --check
python evals/claim_checks/mutations.py --out /tmp/mutation-results.json --repeats 25
```

[Generated cases](mutation_cases.json), [generator](mutations.py), [recorded results](mutation_results.json).
Recall = caught / (caught + missed). Precision = caught / (caught + false alarms),
using only the four mutants and four paired identical controls per type. A null
precision means no positive predictions, not perfect or zero precision. These
small, balanced synthetic metrics are not production precision or accuracy.

| Mutation | Caught / altered | Missed | False alarms / controls | Recall | Precision |
| --- | ---: | ---: | ---: | ---: | ---: |
| sign_flip | 4 / 4 | 0 | 0 / 4 | 1.00 | 1.00 |
| bound_direction | 0 / 4 | 4 | 0 / 4 | 0.00 | undefined (no flags) |
| digit_transposition | 4 / 4 | 0 | 0 / 4 | 1.00 | 1.00 |
| homoglyph | 0 / 4 | 4 | 0 / 4 | 0.00 | undefined (no flags) |

Every generated case remains in the report, including failures. Unchanged controls
are intentionally easy exact matches; absence of false alarms here does not show
paraphrase quality. The original 14-case set retains its paraphrase false positives.
Use per-case issues and full-service timing from the JSON, not an aggregate marketing
claim. This change extends the benchmark only; the verifier is unchanged.

## After narrow bound/confusable rules (2026-11-13)

The original reports above are retained unchanged as the before baseline at
commit `4e87ae7`. [Mutation after report](mutation_results_after.json) and
[14-case after report](results_after.json) use the identical frozen case hashes.
Only the local Python evidence-packet checker and RAG adapter gained two narrow
review diagnostics; the hosted JavaScript `review_answer` is unchanged.

| Mutation | Before caught / 4 | After caught / 4 | Controls falsely flagged before / after |
| --- | ---: | ---: | ---: |
| Sign flip | 4 | 4 | 0 / 0 |
| Bound direction | 0 | 4 | 0 / 0 |
| Digit transposition | 4 | 4 | 0 / 0 |
| Mixed-script homoglyph | 0 | 4 | 0 / 0 |

Within this tiny synthetic set, recall is now 4/4 for each type and precision
is 4/(4+0) for each type. This is targeted regression coverage, not a claim that
all inequalities or confusables are handled. The 14-case public/synthetic set
is unchanged: 6 caught, 2 semantic misses, 4 clear, 2 false positives. Its two
paraphrase false positives were not fixed or dropped to improve this result.
No claim of production accuracy, general hallucination prevention or speedup.

The extra unit tests include unchanged mixed identifiers, ordinary bilingual
prose, equivalent upper-bound wording, distinct currencies/numbers, unrelated
entities, multiple clauses, and same-direction supplied sources. Those tests
check the new diagnostic codes, not absence of every older lexical warning.
A valid paraphrase may still require review under existing lexical rules.

## Comparing two source figures before reconciling them

The local citation checker and this offline study answer different questions.
On release 1.27.2, two separately attributed quotations in each of the Aktau
and Mointy packets return `packet_complete` / `factuality_status=not_assessed`
through both the strict CLI and stdio MCP. This confirms the packet check
behaves as scoped; it is not an opinion about whether the figures are
interchangeable. The experiment below is not part of the installed check,
MCP, a paid call or a new endpoint.

```bash
python evals/claim_checks/numeric_comparability.py --check
python evals/claim_checks/numeric_comparability.py --case aktau-grant-ceiling-vs-annex-contribution
python evals/claim_checks/numeric_comparability.py --case mointy-appraisal-vs-design-option-1
```

**Cutoff before coding:** Compare only explicitly identical metrics, reference
periods, units, geographies, scopes, evidence status, figure basis and declared
precision. A known difference yields `not_comparable`. If none is known but a
dimension is missing, the result is `cannot_decide`. Only when all fields
match can unequal decimals request reconciliation, or matching decimals be
recorded as numerical agreement. Never convert units, infer an alias, infer
precision from formatting, or turn numerical agreement into a truth verdict.
A reviewer supplies and verifies the labels, plus one named document to check.
The minimum acceptance test was no false conflict on the declared non-conflict
controls, detection of both matched-basis disagreements, and a specific next
document for each public example.

[The frozen case set](numeric_comparability_cases.json) contains four public
source pairings and 17 synthetic pairings. The comparator matches 21/21
labels: 2 actual same-basis discrepancies to reconcile, 14 pairs to keep
separate, 4 with insufficient comparability information and 1 numerical
agreement. No false conflict on the 19 controls, which include identical
values with differing planned versus signed status. A naive unequal-number
alarm catches both synthetic discrepancies but falsely flags 15/19 controls.
The naive rule is a straw baseline, **not** Agenda 1.27.2 production behavior.
These are hand-annotated checks, not a sample of general accuracy or a claim
that the labels could be obtained automatically.

- **Aktau:** The [EBRD PSD](https://www.ebrd.com/home/work-with-us/projects/psd/53786.html)
  gives an APIF capital grant ceiling of €10m. The [EU Delegation annex](https://www.eeas.europa.eu/delegations/uzbekistan/global-gateway-trans-caspian-transport-corridor-and-connectivity-investors-forum-key-deliverables_en?s=233)
  describes a €10.4m EU contribution in a financing package. The documents
  do not establish an identical basis or the relationship between figures.
  Keep both attributions; request the signed APIF co-financing grant schedule
  and reconcile the annex line. Do not compute a €0.4m gap or add the amounts.
- **Mointy:** The [World Bank release](https://www.worldbank.org/en/news/press-release/2026/02/19/world-bank-support-to-enhance-rail-connectivity-and-logistics-in-kazakhstan)
  describes 322.3 km as Component 1 financing scope. The [Kazakh design table](https://hearings.ndbecology.gov.kz/Public/PubHearings/LoadFile/248712#page=155)
  lists 366 km for option 1 and 322.3 km for option 4 (printed p. 153,
  PDF p. 155). Matching lengths alone do not link the appraisal and design
  scopes. Request the approved KTZ alignment with endpoints, option,
  chainage and revision; ask for the as-built survey only if actual length
  is the question. Nothing here establishes construction or service status.

## Offline holdout: Altynkol and China–Laos

The separate [frozen holdout](numeric_comparability_holdout.json) includes six
public-source pairs and four synthetic pairs. Labels were fixed before running
the unchanged comparator. All ten match in either input order: one numerical
agreement, three with a missing dimension, five to keep separate, and one with
a matched-basis discrepancy. The set tests routing on supplied labels, not
source extraction or general accuracy.

```bash
python evals/claim_checks/numeric_comparability.py --cases evals/claim_checks/numeric_comparability_holdout.json --check
```

For example, 76.9 and 76.4 hours on Altynkol remain unresolved because the
basis of the 76.4-hour figure is not documented. For China–Laos, 427 cross-border
freight trips are a subset of 2,023 total freight trips, not a second estimate
of the same count. An intentional boundary test mislabels the overall total
as cross-border. The comparator then reports a numerical disagreement, not a
factual verdict. A reviewer must still check the annotations against each
source. This holdout changes no installed checker, MCP behavior or deployment.
