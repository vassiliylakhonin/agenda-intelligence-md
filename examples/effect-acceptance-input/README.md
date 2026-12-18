# Check an after-action claim against a separate observation

A workflow's completion signal doesn't tell a reviewer what its backing system did. Give this local verifier two files: the caller's expected scope and cardinality, and an export generated separately by the system that records the effect.

**expectation.json**

```json
{
  "schema": "agenda.effect-expectation.v1",
  "scope": {"operation_id": "demo-op-01", "effect_kind": "ticket_created", "target_ref": "demo-queue"},
  "expected_effect": "exactly_one"
}
```

Use `"expected_effect": "none"` if the workflow should have produced no effect. For example, review a denied action by checking the backing system, not the agent's claim that it was denied.

**observation.json**

```json
{
  "schema": "agenda.effect-observation.v1",
  "scope": {"operation_id": "demo-op-01", "effect_kind": "ticket_created", "target_ref": "demo-queue"},
  "status": "complete",
  "records": [
    {"record_id": "row-1", "operation_id": "demo-op-01", "effect_kind": "ticket_created", "target_ref": "demo-queue"}
  ]
}
```

An adapter must export **all** recorded rows for the operation ID. Preserve duplicates; don't filter by the desired effect kind or target. Each row's effect kind and target must come from the backing system, not the expectation. The observation's scope identifies which query was requested and is required even for zero rows. Declare `complete` only when no pagination, truncation, or pending writes remain for the declared query window. Use `partial` for a partial result, even if it contains zero rows, and `unavailable` with `records: null` if you couldn't obtain the observation.

```sh
PYTHONPATH=src python -m agenda_intelligence.effect_acceptance \
  --expectation expectation.json --observation observation.json
```

Exit 0 means the supplied observation matches the expectation: one correlated row or no recorded effect **in the supplied scope**. Exit 1 signals review, such as a duplicate, mismatch, partial, missing, or unexpected record, with stable findings that don't echo source IDs. The verifier never authorizes execution or recommends retrying. It does not prove that the backing system recorded every effect or authenticate who exported that observation.

The repository tests use actual queries of a separate synthetic SQLite sink. The [LangGraph replay](https://github.com/vassiliylakhonin/agenda-intelligence-md/pull/665) demonstrates that two retry variants can report completion with different sink counts. Its printed summary is deliberately **not** an accepted input: a real adapter must export the underlying row identifiers, effect kind, target and query scope instead of converting a count or completion message into an invented record. This verifier does not require LangGraph, a running server, or credentials.
