#!/usr/bin/env python3
"""The receiving side: check signature, dossier hash and expiry of a completeness receipt.

  python verify_receipt.py receipt.json --public-key demo.public.jwk --dossier DOSSIER.json [--recheck]

--recheck also reruns the local gate on the dossier and confirms the signed completeness
block still matches. Exit code 0 means the receipt is valid for what it says, nothing more.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import receipt  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("receipt")
    ap.add_argument("--public-key", required=True)
    ap.add_argument("--dossier", required=True)
    ap.add_argument("--documents", help="document set JSON; checks it against the signed docset hash and re-evaluates")
    ap.add_argument("--recheck", action="store_true")
    ap.add_argument("--at", help="verify as of this ISO-8601 UTC time (default: now)")
    args = ap.parse_args(argv)
    try:
        doc = json.loads(Path(args.receipt).read_text())
        dossier = json.loads(Path(args.dossier).read_text())
        public = json.loads(Path(args.public_key).read_text())
        now = datetime.fromisoformat(args.at.replace("Z", "+00:00")) if args.at else None
        docset = json.loads(Path(args.documents).read_text()) if args.documents else None
        payload = receipt.verify(doc["token"], public, dossier, now, docset)
        if docset is not None:
            import checklist

            fresh_c = checklist.evaluate(docset)
            for k in ("status", "listed", "outstanding", "not_applicable"):
                if fresh_c[k] != payload["document_checklist"][k]:
                    raise receipt.ReceiptError(f"checklist now reports different {k}")
        if args.recheck:
            fresh = receipt.gate_readiness(dossier)["counterparty_readiness"]
            signed = payload["completeness"]
            for k in ("status", "required_total", "supplied_count", "missing_count", "outstanding_documents"):
                if fresh[k] != signed[k]:
                    raise receipt.ReceiptError(f"gate now reports different {k}; receipt is stale for these rules")
    except (receipt.ReceiptError, KeyError, OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"INVALID: {exc}")
        return 1
    c = payload["completeness"]
    print(
        f"VALID: {payload['receipt_id']} completeness={c['status']} "
        f"({c['supplied_count']}/{c['required_total']} required document types supplied)"
    )
    if "document_checklist" in payload:
        d = payload["document_checklist"]
        print(
            f"Candidate checklist ({d['profile']}): {d['status']}, {d['listed_count']} listed, "
            f"{d['not_applicable_count']} not applicable, {len(d['outstanding'])} outstanding of {d['required_total']}. "
            "Candidate list from public sources, not an official receiving-side list."
        )
    print("Scope: completeness only. Not clearance, not source verification, not authorization.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
