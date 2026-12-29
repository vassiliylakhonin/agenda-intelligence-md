"""Offline reconciliation of supplied Base USDC payment and service delivery records."""

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

BASE_CHAIN_ID = 8453
BASE_USDC = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"
ZERO_ADDRESS = "0x" + "0" * 40
MAX_ROWS = 10000
MAX_SNAPSHOT_ADDRESSES = 100000
MAX_INPUT_BYTES = 16 * 1024 * 1024
MAX_SNAPSHOT_AGE_DAYS = 30


def address(value):
    if isinstance(value, str) and re.fullmatch(r"0x[0-9a-fA-F]{40}", value):
        return value.lower()
    return None


def event_key(row):
    tx_hash = row.get("transaction_hash")
    log_index = row.get("log_index")
    if (
        isinstance(tx_hash, str)
        and re.fullmatch(r"0x[0-9a-fA-F]{64}", tx_hash)
        and type(log_index) is int
        and 0 <= log_index <= 2**32 - 1
    ):
        return tx_hash.lower(), log_index
    return None


def atomic_amount(value):
    # No float rounding, denominations, scientific notation or implicit conversion.
    if isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,77}", value):
        integer = int(value)
        if integer <= 2**256 - 1:
            return integer
    return None


def reference(value):
    return isinstance(value, str) and 0 < len(value) <= 256 and value.strip() == value and value.isprintable()


def parse_date(value):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    return None


def required_rows(packet, key, maximum):
    rows = packet.get(key)
    if not isinstance(rows, list) or len(rows) > maximum or not all(isinstance(row, dict) for row in rows):
        raise ValueError(f"{key} must be a bounded array of objects")
    return rows


def snapshot_review(snapshot, as_of):
    """Preserve a separate exact-address warning even for dated snapshots."""
    if not isinstance(snapshot, dict):
        return {
            "status": "missing",
            "age_days": None,
            "published_on": None,
            "source_sha256": None,
            "address_count": 0,
            "source_authenticity": "not_assessed",
            "coverage_completeness": "not_assessed",
        }, set()
    published = parse_date(snapshot.get("published_on"))
    age = (as_of - published).days if published else None
    source_url = snapshot.get("source_url")
    try:
        parsed_url = urlsplit(source_url) if isinstance(source_url, str) and len(source_url) <= 2048 else None
        source_ok = (
            parsed_url is not None
            and parsed_url.scheme == "https"
            and bool(parsed_url.hostname)
            and not parsed_url.username
            and not parsed_url.password
            and not parsed_url.query
            and not parsed_url.fragment
        )
    except ValueError:
        source_ok = False
    digest = snapshot.get("source_sha256")
    rows = snapshot.get("addresses")
    listed = set()
    rows_ok = isinstance(rows, list) and 0 < len(rows) <= MAX_SNAPSHOT_ADDRESSES
    if rows_ok:
        for row in rows:
            normalized = address(row)
            if normalized is None or normalized == ZERO_ADDRESS:
                rows_ok = False
            else:
                listed.add(normalized)
    digest_ok = isinstance(digest, str) and re.fullmatch(r"[0-9a-fA-F]{64}", digest) is not None
    provenance_ok = (
        source_ok
        and reference(snapshot.get("list_name"))
        and digest_ok
        and snapshot.get("address_scope") == "evm_exact"
    )
    if not rows_ok or not provenance_ok or age is None or age < 0:
        status = "invalid_or_incomplete"
    elif age > MAX_SNAPSHOT_AGE_DAYS:
        status = "stale"
    else:
        status = "within_supplied_age_limit"
    return {
        "status": status,
        "age_days": age,
        "published_on": published.isoformat() if published else None,
        "source_sha256": digest.lower() if digest_ok else None,
        "address_count": len(listed),
        "source_authenticity": "not_assessed",
        "coverage_completeness": "not_assessed",
    }, listed


def row_errors(row, recipient, delivery):
    errors = []
    if event_key(row) is None:
        errors.append("invalid_event_id")
    if type(row.get("chain_id")) is not int or row["chain_id"] != BASE_CHAIN_ID:
        errors.append("wrong_chain")
    if address(row.get("asset_contract")) != BASE_USDC:
        errors.append("wrong_asset")
    if address(row.get("recipient")) != recipient:
        errors.append("wrong_recipient")
    payer = address(row.get("payer"))
    if payer in (None, ZERO_ADDRESS, recipient):
        errors.append("invalid_payer")
    if atomic_amount(row.get("amount_atomic")) is None:
        errors.append("invalid_atomic_amount")
    if delivery:
        if row.get("delivery_status") != "completed":
            errors.append("delivery_not_completed")
        if not reference(row.get("execution_id")):
            errors.append("missing_execution_id")
        if not reference(row.get("delivery_evidence_ref")):
            errors.append("missing_delivery_evidence")
    else:
        if row.get("direction") != "in":
            errors.append("not_incoming")
        if row.get("receipt_status") != "success":
            errors.append("receipt_not_successful")
        if not reference(row.get("observation_ref")):
            errors.append("missing_observation_reference")
    return errors


