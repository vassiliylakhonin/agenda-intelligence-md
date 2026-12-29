"""Illustrative offline CSV -> JSON preflight for one explicit toy schema."""
import csv
import io
import json
import re
import sys
from pathlib import Path

FIELDS = {"sku": str, "label": str, "units": int, "available": bool}
MAX_BYTES = 100_000
MAX_ROWS = 100


def read_text(path):
    with Path(path).open("rb") as stream:
        data = stream.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("input too large")
    return data.decode("utf-8")


class DuplicateKey(ValueError):
    pass


def strict_object(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise DuplicateKey()
        out[key] = value
    return out


def reject_constant(value):
    raise ValueError("nonfinite")


def source_rows(raw):
    rows = {}
    reader = csv.DictReader(io.StringIO(raw, newline=""), strict=True)
    if reader.fieldnames is None or len(reader.fieldnames) != len(FIELDS) or set(reader.fieldnames) != set(FIELDS):
        raise ValueError("source header")
    for row in reader:
        if set(row) != set(FIELDS) or any(v is None for v in row.values()):
            raise ValueError("source shape")
        sku = row["sku"]
        if not sku or sku in rows or len(rows) >= MAX_ROWS:
            raise ValueError("source key or limit")
        if not re.fullmatch(r"0|[1-9][0-9]{0,8}", row["units"]) or row["available"] not in ("true", "false"):
            raise ValueError("source types")
        rows[sku] = dict(row, units=int(row["units"]), available=row["available"] == "true")
    if not rows:
        raise ValueError("empty source")
    return rows


def compare(source_csv, delivery_json):
    """Do not copy record values into the result or its optional handoff packet."""
    try:
        source = source_rows(source_csv)
    except (ValueError, csv.Error):
        return result({"INVALID_SOURCE"})
    try:
        delivery = json.loads(delivery_json, object_pairs_hook=strict_object, parse_constant=reject_constant)
    except DuplicateKey:
        return result({"DUPLICATE_JSON_KEY"})
    except (ValueError, RecursionError):
        return result({"INVALID_JSON"})
    if type(delivery) is not dict or set(delivery) != {"items"} or type(delivery["items"]) is not list:
        return result({"INVALID_ROOT"})
    if len(delivery["items"]) > MAX_ROWS:
        return result({"OUTPUT_LIMIT"})
    seen, errors = set(), set()
    for row in delivery["items"]:
        if type(row) is not dict:
            errors.add("INVALID_ROW")
            continue
        if FIELDS.keys() - row.keys():
            errors.add("MISSING_FIELD")
        if row.keys() - FIELDS.keys():
            errors.add("EXTRA_FIELD")
        for field in FIELDS.keys() & row.keys():
            if type(row[field]) is not FIELDS[field]:
                errors.add("TYPE_MISMATCH")
        key = row.get("sku")
        if type(key) is not str:
            continue
        if key in seen:
            errors.add("DUPLICATE_ROW")
        seen.add(key)
        if key not in source:
            errors.add("UNEXPECTED_ROW")
        else:
            for field in FIELDS.keys() & row.keys():
                if type(row[field]) is FIELDS[field] and row[field] != source[key][field]:
                    errors.add("VALUE_MISMATCH")
    if source.keys() - seen:
        errors.add("MISSING_ROW")
    return result(errors)


def result(errors):
    reasons = sorted(errors)
    return {
        "decision": "hold_for_repair" if reasons else "hold_for_human_review",
        "reasons": reasons,
        "release_allowed": False,
        "human_review_required": True,
    }


def evidence_packet(review):
    """Adapt the local result to the existing claim/evidence MCP contract."""
    statement = "Local synthetic comparison found no contract discrepancies."
    if review["reasons"]:
        return {
            "claims": [{"claim_id": "delivery-complete", "claim": "The delivery passes the local contract.",
                        "support_level": "unsupported"}],
            "evidence": [],
        }
    return {
        "claims": [{"claim_id": "delivery-complete", "claim": statement, "support_level": "direct",
                    "evidence_ids": ["local-result"],
                    "supporting_quotes": [{"evidence_id": "local-result", "quote": statement}]}],
        "evidence": [{"evidence_id": "local-result", "source_type": "company_material",
                      "name": "Caller-supplied local synthetic check", "content": statement}],
    }


def main(args):
    if len(args) != 2:
        return 64
    try:
        review = compare(read_text(args[0]), read_text(args[1]))
    except (OSError, UnicodeError, ValueError):
        review = result({"INVALID_INPUT"})
    print(json.dumps({"review": review, "packet": evidence_packet(review)}, sort_keys=True))
    return 2 if review["reasons"] else 3


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
