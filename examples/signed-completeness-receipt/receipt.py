"""Signed dossier-completeness receipt (prototype, ES256 JWS).

Scope: the receipt attests ONE thing: what the local Middle Corridor gate reported
about the completeness of the supplied dossier metadata at the time of signing.
It does not attest admissibility, clearance, sanctions status, source authenticity
or authorization. No key registry and no receiving-party agreement exist: this is
a demonstration, not a pilot.
"""

from __future__ import annotations

import base64
import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import rfc8785
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

TYP = "agenda-completeness-receipt+jws"
SCOPE = "dossier_completeness_only"
STATEMENT = (
    "Completeness of the supplied dossier metadata only. Not admissibility, clearance, "
    "a sanctions determination, source verification or authorization. Human review is required."
)
GATE = "middle_corridor_deal_risk"
MAX_TTL_DAYS = 400


class ReceiptError(ValueError):
    """The receipt cannot be built or is not valid."""


def b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def unb64u(text: str) -> bytes:
    if not text or any(c not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" for c in text):
        raise ReceiptError("malformed base64url")
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def dossier_hash(dossier: dict[str, Any]) -> str:
    """SHA-256 over the RFC 8785 canonical JSON of the dossier request."""
    return "sha256:" + hashlib.sha256(rfc8785.dumps(dossier)).hexdigest()


def generate_keypair(kid: str) -> tuple[dict[str, str], dict[str, str]]:
    key = ec.generate_private_key(ec.SECP256R1())
    nums = key.private_numbers()
    pub = nums.public_numbers
    public = {
        "kty": "EC",
        "crv": "P-256",
        "alg": "ES256",
        "use": "sig",
        "kid": kid,
        "x": b64u(pub.x.to_bytes(32, "big")),
        "y": b64u(pub.y.to_bytes(32, "big")),
    }
    private = {**public, "d": b64u(nums.private_value.to_bytes(32, "big"))}
    return private, public


def _private_key(jwk: dict[str, str]) -> ec.EllipticCurvePrivateKey:
    return ec.derive_private_key(int.from_bytes(unb64u(jwk["d"]), "big"), ec.SECP256R1())


def _public_key(jwk: dict[str, str]) -> ec.EllipticCurvePublicKey:
    if (jwk.get("kty"), jwk.get("crv")) != ("EC", "P-256"):
        raise ReceiptError("public key must be EC P-256")
    x, y = unb64u(jwk["x"]), unb64u(jwk["y"])
    return ec.EllipticCurvePublicNumbers(
        int.from_bytes(x, "big"), int.from_bytes(y, "big"), ec.SECP256R1()
    ).public_key()


def gate_readiness(dossier: dict[str, Any]) -> dict[str, Any]:
    """Run the local gate (no network) and return its response object."""
    from agenda_intelligence.services import middle_corridor_deal_risk

    result = middle_corridor_deal_risk(dossier)
    if not result.get("valid") or not result.get("response"):
        raise ReceiptError("gate rejected the dossier: " + "; ".join(map(str, result.get("errors", []))))
    return result["response"]


def docset_hash(docset: dict[str, Any]) -> str:
    return "sha256:" + hashlib.sha256(rfc8785.dumps(docset)).hexdigest()


def build_payload(
    dossier: dict[str, Any],
    response: dict[str, Any],
    issuer: str,
    now: datetime,
    ttl_days: int,
    docset: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if not 1 <= ttl_days <= MAX_TTL_DAYS:
        raise ReceiptError(f"ttl_days must be 1..{MAX_TTL_DAYS}")
    if response.get("authorization_granted") is not False:
        raise ReceiptError("gate response must carry authorization_granted=false")
    cr = response["counterparty_readiness"]
    review = response.get("source_record_review", {})
    prov = response.get("run_provenance", {})
    payload = {
        "typ": TYP,
        "receipt_id": "cr_" + secrets.token_hex(16),
        "iss": issuer,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=ttl_days)).timestamp()),
        "scope": SCOPE,
        "statement": STATEMENT,
        "dossier_hash": dossier_hash(dossier),
        "rules": {
            "gate": GATE,
            "contract_version": prov.get("contract_version"),
            "gate_input_digest": prov.get("input_digest"),
            "source_records_policy": review.get("policy_version"),
        },
        "completeness": {
            "status": cr["status"],
            "required_total": cr["required_total"],
            "supplied_count": cr["supplied_count"],
            "missing_count": cr["missing_count"],
            "outstanding_documents": list(cr["outstanding_documents"]),
        },
        "source_content_verified": False,
        "authorization_granted": False,
    }
    if docset is not None:
        import checklist

        payload["document_checklist"] = {
            **checklist.evaluate(docset),
            "docset_hash": docset_hash(docset),
            "sources": checklist.PROFILE["sources"],
        }
    return payload


