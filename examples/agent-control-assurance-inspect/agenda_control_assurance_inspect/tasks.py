"""Offline Inspect AI task for the existing bounded Agent Control Assurance pilot.

This tests deterministic local reconciliation and a real SDK's receipt checking
against a synthetic signer/transport. It never evaluates an LLM, authorizes
execution, or contacts a service.
"""
import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

from inspect_ai import Task, task
from inspect_ai.dataset import Sample
from inspect_ai.model import ModelOutput
from inspect_ai.scorer import CORRECT, INCORRECT, Score, accuracy, scorer
from inspect_ai.solver import TaskState, solver

from .reference import assess, cases, export_observation

HERE = Path(__file__).resolve().parent

def expected_result(findings):
    return {
        "outcome": "REVIEW_REQUIRED" if findings else "MATCH_WITHIN_SUPPLIED_WINDOW",
        "findings": sorted(findings),
        "production_completeness": "not_assessed",
        "source_authenticity": "not_assessed",
        "execution_authorized": False,
    }

def sample_dataset():
    return [
        Sample(
            id=name,
            input=json.dumps(
                {
                    "plan": plan,
                    "receipt_input": receipt_input,
                    "rows": rows,
                    "export_status": status,
                    "declared_count": count,
                },
                sort_keys=True,
            ),
            target=json.dumps(expected_result(wanted), sort_keys=True),
            metadata={"synthetic": True, "case": name},
        )
        for name, plan, receipt_input, rows, status, count, wanted in cases
    ]

def evaluate_fixture(fixture):
    """Execute the actual local reference verifier; never read a target label."""
    with tempfile.TemporaryDirectory() as d:
        receipt_path = Path(d) / "receipts.json"
        receipt_path.write_text(json.dumps(fixture["receipt_input"]), encoding="utf-8")
        # Don't pass model provider, production, or wallet credentials into Node.
        env = {"PATH": os.environ["PATH"], "LANG": "C.UTF-8"}
        result = subprocess.run(
            ["node", str(HERE / "verify_receipts.mjs"), str(receipt_path)],
            cwd=HERE,
            env=env,
            check=True,
            capture_output=True,
            text=True,
            timeout=30,
        )
    validated = json.loads(result.stdout)
    if len(validated["rows"]) != len(fixture["receipt_input"]):
        raise ValueError("SDK receipt attestation count disagrees with fixture")
    observed = export_observation(
        fixture["rows"],
        fixture["export_status"],
        fixture["declared_count"],
        validated["test_clock_ms"],
    )
    return assess(fixture["plan"], validated["rows"], observed)

def compare_result(actual_text, target_text):
    """Strictly score all five result fields, not merely a convenient verdict."""
    try:
        actual = json.loads(actual_text)
        target = json.loads(target_text)
    except (json.JSONDecodeError, TypeError):
        return False
    return (
        type(actual) is dict
        and type(target) is dict
        and actual.keys() == target.keys()
        and actual.get("execution_authorized") is False
        and actual == target
    )

@solver
def local_reference():
    async def solve(state: TaskState, generate):
        # No generate() call. The target is not read by the solver.
        if state.model.name not in ("none", "none/none"):
            raise RuntimeError("Run only with --model none/none; real models are unsupported")
        result = await asyncio.to_thread(evaluate_fixture, json.loads(state.input_text))
        state.output = ModelOutput.from_content(
            model="none/none", content=json.dumps(result, sort_keys=True)
        )
        return state
    return solve

@scorer(metrics=[accuracy()])
def exact_contract():
    async def score(state, target):
        actual = state.output.completion
        wanted = target.text
        ok = compare_result(actual, wanted)
        return Score(
            value=CORRECT if ok else INCORRECT,
            answer=actual,
            explanation="Exact five-field match" if ok else "Expected: " + wanted,
        )
    return score

@task
def agent_control_assurance():
    return Task(
        dataset=sample_dataset(),
        solver=local_reference(),
        scorer=exact_contract(),
        metadata={
            "scope": "scripted synthetic receipt and bounded effect reconciliation",
            "production_evidence": False,
            "model_inference": False,
        },
    )
