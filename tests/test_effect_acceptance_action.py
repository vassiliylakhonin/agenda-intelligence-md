"""The composite action's shell entry point must preserve results and fail closed."""

import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ACTION = ROOT / ".github/actions/effect-acceptance/run.sh"
SCOPE = {"operation_id": "fixture-op", "effect_kind": "ticket_created", "target_ref": "fixture"}
DIGEST = hashlib.sha256(b"priority=1").hexdigest()


@unittest.skipUnless(shutil.which("bash") and shutil.which("python3"), "Bash and Python 3 are required")
class EffectAcceptanceActionTests(unittest.TestCase):
    def test_positive_and_negative_result_output(self):
        expected = {
            "schema": "agenda.effect-expectation.v1",
            "scope": SCOPE,
            "expected_effect": "exactly_one",
            "effect_fingerprint": DIGEST,
        }
        record = {"record_id": "row-1", **SCOPE, "effect_fingerprint": DIGEST}
        with tempfile.TemporaryDirectory(prefix="effect fixtures ") as folder:
            work = Path(folder)
            e = work / "expected input.json"
            o = work / "observed input.json"
            output = work / "step output"
            e.write_text(json.dumps(expected), encoding="utf-8")
            env = {
                **os.environ,
                "AGENDA_EXPECTATION": str(e),
                "AGENDA_OBSERVATION": str(o),
                "GITHUB_OUTPUT": str(output),
            }
            for records, status, code, outcome in [
                ([record], "complete", 0, "one_effect_matches_supplied_expectation"),
                ([record, record], "complete", 1, "review_required"),
                (None, "unavailable", 1, "review_required"),
            ]:
                with self.subTest(status=status, code=code):
                    o.write_text(
                        json.dumps(
                            {
                                "schema": "agenda.effect-observation.v1",
                                "scope": SCOPE,
                                "status": status,
                                "records": records,
                            }
                        ),
                        encoding="utf-8",
                    )
                    output.write_text("", encoding="utf-8")
                    result = subprocess.run(
                        ["bash", str(ACTION)], env=env, cwd=work, capture_output=True, text=True
                    )
                    self.assertEqual(result.returncode, code, result.stderr)
                    self.assertEqual(json.loads(result.stdout)["outcome"], outcome)
                    self.assertEqual(json.loads(output.read_text()[len("result="):]), json.loads(result.stdout))
            o.unlink()
            result = subprocess.run(["bash", str(ACTION)], env=env, cwd=work, capture_output=True, text=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(json.loads(result.stdout)["findings"], ["observation_input_unreadable"])
