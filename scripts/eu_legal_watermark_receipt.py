"""Offline evidence-only sanctions snapshot/source chronology receipt.

This prototype accepts an already reviewed metadata dossier, not a sanctions
list, and never retrieves URLs, changes a list, clears a hold or gives a legal
screening verdict. Input digests are observed provenance, not recomputed source
hashes here. The receipt's own digest binds the exact supplied metadata.
"""

import argparse
import hashlib
import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

CLASSES = {
    "asset_freeze_list_signal",
    "asset_freeze_framework",
    "parallel_cfsp",
    "sectoral_restrictions",
    "other_review",
    "correction",
}
EVIDENCE = {"council_linked_official_journal", "eurlex_indexed_document_metadata", "eurlex_official_pdf_text"}
MEASURES = {
    "listing_summary",
    "asset_freeze_bank_signal",
    "asset_freeze_shadow_enabler_signal",
    "vessel_restriction",
    "export_restriction_annex_iv",
    "financial_transaction_ban",
}


def utc(value):
    if not isinstance(value, str):
        raise ValueError("timestamp required")
    out = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if out.tzinfo is None:
        raise ValueError("timezone required")
    return out.astimezone(timezone.utc)


def day(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("publication day required")
    return date.fromisoformat(value)


def digest(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-f0-9]{64}", value):
        raise ValueError("SHA-256 required")
    return value


def positive_size(value):
    if type(value) is not int or value <= 0:
        raise ValueError("positive byte count required")
    return value


def official_url(value):
    # Metadata-only: links never get dereferenced by this program. Restrict to
    # the relevant known official EU domains, no arbitrary external authority.
    from urllib.parse import urlsplit

    if not isinstance(value, str):
        raise ValueError("official reference required")
    parsed = urlsplit(value)
    if (
        parsed.scheme != "https"
        or parsed.hostname
        not in {"eur-lex.europa.eu", "data.europa.eu", "www.consilium.europa.eu", "webgate.ec.europa.eu"}
        or parsed.username
        or parsed.password
        or parsed.port is not None
    ):
        raise ValueError("official reference required")
    return value


def chronology(watermark, publication):
    if watermark is None:
        return "watermark_unavailable"
    source_day = watermark.astimezone(ZoneInfo("Europe/Brussels")).date()
    if source_day < publication:
        return "predates_publication_day"
    if source_day == publication:
        return "same_day_time_unverified"
    return "later_day_coverage_unproven"


def receipt(evidence):
    if evidence.get("schema_version") != "eu-legal-watermark-evidence.v1":
        raise ValueError("unsupported evidence schema")
    observed = utc(evidence["observed_at_utc"])
    snapshot = evidence["snapshot"]
    source = evidence["official_eu_xml"]
    package = evidence["package"]
    generated = utc(snapshot["generated_at_utc"])
    retrieved = utc(source["retrieved_at_utc"])
    source_date = utc(source["generation_date"])
    if generated > observed or source_date > retrieved or retrieved > observed:
        raise ValueError("future or inconsistent evidence timestamp")
    if (
        source.get("observation") != "complete_xml_retrieval"
        or not isinstance(source.get("global_file_id"), str)
        or not source["global_file_id"].isdecimal()
    ):
        raise ValueError("verified source provenance fields required")
    if (
        snapshot.get("source_watermark") is not None
        or snapshot.get("source_watermark_status") != "missing_in_exact_compact_bytes"
    ):
        # This v1 prototype specifically covers the observed compact schema
        # without source-level provenance. Do not trust self-asserted linkage.
        raise ValueError("unverified deployed-snapshot watermark attribution")
    snapshot_hash = digest(snapshot["sha256"])
    source_hash = digest(source["sha256"])
    positive_size(snapshot["bytes"])
    positive_size(source["bytes"])
    official_url(source["source_url"])
    official_url(package["council_release_url"])
    official_url(package["timeline_url"])
    package_day = day(package["adoption_day"])
    if package_day > observed.date():
        raise ValueError("future package date")
    if package.get("annex_reconciliation") != "blocked_official_full_annex_access":
        raise ValueError("prototype cannot certify annex reconciliation")
    if not isinstance(package.get("acts"), list) or not package["acts"]:
        raise ValueError("legal act signals required")
    seen = set()
    signals = []
    for act in package["acts"]:
        celex = act["celex"]
        if not isinstance(celex, str) or not re.fullmatch(r"3\d{4}[DR]\d{4}(?:R\(\d{2}\))?", celex) or celex in seen:
            raise ValueError("unique legal act reference required")
        seen.add(celex)
        classification = act["measure_class"]
        if classification not in CLASSES or act["publication_evidence"] not in EVIDENCE:
            raise ValueError("unreviewed signal classification")
        publication = day(act["publication_day"])
        if publication > observed.date() or publication < package_day:
            raise ValueError("publication outside observed package window")
        if act.get("adopted_date") is not None and day(act["adopted_date"]) > publication:
            raise ValueError("adoption after publication")
        if act.get("effective_day") is not None:
            day(act["effective_day"])
        official_url(act["oj_url"])
        if act.get("eli") is not None:
            official_url(act["eli"])
        if act.get("metadata_url") is not None:
            official_url(act["metadata_url"])
        if act.get("act_sha256") is not None:
            # No verified direct act bytes were supplied in this case; a random
            # digest on a blocked document cannot upgrade its evidence level.
            raise ValueError("official act binary verification not established")
        expected_annex = "not_applicable" if classification == "correction" else "blocked"
        if act.get("full_annex_status") != expected_annex:
            raise ValueError("unverified annex status")
        signals.append(
            {
                "celex": celex,
                "publication_day": act["publication_day"],
                "measure_class": classification,
                "publication_evidence": act["publication_evidence"],
                "source_chronology": chronology(source_date, publication),
                "snapshot_source_chronology": "watermark_unavailable",
                "annex_status": expected_annex,
                "name_delta": None,
                "oj_url": act["oj_url"],
                "eli": act.get("eli"),
                "act_sha256": None,
            }
        )
    summaries = []
    count_groups = {}
    for signal in package.get("summary_signals", []):
        measure, direction, count = signal["measure_type"], signal["direction"], signal["reported_count"]
        if (
            measure not in MEASURES
            or direction not in {"added", "removed"}
            or type(count) is not int
            or count < 0
            or signal.get("evidence_level") != "council_summary_only"
        ):
            raise ValueError("unverified summary signal")
        url = official_url(signal["source_url"])
        summaries.append(
            {
                "measure_type": measure,
                "direction": direction,
                "reported_count": count,
                "source_url": url,
                "evidence_level": "council_summary_only",
            }
        )
        count_groups.setdefault((measure, direction), set()).add(count)
    discrepancies = [
        {"measure_type": k[0], "direction": k[1], "reported_counts": sorted(v), "reconciliation": "required"}
        for k, v in sorted(count_groups.items())
        if len(v) > 1
    ]
    age = observed - generated
    findings = [
        "snapshot_source_watermark_unavailable",
        "official_annex_reconciliation_blocked",
        "hold_clearance_unverified",
    ]
    if age > timedelta(days=3):
        findings.append("snapshot_freshness_budget_exceeded")
    package_chronology = chronology(source_date, package_day)
    if package_chronology == "predates_publication_day":
        findings.append("current_eu_xml_predates_package")
    elif package_chronology == "same_day_time_unverified":
        findings.append("same_day_package_coverage_unverified")
    else:
        findings.append("current_eu_xml_later_date_not_coverage_proof")
    if discrepancies:
        findings.append("official_summary_count_disagreement")
    canonical = json.dumps(
        evidence, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    return {
        "schema_version": "eu-legal-watermark-receipt.v1",
        "case_id": evidence["case_id"],
        "status": "review_required",
        "action": "do_not_rely_on_negative_snapshot_result",
        "hold_clearance": False,
        "screening_verdict": None,
        "no_data_merge": True,
        "verified_missing_listings": None,
        "verified_removed_listings": None,
        "evidence_metadata_sha256": hashlib.sha256(canonical).hexdigest(),
        "observed_at_utc": evidence["observed_at_utc"],
        "snapshot": {
            "sha256": snapshot_hash,
            "bytes": snapshot["bytes"],
            "generated_at_utc": snapshot["generated_at_utc"],
            "age_seconds": int(age.total_seconds()),
            "source_watermark": None,
            "eu_hold_observed": snapshot.get("eu_hold_observed") is True,
        },
        "official_eu_xml": {
            "sha256": source_hash,
            "bytes": source["bytes"],
            "retrieved_at_utc": source["retrieved_at_utc"],
            "generation_date": source["generation_date"],
            "global_file_id": source["global_file_id"],
            "chronology": chronology(source_date, package_day),
            "snapshot_attribution": "not_established",
        },
        "findings": findings,
        "legal_act_signals": signals,
        "council_summary_signals": summaries,
        "summary_count_discrepancies": discrepancies,
        "scope": "metadata_only_independent_freshness_and_change_signal_cross_check",
        "not_established": [
            "individual_annex_row_operations",
            "complete_legal_coverage",
            "customer_or_deployed_snapshot_source_watermark",
            "legal_screening_or_clearance",
            "real_buyer_demand",
        ],
    }


def strict_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate metadata key")
    return result


def invalid_number(_):
    raise ValueError("invalid metadata number")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dossier", type=Path)
    args = parser.parse_args()
    try:
        raw = args.dossier.read_bytes()
        if len(raw) > 100_000:
            raise ValueError("metadata dossier too large")
        report = receipt(json.loads(raw, object_pairs_hook=strict_object, parse_constant=invalid_number))
        report["input_file_sha256"] = hashlib.sha256(raw).hexdigest()
        print(json.dumps(report, indent=2, sort_keys=True))
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        print(
            json.dumps(
                {
                    "status": "review_required",
                    "action": "evidence_invalid_do_not_rely",
                    "no_data_merge": True,
                    "hold_clearance": False,
                    "screening_verdict": None,
                },
                sort_keys=True,
            )
        )
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
