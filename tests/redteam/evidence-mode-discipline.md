# Evidence-mode red-team notes

The original task brief is historical. The current contract and limitations are in [Evidence modes](../../docs/evidence-modes.md) and the [threat model](../../docs/threat-model.md). Re-run the checks instead of relying on the old results:

```sh
python3 -m pytest tests/test_evidence_mode_discipline.py tests/test_memo_quality.py -q
```

These are structural regression tests, not evidence of factual accuracy or practitioner validation.
