"""Run the installed, deterministic Inspect example twice; exit nonzero on mismatch."""
import json
from pathlib import Path

from inspect_ai import eval as inspect_eval
from agenda_control_assurance_inspect.tasks import compare_result, sample_dataset

TASK = "agenda_control_assurance_inspect/agent_control_assurance"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def normalized_results(log):
    """Assert every native sample score and the absence of model use."""
    expected = {sample.id: sample.target for sample in sample_dataset()}
    require(log.status == "success", f"Inspect status: {log.status}")
    require(log.samples is not None and len(log.samples) == len(expected), "Missing or extra samples")
    require(len({sample.id for sample in log.samples}) == len(expected), "Duplicate sample IDs")
    require(set(sample.id for sample in log.samples) == expected.keys(), "Unexpected sample IDs")
    require(log.stats is not None and not log.stats.model_usage, "Unexpected model usage")
    require(not log.stats.role_usage, "Unexpected role usage")
    results = {}
    for sample in log.samples:
        require(sample.scores is not None and len(sample.scores) == 1, f"{sample.id}: missing or extra scores")
        score = next(iter(sample.scores.values()))
        require(score.value == "C", f"{sample.id}: incorrect score")
        require(sample.events is not None, f"{sample.id}: missing events")
        require(all(event.event != "model" for event in sample.events), f"{sample.id}: unexpected model event")
        actual = sample.output.completion
        require(compare_result(actual, expected[sample.id]), f"{sample.id}: five-field result mismatch")
        results[sample.id] = json.loads(actual)
    return results


def main():
    output = Path("logs")
    output.mkdir(exist_ok=True)
    runs = []
    for i in (1, 2):
        logs = inspect_eval(TASK, model="none/none", display="plain", max_samples=2, log_dir=str(output / f"run-{i}"), log_samples=True, log_model_api=False, notification=False, ctl_server=False, acp_server=False, fail_on_error=True, retry_on_error=0)
        require(len(logs) == 1, "Expected exactly one Inspect run")
        runs.append(normalized_results(logs[0]))
    require(runs[0] == runs[1], "Normalized results differ between runs")
    matches = sum(x["outcome"] == "MATCH_WITHIN_SUPPLIED_WINDOW" for x in runs[0].values())
    require(matches == 3 and len(runs[0]) == 22, "Unexpected outcome balance")
    result = {"runs": 2, "per_run": 22, "correct": 44, "bounded_matches_per_run": 3,
              "reviews_per_run": 19, "normalized_equal": True, "model_events": 0,
              "model_usage": {}, "role_usage": {}, "results": runs[0]}
    (output / "normalized-results.json").write_text(json.dumps(result, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print("44/44 exact expected results (22 per run), 3 bounded matches and 19 reviews per run; normalized results identical; no model events or usage.")


if __name__ == "__main__":
    main()
