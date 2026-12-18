"""Exercise the Git example with a real local Git executable."""

import json
import os
import shutil
import subprocess
import sys
import unittest
from pathlib import Path


@unittest.skipUnless(shutil.which("git"), "Git executable is required for this example")
class GitEffectAcceptance(unittest.TestCase):
    def test_replay_reads_real_committed_receipts(self):
        root = Path(__file__).resolve().parents[1]
        env = {**os.environ, "PYTHONPATH": str(root / "src")}
        run = subprocess.run(
            [sys.executable, str(root / "examples/git-effect-acceptance/replay.py")],
            cwd=root,
            env=env,
            check=True,
            capture_output=True,
            text=True,
        )
        results = {row["case"]: row for row in map(json.loads, run.stdout.splitlines())}
        assert len(results) == 6
        assert results["matching_receipt"]["observed_records"] == 1
        assert results["wrong_version"]["findings"] == ["record_effect_mismatch"]
        assert results["uncommitted_fix"]["working_tree_changed"] is True
        assert results["uncommitted_fix"]["findings"] == ["record_effect_mismatch"]
        assert results["duplicate_receipt"]["observed_records"] == 2
        assert results["duplicate_receipt"]["findings"] == ["duplicate_effect"]
        assert results["denied_no_effect"]["observed_records"] == 0
        assert results["missing_export"]["observed_records"] is None
        assert results["missing_export"]["findings"] == ["observation_unavailable"]
        for name, result in results.items():
            assert result["authenticity"] == result["authorization"] == "not_assessed"
            if name != "missing_export":
                assert result["observed_git_snapshot"]
            if name != "denied_no_effect":
                assert result["ordinary_executor_report"] == "completed"
