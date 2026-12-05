"""Tests for the signed dossier-completeness receipt example (prototype)."""

import copy
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples" / "signed-completeness-receipt"
sys.path.insert(0, str(EXAMPLE))

import receipt  # noqa: E402

DOSSIER = json.loads(
    (ROOT / "examples" / "kazakhstan-middle-corridor" / "contract" / "ready_for_human_review.request.json").read_text()
)
NOW = datetime(2026, 12, 5, 12, 0, tzinfo=timezone.utc)


@pytest.fixture(scope="module")
def keys():
    return receipt.generate_keypair("test-key")


@pytest.fixture(scope="module")
def token(keys):
    response = receipt.gate_readiness(DOSSIER)
    payload = receipt.build_payload(DOSSIER, response, "test-issuer", NOW, 30)
    return receipt.sign(payload, keys[0])


def test_valid_receipt_verifies_and_is_scoped(keys, token):
    payload = receipt.verify(token, keys[1], DOSSIER, NOW + timedelta(days=1))
    assert payload["scope"] == "dossier_completeness_only"
    assert payload["authorization_granted"] is False
    assert payload["source_content_verified"] is False
    assert payload["completeness"]["required_total"] == 6


def test_changed_dossier_fails_hash(keys, token):
    changed = copy.deepcopy(DOSSIER)
    changed["cargo"] = "something else"
    with pytest.raises(receipt.ReceiptError, match="dossier"):
        receipt.verify(token, keys[1], changed, NOW)


def test_expired_receipt_fails(keys, token):
    with pytest.raises(receipt.ReceiptError, match="expired"):
        receipt.verify(token, keys[1], DOSSIER, NOW + timedelta(days=31))


def test_tampered_payload_fails_signature(keys, token):
    head, body, sig = token.split(".")
    forged = json.loads(receipt.unb64u(body))
    forged["completeness"]["status"] = "complete_for_review"
    fake_body = receipt.b64u(json.dumps(forged, sort_keys=True).encode())
    with pytest.raises(receipt.ReceiptError, match="signature"):
        receipt.verify(f"{head}.{fake_body}.{sig}", keys[1], DOSSIER, NOW)


def test_wrong_key_fails(token):
    _, other_public = receipt.generate_keypair("test-key")
    with pytest.raises(receipt.ReceiptError, match="signature"):
        receipt.verify(token, other_public, DOSSIER, NOW)


def test_complete_status_is_signed_faithfully_but_never_authorizes(keys):
    stub = {
        "authorization_granted": False,
        "counterparty_readiness": {
            "status": "complete_for_review",
            "required_total": 6,
            "supplied_count": 6,
            "missing_count": 0,
            "outstanding_documents": [],
        },
    }
    payload = receipt.build_payload(DOSSIER, stub, "test-issuer", NOW, 7)
    out = receipt.verify(receipt.sign(payload, keys[0]), keys[1], DOSSIER, NOW)
    assert out["completeness"]["status"] == "complete_for_review"
    assert out["authorization_granted"] is False
    with pytest.raises(receipt.ReceiptError, match="authorization_granted"):
        receipt.build_payload(DOSSIER, {**stub, "authorization_granted": True}, "x", NOW, 7)


def test_committed_sample_verifies_with_committed_public_key():
    doc = json.loads((EXAMPLE / "sample-receipt.json").read_text())
    public = json.loads((EXAMPLE / "sample-public-key.jwk").read_text())
    payload = receipt.verify(doc["token"], public, DOSSIER, datetime(2026, 12, 6, tzinfo=timezone.utc))
    assert (
        payload["completeness"]
        == receipt.build_payload(DOSSIER, receipt.gate_readiness(DOSSIER), "x", NOW, 1)["completeness"]
    )


# ---- candidate 8-document checklist ----

import checklist  # noqa: E402

DOCSET = json.loads((EXAMPLE / "sample-documents.json").read_text())


def test_checklist_partial_with_not_applicable_and_candidate_label():
    out = checklist.evaluate(DOCSET)
    assert out["status"] == "partial"
    assert (out["listed_count"], out["not_applicable_count"], len(out["outstanding"])) == (5, 1, 2)
    assert out["official"] is False and "not an official" in out["profile_label"]


def test_checklist_statuses_and_placeholders():
    assert checklist.evaluate({"documents": []})["status"] == "insufficient_information"
    bad = {"documents": [{"type": "packing_list", "reference": "TBD", "issued": "2026-01-01"}]}
    assert checklist.evaluate(bad)["listed_count"] == 0
    nodate = {"documents": [{"type": "packing_list", "reference": "PL-1", "issued": "yesterday"}]}
    assert checklist.evaluate(nodate)["listed_count"] == 0
    full = {
        "documents": [{"type": i["id"], "reference": "R-" + i["id"], "issued": "2026-11-01"} for i in checklist.ITEMS]
    }
    assert checklist.evaluate(full)["status"] == "complete_for_review"
    assert checklist.evaluate({"documents": [{"type": "nonsense"}]})["unknown_types"] == ["nonsense"]


def test_receipt_with_checklist_verifies_and_detects_docset_change(keys):
    response = receipt.gate_readiness(DOSSIER)
    payload = receipt.build_payload(DOSSIER, response, "test-issuer", NOW, 30, DOCSET)
    tok = receipt.sign(payload, keys[0])
    out = receipt.verify(tok, keys[1], DOSSIER, NOW, DOCSET)
    assert out["document_checklist"]["status"] == "partial"
    changed = copy.deepcopy(DOCSET)
    changed["documents"][0]["reference"] = "OTHER"
    with pytest.raises(receipt.ReceiptError, match="document set"):
        receipt.verify(tok, keys[1], DOSSIER, NOW, changed)


def test_old_receipt_without_checklist_rejects_docset_check(keys, token):
    with pytest.raises(receipt.ReceiptError, match="no document checklist"):
        receipt.verify(token, keys[1], DOSSIER, NOW, DOCSET)


def test_checklist_block_cannot_claim_official(keys):
    response = receipt.gate_readiness(DOSSIER)
    payload = receipt.build_payload(DOSSIER, response, "x", NOW, 30, DOCSET)
    payload["document_checklist"]["official"] = True
    with pytest.raises(receipt.ReceiptError, match="candidate"):
        receipt.verify(receipt.sign(payload, keys[0]), keys[1], DOSSIER, NOW)


def test_committed_checklist_sample_verifies():
    doc = json.loads((EXAMPLE / "sample-receipt-with-checklist.json").read_text())
    public = json.loads((EXAMPLE / "sample-checklist-public-key.jwk").read_text())
    out = receipt.verify(doc["token"], public, DOSSIER, datetime(2026, 12, 6, tzinfo=timezone.utc), DOCSET)
    assert out["document_checklist"]["outstanding"] == ["certificate_of_origin", "transit_declaration_or_tir"]
