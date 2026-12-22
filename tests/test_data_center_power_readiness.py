"""Opt-in bounded verification profile; synthetic controls are not real claims."""

import copy
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

from agenda_intelligence.power_readiness import CRITERIA, PROFILE
from agenda_intelligence.services import verify_claims

ROOT = Path(__file__).resolve().parents[1]
REAL_PATH = ROOT / "examples/data-center-power-readiness/kazakhstan-public.request.json"
REAL = json.loads(REAL_PATH.read_text())
ENV = {**os.environ, "PYTHONPATH": str(ROOT / "src"), "PYTHONDONTWRITEBYTECODE": "1"}


def synthetic():
    request = {"as_of": "2026-12-22", "readiness_profile": PROFILE, "claims": [], "evidence": []}
    for criterion, (text, kind) in CRITERIA.items():
        ids = [f"{criterion}-owner", f"{criterion}-reviewer"]
        request["claims"].append(
            {
                "claim_id": criterion,
                "claim_text": text,
                "claim_kind": "world_fact",
                "subject_identifiers": ["synthetic:site-1"],
                "jurisdiction": "KZ",
                "evidence_ids": ids,
                "freshness_horizon_days": 30,
                "min_independent_sources": 2,
            }
        )
        for eid, role in zip(ids, [kind, "independent_review"]):
            request["evidence"].append(
                {
                    "evidence_id": eid,
                    "stance": "supports",
                    "source_class": "primary",
                    "source_group": eid,
                    "retrieved_at": "2026-12-22",
                    "subject_identifiers": ["synthetic:site-1"],
                    "jurisdictions": ["KZ"],
                    "readiness_document": {"criterion": criterion, "kind": role},
                    "summary": "Fictional test fixture; no external fact asserted.",
                }
            )
    return request


