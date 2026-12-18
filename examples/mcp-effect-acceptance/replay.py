"""Observe the actual ledger in the reviewed upstream MCP #3394 reproduction."""
import argparse
import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
from unittest.mock import patch

import anyio

from agenda_intelligence.effect_acceptance import review

PINS = {
    "b1_lost_response_repro.py": "f6bcde1c668e0578a51842861a2c80ae056c37d08793492a1cb16e4d93629099",
    "b1_positive_control.py": "fb6141384679e49f81ffb402a15892d6a7282d64427d6310c9f38e1a38fd46d4",
}


def fingerprint(item, quantity):
    raw = json.dumps({"item": item, "quantity": quantity}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def run(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != PINS[path.name]:
        raise RuntimeError("Unreviewed upstream script; stop and review changes.")
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    if module.LEDGER:
        raise RuntimeError("Expected an empty ledger")
    attempts = []
    original = module.ClientSession.call_tool

    async def observe_call(self, name, arguments=None, *args, **kwargs):
        # Observe the request, then forward the exact original call unchanged.
        attempts.append((name, dict(arguments or {})))
        return await original(self, name, arguments, *args, **kwargs)

    log = io.StringIO()
    with patch.object(module.ClientSession, "call_tool", observe_call), contextlib.redirect_stdout(log):
        anyio.run(module.main)
    text = log.getvalue()
    if (
        "[fault] dropped attempt-1 tools/call response after commit" not in text
        or "attempt 1: client-perceived timeout" not in text
        or "attempt 2: completed" not in text
        or "attempt-1 JSON-RPC id: 2" not in text
        or "attempt-2 JSON-RPC id: 3" not in text
        or len(attempts) != 2
    ):
        raise RuntimeError("Fault/retry did not occur as expected")
    first, second = [a for name, a in attempts if name == "create_order"]
    if any(first[k] != second[k] for k in ("item", "quantity")):
        raise RuntimeError("Upstream semantic intent differs between attempts")
    logical_id = first.get("logical_operation_id")
    if logical_id != second.get("logical_operation_id"):
        raise RuntimeError("Logical ID drift")
    # Baseline deliberately has no operation ID in the ledger. This assignment
    # is justified by isolation of the entire single-operation test run.
    scope_id = logical_id or "isolated-single-upstream-operation"
    scope = {"operation_id": scope_id, "effect_kind": "fixture_order_recorded", "target_ref": path.stem + ":LEDGER"}
    expected = {
        "schema": "agenda.effect-expectation.v1", "scope": scope,
        "expected_effect": "exactly_one", "effect_fingerprint": fingerprint(first["item"], first["quantity"]),
    }
    records = []
    for row in module.LEDGER:
        if row["result"] != "committed":
            raise RuntimeError("Unrecognized ledger row")
        records.append({
            "record_id": row["effect_id"],
            "operation_id": row["logical_operation_id"] if logical_id else scope_id,
            "effect_kind": "fixture_order_recorded",
            "target_ref": path.stem + ":LEDGER",
            "effect_fingerprint": fingerprint(row["item"], row["quantity"]),
        })
    if len(set(r["record_id"] for r in records)) != len(records):
        raise RuntimeError("Ambiguous source record IDs")
    observed = {
        "schema": "agenda.effect-observation.v1", "scope": scope,
        "status": "complete", "records": records,
    }
    result = review(expected, observed)
    return {"case": path.stem, "requests": len(attempts), "record_count": len(records),
            "fault_observed": True, "baseline_operation_scope_assigned_by_fixture": not bool(logical_id),
            **result}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("reviewed_upstream_directory", type=Path)
    p = cli.parse_args()
    for name, count, outcome, findings in [
        ("b1_lost_response_repro.py", 2, "review_required", ["duplicate_effect"]),
        ("b1_positive_control.py", 1, "one_effect_matches_supplied_expectation", []),
    ]:
        result = run(p.reviewed_upstream_directory / name)
        if (result["record_count"], result["outcome"], result["findings"]) != (count, outcome, findings):
            raise RuntimeError(f"Unexpected check: {result}")
        print(json.dumps(result, sort_keys=True), flush=True)


if __name__ == "__main__":
    main()
