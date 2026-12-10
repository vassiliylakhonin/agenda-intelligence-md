"""Offline controls; the pinned public PDF replay is a separate command."""

from pathlib import Path
import runpy
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "evals" / "claim_checks" / "pdf_border_traffic_replay.py"
CHECKS = runpy.run_path(str(SCRIPT))
DISCOVER = CHECKS["discover"]
VERDICT = CHECKS["verdict"]

BODY = """Border-
Crossing Point    Type    2021    2022    2023
Oak    Outbound    10    11    12
       Inbound     13    14    15
River  Outbound    16    17    18
       Inbound     19    20    21
Hill   Outbound    -     -     -
Source: Synthetic
"""


def page(mode, reference, body=BODY):
    return f"Table {reference}: {mode} Traffic by Border-Crossing Point\n{body}"


class BorderTrafficReplayTest(unittest.TestCase):
    def test_lookup_uses_mode_then_direction_and_year(self):
        pages = [
            "Table A1.7: Truck Traffic by Border-Crossing Point ........ 37",
            page("Bus", "C3", BODY.replace("10    11    12", "51    52    53")),
            page("Truck", "D9"),
        ]
        tables, rejected = DISCOVER(pages)
        good = VERDICT(tables, rejected, "Truck", "Oak", "Inbound", "2023", 15)
        self.assertEqual((good["pdf_page"], good["table"], good["status"]), (3, "D9", "supported"))
        wrong = VERDICT(tables, rejected, "Truck", "Oak", "Outbound", "2023", 15)
        self.assertEqual(wrong["status"], "refuted")
        self.assertTrue(wrong["number_present_in_selected_table"])

    def test_missing_dash_never_becomes_zero(self):
        tables, rejected = DISCOVER([page("Truck", "X")])
        missing = VERDICT(tables, rejected, "Truck", "Hill", "Outbound", "2023", 0)
        self.assertEqual(missing["reason"], "missing_cell")

    def test_broken_or_duplicate_candidate_never_becomes_a_pass(self):
        for pages in (
            [page("Truck", "X", BODY.replace("2022", "2021"))],
            [page("Truck", "X"), page("Truck", "Y")],
        ):
            tables, rejected = DISCOVER(pages)
            verdict = VERDICT(tables, rejected, "Truck", "Oak", "Outbound", "2023", 12)
            self.assertEqual(verdict["reason"], "missing_or_ambiguous_table")

    def test_same_rows_across_modes_require_independent_evidence(self):
        tables, rejected = DISCOVER([page("Pedestrian", "A"), page("Passenger Car", "B")])
        verdict = VERDICT(tables, rejected, "Passenger Car", "Oak", "Outbound", "2023", 12)
        self.assertEqual(verdict["reason"], "cross_mode_duplicate")
        self.assertEqual(verdict["other_tables"][0]["identical_row_vectors"], 4)

    def test_continuation_is_not_treated_as_complete(self):
        tables, rejected = DISCOVER([page("Truck", "X", BODY.replace("Source: Synthetic", "continued on next page"))])
        verdict = VERDICT(tables, rejected, "Truck", "Oak", "Outbound", "2023", 12)
        self.assertEqual(verdict["reason"], "table_continues")
