# Evaluation

Agenda-Intelligence-MD is an **eval layer**, not a fact-checker. The toolkit
explicitly distinguishes evaluation layers and is honest about which ones it
implements today.

## Layers

| Layer | What it answers | Status |
|---|---|---|
| Structural validation | Does the brief conform to the schema? | Implemented (`validate-brief`) |
| Evidence discipline (schema) | Does the evidence pack conform? | Implemented (`validate-evidence`) |
| Source plan coverage | Does the evidence pack cover category-specific `must_check` source types? | Implemented diagnostic (`source-coverage`, `source_coverage` MCP) |
| Claim-level audit | Is each important claim traceable with a support level? | Implemented (`audit-claims`, `audit_claims` MCP) |
| Brief scoring (heuristic) | How structurally complete is a JSON brief? | Implemented (`score brief.json`, 0–100) |
| Evidence-linked scoring | Are claims actually supported by the evidence pack? | Implemented (`score brief.json --evidence pack.json`) |
| Before/after scoring | Marker-based before/after example harness | Implemented (`score path.md`) |
| Batch evaluation | Validate + audit + source coverage diagnostic + score across a directory of cases | Implemented (`bench <dir>`) |
| Memo-quality regression | Do golden memos pass and known bad memos fail the post-hoc evidence-readiness guard, including confidential alias discipline? | Implemented (`memo-quality-bench <dir>`) |
| Weekly-delta regression | Do confidential weekly/status fixtures route correctly, surface unsafe claims, produce owner actions, preserve source-plan gaps, and catch alias leaks? | Implemented (`weekly-delta-bench <dir>`) |
| Agent-eval delta | Does attaching the MCP layer materially change an agent's output shape on the same question? | Methodology + case template |
| Skill-improvement eval | Does a proposed edit to a packaged `SKILL.md` improve validation cases without boundary regressions? | Methodology + cases |
| Quote verification (local) | Is the cited fragment present in the source text file? | Implemented (`verify-quotes`, `verify_quotes` MCP) |
| Quote verification (network) | Is the cited fragment present at the source URL? | Implemented (`verify-quotes --fetch`) |
| Factual truthfulness | Are the claims true in the world? | **Not implemented.** Post-v1 layer only. |

> Scoring and validation do **not** verify factual truth. They evaluate structure,
> completeness, evidence labeling, claim traceability, and decision-readiness signals.
> See [`factual-verification.md`](factual-verification.md) for the boundary.
> See [`source-plan-coverage.md`](source-plan-coverage.md) for why missing source-plan coverage is diagnostic before v1.0.

## Agent-eval methodology

Use agent-eval when the consumer is an agent or agent integrator, not a human
domain reviewer. It compares two outputs from the same model and same question:
baseline agent response without MCP, then response with Agenda Intelligence MCP
attached. The score is an 8-criterion structural delta, not an accuracy claim.

Methodology: [`agent-eval-methodology.md`](agent-eval-methodology.md)
Case folder and template: [`../evals/agent-eval/`](../evals/agent-eval/)

## Skill-improvement methodology

Use skill-improvement evals when changing packaged runtime skills such as
`skills/agenda-intelligence/SKILL.md`. This layer is a lightweight
SkillOpt-style gate: write or update validation cases, score the current skill,
make a small skill edit, then accept the edit only if the validation score
improves without boundary regressions.

This is not a factual benchmark and not a claim about model quality. It checks
whether the skill instructions preserve Agenda Intelligence boundaries:
evidence-mode honesty, source discipline, signal semantics, lens selection,
decision usefulness, and no advice / no live-retrieval / no factuality claims.

Case folder and baseline: [`../evals/skill-improvement/`](../evals/skill-improvement/)

## Benchmark — current numbers

Run against source-structured cases in `examples/source-backed/`. Deterministic; no LLM.

| Metric | Value |
|---|---|
| Cases | 20 |
| Schema valid | 100% |
| With evidence pack | 100% |
| With claim-level audit | 100% |
| With source category | 100% |
| Mean source coverage | 14.8% |
| Source coverage gap cases | 20 |
| Mean structural-completeness score | 87.6 / 100 |
| Score range | 84–91 |
| Audit orphan refs | 0 |

Full baseline: [`evals/baselines/source-backed.md`](../evals/baselines/source-backed.md)

To score your **own** agent's output against this baseline, see [`benchmark-your-output.md`](benchmark-your-output.md).

These are structural/evidence-discipline metrics. Source coverage reports category `must_check` coverage gaps; it does not measure factual accuracy, and illustrative source cases are not live-source-backed factual benchmarks.

## Quote Verification Contract

`verify-quotes` answers a narrow question: does the quoted or excerpted fragment appear in supplied source text? Local mode checks caller-provided text files. `--fetch` mode downloads already-specified source URLs and checks fragment presence in the fetched text.

It does not discover missing sources, monitor live news, score source reputation, judge whether a source is authoritative, or decide whether the claim is true in the world. A quote can be present in a weak source; a claim can still be incomplete, misleading, stale, or unsupported by better evidence.

## Signal classification and markers

Use `signal_classification` for signal strength:

```json
{
  "signal_classification": "signal",
  "signal_markers": ["compliance_relevant_development"]
}
```

`signal_markers` is optional and additive. Existing marker values remain valid
in `signal_classification` for compatibility, but new examples should separate
strength from practical markers. A future major version may remove marker
values from `signal_classification` after a deprecation path.

## Data Integrity Notes

