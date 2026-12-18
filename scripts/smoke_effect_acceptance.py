"""Verify the real installed effect acceptance entry point with synthetic data."""

import argparse
import json
import sqlite3
import subprocess
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", type=Path)
    args = parser.parse_args()
    command = str(args.command.resolve())
    scope = {"operation_id": "demo-op", "effect_kind": "ticket_created", "target_ref": "demo-queue"}
    expected = {
        "schema": "agenda.effect-expectation.v1",
        "scope": scope,
        "expected_effect": "exactly_one",
        "effect_fingerprint": sha256(b"priority=1").hexdigest(),
    }
    with TemporaryDirectory() as folder:
        root = Path(folder)
        expectation, observation = root / "expectation.json", root / "observation.json"
        expectation.write_text(json.dumps(expected), encoding="utf-8")
        with sqlite3.connect(":memory:") as sink:
            sink.execute(
                "CREATE TABLE effects (record_id TEXT, operation_id TEXT, effect_kind TEXT, target_ref TEXT, value TEXT)"
            )
            for index, exit_code, outcome, findings in (
                (1, 0, "one_effect_matches_supplied_expectation", []),
                (2, 1, "review_required", ["duplicate_effect"]),
            ):
                sink.execute(
                    "INSERT INTO effects VALUES (?, ?, ?, ?, ?)",
                    (f"row-{index}", scope["operation_id"], scope["effect_kind"], scope["target_ref"], "priority=1"),
                )
                rows = [
                    {
                        "record_id": r,
                        "operation_id": o,
                        "effect_kind": k,
                        "target_ref": t,
                        "effect_fingerprint": sha256(v.encode()).hexdigest(),
                    }
                    for r, o, k, t, v in sink.execute("SELECT * FROM effects ORDER BY record_id")
                ]
                observation.write_text(
                    json.dumps(
                        {
                            "schema": "agenda.effect-observation.v1",
                            "scope": scope,
                            "status": "complete",
                            "records": rows,
                        }
                    ),
                    encoding="utf-8",
                )
                proc = subprocess.run(
                    [command, "--expectation", str(expectation), "--observation", str(observation)],
                    cwd=root,
                    text=True,
                    capture_output=True,
                    timeout=20,
                )
                result = json.loads(proc.stdout)
                assert proc.returncode == exit_code, (proc.returncode, result, proc.stderr)
                assert result == {
                    "schema": "agenda.effect-acceptance.v1",
                    "outcome": outcome,
                    "findings": findings,
                    "authenticity": "not_assessed",
                    "authorization": "not_assessed",
                }, result
                print(f"Validated installed CLI: sqlite_rows={index} exit={exit_code} {outcome}")


if __name__ == "__main__":
    main()
