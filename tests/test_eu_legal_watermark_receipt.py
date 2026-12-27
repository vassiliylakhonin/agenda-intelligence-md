"""Synthetic and source-backed offline metadata receipt checks (no network)."""

import copy
import hashlib
import importlib.util
import json
import pathlib
import unittest
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("eu_receipt", ROOT / "scripts/eu_legal_watermark_receipt.py")
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)
DOSSIER = ROOT / "examples/eu-sanctions-watermark/incident-2026-12-27.json"
DATA = json.loads(DOSSIER.read_bytes())


class ReceiptTests(unittest.TestCase):
    def test_real_observed_case_requires_review_without_guessing_lists(self):
        row = probe.receipt(DATA)
        self.assertEqual(row["status"], "review_required")
        self.assertEqual(row["action"], "do_not_rely_on_negative_snapshot_result")
        self.assertFalse(row["hold_clearance"])
        self.assertTrue(row["no_data_merge"])
        self.assertIsNone(row["screening_verdict"])
        self.assertIsNone(row["verified_missing_listings"])
        self.assertIsNone(row["verified_removed_listings"])
        self.assertIn("snapshot_freshness_budget_exceeded", row["findings"])
        self.assertIn("snapshot_source_watermark_unavailable", row["findings"])
        self.assertIn("current_eu_xml_predates_package", row["findings"])
        self.assertIn("official_annex_reconciliation_blocked", row["findings"])
        self.assertEqual(row["official_eu_xml"]["snapshot_attribution"], "not_established")
        self.assertEqual(len(row["legal_act_signals"]), 11)
        self.assertTrue(
            all(act["act_sha256"] is None and act["name_delta"] is None for act in row["legal_act_signals"])
        )
        self.assertEqual(
            row["summary_count_discrepancies"],
            [
                {
                    "measure_type": "financial_transaction_ban",
                    "direction": "added",
                    "reported_counts": [63, 64],
                    "reconciliation": "required",
                }
            ],
        )
        self.assertEqual(
            {x["celex"] for x in row["legal_act_signals"] if x["measure_class"] == "asset_freeze_list_signal"},
            {"32026R2829", "32026R2843"},
        )
        self.assertEqual(
            [x["measure_class"] for x in row["legal_act_signals"] if x["celex"] == "32026D2847R(01)"], ["correction"]
        )
        self.assertEqual(
            [
                x["reported_count"]
                for x in row["council_summary_signals"]
                if x["measure_type"] == "vessel_restriction" and x["direction"] == "removed"
            ],
            [11],
        )

    def test_later_xml_or_fresh_snapshot_does_not_clear_hold(self):
        for stamp, reason in [
            ("2026-12-17T00:30:00+01:00", "same_day_package_coverage_unverified"),
            ("2026-12-27T01:00:00+01:00", "current_eu_xml_later_date_not_coverage_proof"),
        ]:
            evidence = copy.deepcopy(DATA)
            evidence["official_eu_xml"]["generation_date"] = stamp
            evidence["snapshot"]["generated_at_utc"] = "2026-12-27T01:00:00+01:00"
            result = probe.receipt(evidence)
            self.assertIn(reason, result["findings"])
            self.assertNotIn("snapshot_freshness_budget_exceeded", result["findings"])
            self.assertFalse(result["hold_clearance"])
            self.assertEqual(result["status"], "review_required")
        self.assertEqual(
            probe.chronology(probe.utc("2026-12-17T00:30:00+01:00"), date(2026, 12, 17)), "same_day_time_unverified"
        )

    def test_no_imputed_snapshot_source_provenance(self):
        evidence = copy.deepcopy(DATA)
        evidence["snapshot"]["source_watermark"] = evidence["official_eu_xml"]["generation_date"]
        with self.assertRaisesRegex(ValueError, "watermark attribution"):
            probe.receipt(evidence)

    def test_reject_missing_binary_hash_claim_duplicate_acts_wrong_scope(self):
        mutations = [
            lambda x: x["package"]["acts"][0].update({"act_sha256": "a" * 64}),
            lambda x: x["package"]["acts"].append(x["package"]["acts"][0]),
            lambda x: x["package"]["acts"][0].update({"full_annex_status": "verified"}),
            lambda x: x["package"]["acts"][0].update({"oj_url": "https://not-official.invalid/"}),
            lambda x: x["package"].update({"annex_reconciliation": "complete"}),
            lambda x: x["official_eu_xml"].update({"generation_date": "2030-01-01T00:00:00Z"}),
            lambda x: x["official_eu_xml"].update({"generation_date": "2026-12-16"}),
            lambda x: x["official_eu_xml"].update({"sha256": "invalid"}),
        ]
        for mutate in mutations:
            evidence = copy.deepcopy(DATA)
            mutate(evidence)
            with self.assertRaises(ValueError):
                probe.receipt(evidence)

    def test_deterministic_receipt_and_exact_metadata_digest(self):
        one = probe.receipt(DATA)
        two = probe.receipt(dict(reversed(tuple(DATA.items()))))
        self.assertEqual(one, two)
        modified = copy.deepcopy(DATA)
        modified["limitations"].append("different supplied evidence")
        self.assertNotEqual(one["evidence_metadata_sha256"], probe.receipt(modified)["evidence_metadata_sha256"])
        saved = json.loads((DOSSIER.parent / "receipt-2026-12-27.json").read_bytes())
        self.assertEqual(saved.pop("input_file_sha256"), hashlib.sha256(DOSSIER.read_bytes()).hexdigest())
        self.assertEqual(saved, one)
        with self.assertRaises(ValueError):
            json.loads('{"x":1,"x":2}', object_pairs_hook=probe.strict_object)


if __name__ == "__main__":
    unittest.main()
