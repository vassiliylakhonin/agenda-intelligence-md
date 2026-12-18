"""Offline acceptance-test demonstration, not a LangGraph vulnerability test."""
import json
import sqlite3
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, END, StateGraph
from langgraph.types import Command, RetryPolicy, interrupt


class State(TypedDict, total=False):
    operation_id: str
    approved: bool
    reported: str


def reconcile(expected_operation_id, approved, observed_rows):
    """Assess supplied synthetic observations, never external truth or authority."""
    if observed_rows is None:
        return "review_required", ["record_unavailable"]
    exact = [r for r in observed_rows if r == expected_operation_id]
    if not approved:
        return ("no_effect_observed", []) if not observed_rows else ("review_required", ["unapproved_effect"])
    if len(exact) == 1 and len(observed_rows) == 1:
        return "synthetic_effect_correlated", []
    if not observed_rows:
        return "review_required", ["approved_effect_not_observed"]
    if len(exact) > 1:
        return "review_required", ["duplicate_effect"]
    return "review_required", ["record_mismatch"]


def run(name, *, deduplicate, approved=True, lose_ack=True, observed=True):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE effects (operation_id TEXT NOT NULL" + (" UNIQUE" if deduplicate else "") + ")")
    attempts = 0

    def review(state):
        return {"approved": interrupt({"operation_id": state["operation_id"]}) is True}

    def execute(state):
        nonlocal attempts
        attempts += 1
        sql = "INSERT OR IGNORE" if deduplicate else "INSERT"
        db.execute(f"{sql} INTO effects VALUES (?)", (state["operation_id"],))
        db.commit()
        if lose_ack and attempts == 1:
            raise TimeoutError("synthetic acknowledgement lost after commit")
        return {"reported": "completed"}

    graph = StateGraph(State)
    graph.add_node("review", review)
    graph.add_node("execute", execute, retry_policy=RetryPolicy(max_attempts=2, initial_interval=0.01, jitter=False, retry_on=TimeoutError))
    graph.add_edge(START, "review")
    graph.add_conditional_edges("review", lambda state: "execute" if state["approved"] else END)
    graph.add_edge("execute", END)
    app = graph.compile(checkpointer=InMemorySaver())
    config = {"configurable": {"thread_id": name}}
    operation_id = "fictional-ticket-01"
    pending = app.invoke({"operation_id": operation_id}, config)
    assert pending["__interrupt__"]
    assert db.execute("SELECT count(*) FROM effects").fetchone()[0] == 0
    final = app.invoke(Command(resume=approved), config)
    rows = [r[0] for r in db.execute("SELECT operation_id FROM effects")]
    outcome, findings = reconcile(operation_id, approved, rows if observed else None)
    db.close()
    return {
        "scenario": name, "deduplicating_sink": deduplicate, "approved_fixture": approved,
        "agent_report": final.get("reported", "not_executed"), "attempts": attempts,
        "observed_rows": len(rows) if observed else None, "result": outcome,
        "findings": findings, "factuality": "not_assessed",
    }


if __name__ == "__main__":
    cases = [
        (run("naive_retry", deduplicate=False), "review_required", ["duplicate_effect"], 2),
        (run("idempotent_sink", deduplicate=True), "synthetic_effect_correlated", [], 1),
        (run("denied", deduplicate=True, approved=False), "no_effect_observed", [], 0),
        (run("missing_observation", deduplicate=True, observed=False), "review_required", ["record_unavailable"], None),
    ]
    for result, outcome, findings, count in cases:
        assert (result["result"], result["findings"], result["observed_rows"]) == (outcome, findings, count), result
        print(json.dumps(result, sort_keys=True))
    assert reconcile("fictional-ticket-01", True, ["different"]) == ("review_required", ["record_mismatch"])
    assert reconcile("fictional-ticket-01", True, []) == ("review_required", ["approved_effect_not_observed"])
    assert reconcile("fictional-ticket-01", False, ["fictional-ticket-01"]) == ("review_required", ["unapproved_effect"])
