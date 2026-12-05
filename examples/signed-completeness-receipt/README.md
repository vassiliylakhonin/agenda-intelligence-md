# Signed dossier-completeness receipt (prototype)

A small demonstration of one workflow: a party prepares a Middle Corridor dossier, the local gate reports how complete it is, and the result is signed so the other side can check it without trusting the sender's word.

**This is a prototype for a possible pilot, not a pilot.** There is no key registry, no receiving party has agreed to rely on it, and the signing key in this folder is a throwaway demo key.

## What the receipt says

- Completeness of the supplied dossier metadata against the six required-before-go document types of the existing `middle_corridor_deal_risk` gate (`counterparty_readiness`).
- Which gate contract version and source-record policy produced it, and the SHA-256 of the RFC 8785 canonical dossier request.
- A signing time and an expiry.

## What it does not say

Not admissibility, clearance, a sanctions or compliance determination, or authorization. `authorization_granted` is always `false`. `source_content_verified` is always `false`: the gate reads source metadata only. The dossier hash covers the JSON that was supplied, not the documents behind it.

## Files

| File | Purpose |
|---|---|
| `receipt.py` | Hashing, ES256 (P-256) JWS signing and verification. Uses `cryptography` and `rfc8785`, the same pair as the `[reviews]` extra. |
| `build_receipt.py` | Runs the gate locally (no network) and signs the completeness block. |
| `verify_receipt.py` | The receiving side: signature, key id, type, expiry, dossier hash, scope. `--recheck` also reruns the gate and compares. |
| `sample-receipt.json`, `sample-public-key.jwk` | Output for the Middle Corridor `ready_for_human_review` fixture. The matching private key was discarded. |

Tests: `tests/test_signed_completeness_receipt.py`.

## Try it

```bash
pip install -e ".[reviews]"
cd examples/signed-completeness-receipt
D=../kazakhstan-middle-corridor/contract/ready_for_human_review.request.json

# verify the committed sample (valid until its expiry, 365 days after signing)
python verify_receipt.py sample-receipt.json --public-key sample-public-key.jwk --dossier $D --recheck

# make your own key and receipt
python build_receipt.py --generate-key /tmp/demo
python build_receipt.py $D --key /tmp/demo.private.jwk --out /tmp/receipt.json
python verify_receipt.py /tmp/receipt.json --public-key /tmp/demo.public.jwk --dossier $D
```

## What you will see, and why

The fixture lists all six required document types, but its sources use `example.com` URLs and illustrative titles. The gate's source-record policy rejects placeholder material, so it reports `insufficient_information` with 0 of 6 supplied. The receipt records exactly that. This example does not make records look real to raise the status: a receipt for a weak dossier should say it is weak. Use a dossier with real source records to see `partial` or `complete_for_review`; the unit tests cover the signing path for a complete status with a stubbed gate result.

Change one character of the dossier and verification fails on the hash. Change the payload and it fails on the signature. After the expiry it fails.

## Candidate 8-document checklist (optional)

`checklist.py` adds a second, separate check: a document set is compared with eight transport and customs items usual on the Middle Corridor: rail note (SMGS/CIM), road note (CMR), bill of lading (sea leg), commercial invoice, packing list, cargo insurance, certificate of origin, transit declaration or TIR/ATA carnet.

**This list is a candidate assembled from public sources, not an official list of any customs authority, single window or receiving party.** Basis: the KGD transit declaration service (https://adilet.kz/ru/gosuslugi/01801017/), art. 179 of the Kazakhstan customs code (https://zakonpravo.kz/en/article-179-documents-confirming-the-information-stated-in-the-customs-declaration-of-the-code-on-customs-regulation-in-the-republic-of-kazakhstan), and the UNESCAP/UNECE list of seven key corridor documents (https://repository.unescap.org/server/api/core/bitstreams/bf184d4b-d3a2-4055-b8cc-b563585a60e7/content). The bill of lading is the author's addition for the Aktau/Kuryk-Baku leg; the certificate of origin comes from art. 179, not from the UNESCAP list. No receiving party has confirmed any of this.

It is separate from the gate: the six due-diligence source types above are unchanged, and `src/` is untouched. An item counts as listed when it has a reference and an ISO date, and is not a placeholder. A party may mark an item `not_applicable` with a reason (a rail-and-sea route has no CMR); that is recorded, not judged. Nothing is opened or verified.

```bash
python build_receipt.py $D --documents sample-documents.json --key /tmp/demo.private.jwk --out /tmp/receipt.json
python verify_receipt.py /tmp/receipt.json --public-key /tmp/demo.public.jwk --dossier $D --documents sample-documents.json
# committed sample, signed with its own throwaway key:
python verify_receipt.py sample-receipt-with-checklist.json --public-key sample-checklist-public-key.jwk --dossier $D --documents sample-documents.json
```

`sample-documents.json` is synthetic (`SYNTH-` references, flagged in the file). It gives `partial`: 5 listed, 1 not applicable (CMR), 2 outstanding (origin certificate, transit declaration). The receipt then also carries the checklist block and a hash of the document set; the verifier fails if either is changed. The gate result for the same receipt is still `insufficient_information`, because the gate is untouched.

## Not built

Key registry or rotation, revocation, an issuer identity beyond a label, receiver-side policy, and any link to Vizier grants. Vizier authorizes agent actions; this receipt describes a document set. Joining them would be a separate design.
