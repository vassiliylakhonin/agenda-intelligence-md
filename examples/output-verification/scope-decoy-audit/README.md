# Scope-decoy replay: when the right number belongs to the wrong evidence

Inspired by [Beyond fabrication](https://arxiv.org/abs/2610.38691v2) and [Beyond Hallucinated References](https://arxiv.org/abs/2612.14537). No authors' data or implementation reused. A purposefully chosen 12-case synthetic fixture compares two **already existing** Agenda paths from commit 194ebda6616d6e82db7565bc294fb4ef04b223c0. No new runtime features or network calls.

Run the fixture from the source checkout (Node.js 20+, no npm install):

```sh
node examples/output-verification/scope-decoy-audit/replay.mjs
```

Text review flagged five of ten intentionally unsupported numerical statements. The other five were routed to human review without findings, a documented limitation; no release or authorization was given. The existing structured report-to-source reconciliation flagged all ten with explicit manually mapped metric ID, period, scope, unit and value, while the two valid controls matched. Two executions produce the same JSON; [expected.json.txt](expected.json.txt) is the reviewable JSON-text observation (not an evidence-audit request), checked by the existing report-reconciliation test suite. These are fixed test examples, not prevalence, accuracy, real customers or automatic semantic extraction. Humans must validate the mapping, source scope, provenance and meaning. A valid number at the wrong stage (planned versus delivered, quoted versus settled) is not enough for a decision.

## Two-step local handoff

1. Run the [text preflight](../README.md#local-report-acceptance-preflight) using the actual draft and cited excerpts. Repair missing citations, quotes and numeric findings. A clean text result still needs human review.
2. If a decision depends on a number's exact scope, map each report and source row **explicitly** to the same metric ID, period, scope and unit. Distinguish stage in the metric ID: e.g., `planned_it` and `accepted_it`, or `quoted` and `settled`. The checker does not infer those fields from prose; a person must verify the mapping before running the [structured reconciliation](../report-reconciliation/README.md).

For example, suppose a fictional report claims **120 participants in 2026** but the cited record describes 120 in 2025 and 102 in 2026. Save the following two files after manually confirming the mapping:

`draft.csv`:
```csv
metric_id,period,scope,unit,value,reference
participants,2026,North,people,120,report row 1
```

`sources.csv`:
```csv
metric_id,period,scope,unit,value,reference
participants,2025,North,people,120,ledger row 5
participants,2026,North,people,102,ledger row 9
```

```sh
node examples/output-verification/report-reconciliation/cli.mjs draft.csv sources.csv
```

The structured result identifies a `value_discrepancy` (+18) for ledger row 9. Review the scope, source and suggested value; attach the repair queue to human review without automatic correction or release. Both steps are offline from an existing checkout, with no account, model, wallet or upload.
