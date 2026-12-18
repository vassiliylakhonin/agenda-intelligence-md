# Independent observation from Git: a release receipt rehearsal

A successful command is an incomplete acceptance check. For a fictional
release workflow we expect exactly one record with version `v7` and a
traffic share of 100%. The executor makes real commits in a disposable
local Git repository; it does not deploy a worker. An independent export
function reads the actual committed objects at a pinned snapshot using
`git ls-tree` and `git show`, not the executor report or working tree.
Agenda checks the exported records against the agreed expectation.

Run with Git and the existing Agenda checkout:

```sh
PYTHONPATH=src python examples/git-effect-acceptance/replay.py
```

The script uses the installed Git executable and the existing
`agenda_intelligence.effect_acceptance.review` implementation. No new
packages, model, authentication, remote connection or live service are
needed. The temporary fixture repository is deleted on exit.

| Case | Successful Git commits | Recorded receipts | Agenda finding |
|---|---:|---:|---|
| Expected version v7 | 1 | 1 | Matches supplied expectation |
| Wrong version v8 | 1 | 1 | record_effect_mismatch |
| Repaired only in working tree (v7), committed v8 | 1 | 1 | record_effect_mismatch |
| Reissued receipt for same operation | 2 | 2 | duplicate_effect |
| Denied action | 0 | 0 | No effect in supplied observation |
| Receipt exists but export unavailable | 1 | unavailable | observation_unavailable |

The ordinary executor report for all non-denial cases is “completed”,
derived from successful Git commits. This does **not** claim successful
infrastructure deployment. The output includes the exact Git object
snapshot for the cases where the observer ran. Fingerprints are computed
from the actual committed values; scope selection uses operation ID
only, not the expected version or target.

This is a controlled simulation with actual Git persistence, not
customer data or a benchmark of a real deployment system. The local
executor and observer are not organizationally independent. The test
does not authenticate the Git snapshot, establish authorization,
detect changes outside the declared scope, or prove physical or
operational execution. A real integration needs a trusted system of
record, an agreed observation window including pending writes, and
independent collection of all records. It never recommends retrying.

For the general input contract see [the evidence input example](../effect-acceptance-input/).
