#!/usr/bin/env python3
"""Run a dossier through the local Middle Corridor gate and sign its completeness result.

python build_receipt.py --generate-key demo-key        # writes demo-key.private.jwk + demo-key.public.jwk
python build_receipt.py DOSSIER.json --key demo-key.private.jwk --out receipt.json
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import receipt  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dossier", nargs="?", help="Middle Corridor deal-risk request JSON")
    ap.add_argument(
        "--documents", help="optional document set JSON, checked against the candidate 8-document checklist"
    )
    ap.add_argument("--key", help="private JWK (EC P-256) file")
    ap.add_argument("--out", help="write receipt JSON here (default: stdout)")
    ap.add_argument("--issuer", default="demo-issuer-not-a-registered-key")
    ap.add_argument("--ttl-days", type=int, default=30)
    ap.add_argument("--generate-key", metavar="PREFIX", help="create PREFIX.private.jwk and PREFIX.public.jwk and exit")
    args = ap.parse_args(argv)

    if args.generate_key:
        private, public = receipt.generate_keypair("demo-" + datetime.now(timezone.utc).strftime("%Y%m%d"))
        Path(args.generate_key + ".private.jwk").write_text(json.dumps(private, indent=2) + "\n")
        Path(args.generate_key + ".private.jwk").chmod(0o600)
        Path(args.generate_key + ".public.jwk").write_text(json.dumps(public, indent=2) + "\n")
        print(f"wrote {args.generate_key}.private.jwk and {args.generate_key}.public.jwk")
        return 0
    if not args.dossier or not args.key:
        ap.error("dossier and --key are required")
    dossier = json.loads(Path(args.dossier).read_text())
    private = json.loads(Path(args.key).read_text())
    response = receipt.gate_readiness(dossier)
    docset = json.loads(Path(args.documents).read_text()) if args.documents else None
    payload = receipt.build_payload(dossier, response, args.issuer, datetime.now(timezone.utc), args.ttl_days, docset)
    out = {"format": receipt.TYP, "token": receipt.sign(payload, private), "payload": payload}
    text = json.dumps(out, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        Path(args.out).write_text(text)
        print(f"wrote {args.out}: completeness={payload['completeness']['status']} (not clearance)")
        if "document_checklist" in payload:
            print(f"candidate checklist={payload['document_checklist']['status']} (not an official list)")
    else:
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
