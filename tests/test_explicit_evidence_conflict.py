"""Paired supplied-excerpt checks, not semantic entailment benchmarks."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from agenda_intelligence import mcp_server
from agenda_intelligence.services import (
    build_repair_prompt,
    check_evidence_packet,
    grounded_check,
)

A = "The freight terminal is open for container shipments in 2025."
B = "The freight terminal is not open for container shipments in 2025."
RU_A = "Грузовой терминал открыт для контейнерных перевозок."
RU_B = "Грузовой терминал не открыт для контейнерных перевозок."
ISSUE = "explicit_evidence_conflict"
ROOT = Path(__file__).resolve().parents[1]


def packet(claim, texts, *, ids=None):
    sources = [{"source_id": f"s{i}", "text": t} for i, t in enumerate(texts)]
    ids = ids if ids is not None else [s["source_id"] for s in sources]
    return {"claims": [{"claim_id": "terminal", "text": claim, "source_ids": ids}], "sources": sources}


@pytest.mark.parametrize(
    "claim, excerpts",
    [
        (A, [A, B]),
        (A, [B, A]),
        (B, [A, B]),
        (B, [B, A]),
        (A, [f"{A} {B}"]),
        (A, [f"{B} {A}"]),
        (RU_A, [RU_A, RU_B]),
        (RU_B, [RU_A, RU_B]),
    ],
)
def test_explicit_conflict_always_routes_to_review(claim, excerpts):
    request = packet(claim, excerpts)
    response = check_evidence_packet(request)["response"]
    assert response == mcp_server.check_evidence_packet(request)["response"]
    assert response["packet_status"] == "source_review_required"
    assert response["claims"][0]["issues"] == [ISSUE]
    assert response["factuality_status"] == "not_assessed"
    assert "affirmative in" in response["owner_actions"][0]
    assert "negative in" in response["owner_actions"][0]


@pytest.mark.parametrize(
    "claim, excerpts",
    [
        (A, [A, A]),
        (B, [B, B]),
        (A, [A, B.replace("container", "passenger")]),
        (A, [A, B.replace("2025", "2024")]),
        (A, [A, B.replace("not", "not only")]),
        (A, [A, A[:-1] + " if the bridge opens.", B[:-1] + " if the bridge opens."]),
        (A, [A, "The guide quotes, “" + B + "”"]),
        (
            "The freight terminal is open for licensed container shipments.",
            [
                "The freight terminal is open for licensed container shipments.",
                "The freight terminal is open for not licensed container shipments.",
            ],
        ),
        (
            "Грузовой терминал открыт для лицензированных перевозок.",
            [
                "Грузовой терминал открыт для лицензированных перевозок.",
                "Грузовой терминал открыт для не лицензированных перевозок.",
            ],
        ),
        ("The operator reported that " + A, ["The operator reported that " + A, "The operator reported that " + B]),
    ],
)
def test_agreeing_or_different_excerpts_stay_clear(claim, excerpts):
    r = check_evidence_packet(packet(claim, excerpts))["response"]
    assert r["packet_status"] == "packet_complete"
    assert ISSUE not in r["claims"][0]["issues"]


def test_uncited_excerpts_do_not_count():
    r = check_evidence_packet(packet(A, [A, B], ids=["s0"]))["response"]
    assert r["packet_status"] == "packet_complete"


def test_claim_conflict_is_visible_to_strict_cli_and_sarif(tmp_path):
    p = tmp_path / "packet.json"
    p.write_text(json.dumps(packet(A, [A, B])))
    base = [sys.executable, "-m", "agenda_intelligence.cli", "check", str(p), "--strict", "--format"]
    env = {**os.environ, "PYTHONPATH": str(ROOT / "src")}
    cli = subprocess.run(base + ["json"], text=True, capture_output=True, env=env, check=False)
    sarif = subprocess.run(base + ["sarif"], text=True, capture_output=True, env=env, check=False)
    assert cli.returncode == sarif.returncode == 1
    assert json.loads(cli.stdout)["claims"][0]["issues"] == [ISSUE]
    assert json.loads(sarif.stdout)["runs"][0]["results"][0]["ruleId"] == ISSUE


def test_grounded_check_retains_unresolved_sources_and_review_boundary():
    request = {
        "topic": "Synthetic conflict",
        "claims": [{"claim_id": "terminal", "claim_text": A}],
        "corpus": [
            {"corpus_id": "terminal-note", "text": A},
            {"corpus_id": "closure-note", "text": B},
        ],
    }
    r = grounded_check(request)["response"]
    assert r["results"][0]["grounding_status"] == "weakly_grounded"
    assert "affirmative in terminal-note; negative in closure-note" in r["owner_actions"][0]
    assert r["human_review_required"]


def test_repair_text_preserves_human_review_even_when_no_issue_is_flagged():
    clean = packet(A, [A])
    complete = build_repair_prompt(clean)
    assert "No deterministic repair flagged" in complete
    assert "Factuality was not assessed" in complete
    assert "human review is still required" in complete
    conflict = build_repair_prompt(packet(A, [A, B]))
    assert "Conflicting Excerpts" in conflict
    assert "affirmative in s0; negative in s1" in conflict
