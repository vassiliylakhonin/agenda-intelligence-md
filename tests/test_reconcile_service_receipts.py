"""Synthetic regression tests for the read-only receipt reconciliation tool."""

import json
import subprocess
import sys
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

from scripts.reconcile_service_receipts import reconcile

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "examples" / "service-payment-reconciliation" / "fixture.json"
SCRIPT = ROOT / "scripts" / "reconcile_service_receipts.py"


class ReceiptReconciliationTests(unittest.TestCase):
    def setUp(self):
        self.packet = json.loads(FIXTURE.read_text())

    def assert_non_authorizing(self, result):
        self.assertTrue(result["human_review_required"])
        for field in ("authorization_granted", "settlement_authorized", "payout_authorized", "refund_authorized"):
            self.assertIs(result[field], False)
        for field in ("sanctions_aml", "source_of_funds", "identity", "revenue_recognition", "evidence_authenticity"):
            self.assertEqual(result[field], "not_assessed")

    def test_matching_record_is_not_aml_clearance(self):
        self.packet["transfers"] = self.packet["transfers"][:1]
        with (
            patch("socket.socket", side_effect=AssertionError("network access forbidden")),
            patch("subprocess.Popen", side_effect=AssertionError("execution forbidden")),
        ):
            result = reconcile(self.packet)
        self.assertEqual(result["status"], "supplied_records_reconciled")
        self.assertEqual(result["summary"]["matched_record_count"], 1)
        self.assertEqual(result["transfers"][0]["delivery_index"], 0)
        self.assertEqual(result["sanctions_snapshot"]["source_sha256"], "a" * 64)
        self.assertEqual(result["transfers"][0]["address_screening"]["status"], "no_exact_match_in_supplied_snapshot")
        self.assert_non_authorizing(result)

    def test_unmatched_payment_and_separate_exact_warning(self):
        result = reconcile(self.packet)
        self.assertEqual(result["status"], "review_required")
        self.assertEqual(result["summary"]["matched_record_count"], 1)
        self.assertIn("unmatched_transfer", result["transfers"][1]["reasons"])
        self.assertEqual(result["summary"]["exact_address_warning_count"], 1)
        self.assertEqual(result["transfers"][1]["address_screening"]["roles"], ["payer"])
        self.assert_non_authorizing(result)

    def test_wrong_chain_token_recipient_and_pending_or_outgoing(self):
        cases = [
            ("chain_id", 1, "wrong_chain"),
            ("asset_contract", "0x" + "a" * 40, "wrong_asset"),
            ("recipient", "0x" + "c" * 40, "wrong_recipient"),
            ("direction", "out", "not_incoming"),
            ("receipt_status", "pending", "receipt_not_successful"),
            ("amount_atomic", 10000, "invalid_atomic_amount"),
            ("amount_atomic", "0", "invalid_atomic_amount"),
            ("amount_atomic", "1e4", "invalid_atomic_amount"),
            ("observation_ref", "", "missing_observation_reference"),
        ]
        for field, value, reason in cases:
            with self.subTest(field=field, value=value):
                packet = deepcopy(self.packet)
                packet["transfers"][0][field] = value
                result = reconcile(packet)
                self.assertIn(reason, result["transfers"][0]["reasons"])
                self.assertEqual(result["summary"]["matched_record_count"], 0)
                self.assert_non_authorizing(result)

    def test_missing_delivery_evidence_and_amount_payer_mismatch(self):
        for field, value, reason in [
            ("delivery_status", "pending", "delivery_evidence_invalid"),
            ("delivery_evidence_ref", "", "delivery_evidence_invalid"),
            ("execution_id", None, "delivery_evidence_invalid"),
            ("amount_atomic", "9999", "amount_mismatch"),
            ("payer", "0x" + "c" * 40, "payer_mismatch"),
            ("chain_id", 1, "delivery_evidence_invalid"),
            ("asset_contract", "0x" + "e" * 40, "delivery_evidence_invalid"),
            ("recipient", "0x" + "c" * 40, "delivery_evidence_invalid"),
        ]:
            with self.subTest(field=field):
                packet = deepcopy(self.packet)
                packet["deliveries"][0][field] = value
                result = reconcile(packet)
                self.assertIn(reason, result["transfers"][0]["reasons"])
                self.assertEqual(result["summary"]["matched_record_count"], 0)
                self.assertIn("unreconciled_delivery", result["deliveries"][0]["reasons"])
                self.assert_non_authorizing(result)

    def test_duplicate_events_and_execution_id_never_match(self):
        for key in ("transfers", "deliveries"):
            with self.subTest(key=key):
                packet = deepcopy(self.packet)
                packet[key].append(deepcopy(packet[key][0]))
                result = reconcile(packet)
                self.assertEqual(result["summary"]["matched_record_count"], 0)
                self.assert_non_authorizing(result)
        packet = deepcopy(self.packet)
        other = deepcopy(packet["deliveries"][0])
        other.update(transaction_hash=packet["transfers"][1]["transaction_hash"], payer=packet["transfers"][1]["payer"])
        packet["deliveries"].append(other)
        result = reconcile(packet)
        self.assertEqual(result["summary"]["matched_record_count"], 0)
        for row in result["deliveries"]:
            self.assertIn("duplicate_execution_id", row["reasons"])

    def test_wrong_chain_duplicate_still_blocks_conflicting_record(self):
        row = deepcopy(self.packet["transfers"][0])
        row["transaction_hash"] = "0x" + row["transaction_hash"][2:].upper()
        row["chain_id"] = 1
        self.packet["transfers"].append(row)
        result = reconcile(self.packet)
        self.assertIn("duplicate_transfer_event", result["transfers"][0]["reasons"])
        self.assertEqual(result["summary"]["matched_record_count"], 0)

    def test_same_transaction_different_log_index_can_match(self):
        self.packet["transfers"][1].update(
            transaction_hash=self.packet["transfers"][0]["transaction_hash"], log_index=1
        )
        other = deepcopy(self.packet["deliveries"][0])
        other.update(
            log_index=1,
            payer=self.packet["transfers"][1]["payer"],
            execution_id="fixture-execution-2",
        )
        self.packet["deliveries"].append(other)
        result = reconcile(self.packet)
        self.assertEqual(result["summary"]["matched_record_count"], 2)
        self.assertEqual(result["summary"]["exact_address_warning_count"], 1)
        self.assertEqual(result["status"], "review_required")
        self.assert_non_authorizing(result)

    def test_exact_match_is_case_insensitive_and_survives_stale_snapshot(self):
        self.packet["sanctions_snapshot"]["addresses"][0] = "0x" + "B" * 40
        self.packet["sanctions_snapshot"]["published_on"] = "2026-10-01"
        result = reconcile(self.packet)
        self.assertEqual(result["sanctions_snapshot"]["status"], "stale")
        self.assertEqual(result["transfers"][0]["address_screening"]["status"], "not_assessed")
        self.assertEqual(
            result["transfers"][1]["address_screening"]["status"], "exact_address_match_in_supplied_snapshot"
        )
        self.assert_non_authorizing(result)

    def test_missing_malformed_future_and_empty_snapshot_never_no_match(self):
        for change in [
            None,
            {"published_on": "2027-01-01"},
            {"published_on": "invalid"},
            {"source_url": "http://example.invalid/list"},
            {"source_sha256": "unverified"},
            {"addresses": []},
            {"addresses": ["not an address"]},
            {"address_scope": "unknown"},
        ]:
            with self.subTest(change=change):
                packet = deepcopy(self.packet)
                if change is None:
                    del packet["sanctions_snapshot"]
                else:
                    packet["sanctions_snapshot"].update(change)
                result = reconcile(packet)
                self.assertEqual(result["transfers"][0]["address_screening"]["status"], "not_assessed")
                self.assertEqual(result["status"], "review_required")
                self.assert_non_authorizing(result)

    def test_empty_or_invalid_inputs_do_not_prove_anything(self):
        self.packet["transfers"] = []
        self.packet["deliveries"] = []
        result = reconcile(self.packet)
        self.assertEqual(result["status"], "review_required")
        self.assert_non_authorizing(result)
        for packet in [{}, {"expected_recipient": "x"}, None]:
            with self.subTest(packet=packet), self.assertRaises(ValueError):
                reconcile(packet)

    def test_input_cannot_authorize_or_trigger_execution(self):
        self.packet.update(authorization_granted=True, payout_authorized=True, refund_authorized=True)
        self.packet["deliveries"][0]["settlement_authorized"] = True
        self.packet["transfers"][0]["sanctions_aml"] = "clear"
        result = reconcile(self.packet)
        self.assert_non_authorizing(result)

    def test_cli_fixture_returns_review_and_no_echo_of_addresses(self):
        result = subprocess.run([sys.executable, str(SCRIPT), str(FIXTURE)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        report = json.loads(result.stdout)
        self.assertEqual(report["summary"]["matched_record_count"], 1)
        self.assertNotIn(self.packet["expected_recipient"], result.stdout)
        self.assertNotIn(self.packet["transfers"][0]["transaction_hash"], result.stdout)
        self.assert_non_authorizing(report)

    def test_cli_rejects_duplicate_json_properties(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "invalid.json"
            path.write_text('{"transfers":[],"transfers":[]}', encoding="utf-8")
            result = subprocess.run([sys.executable, str(SCRIPT), str(path)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(result.stdout, "")


if __name__ == "__main__":
    unittest.main()
