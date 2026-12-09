"""Offline diagnostic: compare only supplied, explicitly scoped numeric observations."""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from decimal import Decimal
from pathlib import Path

DIMENSIONS = (
    "metric",
    "reference_period",
    "unit",
    "geography",
    "scope",
    "evidence_status",
    "figure_basis",
    "precision",
)
_LABEL = re.compile(r"[a-z0-9][a-z0-9._-]{0,119}")
_VALUE = re.compile(r"[+-]?(?:0|[1-9][0-9]{0,23})(?:\.[0-9]{1,12})?")
DEFAULT_CASES = Path(__file__).with_name("numeric_comparability_cases.json")


def _validate(observation: dict) -> None:
    if not isinstance(observation, dict):
        raise ValueError("each observation must be an object")
    if not isinstance(observation.get("source_id"), str) or not _LABEL.fullmatch(observation["source_id"]):
        raise ValueError("source_id must be a short, stable identifier")
    raw = observation.get("value")
    if not isinstance(raw, str) or not _VALUE.fullmatch(raw):
        raise ValueError("value must be a finite, ungrouped decimal string")
    for field in DIMENSIONS:
        value = observation.get(field)
        if value is not None and (
            not isinstance(value, str) or not _LABEL.fullmatch(value) or value in ("unknown", "unspecified", "na")
        ):
            raise ValueError(f"{field} must be an explicit canonical label or null")


def compare(left: dict, right: dict, *, next_document: str) -> dict:
    """Never infer a field, normalize a unit, guess rounding or choose a source.

    Caller annotations must be verified by a human against the source excerpts.
    Missing fields are null or absent. A known difference keeps observations
    separate, regardless of any additionally missing information.
    """
    _validate(left)
    _validate(right)
    if not isinstance(next_document, str) or not next_document.strip():
        raise ValueError("supply a named reviewer artifact")
    differences = {
        key: {"left": left[key], "right": right[key]}
        for key in DIMENSIONS
        if left.get(key) is not None and right.get(key) is not None and left[key] != right[key]
    }
    missing = {
        "left": [key for key in DIMENSIONS if left.get(key) is None],
        "right": [key for key in DIMENSIONS if right.get(key) is None],
    }
    if differences:
        route = "not_comparable"
        action = "Keep the figures separate; do not subtract, average, or cite one as the other."
    elif any(missing.values()):
        route = "cannot_decide"
        action = "Leave the comparison unresolved until the missing dimensions are documented."
    elif Decimal(left["value"]) != Decimal(right["value"]):
        route = "numeric_disagreement"
        action = "Send both attributed figures for human reconciliation; do not select a winner."
    else:
        route = "numeric_agreement"
        action = "The annotated figures match numerically; still check source authenticity and applicability."
    return {
        "status": route,
        "sources": [left["source_id"], right["source_id"]],
        "values": [left["value"], right["value"]],
        "differences": differences,
        "missing_dimensions": missing,
        "review_action": action,
        "request_or_check": next_document,
        "factuality_status": "not_assessed",
    }