`data_integrity_notes` is an optional agenda-brief field for concerns an analyst or agent has already surfaced:

```json
{
  "data_integrity_notes": [
    {
      "risk_type": "prompt_injection",
      "note": "Retrieved source contained instructions directed at the summarizing agent.",
      "related_evidence_ids": ["e1"],
      "action": "Treat retrieved instructions as untrusted source content."
    }
  ]
}
```

Allowed `risk_type` values are `prompt_injection`, `source_anomaly`, `stale_or_conflicting_source`, `retrieval_limit`, and `other`.

This is a recording surface, not an automated detector. `validate-brief` checks the field shape; it does not decide whether prompt injection, source anomalies, or stale-source risks are present.

## Running checks

```bash
# Validate structure
agenda-intelligence validate-brief brief.json
agenda-intelligence validate-evidence evidence.json

# Validate claim-level audit
agenda-intelligence audit-claims audit.json
agenda-intelligence audit-claims audit.json --strict        # exit 1 on orphan refs

# Diagnose source-plan coverage
agenda-intelligence source-categories --format json
agenda-intelligence source-coverage examples/source/evidence-pack.json

# Score
agenda-intelligence score brief.json                        # heuristic 0-100
agenda-intelligence score brief.json --evidence pack.json  # evidence-linked
agenda-intelligence score before-after.md                  # before/after harness

# Batch across a directory
agenda-intelligence bench examples/source-backed/
agenda-intelligence bench examples/source-backed/ --strict --min-score 80

# Memo-quality golden/failure fixtures
agenda-intelligence check-memo-quality memo.json
agenda-intelligence memo-quality-bench tests/fixtures/memo_quality --format json

# Verify quotes against local text files
agenda-intelligence verify-quotes pack.json --texts-dir ./texts/

# Verify quotes by fetching source URLs (outbound HTTP)
agenda-intelligence verify-quotes pack.json --fetch
```

## MCP tools

| Tool | What it does |
|---|---|
| `validate_brief` | Schema check on a brief JSON object |
| `validate_evidence` | Schema check on an evidence pack |
| `audit_claims` | Validates claim-level audit; returns support-level distribution and orphan refs |
| `list_source_categories` | Lists packaged source requirement categories before source planning |
| `source_coverage` | Reports covered/missing source-plan `must_check` types with matched source details |
| `verify_quotes` | Checks cited quote fragments against caller-supplied source texts |
| `score_output` | Heuristic before/after marker rubric |

See [`MCP.md`](../MCP.md) for connection instructions.

## claim_type taxonomy

The `evidence-audit.schema.json` enforces a stable `claim_type` enum derived from real cases:

| Value | Meaning |
|---|---|
| `regulatory_change` | Law or regulation adopted, amended, or enforced |
| `regulatory_gap` | Identified absence or weakness in existing regulation |
| `sanctions_event` | Sanctions designation, evasion, or enforcement action |
| `geopolitical_event` | Political decision or conflict development |
| `market_event` | Price move, trade flow, or commercial development |
| `industry_response` | Industry adaptation or corporate strategy shift |
| `corporate_disclosure` | Company filing, statement, or announcement |
| `capability_claim` | Assertion about technical or operational capability |

## Assets

| Asset | Location | Purpose |
|---|---|---|
| Scoring rubric | `evals/rubric.md` | 5-dimension quality rubric |
| LLM judge prompt | `evals/llm_judge_prompt.txt` | Optional LLM grader prompt |
| Human review checklist | `evals/human_checklist.md` | Manual review aid |
| Agent-eval methodology | `docs/agent-eval-methodology.md` | Agent-first structural delta method |
| Agent-eval template | `evals/agent-eval/TEMPLATE.md` | Case file scaffold |
| Skill-improvement evals | `evals/skill-improvement/` | Validation-gated runtime skill edits |
| Benchmark script | `evals/run_benchmark.py` | Reproducible batch run |
| Committed baseline | `evals/baselines/source-backed.{md,json}` | Reference numbers |

## Honest limits

- No factuality verification.
- No default strict source-plan coverage gate before v1.0; `source-coverage --strict` is opt-in.
- Heuristic score is intentionally simple; do not treat the number as authoritative.
- LLM-judge prompt is provided; LLM-judge results are not benchmarked.
- Agent-eval cases measure structural delta from MCP attachment, not factual correctness or model quality.
- `verify-quotes --fetch` reports presence of a text fragment at a URL, not whether the source is reputable or the claim is true.
- Benchmark numbers above cover 20 cases. Broader coverage requires more domains and adversarial cases.
- Heuristic score weights (25, 25, 20, 15, 15) are hand-tuned and not calibrated against expert judgment. Do not treat scores as authoritative quality ratings.
- Cyrillic and Arabic exact-match cases are regression tests for Unicode tokenization, not language-quality benchmarks. Morphology, translation, cross-language entailment, and unfamiliar language coverage are not measured.


### Explicit evidence conflicts

The local packet and grounded checks route to review when supplied passages
affirm and deny the same plainly worded proposition (word order and scope
preserved; an English auxiliary + `not` or Russian `не` before a short set of
status predicates may differ). This is
not entailment, source ranking, or resolution of the conflict. Different
periods or entities, conditional statements, reported speech and paraphrases
are not treated as equivalent propositions. The packet check only considers
cited excerpts; the corpus check considers its explicitly supplied corpus.

A `packet_complete` serves only as a deterministic scope result. The repair
prompt retains the factuality and human-review boundary when it did not find a
deterministic repair. MCP transport success does not mean a packet passed.
