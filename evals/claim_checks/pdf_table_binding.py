#!/usr/bin/env python3
"""Offline research diagnostic for one pinned World Bank report.

Run: python pdf_table_binding.py /path/to/downloaded-report.pdf
Requires Poppler's pdftotext. No PDF is redistributed. The table and field
identity are supplied by the caller; this is not a free-text retriever or a
general PDF parser.

Methods: FEVEROUS (evidence at cell level; three verdicts), DocFinQA (full
document context), FinVerify (typed executable claims rather than prose).
https://arxiv.org/abs/2106.05707
https://arxiv.org/abs/2401.06915
https://arxiv.org/abs/2611.20423
Input: https://documents1.worldbank.org/curated/en/099111826220041468/pdf/P506483-5d6cf592-aac0-4325-acfb-6ce36cec6642.pdf
"""

import argparse
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import subprocess
from typing import Dict, List, Tuple

PDF_SHA256 = "7ad4f7333dacf58789ad7d87ad8ad681276558b16c345dd71a3cbb4f4b5a5a2e"
TABLE = "TABLE 3.3 Country-level export and import impacts of investing in TCTC infrastructure"
HEADER = "Country % Export increase exports ($, millions) % import increase imports ($, millions)"
METRICS = ("export_pct", "export_usd_m", "import_pct", "import_usd_m")
NUMBER = re.compile(r"[−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?")


def extract(pages: List[str]) -> Tuple[int, Dict[str, List[str]]]:
    hits = []
    for page_no, page in enumerate(pages, 1):
        lines = page.splitlines()
        hits.extend((page_no, lines[i+1:]) for i, line in enumerate(lines)
                    if line.strip() == TABLE)
    if len(hits) != 1:
        raise ValueError("expected exactly one matching table")
    page_no, lines = hits[0]
    header_index = next((i for i, line in enumerate(lines[:5])
                         if " ".join(line.split()) == HEADER), None)
    if header_index is None:
        raise ValueError("table header did not match")
    rows: Dict[str, List[str]] = {}
    ended = False
    for line in lines[header_index+1:]:
        if line.strip().startswith("Source:"):
            ended = True
            break
        if not line.strip():
            continue
        row, *cells = re.split(r"\s{2,}", line.strip())
        if (not row or row in rows or len(cells) != len(METRICS)
                or any(not NUMBER.fullmatch(cell) for cell in cells)):
            raise ValueError("ambiguous table row")
        rows[row] = cells
    if not ended or not rows:
        raise ValueError("missing table boundary or no numeric rows")
    return page_no, rows


def number(value: str) -> Decimal:
    if not NUMBER.fullmatch(value):
        raise ValueError("ambiguous numeric text")
    return Decimal(value.replace("−", "-").replace(",", ""))


def verify(page: int, rows: Dict[str, List[str]], country: str, metric: str, val: str) -> dict:
    if country not in rows or metric not in METRICS:
        return {"verdict": "insufficient_evidence"}
    pos = METRICS.index(metric)
    evidence = rows[country][pos]
    return {
        "verdict": "supported" if number(val) == number(evidence) else "refuted",
        "pdf_page": page, "table": "3.3", "row": country, "column": metric,
        "cell_value": evidence, "scope": "modeled change from TCTC infrastructure, not observed",
    }


def run(path: Path) -> dict:
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    if sha != PDF_SHA256:
        raise ValueError("PDF does not match the pinned input")
    pages = subprocess.run(["pdftotext", "-layout", str(path.resolve()), "-"],
                           check=True, capture_output=True, text=True, encoding="utf-8",
                           timeout=60).stdout.split("\f")
    page, rows = extract(pages)
    # Controls and contrastive examples not used in the previous 20-claim test.
    cases = [
        ("KZ export percent", "Kazakhstan", "export_pct", "0.69", "supported"),
        ("KZ import percent", "Kazakhstan", "import_pct", "3.11", "supported"),
        ("KZ USD grouping", "Kazakhstan", "import_usd_m", "2282", "supported"),
        ("Turkmenistan negative", "Turkmenistan", "export_usd_m", "-63", "supported"),
        ("KG row", "Kyrgyz Republic", "export_pct", "1.53", "supported"),
        ("UZ row", "Uzbekistan", "import_pct", "6.02", "supported"),
        ("swap export and import percentages", "Kazakhstan", "export_pct", "3.11", "refuted"),
        ("swap USD columns", "Kazakhstan", "import_usd_m", "612", "refuted"),
        ("Georgia value attributed to KZ", "Kazakhstan", "import_pct", "8.21", "refuted"),
        ("KG USD amount read as percent", "Kyrgyz Republic", "export_pct", "70", "refuted"),
        ("UZ percentage read as USD", "Uzbekistan", "import_usd_m", "6.02", "refuted"),
        ("Turkiye value attributed to Georgia", "Georgia", "import_pct", "4.63", "refuted"),
        ("absent country", "Japan", "export_pct", "0.69", "insufficient_evidence"),
        ("table is not GDP", "Kazakhstan", "gdp_pct", "3.11", "insufficient_evidence"),
        ("table is not observed", "Kazakhstan", "observed_import_pct", "3.11", "insufficient_evidence"),
    ]
    present = {number(value) for cells in rows.values() for value in cells}
    outputs = []
    for label, country, metric, val, expected in cases:
        outcome = verify(page, rows, country, metric, val)
        if outcome["verdict"] != expected:
            raise RuntimeError((label, expected, outcome))
        outputs.append({"test": label, "claimed_value": val, "expected": expected,
                        "number_present_anywhere_in_table": number(val) in present,
                        **outcome})
    # A damaged extraction must not turn a neighboring column into evidence.
    damaged = [entry.replace("% import increase", "% unknown metric") for entry in pages]
    try:
        extract(damaged)
    except ValueError:
        pass
    else:
        raise RuntimeError("damaged header was accepted")
    return {"scope": "hand-authored diagnostic, not an accuracy or factuality benchmark",
            "sha256": sha, "pdf_page": page, "tests": outputs,
            "damaged_header_rejected": True}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    args = parser.parse_args()
    print(json.dumps(run(args.pdf), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