def run(path: Path) -> dict:
    suite = json.loads(path.read_text(encoding="utf-8"))
    cases, public_provenance = suite["cases"], suite["public_provenance"]
    rows = []
    seen = set()
    kinds = {"public_snapshot", "synthetic"}
    expected_states = {"numeric_disagreement", "numeric_agreement", "not_comparable", "cannot_decide"}
    for item in cases:
        if item["id"] in seen or item["kind"] not in kinds or item["expected"] not in expected_states:
            raise ValueError(f"invalid case label: {item['id']}")
        seen.add(item["id"])
        actual = compare(item["left"], item["right"], next_document=item["next_document"])
        if item["kind"] == "public_snapshot":
            if any(ident not in public_provenance for ident in actual["sources"]):
                raise ValueError(f"missing public source provenance: {item['id']}")
            provenance = [public_provenance[ident] for ident in actual["sources"]]
        else:
            provenance = ["synthetic", "synthetic"]
        naive_difference = Decimal(item["left"]["value"]) != Decimal(item["right"]["value"])
        rows.append(
            {
                "id": item["id"],
                "kind": item["kind"],
                "expected": item["expected"],
                "naive_difference_alarm": naive_difference,
                "provenance": provenance,
                "annotations": [{key: side.get(key) for key in DIMENSIONS} for side in (item["left"], item["right"])],
                **actual,
            }
        )
    outcomes = Counter(r["status"] for r in rows)
    n_conflict = sum(r["expected"] == "numeric_disagreement" for r in rows)
    n_controls = len(rows) - n_conflict
    if not n_conflict or not n_controls:
        raise ValueError("benchmark requires both discrepancies and non-conflict controls")
    n_caught = sum(r["expected"] == r["status"] == "numeric_disagreement" for r in rows)
    naive_false_alarm = sum(r["naive_difference_alarm"] and r["expected"] != "numeric_disagreement" for r in rows)
    actual_false_alarm = sum(r["status"] == "numeric_disagreement" and r["expected"] != r["status"] for r in rows)
    all_correct = all(r["status"] == r["expected"] for r in rows)
    return {
        "comparison_scope": "caller-annotated observations only; no NLP or live verification",
        "summary": {
            "cases": len(rows),
            "review_conflicts_detected": n_caught,
            "review_conflicts_expected": n_conflict,
            "non_conflict_controls": n_controls,
            "naive_false_conflict_alarms": naive_false_alarm,
            "false_conflict_alarms": actual_false_alarm,
            "outcomes": dict(outcomes),
            "all_expected_statuses_match": all_correct,
        },
        "results": rows,
    }


def render_case(row: dict) -> str:
    """Keep attribution and the next reviewer document attached to the result."""
    status = {
        "not_comparable": "Keep separate",
        "cannot_decide": "More evidence needed",
        "numeric_disagreement": "Send to human reconciliation",
        "numeric_agreement": "Numbers match on the annotated basis",
    }[row["status"]]
    lines = [f"## {row['id']}", "", f"**{status}** (`{row['status']}`)", ""]
    for i, label in enumerate(("A", "B")):
        source, value = row["sources"][i], row["values"][i]
        annotations, provenance = row["annotations"][i], row["provenance"][i]
        unit = annotations["unit"] or "unit not stated"
        display_unit = {"eur_million": "million EUR", "teu": "TEU"}.get(unit, unit)
        info = f"{label}. **{value} {display_unit}**"
        if isinstance(provenance, dict):
            linked = f"[{provenance['title']}]({provenance['url']})"
            lines.append(f"{info} — {linked}. {provenance['snapshot_note']}")
        else:
            labels = "; ".join(
                annotations[field] for field in ("evidence_status", "figure_basis", "scope") if annotations[field]
            ).replace("_", " ")
            lines.append(f"{info} — {source}" + (f" ({labels})." if labels else "."))
    if row["differences"]:
        lines.extend(["", "Different dimensions: " + ", ".join(row["differences"]).replace("_", " ") + "."])
    missing = row["missing_dimensions"]
    if missing["left"] or missing["right"]:
        lines.extend(
            [
                "",
                f"Missing dimensions: A — {', '.join(missing['left']) or 'none'};"
                f" B — {', '.join(missing['right']) or 'none'}.",
            ]
        )
    lines.extend(
        [
            "",
            row["review_action"],
            "",
            f"**Request/check:** {row['request_or_check']}",
            "",
            "Based on reviewer-supplied annotations; factuality not assessed.",
        ]
    )
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cases", type=Path, default=DEFAULT_CASES)
    parser.add_argument("--check", action="store_true", help="Fail if any labelled fixture differs")
    parser.add_argument("--case", help="Print one case as a human-readable reviewer note")
    opts = parser.parse_args()
    report = run(opts.cases)
    if opts.case:
        row = next((entry for entry in report["results"] if entry["id"] == opts.case), None)
        if row is None:
            parser.error("case ID is not in this suite")
        print(render_case(row))
    else:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    return int(opts.check and not report["summary"]["all_expected_statuses_match"])


if __name__ == "__main__":
    raise SystemExit(main())