def reconcile(packet):
    """Match supplied records only, without certifying evidence authenticity or AML."""
    if not isinstance(packet, dict):
        raise ValueError("input must be an object")
    recipient = address(packet.get("expected_recipient"))
    as_of = parse_date(packet.get("as_of"))
    if recipient in (None, ZERO_ADDRESS) or as_of is None:
        raise ValueError("expected_recipient and as_of are required and must be valid")
    transfers = required_rows(packet, "transfers", MAX_ROWS)
    deliveries = required_rows(packet, "deliveries", MAX_ROWS)
    snapshot, listed_addresses = snapshot_review(packet.get("sanctions_snapshot"), as_of)
    transfer_index = defaultdict(list)
    delivery_index = defaultdict(list)
    execution_ids = Counter(row["execution_id"] for row in deliveries if reference(row.get("execution_id")))
    transfer_errors = [row_errors(row, recipient, False) for row in transfers]
    delivery_errors = [row_errors(row, recipient, True) for row in deliveries]
    for index, row in enumerate(transfers):
        key = event_key(row)
        if key is not None:
            transfer_index[key].append(index)
    for index, row in enumerate(deliveries):
        key = event_key(row)
        if key is not None:
            delivery_index[key].append(index)
    for index, row in enumerate(transfers):
        key = event_key(row)
        if key is not None and len(transfer_index[key]) > 1:
            transfer_errors[index].append("duplicate_transfer_event")
    for index, row in enumerate(deliveries):
        key = event_key(row)
        if key is not None and len(delivery_index[key]) > 1:
            delivery_errors[index].append("duplicate_delivery_event")
        if reference(row.get("execution_id")) and execution_ids[row["execution_id"]] > 1:
            delivery_errors[index].append("duplicate_execution_id")

    matched_deliveries = set()
    transfer_results = []
    for index, row in enumerate(transfers):
        key = event_key(row)
        reasons = list(transfer_errors[index])
        candidates = delivery_index.get(key, []) if key is not None else []
        if not candidates:
            reasons.append("unmatched_transfer")
        elif len(candidates) != 1:
            reasons.append("ambiguous_delivery_event")
        else:
            counterpart = candidates[0]
            if delivery_errors[counterpart]:
                reasons.append("delivery_evidence_invalid")
            record = deliveries[counterpart]
            if address(record.get("payer")) != address(row.get("payer")):
                reasons.append("payer_mismatch")
            if atomic_amount(record.get("amount_atomic")) != atomic_amount(row.get("amount_atomic")):
                reasons.append("amount_mismatch")
        entry = {"transfer_index": index, "status": "review_required", "reasons": reasons}
        if not reasons:
            counterpart = candidates[0]
            matched_deliveries.add(counterpart)
            entry.update({"status": "records_matched", "delivery_index": counterpart})
        # Address list warnings do not depend on payment success or matching.
        roles = [role for role in ("payer", "recipient") if address(row.get(role)) in listed_addresses]
        if roles:
            entry["address_screening"] = {"status": "exact_address_match_in_supplied_snapshot", "roles": roles}
        elif snapshot["status"] == "within_supplied_age_limit" and all(
            address(row.get(role)) is not None for role in ("payer", "recipient")
        ):
            entry["address_screening"] = {"status": "no_exact_match_in_supplied_snapshot", "roles": []}
        else:
            entry["address_screening"] = {"status": "not_assessed", "roles": []}
        transfer_results.append(entry)

    delivery_results = []
    for index, row in enumerate(deliveries):
        reasons = list(delivery_errors[index])
        if index not in matched_deliveries:
            reasons.append("unreconciled_delivery")
        delivery_results.append(
            {
                "delivery_index": index,
                "status": "review_required" if reasons else "records_matched",
                "reasons": reasons,
            }
        )
    warnings = [
        index
        for index, result in enumerate(transfer_results)
        if result["address_screening"]["status"] == "exact_address_match_in_supplied_snapshot"
    ]
    exceptions = (
        any(r["status"] != "records_matched" for r in transfer_results + delivery_results)
        or bool(warnings)
        or any(r["address_screening"]["status"] == "not_assessed" for r in transfer_results)
        or snapshot["status"] != "within_supplied_age_limit"
        or not transfers
        or not deliveries
    )
    return {
        "status": "review_required" if exceptions else "supplied_records_reconciled",
        "as_of": as_of.isoformat(),
        "sanctions_snapshot": snapshot,
        "summary": {
            "incoming_record_count": len(transfers),
            "delivery_record_count": len(deliveries),
            "matched_record_count": len(matched_deliveries),
            "exact_address_warning_count": len(warnings),
        },
        "transfers": transfer_results,
        "deliveries": delivery_results,
        "human_review_required": True,
        "authorization_granted": False,
        "settlement_authorized": False,
        "payout_authorized": False,
        "refund_authorized": False,
        "sanctions_aml": "not_assessed",
        "source_of_funds": "not_assessed",
        "identity": "not_assessed",
        "revenue_recognition": "not_assessed",
        "evidence_authenticity": "not_assessed",
    }


def reject_duplicate_keys(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError("duplicate JSON property")
        out[key] = value
    return out


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Local JSON packet only; no URLs or automatic retrieval")
    args = parser.parse_args(argv)
    try:
        with args.input.open("rb") as src:
            data = src.read(MAX_INPUT_BYTES + 1)
        if len(data) > MAX_INPUT_BYTES:
            raise ValueError("input exceeds limit")
        packet = json.loads(data, object_pairs_hook=reject_duplicate_keys)
        result = reconcile(packet)
    except (OSError, UnicodeError, ValueError, RecursionError):
        # Do not echo caller-controlled input or file contents in failures.
        print("Invalid, unavailable or oversized local reconciliation input.", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result["status"] == "supplied_records_reconciled" else 2


if __name__ == "__main__":
    raise SystemExit(main())
