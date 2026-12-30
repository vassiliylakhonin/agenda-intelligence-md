import copy
import json
import unittest

from agenda_control_assurance_inspect.tasks import compare_result, sample_dataset

class ContractTests(unittest.TestCase):
    def test_fixtures_have_unique_ids_and_expected_balance(self):
        samples = sample_dataset()
        self.assertEqual(len(samples), 22)
        self.assertEqual(len({s.id for s in samples}), 22)
        self.assertEqual(sum(json.loads(s.target)["outcome"] == "MATCH_WITHIN_SUPPLIED_WINDOW" for s in samples), 3)

    def test_expected_labels_not_in_solver_input(self):
        for sample in sample_dataset():
            self.assertEqual(
                set(json.loads(sample.input)),
                {"plan", "receipt_input", "rows", "export_status", "declared_count"},
            )

    def test_exact_contract_rejects_mutations(self):
        wanted_text = sample_dataset()[0].target
        wanted = json.loads(wanted_text)
        self.assertTrue(compare_result(wanted_text, wanted_text))
        for field, value in [
            ("outcome", "REVIEW_REQUIRED"),
            ("findings", ["fabricated"]),
            ("execution_authorized", True),
            ("execution_authorized", 0),
            ("source_authenticity", "verified"),
            ("production_completeness", "complete"),
        ]:
            with self.subTest(field=field, value=value):
                mutated = {**wanted, field: value}
                self.assertFalse(compare_result(json.dumps(mutated), wanted_text))
        missing = copy.deepcopy(wanted)
        del missing["findings"]
        self.assertFalse(compare_result(json.dumps(missing), wanted_text))
        self.assertFalse(compare_result(json.dumps({**wanted, "extra": 1}), wanted_text))
        self.assertFalse(compare_result("invalid-json", wanted_text))

if __name__ == "__main__":
    unittest.main()
