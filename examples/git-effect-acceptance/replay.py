"""Run an offline acceptance rehearsal against actual Git object data."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

from agenda_intelligence.effect_acceptance import review

SCOPE = {
    "operation_id": "release-review-01",
    "effect_kind": "release_receipt_recorded",
    "target_ref": "fixture-worker",
}
EXPECTED = {"version": "v7", "traffic_percent": 100}
RECORD_FIELDS = {"event_id", "operation_id", "effect_kind", "target_ref", "observed_values"}


def fingerprint(values):
    # The fixture agrees on this simple JSON serialization for integer/string fields.
    canonical = json.dumps(values, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def git(repo, *args):
    # Only a newly created temporary repository; no hooks, credentials, remotes or real deploys.
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
    return subprocess.run(
        ["git", "-C", str(repo), "-c", "user.name=Fixture",
         "-c", "user.email=fixture@example.invalid", "-c", "core.hooksPath=" + os.devnull,
         "-c", "commit.gpgsign=false", *args],
        env=env, check=True, capture_output=True, text=True,
    ).stdout


def init(repo):
    git(repo, "init", "--quiet", "--template=")
    (repo / "events").mkdir()
    git(repo, "commit", "--allow-empty", "--quiet", "-m", "Synthetic baseline")


def record(repo, event_id, values):
    # Mock executor makes a real commit, but never deploys anything.
    path = repo / "events" / (event_id + ".json")
    path.write_text(json.dumps({"event_id": event_id, **SCOPE, "observed_values": values}),
                    encoding="utf-8")
    git(repo, "add", str(path.relative_to(repo)))
    git(repo, "commit", "--quiet", "-m", "Record fictional release receipt")
    return git(repo, "rev-parse", "HEAD").strip()


def export_git_evidence(repo, requested_scope):
    """Read the committed tree, not the executor's memory, stdout or working tree."""
    commit = git(repo, "rev-parse", "HEAD").strip()
    paths = git(repo, "ls-tree", "-r", "--name-only", commit, "--", "events").splitlines()
    records = []
    for path in paths:
        value = json.loads(git(repo, "show", f"{commit}:{path}"))
        if set(value) != RECORD_FIELDS or path != "events/" + value["event_id"] + ".json":
            raise ValueError("ambiguous committed receipt")
        if value["operation_id"] == requested_scope["operation_id"]:
            row = {k: value[k] for k in requested_scope}
            records.append({**row, "record_id": value["event_id"],
                            "effect_fingerprint": fingerprint(value["observed_values"])})
    return commit, {
        "schema": "agenda.effect-observation.v1",
        "scope": requested_scope.copy(),
        # Complete only for the fixed, fully read local tree and declared operation.
        "status": "complete",
        "records": records,
    }


def run(case, versions, *, expected_effect="exactly_one", available=True, dirty_version=None):
    with tempfile.TemporaryDirectory(prefix="agenda-git-fixture-") as folder:
        repo = Path(folder)
        init(repo)
        committed = [record(repo, f"receipt-{n:02}", {"version": value, "traffic_percent": 100})
                     for n, value in enumerate(versions, 1)]
        if dirty_version is not None:
            path = repo / "events" / "receipt-01.json"
            dirty = json.loads(path.read_text(encoding="utf-8"))
            dirty["observed_values"]["version"] = dirty_version
            path.write_text(json.dumps(dirty), encoding="utf-8")
        expected = {
            "schema": "agenda.effect-expectation.v1",
            "scope": SCOPE.copy(), "expected_effect": expected_effect,
            "effect_fingerprint": fingerprint(EXPECTED) if expected_effect == "exactly_one" else None,
        }
        if available:
            snapshot, observed = export_git_evidence(repo, SCOPE)
        else:
            snapshot, observed = None, {
                "schema": "agenda.effect-observation.v1", "scope": SCOPE.copy(),
                "status": "unavailable", "records": None,
            }
        result = review(expected, observed)
        return {
            "case": case,
            "git_version": git(repo, "--version").strip(),
            "git_commits_succeeded": len(committed),
            "ordinary_executor_report": "completed" if committed else "not_executed",
            "observed_git_snapshot": snapshot,
            "working_tree_changed": dirty_version is not None,
            "observed_records": None if observed["records"] is None else len(observed["records"]),
            **result,
        }


def main():
    cases = [
        (run("matching_receipt", ["v7"]), "one_effect_matches_supplied_expectation", []),
        (run("wrong_version", ["v8"]), "review_required", ["record_effect_mismatch"]),
        (run("uncommitted_fix", ["v8"], dirty_version="v7"), "review_required", ["record_effect_mismatch"]),
        (run("duplicate_receipt", ["v7", "v7"]), "review_required", ["duplicate_effect"]),
        (run("denied_no_effect", [], expected_effect="none"), "no_effect_in_supplied_observation", []),
        (run("missing_export", ["v7"], available=False), "review_required", ["observation_unavailable"]),
    ]
    for result, outcome, findings in cases:
        if (result["outcome"], result["findings"]) != (outcome, findings):
            raise RuntimeError(f"Unexpected acceptance result: {result}")
        print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
