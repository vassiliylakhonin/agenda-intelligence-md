"""Reproduce the three public power-readiness packets using the installed Agenda CLI."""
import json
import subprocess
import sys
from pathlib import Path

from agenda_intelligence.power_readiness import CRITERIA

EXAMPLES = Path(__file__).resolve().parent
FILES = {
    "kazakhstan_jmot04": "kazakhstan-public.request.json",
    "memphis_colossus_i": "memphis-colossus-public.request.json",
    "ports_pike_ohio": "ports-pike-ohio-public.request.json",
}


def compare():
    reports = {}
    for case, filename in FILES.items():
        proc = subprocess.run(
            [
                sys.executable,
                "-m",
                "agenda_intelligence.cli",
                "verify-claims",
                str(EXAMPLES / filename),
                "--format",
                "json",
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        response = json.loads(proc.stdout)
        screen = response["readiness_screen"]
        unresolved = screen["unresolved_criteria"]
        reports[case] = {
            "as_of": response["as_of"],
            "profile": screen["profile"],
            "screen_status": screen["status"],
            "criteria_count": screen["criteria_count"],
            "verified_criteria": screen["criteria_count"] - len(unresolved),
            "unresolved_criteria": unresolved,
            "dated_or_other_claims": {
                item["claim_id"]: item["verdict"]
                for item in response["results"]
                if item["claim_id"] not in CRITERIA
            },
            "human_review_required": screen["human_review_required"],
            "not_certification": screen["not_certification"],
        }
    return reports


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