class TestDataCenterPowerReadiness(unittest.TestCase):
    def review(self, request, missing):
        response = verify_claims(request)
        self.assertTrue(response["valid"], response)
        report = response["response"]["readiness_screen"]
        self.assertEqual(report["unresolved_criteria"], missing)
        self.assertEqual(
            report["status"], "review_required" if missing else "evidence_threshold_met_human_review_required"
        )
        self.assertTrue(report["human_review_required"])
        self.assertTrue(report["not_certification"])
        return response["response"]

    def test_public_case(self):
        response = self.review(REAL, list(CRITERIA))
        verdicts = {i["claim_id"]: i["verdict"] for i in response["results"]}
        self.assertEqual(verdicts["memorandum"], "verified")
        self.assertEqual(verdicts["design_target"], "not_verifiable")

    def test_second_public_case_keeps_same_evidence_threshold(self):
        path = ROOT / "examples/data-center-power-readiness/memphis-colossus-public.request.json"
        request = json.loads(path.read_text())
        response = self.review(request, list(CRITERIA))
        historic = [r for r in response["results"] if r["claim_id"].startswith("historical_")]
        self.assertEqual(len(historic), 9)
        self.assertTrue(all(r["verdict"] == "verified" for r in historic))
        self.assertTrue(all(c["min_independent_sources"] == 2 for c in request["claims"] if c["claim_id"] in CRITERIA))
        power = next(r for r in response["results"] if r["claim_id"] == "power")
        self.assertIn(
            {"evidence_id": "wrong-site-context", "reason": "subject_identity_mismatch"},
            power["excluded_evidence"],
        )

    def test_second_public_case_mcp_and_cli_match(self):
        path = ROOT / "examples/data-center-power-readiness/memphis-colossus-public.request.json"
        request = json.loads(path.read_text())
        req = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": "verify_claims", "arguments": {"request_json": request}},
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
        cli = subprocess.run(
            [
                sys.executable,
                "-m",
                "agenda_intelligence.cli",
                "verify-claims",
                str(path),
                "--format",
                "json",
            ],
            env=ENV,
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertTrue(payload["valid"])
        self.assertEqual(payload["response"], json.loads(cli.stdout))

    def test_complete_synthetic(self):
        self.review(synthetic(), [])

    def test_duplicate_group(self):
        r = synthetic()
        r["evidence"][1]["source_group"] = r["evidence"][0]["source_group"]
        self.review(r, ["power"])

    def test_two_primary_without_review(self):
        r = synthetic()
        r["evidence"][1]["readiness_document"]["kind"] = "firm_power_record"
        self.review(r, ["power"])

    def test_wrong_site(self):
        r = synthetic()
        r["evidence"][4]["subject_identifiers"] = ["synthetic:other-site"]
        self.review(r, ["gas"])

    def test_stale(self):
        r = synthetic()
        r["evidence"][8]["retrieved_at"] = "2026-01-01"
        self.review(r, ["approvals"])

    def test_conflict(self):
        r = synthetic()
        e = copy.deepcopy(r["evidence"][6])
        e.update(evidence_id="conflict", source_group="third-independent", stance="contradicts")
        r["evidence"].append(e)
        r["claims"][3]["evidence_ids"].append("conflict")
        self.review(r, ["reserve"])

    def test_design_target_is_not_availability_record(self):
        r = synthetic()
        r["evidence"][-2]["readiness_document"]["kind"] = "design_target"
        self.review(r, ["availability"])

    def test_announcement_is_not_commissioning(self):
        r = synthetic()
        r["evidence"][2]["readiness_document"]["kind"] = "announcement"
        self.review(r, ["energization"])

    def test_other_criterion_not_reused(self):
        r = synthetic()
        r["evidence"][0]["readiness_document"]["criterion"] = "gas"
        self.review(r, ["power"])

    def test_omitted_document_type(self):
        r = synthetic()
        del r["evidence"][0]["readiness_document"]
        self.review(r, ["power"])

    def test_downgraded_claim_rejected(self):
        for field, value in (
            ("min_independent_sources", 1),
            ("freshness_horizon_days", 31),
            ("claim_kind", "prediction"),
            ("claim_text", "Any other claim"),
            ("subject_identifiers", ["synthetic:other-site"]),
        ):
            with self.subTest(field=field):
                r = synthetic()
                r["claims"][0][field] = value
                response = verify_claims(r)
                self.assertFalse(response["valid"])
                self.assertIsNone(response["response"])

    def test_missing_criterion_rejected(self):
        r = synthetic()
        r["claims"].pop()
        self.assertFalse(verify_claims(r)["valid"])

    def test_legacy_response_unchanged(self):
        request = json.loads((ROOT / "examples/claim-verification/request.json").read_text())
        response = verify_claims(request)["response"]
        self.assertNotIn("readiness_screen", response)
        self.assertEqual(response["results"][0]["verdict"], "verified")

    def test_cli_public_entrypoint(self):
        p = subprocess.run(
            [
                sys.executable,
                "-m",
                "agenda_intelligence.cli",
                "verify-claims",
                str(REAL_PATH),
                "--format",
                "json",
                "--strict",
            ],
            env=ENV,
            capture_output=True,
            text=True,
        )
        self.assertEqual(p.returncode, 1)
        self.assertEqual(json.loads(p.stdout)["readiness_screen"]["status"], "review_required")

    def test_mcp_public_entrypoint(self):
        req = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "tools/call",
            "params": {"name": "verify_claims", "arguments": {"request_json": REAL}},
        }
        p = subprocess.run(
            [sys.executable, "-m", "agenda_intelligence.mcp_stdio"],
            input=json.dumps(req) + "\n",
            env=ENV,
            capture_output=True,
            text=True,
            check=True,
        )
        result = json.loads(p.stdout)["result"]
        response = result.get("structuredContent") or json.loads(result["content"][0]["text"])
        self.assertTrue(response["valid"])
        self.assertEqual(response["response"]["readiness_screen"]["status"], "review_required")


if __name__ == "__main__":
    unittest.main()
