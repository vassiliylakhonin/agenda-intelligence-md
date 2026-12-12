"""Validate editorial display values for the North–South pilot; not live freight verification."""

import argparse
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

CASE_PATH = Path(__file__).resolve().parents[1] / "evals/cases/north-south-rail/case.json"
METRIC_FIELDS = ("kind", "scope", "period", "unit", "value")
ROUTE_EVIDENCE = {
    "documented-line": ("infrastructure", "kz-tm-ir-eastern-rail", "documented"),
    "listed-service": ("catalogue", "kz-tm-ir-eastern-rail", "listed"),
    "terminal-agreement": ("project_stage", "shahid-rajaei-kazakh-terminal", "construction_agreement_signed"),
}


def supported_metric(case, evidence_id, proposed):
    """Require a match to an observed metric, not just to the number in a source."""
    evidence = case["evidence"].get(evidence_id, {})
    return (
        evidence.get("kind") == "historical_growth"
        and evidence.get("source_id") in case["sources"]
        and all(key in proposed and proposed[key] == evidence[key] for key in METRIC_FIELDS)
    )


def shipment_status(case, check, evidence_id):
    """Return evidence-backed status only for a named shipment and valid dated record."""
    record = case["evidence"].get(evidence_id, {})
    shipment_id = case["shipment"]["id"]
    if (
        check not in ("booking", "insurance")
        or not shipment_id
        or record.get("kind") != f"shipment_{check}_confirmation"
        or record.get("shipment_id") != shipment_id
        or record.get("scope") != case["route"]["id"]
        or record.get("source_id") not in case["sources"]
    ):
        return "not_confirmed"
    try:
        issued = date.fromisoformat(record["issued_on"])
        expires = date.fromisoformat(record["valid_through"])
        as_of = date.fromisoformat(case["as_of"])
    except (KeyError, TypeError, ValueError):
        return "not_confirmed"
    return "confirmed" if issued <= as_of <= expires else "not_confirmed"


def validate_case(case):
    """Check the pilot's data contract before using it in a table or schematic."""
    as_of = date.fromisoformat(case["as_of"])
    sources = case["sources"]
    for source_id, source in sources.items():
        url = urlsplit(source["url"])
        if (
            url.scheme != "https"
            or not url.hostname
            or not source["locator"].strip()
            or not source["publisher"].strip()
        ):
            raise ValueError(f"Missing provenance for {source_id}")
        published = source["published_on"]
        if published and date.fromisoformat(published) > as_of:
            raise ValueError(f"Future publication: {source_id}")
    for key, record in case["evidence"].items():
        if record["source_id"] not in sources:
            raise ValueError(f"Unknown source for {key}")
        if record["kind"] == "historical_growth" and not all(field in record for field in METRIC_FIELDS):
            raise ValueError(f"Incomplete metric: {key}")
    for key, expected in ROUTE_EVIDENCE.items():
        record = case["evidence"][key]
        if tuple(record.get(field) for field in ("kind", "scope", "value")) != expected:
            raise ValueError(f"Evidence status or scope changed for {key}")
    metrics = case["display_metrics"]
    if sorted(metric["scope"] for metric in metrics) != [
        "kazakhstan_iran_bilateral_rail",
        "north_south_reported_corridor_total",
    ]:
        raise ValueError("Display must preserve the two distinct metric scopes")
    for metric in metrics:
        if not supported_metric(case, metric["evidence_id"], metric):
            raise ValueError(f"Unsupported metric: {metric['scope']}")
    checks = case["shipment"]["checks"]
    if set(checks) != {"booking", "insurance"}:
        raise ValueError("Booking and insurance must be shown separately")
    for check, claim in checks.items():
        if shipment_status(case, check, claim["evidence_id"]) != claim["status"]:
            raise ValueError(f"Unsupported {check} status")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", nargs="?", default=CASE_PATH, type=Path)
    case = json.loads(parser.parse_args().case.read_text(encoding="utf-8"))
    validate_case(case)
    print(f"Valid editorial case ({case['as_of']}); booking and insurance are separate checks.")


if __name__ == "__main__":
    main()
