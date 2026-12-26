"""Regression checks for the portable, offline evidence review skill."""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills/agent-evidence-assurance"


def test_portable_skill_frontmatter_and_references():
    text = (SKILL / "SKILL.md").read_text()
    front, body = text.split("---", 2)[1:]
    assert f"name: {SKILL.name}\n" in front
    description = re.search(r"^description: (.+)$", front, re.MULTILINE).group(1)
    assert 1 <= len(description) <= 1024
    assert "allowed-tools:" not in front
    assert "Do not fund, sign, send, automatically replay" in body
    for target in re.findall(r"\]\((references/[^)]+)\)", body):
        assert (SKILL / target).is_file()
    assert (SKILL / "references/client-setup.md").is_file()
    manifest = json.loads((ROOT / "plugin.json").read_text())
    assert manifest["$schema"].endswith("/1.0.0/plugin.schema.json")
    assert manifest["name"] == "agenda-intelligence"
    for name in ("agent-evidence-assurance", "x402", "benchmark-comparability"):
        assert name in manifest["keywords"]
    codex = json.loads((ROOT / ".codex-plugin/plugin.json").read_text())
    assert codex["skills"] == "./skills/"
    assert codex["mcpServers"] == "./.mcp.json"
    prompts = codex["interface"]["defaultPrompt"]
    assert len(prompts) <= 3 and all(len(prompt) <= 128 for prompt in prompts)


def test_fixture_replay_returns_all_of_the_expected_bounded_results():
    result = subprocess.run(
        [sys.executable, str(SKILL / "scripts/replay.py")],
        capture_output=True,
        text=True,
        check=True,
    )
    report = json.loads(result.stdout)
    assert report["all_expected_outcomes"]
    assert len(report["cases"]) == 16
    assert all(case["matches"] for case in report["cases"])
    assert report["fixture_only"]
    assert report["human_review_required"]
    assert not report["settlement_verified"]
    assert not report["authorization_verified"]
    assert not report["factuality_verified"]
    assert report["external_actions"] == 0