def sign(payload: dict[str, Any], private_jwk: dict[str, str]) -> str:
    header = {"alg": "ES256", "typ": TYP, "kid": private_jwk["kid"]}
    signing_input = b64u(rfc8785.dumps(header)) + "." + b64u(rfc8785.dumps(payload))
    r, s = decode_dss_signature(_private_key(private_jwk).sign(signing_input.encode(), ec.ECDSA(hashes.SHA256())))
    return signing_input + "." + b64u(r.to_bytes(32, "big") + s.to_bytes(32, "big"))


def verify(
    token: str,
    public_jwk: dict[str, str],
    dossier: dict[str, Any] | None = None,
    now: datetime | None = None,
    docset: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return the payload if the signature, type, expiry, scope and (optional) dossier hash all hold."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ReceiptError("not a compact JWS")
    try:
        header = json.loads(unb64u(parts[0]))
        payload = json.loads(unb64u(parts[1]))
    except (ValueError, UnicodeDecodeError) as exc:
        raise ReceiptError("unreadable header or payload") from exc
    if header.get("alg") != "ES256" or header.get("typ") != TYP or set(header) != {"alg", "typ", "kid"}:
        raise ReceiptError("unexpected header")
    if header["kid"] != public_jwk.get("kid"):
        raise ReceiptError("key id does not match the supplied public key")
    sig = unb64u(parts[2])
    if len(sig) != 64:
        raise ReceiptError("bad signature length")
    try:
        _public_key(public_jwk).verify(
            encode_dss_signature(int.from_bytes(sig[:32], "big"), int.from_bytes(sig[32:], "big")),
            (parts[0] + "." + parts[1]).encode(),
            ec.ECDSA(hashes.SHA256()),
        )
    except InvalidSignature as exc:
        raise ReceiptError("signature does not verify") from exc
    if payload.get("typ") != TYP or payload.get("scope") != SCOPE:
        raise ReceiptError("unexpected receipt type or scope")
    if payload.get("authorization_granted") is not False or payload.get("source_content_verified") is not False:
        raise ReceiptError("receipt claims more than completeness")
    current = int((now or datetime.now(timezone.utc)).timestamp())
    if not isinstance(payload.get("exp"), int) or current >= payload["exp"]:
        raise ReceiptError("receipt expired")
    if not isinstance(payload.get("iat"), int) or payload["iat"] > current + 300:
        raise ReceiptError("receipt issued in the future")
    if dossier is not None and dossier_hash(dossier) != payload.get("dossier_hash"):
        raise ReceiptError("dossier does not match the signed hash")
    block = payload.get("document_checklist")
    if block is not None and (block.get("official") is not False or "candidate" not in str(block.get("profile", ""))):
        raise ReceiptError("checklist block must be marked candidate and not official")
    if docset is not None:
        if block is None:
            raise ReceiptError("receipt carries no document checklist")
        if docset_hash(docset) != block.get("docset_hash"):
            raise ReceiptError("document set does not match the signed hash")
    return payload
