# Agent effect acceptance: an offline LangGraph example

A portable evidence check for one effectful workflow. The agent framework
can report completion while the system of record has two rows, one row,
or no independently supplied observation. Do not infer a successful or
unique external effect from the agent's report alone.

Run locally with Python 3.11+ (tested with LangGraph 1.3.4):

```sh
python -m venv .venv
.venv/bin/pip install -e . langgraph==1.3.4
env -u LANGSMITH_API_KEY -u LANGCHAIN_API_KEY LANGSMITH_TRACING=false LANGCHAIN_TRACING_V2=false .venv/bin/python examples/agent-effect-acceptance/replay.py
```

The graph uses an actual LangGraph interrupt/resume, a configured retry
policy and a fictional ticket written to an in-memory SQLite database.
After the first database commit, the executor raises a synthetic timeout.
The comparison changes only the destination's unique constraint and
idempotent insert, not the agent's approval or retry policy.

| Scenario | Agent reports | Attempts | Observed rows | Evidence review |
|---|---|---:|---:|---|
| Append on every retry | completed | 2 | 2 | review_required: duplicate_effect |
| Deduplicating destination | completed | 2 | 1 | one_effect_matches_supplied_expectation |
| Reject approval | not_executed | 0 | 0 | no_effect_in_supplied_observation |
| Missing independent observation | completed | 2 | unavailable | review_required: observation_unavailable |

Three additional deterministic checks cover record mismatch, approved effect
not observed, and unapproved effect. The script asserts each outcome and
exits nonzero on a regression. All results retain factuality not_assessed.

This demonstrates application-level idempotency and acceptance evidence,
not a LangGraph vulnerability or a claim that one component prevents
all duplicate effects. The fixture's approval is a boolean, not trusted
human authority; the in-memory database is an independent input within
the test, not an independently operated real record system. A production
review needs trusted approval and provenance, operation identity binding,
a protected source of execution records, reconciliation and a defined
recovery policy. The checker returns findings, not authority to retry,
release or execute.

See [LangGraph's workflow guidance](https://docs.langchain.com/oss/javascript/langgraph/thinking-in-langgraph)
and [Temporal's idempotency guidance](https://docs.temporal.io/develop/python/best-practices/error-handling).
For an actual Vizier-to-Agenda authorization and fixture-evidence example,
see [synthetic bank replay](../bank-agent-evidence/README.md). The LangGraph
example calls the same local Agenda verifier used by its CLI, not a live API.
The replay is a blocking step in the Agenda CI build job. It uses no live tools, models,
payments, customer data, or credentials.
