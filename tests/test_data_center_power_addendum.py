"""Public-source classifications and exact-scope negative controls; no live calls."""

import copy
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

from agenda_intelligence.power_readiness import CRITERIA
from agenda_intelligence.services import verify_claims

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples/data-center-power-readiness"
OHIO = EXAMPLES / "ports-pike-ohio-public.request.json"
VALLEY = EXAMPLES / "ekibastuz-investment-scope-public.request.json"
ENV = {**os.environ, "PYTHONPATH": str(ROOT / "src"), "PYTHONDONTWRITEBYTECODE": "1"}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def results(request):
    response = verify_claims(request)
    if not response["valid"]:
        raise AssertionError(response)
    return response["response"], {r["claim_id"]: r for r in response["response"]["results"]}


class TestDataCenterPowerAddendum(unittest.TestCase):
    def test_ohio_public_packet_does_not_clear_any_criterion(self):
        request = load(OHIO)
        response, verdicts = results(request)
        self.assertEqual(response["readiness_screen"]["unresolved_criteria"], list(CRITERIA))
        self.assertEqual(response["readiness_screen"]["status"], "review_required")
        self.assertTrue(response["readiness_screen"]["human_review_required"])
        self.assertTrue(response["readiness_screen"]["not_certification"])
        self.assertEqual(response["as_of"], "2026-12-30")
        for item in request["claims"]:
            if item["claim_id"] in CRITERIA:
                self.assertEqual(item["min_independent_sources"], 2)
                self.assertEqual(item["freshness_horizon_days"], 30)
                self.assertEqual(verdicts[item["claim_id"]]["verdict"], "unresolved")

    def test_dated_attributions_not_operating_state(self):
        response, verdicts = results(load(OHIO))
        self.assertEqual(
            response["counts"], dict(verified=7, contradicted=0, partially_supported=0, unresolved=10, not_verifiable=1)
        )
        for name in (
            "historical_it_gross_load",
            "historical_conditional_service",
            "historical_planned_gas",
            "historical_capex_estimate",
            "historical_initial_minimum",
            "historical_guaranty",
            "historical_nvidia_compute",
        ):
            self.assertEqual(verdicts[name]["verdict"], "verified")
        self.assertEqual(verdicts["future_energization"]["verdict"], "not_verifiable")
        self.assertEqual(verdicts["actual_8gw_delivery"]["verdict"], "unresolved")
        self.assertEqual(verdicts["actual_cost_overrun"]["verdict"], "unresolved")

    def test_conditional_grid_and_design_are_not_firm_power_even_if_misclassified_support(self):
        request = load(OHIO)
        for e in request["evidence"]:
            if e["evidence_id"] in {"conditional-grid", "gross-load-design"}:
                e["stance"] = "supports"
        _, verdicts = results(request)
        self.assertEqual(verdicts["power"]["verdict"], "unresolved")
        self.assertEqual(
            set((x["evidence_id"], x["reason"]) for x in verdicts["power"]["excluded_evidence"]),
            {
                ("conditional-grid", "readiness_document_kind_mismatch"),
                ("gross-load-design", "readiness_document_kind_mismatch"),
            },
        )

    def test_announced_grading_and_delivery_target_are_not_energization(self):
        request = load(OHIO)
        for e in request["evidence"]:
            if e["evidence_id"] in {"grading", "first-capacity-target"}:
                e["stance"] = "supports"
        _, verdicts = results(request)
        self.assertEqual(verdicts["energization"]["verdict"], "unresolved")
        self.assertEqual(len(verdicts["energization"]["excluded_evidence"]), 2)

    def test_generation_unit_hearing_has_wrong_scope_for_campus_approval(self):
        request = load(OHIO)
        for e in request["evidence"]:
            if e["evidence_id"] == "generation-public-hearing":
                e["stance"] = "supports"
                e["readiness_document"]["kind"] = "permit_register"
        _, verdicts = results(request)
        self.assertIn(
            {"evidence_id": "generation-public-hearing", "reason": "subject_identity_mismatch"},
            verdicts["approvals"]["excluded_evidence"],
        )
        self.assertEqual(verdicts["approvals"]["verdict"], "unresolved")

    def test_cost_and_cooling_design_cannot_become_criterion_support(self):
        request = load(OHIO)
        for e in request["evidence"]:
            if e["evidence_id"] in {"lease-capex", "cooling-design", "future-availability", "planned-gas"}:
                e["stance"] = "supports"
        _, verdicts = results(request)
        for criterion in ("cost", "emissions", "availability", "gas"):
            self.assertEqual(verdicts[criterion]["verdict"], "unresolved")
            self.assertEqual(verdicts[criterion]["excluded_evidence"][0]["reason"], "readiness_document_kind_mismatch")

    def test_two_investment_figures_are_attributions_not_verified_total(self):
        response, verdicts = results(load(VALLEY))
        self.assertNotIn("readiness_screen", response)
        self.assertEqual(verdicts["historical_ten_billion"]["verdict"], "verified")
        self.assertEqual(verdicts["historical_five_billion"]["verdict"], "verified")
        self.assertEqual(verdicts["unique_committed_total"]["verdict"], "unresolved")
        self.assertIn(
            {"evidence_id": "jmot-separate", "reason": "subject_identity_mismatch"},
            verdicts["unique_committed_total"]["excluded_evidence"],
        )
        self.assertEqual(verdicts["independent_confirmation"]["verdict"], "partially_supported")

    def test_same_release_not_independent_even_with_extra_duplicate(self):
        request = load(VALLEY)
        duplicate = copy.deepcopy(request["evidence"][0])
        duplicate["evidence_id"] = "duplicate-release"
        request["evidence"].append(duplicate)
        next(c for c in request["claims"] if c["claim_id"] == "independent_confirmation")["evidence_ids"].append(
            "duplicate-release"
        )
        _, verdicts = results(request)
        self.assertEqual(verdicts["independent_confirmation"]["verdict"], "partially_supported")

    def test_exact_current_cli_and_mcp_agree(self):
        req = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": "verify_claims", "arguments": {"request_json": load(OHIO)}},
        }
        mcp = subprocess.run(
            [sys.executable, "-m", "agenda_intelligence.mcp_stdio"],
            input=json.dumps(req) + "\n",
            env=ENV,
            capture_output=True,
            text=True,
            check=True,
        )
        result = json.loads(mcp.stdout)["result"]
        payload = result.get("structuredContent") or json.loads(result["content"][0]["text"])
        self.assertTrue(payload["valid"])
        cli = subprocess.run(
            [
                sys.executable,
                "-m",
                "agenda_intelligence.cli",
                "verify-claims",
                str(OHIO),
                "--format",
                "json",
                "--strict",
            ],
            env=ENV,
            capture_output=True,
            text=True,
        )
        self.assertEqual(cli.returncode, 1)
        self.assertEqual(json.loads(cli.stdout), payload["response"])

    def test_compare_replays_all_three_without_changing_original_outcomes(self):
        proc = subprocess.run(
            [sys.executable, str(EXAMPLES / "compare.py")], env=ENV, capture_output=True, text=True, check=True
        )
        summary = json.loads(proc.stdout)
        self.assertEqual(set(summary), {"kazakhstan_jmot04", "memphis_colossus_i", "ports_pike_ohio"})
        for report in summary.values():
            self.assertEqual(report["screen_status"], "review_required")
            self.assertEqual(report["verified_criteria"], 0)
            self.assertTrue(report["not_certification"])
        self.assertEqual(summary["kazakhstan_jmot04"]["dated_or_other_claims"]["memorandum"], "verified")
        self.assertEqual(
            sum(v == "verified" for v in summary["memphis_colossus_i"]["dated_or_other_claims"].values()), 9
        )


if __name__ == "__main__":
    unittest.main()
