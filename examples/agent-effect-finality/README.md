# Agent effect finality: local evidence check (experimental)

A complete snapshot is not necessarily a terminal observation. For an operation with a
declared bounded late-commit window, one observed record might later be joined by a
duplicate; no observed records might later become one.

This separate, opt-in offline example wraps the **unchanged** v1
[effect acceptance check](../effect-acceptance-input/README.md). It compares
an explicitly supplied provider contract with an observation from a stated
source. It is not an authenticated provider adapter or a proof that an action
actually reached finality.

## Reproduce without network or credentials

From an existing checkout and its local Python environment:

```sh
PYTHONPATH=src python examples/agent-effect-finality/replay.py
PYTHONPATH=src python examples/agent-effect-finality/review.py --contract contract.json --observation observation.json
```

The first command executes 12 original fictional scenarios against a separately
scripted in-memory SQLite ledger, exports records at the requested cutoff and checks
the expected outcomes. It requires no new dependencies, cloud service, model, payment,
or real tool call. The second command accepts your own explicitly mapped JSON files.
Use fictional/redacted records only. Omit the observation to exercise an unavailable
observation; it returns review required.

| Scenario | Snapshot v1 | Additional finality review |
| --- | --- | --- |
| One visible early, duplicate later | matches at tick 5 | review required: cutoff before bound |
| Same operation at tick 10 | duplicate | review required: snapshot mismatch |
| No effect visible early, late effect later | no effect at tick 5 | review required: cutoff before bound |
| Same operation at tick 10 | unexpected effect | review required: snapshot mismatch |
| One valid effect, or one late effect exactly at bound | one match at tick 10 | matches supplied contract |
| No effect through declared bound | no effect at tick 10 | matches supplied contract |
| Pending / unknown submissions, partial or unavailable export, stale or truncated coverage | various | review required |

## Example input contract

Use one provider-specific, independently approved logical clock coordinate system.
The contract says when submission starts, the declared point after which **no new
submissions can occur**, and a bounded number of ticks by which every accepted
submission must have committed or become incapable of committing. These are **assumptions**,
not facts an agent may infer from timing or a successful response.

```json
{
  "schema": "agenda.effect-finality-contract.example.v1",
  "expectation": {
    "schema": "agenda.effect-expectation.v1",
    "scope": {"operation_id": "synthetic-ticket-01", "effect_kind": "ticket_created", "target_ref": "fictional-queue"},
    "expected_effect": "none",
    "effect_fingerprint": null
  },
  "provider_ref": "synthetic-provider",
  "source_ref": "synthetic-sqlite-ledger",
  "finality_basis": "declared_bounded_late_commit",
  "window_start_tick": 0,
  "submission_closed_tick": 4,
  "max_late_commit_ticks": 6
}
```

The observation has schema `agenda.effect-finality-observation.example.v1` and
these exact additional fields:

- `contract_sha256`: digest computed by `contract_digest(contract)` in the example
  (sorted compact ASCII-escaped JSON of this restricted contract), to reject inconsistent
  contract references. It authenticates neither the contract nor the source.
- `provider_ref`, `source_ref`: exact references from the approved contract.
- `submission_state`: source-attested `closed`, `pending`, or `unknown`. Only closed
  qualifies; closure is not the same as terminal observation coverage.
- `closed_at_tick`: source-attested closure tick, exactly matching the declared
  submission closure tick and no later than the snapshot. Null when pending/unknown.
- `snapshot_tick`, `covered_from_tick`, `covered_through_tick`: integer ticks. The claimed
  complete observation covers the entire inclusive interval from no later than the
  approved window start through at least closure + maximum late-commit ticks, and
  never extends into the future of its own snapshot. Bounds must be nonnegative
  safe integers, with the terminal sum within range.
- `effect_observation`: existing [v1 observation](../effect-acceptance-input/README.md).
  A complete observation must cover **all** relevant committed records in scope over
  the claimed interval. It may not be inferred from an agent summary; v1 partial,
  unavailable, mismatched, duplicate, or missing evidence also blocks.

Save this matching fictional empty observation as `observation.json`, with the
contract above saved as `contract.json`, to exercise the second command:

```json
{
  "schema": "agenda.effect-finality-observation.example.v1",
  "contract_sha256": "7d716db2aabd669f418a06e47887a342ff17409a64f4ec71b9d5998d4f52007d",
  "provider_ref": "synthetic-provider",
  "source_ref": "synthetic-sqlite-ledger",
  "submission_state": "closed",
  "closed_at_tick": 4,
  "snapshot_tick": 10,
  "covered_from_tick": 0,
  "covered_through_tick": 10,
  "effect_observation": {
    "schema": "agenda.effect-observation.v1",
    "scope": {"operation_id": "synthetic-ticket-01", "effect_kind": "ticket_created", "target_ref": "fictional-queue"},
    "status": "complete",
    "records": []
  }
}
```

For a different explicitly approved contract, recompute the digest with
`contract_digest` from the example; never use a digest of a contract asserted
only by an agent as a substitute for independent approval.

A result of `matches_supplied_finality_contract` means only that all declared inputs
match this example's conditions. It exits 0; `review_required` exits 1 and preserves
the snapshot result when available. Every result explicitly sets actual finality,
authorization and authenticity to `not_assessed`, requires human review and sets
retry/release permission to false.
Unknown bounds, unknown source authority or unverifiable provider closure require
human review. This cannot establish true coverage, independent collection, actual
provider guarantees, exactly-once execution, recipient identity, delivery, payment
settlement or authorization. It cannot stop an action or trigger a retry.

## Related research

This small original example is motivated by the study of ambiguous outcomes,
delayed effects and environment-grounded evidence, not a replication of the papers
or a benchmark of agent performance:

- [EnterpriseSim: A Transactional Gym and Benchmark for AI Agent Reliability](https://arxiv.org/abs/2612.01881)
- [Where Does Exactly-Once Live? Model, Harness, and Tool-Contract Effects on Duplicate Side Effects in LLM Agents](https://arxiv.org/abs/2609.29095)
- [Evidence-Guided Recovery for AI Agents with Ambiguous Tool Outcomes and Partial Execution](https://arxiv.org/abs/2610.41453)
