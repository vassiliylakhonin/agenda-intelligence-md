#!/usr/bin/env python3
"""Replay typed table retrieval on the complete ADB Almaty–Bishkek PDF.

This diagnostic is pinned to one source edition. It accepts a traffic mode,
border crossing, direction and observation year; not a page or table number.
Requires pdftotext; only text-native tables with this caption/header pattern.
It checks agreement with published cells, not the validity of the source data.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import re
import subprocess
import unicodedata

SOURCE = (
    "https://www.adb.org/sites/default/files/publication/"
    "1138211/seamless-borders-shared-growth-abec.pdf"
)
SHA256 = "2c0af74d5ef9cf247dc16a3eb8f062fcf2f3787806e432afa0e2203a53f5a173"
CAPTION = re.compile(
    r"^Table ([A-Za-z\d.]+): (.+?) Traffic by Border[- ]Crossing Point$", re.I
)
HEADER = re.compile(r"^(?:Border-)?Crossing Point Type ((?:20\d\d ?){2,12})$")
ROW = re.compile(
    r"^(?:(.+?)\s{2,})?(Inbound|Outbound)\s{2,}(.+)$", re.I
)
COUNT = re.compile(r"(?:\d{1,3}(?:,\d{3})+|\d+)")


@dataclass
class Table:
    page: int
    reference: str
    mode: str
    complete: bool
    rows: dict[tuple[str, str], dict[str, int | None]]


def normalize(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).split()).casefold()


def read_table(lines: list[str], page: int, reference: str, mode: str) -> Table:
    header = None
    for i, line in enumerate(lines[:6]):
        header = HEADER.fullmatch(" ".join(line.split()))
        if header:
            prefix = lines[i-1].strip() if i else ""
            if prefix == "Border-" and not line.strip().startswith("Crossing Point"):
                raise ValueError("broken two-line header")
            if line.strip().startswith("Crossing Point") and prefix != "Border-":
                raise ValueError("missing header prefix")
            break
    if header is None:
        raise ValueError("no recognized year header")
    years = header[1].split()
    if len(set(years)) != len(years) or sorted(years) != years:
        raise ValueError("ambiguous year columns")
    rows: dict[tuple[str, str], dict[str, int | None]] = {}
    crossing: str | None = None
    for raw in lines[i+1:]:
        line = raw.strip()
        if not line:
            continue
        if line.startswith("Source:") or line == "continued on next page":
            if not rows:
                raise ValueError("empty traffic table")
            return Table(page, reference, normalize(mode), line.startswith("Source:"), rows)
        m = ROW.fullmatch(line)
        if not m:
            raise ValueError("unrecognized row in traffic table")
        if m[1] is not None:
            crossing = normalize(m[1])
        elif crossing is None or m[2].casefold() != "inbound" or (crossing, "outbound") not in rows:
            raise ValueError("unbound repeated crossing cell")
        key = crossing, m[2].casefold()
        cells = m[3].split()
        if key in rows or len(cells) != len(years):
            raise ValueError("duplicate row or missing year cell")
        values = []
        for cell in cells:
            if cell in {"-", "–", "—"}:
                values.append(None)
            elif COUNT.fullmatch(cell):
                values.append(int(cell.replace(",", "")))
            else:
                raise ValueError("non-numeric, non-null count")
        rows[key] = dict(zip(years, values, strict=True))
    raise ValueError("no confirmed table end")


def discover(pages: list[str]) -> tuple[list[Table], list[dict]]:
    tables, rejected = [], []
    for page, text in enumerate(pages, 1):
        lines = text.splitlines()
        for i, line in enumerate(lines):
            cap = CAPTION.fullmatch(" ".join(line.split()))
            if not cap:
                continue
            try:
                tables.append(read_table(lines[i+1:], page, *cap.groups()))
            except ValueError as e:
                rejected.append({"page": page, "mode": normalize(cap[2]), "reason": str(e)})
    return tables, rejected


def overlap(a: Table, b: Table) -> int:
    shared = a.rows.keys() & b.rows.keys()
    matches = compared = 0
    for row in shared:
        left, right = a.rows[row], b.rows[row]
        if left.keys() != right.keys() or len(left) < 3 or None in left.values() or None in right.values():
            continue
        compared += 1
        matches += left == right
    return matches if matches >= 4 and matches == compared else 0


def verdict(tables: list[Table], rejected: list[dict], mode: str,
            crossing: str, direction: str, year: str, claim: int) -> dict:
    selected = [table for table in tables if table.mode == normalize(mode)]
    if len(selected) != 1 or any(item["mode"] == normalize(mode) for item in rejected):
        return {"status": "insufficient", "reason": "missing_or_ambiguous_table"}
    (table,) = selected
    result = {"pdf_page": table.page, "table": table.reference, "mode": table.mode,
              "crossing": crossing, "direction": direction, "year": year}
    value = table.rows.get((normalize(crossing), normalize(direction)), {}).get(year)
    result["number_present_in_selected_table"] = any(claim in row.values() for row in table.rows.values())
    if value is None:
        return {**result, "status": "insufficient", "reason": "missing_cell"}
    duplicates = [
        {"pdf_page": other.page, "table": other.reference, "mode": other.mode,
         "identical_row_vectors": count}
        for other in tables if other.mode != table.mode and (count := overlap(table, other))
    ]
    if duplicates:
        return {**result, "status": "insufficient", "reason": "cross_mode_duplicate",
                "published_cell": value, "other_tables": duplicates}
    if not table.complete:
        return {**result, "status": "insufficient", "reason": "table_continues"}
    return {**result, "status": "supported" if value == claim else "refuted", "published_cell": value}


def run(pdf: Path) -> dict:
    if hashlib.sha256(pdf.read_bytes()).hexdigest() != SHA256:
        raise ValueError("wrong PDF edition")
    proc = subprocess.run(
        ["pdftotext", "-layout", str(pdf.resolve()), "-"],
        capture_output=True, check=True, encoding="utf-8", timeout=60,
    )
    pages = proc.stdout.split("\f")
    tables, rejected = discover(pages)
    # The expected outcomes below are scoring data only; not sent to retrieval.
    cases = [
        ("truck", "Ak-Tilek", "outbound", "2023", 131006, "supported"),
        ("truck", "Ak-Tilek", "inbound", "2023", 174262, "supported"),
        ("truck", "Ak-Tilek", "outbound", "2023", 174262, "refuted"),
        ("truck", "Ak-Tilek", "outbound", "2022", 131006, "refuted"),
        ("truck", "Chaldybar", "inbound", "2023", 174262, "refuted"),
        ("truck", "Karkyra", "inbound", "2023", 406, "supported"),
        ("truck", "Tokmok", "outbound", "2023", 0, "insufficient"),
        ("truck", "Ak-Tilek", "outbound", "2024", 131006, "insufficient"),
        ("bus", "Ak-Jol", "inbound", "2023", 10027, "supported"),
        ("bus", "Ak-Jol", "outbound", "2023", 10027, "refuted"),
        ("bus", "Ak-Tilek", "inbound", "2023", 174262, "refuted"),
        ("bus", "Ak-Tilek", "inbound", "2023", 152, "supported"),
        ("bus", "Tokmok", "outbound", "2023", 0, "insufficient"),
        ("passenger car", "Ak-Jol", "outbound", "2023", 2404520, "insufficient"),
        ("pedestrian", "Ak-Jol", "outbound", "2023", 2404520, "insufficient"),
        ("rail freight", "Ak-Tilek", "outbound", "2023", 131006, "insufficient"),
    ]
    # Expected page and table ID are asserted after search, never used to find rows.
    expected_locator = {"truck": (50, "A1.9"), "bus": (47, "A1.8"),
                        "passenger car": (45, "A1.7"), "pedestrian": (41, "A1.5")}
    results = []
    for mode, point, direction, year, value, expected in cases:
        found = verdict(tables, rejected, mode, point, direction, year, value)
        if expected != found["status"]:
            raise AssertionError((mode, point, direction, year, value, expected, found))
        if mode in expected_locator and (found.get("pdf_page"), found.get("table")) != expected_locator[mode]:
            raise AssertionError((mode, found))
        results.append({"claimed_mode": mode, "claimed_count": value, "expected": expected, **found})
    for item in results:
        if item["claimed_mode"] in {"pedestrian", "passenger car"}:
            if item.get("reason") != "cross_mode_duplicate":
                raise AssertionError(item)
    damaged_pages = [re.sub(r"(2019\s+)2020(?=\s+2021\s+2022\s+2023)", r"\g<1>2019", x)
                     for x in pages]
    damaged_tables, damaged_rejected = discover(damaged_pages)
    blocked = verdict(damaged_tables, damaged_rejected, "truck", "Ak-Tilek", "outbound", "2023", 131006)
    if blocked.get("reason") != "missing_or_ambiguous_table":
        raise AssertionError(blocked)
    repeated_tables, repeated_rejected = discover(pages + [pages[expected_locator["truck"][0] - 1]])
    blocked = verdict(repeated_tables, repeated_rejected, "truck", "Ak-Tilek", "outbound", "2023", 131006)
    if blocked.get("reason") != "missing_or_ambiguous_table":
        raise AssertionError(blocked)
    return {"source": SOURCE, "sha256": SHA256, "checks": results,
            "tables": [{"mode": t.mode, "pdf_page": t.page, "table": t.reference} for t in tables],
            "invalid_header_and_duplicate_caption_rejected": True}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    args = parser.parse_args()
    print(json.dumps(run(args.pdf), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
