"""Candidate transport-document checklist for Middle Corridor dossiers (prototype).

This is a CANDIDATE checklist assembled by the repo author from public sources
(see PROFILE["sources"]). It is NOT an official list of any customs authority,
single window, corridor operator or receiving party, and no receiving party has
agreed to it. It checks only that each item is listed with a reference and a date.
It does not read, open or verify any document.
"""

from __future__ import annotations

from datetime import date
from typing import Any

PROFILE_ID = "middle-corridor-transport-docs-candidate-8"
LABEL = "candidate checklist from public sources, not an official receiving-side list"

ITEMS: list[dict[str, str]] = [
    {
        "id": "rail_waybill_smgs_cim",
        "name": "Rail consignment note (SMGS / CIM)",
        "basis": "unescap-7-key-documents (eSMGS)",
    },
    {"id": "road_waybill_cmr", "name": "Road consignment note (CMR)", "basis": "unescap-7-key-documents (eCMR)"},
    {
        "id": "bill_of_lading",
        "name": "Bill of lading (Aktau/Kuryk-Baku sea leg)",
        "basis": "author addition for the Caspian sea leg",
    },
    {
        "id": "commercial_invoice",
        "name": "Commercial invoice",
        "basis": "unescap-7-key-documents (eInvoice); art. 179 contract and invoice",
    },
    {"id": "packing_list", "name": "Packing list", "basis": "unescap-7-key-documents (ePacking list)"},
    {"id": "cargo_insurance", "name": "Cargo insurance document", "basis": "unescap-7-key-documents (eInsurance)"},
    {
        "id": "certificate_of_origin",
        "name": "Certificate of origin",
        "basis": "art. 179 Kazakhstan customs code (origin documents)",
    },
    {
        "id": "transit_declaration_or_tir",
        "name": "Transit declaration, TIR carnet or ATA carnet",
        "basis": "KGD transit declaration service; unescap-7-key-documents (eTIR)",
    },
]

PROFILE: dict[str, Any] = {
    "id": PROFILE_ID,
    "label": LABEL,
    "official": False,
    "items": ITEMS,
    "sources": [
        "https://adilet.kz/ru/gosuslugi/01801017/",
        "https://zakonpravo.kz/en/article-179-documents-confirming-the-information-stated-in-the-customs-declaration-of-the-code-on-customs-regulation-in-the-republic-of-kazakhstan",
        "https://repository.unescap.org/server/api/core/bitstreams/bf184d4b-d3a2-4055-b8cc-b563585a60e7/content",
    ],
    "note": (
        "Which items apply depends on the route and mode. A party may mark an item "
        "not_applicable with a reason; that is recorded, not judged."
    ),
}

_IDS = {i["id"] for i in ITEMS}
_PLACEHOLDERS = ("example.com", "tbd", "todo", "n/a", "xxx", "placeholder")


def _listed(entry: dict[str, Any]) -> bool:
    ref = str(entry.get("reference", "")).strip()
    if not ref or any(p in ref.lower() for p in _PLACEHOLDERS):
        return False
    try:
        date.fromisoformat(str(entry.get("issued", "")))
    except ValueError:
        return False
    return True


def evaluate(docset: dict[str, Any]) -> dict[str, Any]:
    """Return the checklist result for a document set {"documents": [{type, reference, issued} | {type, not_applicable}]}."""
    docs = docset.get("documents")
    if not isinstance(docs, list):
        raise ValueError("document set needs a 'documents' list")
    listed: set[str] = set()
    na: dict[str, str] = {}
    unknown: list[str] = []
    for entry in docs:
        if not isinstance(entry, dict):
            raise ValueError("each document entry must be an object")
        t = entry.get("type")
        if t not in _IDS:
            unknown.append(str(t))
        elif entry.get("not_applicable"):
            if str(entry["not_applicable"]).strip():
                na[t] = str(entry["not_applicable"]).strip()
        elif _listed(entry):
            listed.add(t)
    listed_ids = [i["id"] for i in ITEMS if i["id"] in listed]
    na_ids = [i["id"] for i in ITEMS if i["id"] in na and i["id"] not in listed]
    outstanding = [i["id"] for i in ITEMS if i["id"] not in listed and i["id"] not in na]
    if not listed_ids:
        status = "insufficient_information"
    elif outstanding:
        status = "partial"
    else:
        status = "complete_for_review"
    return {
        "profile": PROFILE_ID,
        "profile_label": LABEL,
        "official": False,
        "status": status,
        "required_total": len(ITEMS),
        "listed_count": len(listed_ids),
        "not_applicable_count": len(na_ids),
        "listed": listed_ids,
        "not_applicable": {k: na[k] for k in na_ids},
        "outstanding": outstanding,
        "unknown_types": unknown,
    }
