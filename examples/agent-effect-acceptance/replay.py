"""Offline acceptance-test demonstration, not a LangGraph vulnerability test."""
from hashlib import sha256
import json
import sqlite3
from typing import TypedDict

from agenda_intelligence.effect_acceptance import EXPECTATION, OBSERVATION, review as review_effect
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import START, END, StateGraph
from langgraph.types import Command, RetryPolicy, interrupt


class State(TypedDict, total=False):
    operation_id: str
    approved: bool
    reported: str


def reconcile(expected_operation_id, approved, observed_rows):
    """Pass the scoped SQLite rows, not the agent report, to Agenda."""
    scope = {
        "operation_id": expected_operation_id,
        "target_ref": "synthetic-sqlite:effects",
        "effect_kind": "ticket_created",
    }
    fingerprint = sha256(b"priority=1").hexdigest()
    expectation = {
        "schema": EXPECTATION,
        "scope": scope,
        "expected_effect": "exactly_one" if approved else "none",
        "effect_fingerprint": fingerprint if approved else None,
    }
    observation = None if observed_rows is None else {
        "schema": OBSERVATION,
        "scope": scope,
        "status": "complete",
        "records": [
            {**scope, "operation_id": operation_id, "record_id": str(rowid),
             "effect_fingerprint": sha256(value.encode("utf-8")).hexdigest()}
            for rowid, operation_id, value in observed_rows
        ],
    }
    result = review_effect(expectation, observation)
    return result["outcome"], result["findings"]


def run(name, *, deduplicate, approved=True, lose_ack=True, observed=True):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE effects (operation_id TEXT NOT NULL" + (" UNIQUE" if deduplicate else "") + ", value TEXT NOT NULL)")
    attempts = 0

    def review(state):
        return {"approved": interrupt({"operation_id": state["operation_id"]}) is True}

    def execute(state):
        nonlocal attempts
        attempts += 1
        sql = "INSERT OR IGNORE" if deduplicate else "INSERT"
        db.execute(f"{sql} INTO effects VALUES (?, ?)", (state["operation_id"], "priority=1"))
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
    rows = db.execute("SELECT rowid, operation_id, value FROM effects ORDER BY rowid").fetchall()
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
        (run("naive_retry", deduplicate=False), "review_required", ["duplicate_effect"], 2, 2, "completed"),
        (run("idempotent_sink", deduplicate=True), "one_effect_matches_supplied_expectation", [], 1, 2, "completed"),
        (run("denied", deduplicate=True, approved=False), "no_effect_in_supplied_observation", [], 0, 0, "not_executed"),
        (run("missing_observation", deduplicate=True, observed=False), "review_required", ["observation_unavailable"], None, 2, "completed"),
    ]
    for result, outcome, findings, count, attempts, reported in cases:
        assert (result["result"], result["findings"], result["observed_rows"]) == (outcome, findings, count), result
        assert (result["attempts"], result["agent_report"]) == (attempts, reported), result
        print(json.dumps(result, sort_keys=True))
    operation_id = "fictional-ticket-01"
    assert reconcile(operation_id, True, [(1, "different", "priority=1")]) == ("review_required", ["record_scope_mismatch"])
    assert reconcile(operation_id, True, []) == ("review_required", ["expected_effect_not_observed"])
    assert reconcile(operation_id, False, [(1, operation_id, "priority=1")]) == ("review_required", ["effect_when_none_expected"])
