"""Shared service-layer functions for Agenda Intelligence.

These functions contain reusable product behavior that can be called by MCP,
CLI, and a future HTTP API shell without making those adapters depend on each
other. They are stateless and do not persist caller payloads.
"""

from __future__ import annotations

import copy
import hashlib
import json
import re
import unicodedata
import uuid
from datetime import date
from importlib import resources
from typing import Any, Optional
from urllib.parse import urlparse

from agenda_intelligence import __version__
from agenda_intelligence import grounding as _grounding
from agenda_intelligence import upstream_opensanctions
from agenda_intelligence.eval import score_before_after
from agenda_intelligence.evidence_ledger import EvidenceLedger
from agenda_intelligence.grounding import (
    GroundingIndex,
    _find_quote_fragment,
    _quote_check,
)

from . import power_readiness
from .critical_minerals import STAGE_TIERS, review_mineral_dossier
from .derived_numbers import check_derivations
from .evaluation_contract import evaluation_contract
from .remediation import build_remediation, input_remediation, pointer
from .source_records import review_source_records
from .text_consistency import consistency_issues

PACKAGE_NAME = "agenda_intelligence"

SCHEMA_ID_BASE = "https://github.com/vassiliylakhonin/agenda-intelligence-md/schemas/v1"


def _grounded_content_terms(text: str) -> list[str]:
    """Compatibility facade for callers that imported the former local helper."""
    return _grounding._grounded_content_terms(text)


def _grounded_normalize(text: str) -> str:
    """Compatibility facade for callers that imported the former local helper."""
    return _grounding._grounded_normalize(text)


def _quote_matches_source(quote_text: str, source_text: str) -> bool:
    """Compatibility facade for callers that imported the former local helper."""
    return _grounding._quote_matches_source(quote_text, source_text)


def _input_digest(request_json: dict) -> str:
    """sha256 of the canonicalized request JSON.

    Canonical form: UTF-8, keys sorted, no insignificant whitespace. Same input
    reproduces the same digest, across runs and (by spec) across language ports.
    """
    canonical = json.dumps(request_json, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _run_provenance(request_json: dict, response_schema_name: str) -> dict:
    """Deterministic content-provenance stamp for a structured response.

    Records which contract version and response schema produced the output and a
    digest of the exact request input, so a downstream reviewer can confirm the
    artifact is reproducible. Reproducibility only — not a signature of
    authenticity, factuality, or clearance.
    """
    return {
        "contract_version": __version__,
        "schema_id": f"{SCHEMA_ID_BASE}/{response_schema_name}",
        "input_digest": _input_digest(request_json),
    }


def _profile_readiness_contract(
    profile: str,
    response: dict,
    *,
    status_field: str,
    score_field: str | None = "decision_readiness_score",
    routing_field: str | None = "triage_recommendation",
    signal_field: str | None = None,
    boundary_field: str = "not_advice_notice",
) -> dict:
    """Additive normalized readiness view built only from existing response fields."""

    def named_value(field: str | None) -> dict | None:
        if not field or field not in response:
            return None
        value = response.get(field)
        return {"field": field, "value": str(value)} if value is not None else None

    score = response.get(score_field) if score_field else None
    return {
        "profile": profile,
        "status": str(response.get(status_field, "")),
        "score": score if isinstance(score, int) else None,
        "routing": named_value(routing_field),
        "signal": named_value(signal_field),
        "blocking_gaps": list(response.get("evidence_gaps") or []),
        "non_blocking_gaps": [],
        "claim_audit": list(response.get("claim_audit") or []),
        "owner_actions": list(response.get("owner_actions") or []),
        "watch_next": list(response.get("watch_next") or []),
        "human_review_required": bool(response.get("human_review_required", True)),
        "boundary_notice": str(response.get(boundary_field) or response.get("not_advice_notice") or ""),
    }


MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO = [
    "counterparty_registry_extract",
    "beneficial_ownership_source",
    "sanctions_list_extract",
    "customs_or_regulatory_source",
    "insurance_clause_or_underwriter_note",
    "vessel_or_carrier_history",
]

MIDDLE_CORRIDOR_READINESS_CONTEXT = ["port_operator_notice", "carrier_note"]

CIS_SECONDARY_SANCTIONS_REQUIRED_BEFORE_REVIEW = [
    "ofac_sdn_extract",
    "eu_consolidated_extract",
    "ownership_chain_evidence",
    "bank_correspondent_evidence",
    "transit_or_invoice_evidence",
]

CIS_SECONDARY_SANCTIONS_READINESS_CONTEXT = [
    "uk_ofsi_extract",
    "dual_use_export_evidence",
    "adverse_media_evidence",
    "typology_reference",
    "customs_data_evidence",
]

AGENTIC_INTERACTION_TRUST_REQUIRED_BEFORE_ACTION = [
    "agent_identity_claim",
    "operator_or_principal_authorization",
    "agent_card_or_manifest",
    "tool_scope_or_permission_evidence",
    "session_authentication_evidence",
    "action_intent_evidence",
    "transaction_or_target_action_evidence",
]

AGENTIC_INTERACTION_TRUST_READINESS_CONTEXT = [
    "mcp_or_a2a_endpoint_metadata",
    "rate_limit_or_abuse_signal",
    "fraud_or_account_takeover_signal",
    "device_or_infrastructure_evidence",
    "provider_policy_or_allowlist",
    "prior_interaction_history",
    "incident_report_or_threat_intel",
    "human_review_note",
]

GULF_MARITIME_REQUIRED_BEFORE_REVIEW = [
    "vessel_registry_extract",
    "pi_insurance_certificate",
    "ownership_or_control_evidence",
    "sanctions_list_extract",
    "ais_track_record",
]

GULF_MARITIME_READINESS_CONTEXT = [
    "flag_registry_record",
    "sts_transfer_evidence",
    "classification_society_record",
    "port_state_control_record",
    "cargo_or_bl_evidence",
    "adverse_media_evidence",
]

NOT_ADVICE_NOTICE = (
    "Pre-compliance evidence triage only. Not legal, sanctions, compliance, financial, investment, "
    "insurance, or trading advice."
)

GULF_NOT_ADVICE_NOTICE = (
    "Maritime sanctions and chokepoint-disruption evidence triage only. Not legal, sanctions, compliance, "
    "financial, investment, insurance, or trading advice. Does not resolve vessel ownership or verify identity."
)

AGENTIC_TRUST_NOT_ADVICE_NOTICE = (
    "Agentic interaction evidence triage only. Not cybersecurity monitoring, fraud adjudication, "
    "identity verification, transaction authorization, legal advice, compliance advice, or financial advice."
)


def _load_schema(schema_name: str) -> dict:
    schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / schema_name
    if not schema_path.is_file():
        raise FileNotFoundError(f"Schema not found in package data: {schema_name}")
    return json.loads(schema_path.read_text())


def _load_manifest() -> dict:
    manifest_path = resources.files(PACKAGE_NAME) / "data" / "agent-manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError("agent-manifest.json not found in package data")
    return json.loads(manifest_path.read_text())


def _read_data_file(relative_path: str) -> str:
    resource_path = resources.files(PACKAGE_NAME) / "data" / relative_path
    if not resource_path.is_file():
        raise FileNotFoundError(f"Resource not found in package data: {relative_path}")
    return resource_path.read_text()


def _load_data_json(relative_path: str) -> dict:
    return json.loads(_read_data_file(relative_path))


def _validate_json(data: dict, schema_name: str) -> dict:
    try:
        from jsonschema.validators import validator_for
    except ImportError:
        return {
            "implemented": False,
            "valid": None,
            "errors": ["jsonschema is not installed – cannot validate"],
        }

    try:
        schema = _load_schema(schema_name)
        validator = validator_for(schema)(schema)
        errors = sorted(validator.iter_errors(data), key=lambda e: ([str(p) for p in e.path], e.message))
        if errors:
            findings = []
            for error in errors:
                path = "/" + "/".join(pointer(part) for part in error.absolute_path) if error.absolute_path else ""
                keys = (
                    [key for key in error.instance if key not in error.schema.get("properties", {})]
                    if error.validator == "additionalProperties" and isinstance(error.instance, dict)
                    else (
                        [key for key in error.validator_value if key not in error.instance]
                        if error.validator == "required" and isinstance(error.instance, dict)
                        else [None]
                    )
                )
                for key in keys:
                    findings.append(
                        {
                            "code": error.validator,
                            "field": path + "/" + pointer(key) if key is not None else path,
                            "machine_key": str(key) if key is not None else None,
                            "allowed_values": error.validator_value if error.validator == "enum" else [],
                            "message": (
                                "Unknown field; remove it or use an exact published field name."
                                if error.validator == "additionalProperties"
                                else (
                                    "Required field is missing."
                                    if error.validator == "required"
                                    else "Field does not match the published input contract."
                                )
                            ),
                        }
                    )
            return {
                "implemented": True,
                "valid": False,
                "errors": [e.message for e in errors],
                "remediation": input_remediation(findings, schema_name),
                "unknown_fields_present": any(error.validator == "additionalProperties" for error in errors),
            }
        return {"implemented": True, "valid": True, "errors": []}
    except Exception as e:
        return {"implemented": True, "valid": None, "errors": [str(e)]}


def _validation_failure(validation: dict) -> dict | None:
    """Build a service-envelope failure dict when validation did not pass.

    Returns ``None`` when the data is valid. Otherwise it distinguishes a
    schema-invalid payload (``valid`` is ``False``) from validation being
    unavailable (``valid`` is ``None`` — e.g. jsonschema is not installed or the
    schema failed to load) so callers and transports can separate a bad request
    from a server-side failure. The reason always rides along in ``errors``;
    previously a missing-dependency failure surfaced as ``valid: False`` with an
    empty ``errors`` list, which read like "invalid request, no reason given".
    """
    if validation.get("valid"):
        return None
    return {
        "implemented": validation.get("implemented", True),
        "valid": validation.get("valid"),
        "errors": validation.get("errors", []),
        "response": None,
        **({"remediation": validation["remediation"]} if "remediation" in validation else {}),
    }


def audit_claims(audit_json: dict) -> dict:
    """Validate and summarize a claim-level evidence audit.

    Honest scope: schema-level only. Does not verify factual truth.
    """
    base = _validate_json(audit_json, "evidence-audit.schema.json")
    if not base.get("valid"):
        return {
            "implemented": base.get("implemented", True),
            "valid": base.get("valid"),
            "errors": base.get("errors", []),
            "summary": None,
        }

    claims = audit_json.get("claims", []) or []
    evidence = audit_json.get("evidence", []) or []
    evidence_ids = {e.get("evidence_id") for e in evidence}

    levels: dict = {}
    orphans: list = []
    span_orphans: list = []
    grounded_claim_count = 0
    for claim in claims:
        levels[claim["support_level"]] = levels.get(claim["support_level"], 0) + 1
        declared_ids = claim.get("evidence_ids", []) or []
        missing = [eid for eid in declared_ids if eid not in evidence_ids]
        if missing:
            orphans.append({"claim_id": claim["claim_id"], "missing_evidence_ids": missing})

        supporting_quotes = claim.get("supporting_quotes", []) or []
        if supporting_quotes:
            grounded_claim_count += 1
        declared_set = set(declared_ids)
        for sq in supporting_quotes:
            eid = sq.get("evidence_id")
            if eid not in declared_set:
                if eid in evidence_ids:
                    reason = "evidence_id not in claim.evidence_ids"
                else:
                    reason = "evidence_id not in evidence"
                span_orphans.append({"claim_id": claim["claim_id"], "evidence_id": eid, "reason": reason})

    return {
        "implemented": True,
        "valid": True,
        "errors": [],
        "summary": {
            "claim_count": len(claims),
            "evidence_count": len(evidence),
            "support_levels": levels,
            "orphan_evidence_refs": orphans,
            "grounded_claim_count": grounded_claim_count,
            "span_orphans": span_orphans,
            "unsupported_claims_listed": len(audit_json.get("unsupported_claims", []) or []),
        },
        "note": "Schema-level only. Does not verify factual truth.",
    }


AGENT_OUTPUT_VERIFICATION_NOT_ADVICE_NOTICE = (
    "Agent-output relay-readiness triage only. Schema-level and structural: it does not verify that any "
    "claim or quote is factually true, does not fetch or validate cited sources, and does not authorize "
    "an action or provide legal, compliance, sanctions, financial, or investment advice. This gate never "
    "issues allow_relay from caller-declared packs: human review is required before a consuming agent "
    "acts on any verdict it returns."
)

# A declared ``support_level`` is a caller assertion about its own output, not a
# fact this gate has checked. Scoring it at face value is how a request carrying
# one `direct` claim and ``evidence: []`` returned readiness 100 / review_ready
# on 2026-09-04 — full marks for an empty pack, from the gate whose stated job is
# checking that claims are backed. A level counts only when the claim cites an
# ``evidence_id`` that is actually in the supplied evidence; an uncited level
# weighs nothing and is reported as the gap it is.
AGENT_OUTPUT_SUPPORT_LEVEL_WEIGHTS = {"direct": 1.0, "partial": 0.6, "weak": 0.2, "unsupported": 0.0}

# Mirrors the ``min(readiness_score, 49)`` cap that block_unsafe_claims already
# applies: one uncorroborated claim keeps the set below the >= 85 review_ready
# band however many corroborated claims sit beside it.
AGENT_OUTPUT_UNCORROBORATED_READINESS_CAP = 84


def _claim_is_corroborated(claim: dict, evidence_ids: set) -> bool:
    """True when the claim cites at least one evidence_id present in the pack."""
    return any(eid in evidence_ids for eid in (claim.get("evidence_ids") or []))


# A caller can declare any quote it likes; until 2026-09-26 the gate counted
# every claim carrying a supporting_quotes entry as "grounded" without ever
# looking inside the cited evidence, so a fabricated quote plus a made-up URL
# scored a full allow_relay / trust high / 100. A quote corroborates only
# when its normalized text actually appears inside the cited evidence item's
# own content fields. URLs, source_type labels and names are caller
# assertions and never count as content. Kept in step with
# claimHasMatchedQuote in deploy/cloudflare-worker/src/index.js.
AGENT_OUTPUT_QUOTE_CONTENT_FIELDS = (
    "content",
    "text",
    "body",
    "excerpt",
    "quote",
    "snippet",
    "summary",
    "full_text",
)
AGENT_OUTPUT_MIN_QUOTE_CHARS = 8


def _normalize_quote_text(value) -> str:
    text = " ".join(unicodedata.normalize("NFC", str(value or "")).lower().split())
    # Edge punctuation (a trailing full stop, wrapping quotes) must not decide
    # whether the same words appear in the evidence.
    return text.strip(" \t\"'.,;:!?()[]{}")


def _evidence_item_content_fields(item) -> list[str]:
    if not isinstance(item, dict):
        return []
    # Each field is a separate supplied excerpt. Concatenation could create a
    # phrase that never occurs verbatim in any field.
    return [
        normalized
        for field in AGENT_OUTPUT_QUOTE_CONTENT_FIELDS
        if isinstance(item.get(field), str) and (normalized := _normalize_quote_text(item[field]))
    ]


def _quote_matches_evidence_content(quote_text, item) -> bool:
    needle = _normalize_quote_text(quote_text)
    if len(needle) < AGENT_OUTPUT_MIN_QUOTE_CHARS:
        return False
    return any(_find_quote_fragment(needle, field) is not None for field in _evidence_item_content_fields(item))


def _claim_has_matched_quote(claim: dict, evidence_by_id: dict) -> bool:
    quotes = claim.get("supporting_quotes") or []
    if not quotes:
        return False
    for sq in quotes:
        if not isinstance(sq, dict):
            continue
        item = evidence_by_id.get(sq.get("evidence_id"))
        if item is None:
            continue
        if _quote_matches_evidence_content(sq.get("quote") or sq.get("text") or "", item):
            return True
    return False


def agent_output_verification(request_json: dict) -> dict:
    """Verify whether one agent's claim-backed output is ready for another agent to relay.

    Wraps :func:`audit_claims` (input follows ``evidence-audit.schema.json``) and turns its
    structural summary into a machine-actionable relay verdict. This is evidence-readiness
    triage for agent-to-agent output hand-off: it does not verify factual truth, fetch or
    validate cited sources, or authorize an action.
    """
    audit = audit_claims(request_json)
    if not audit.get("valid"):
        return {
            "implemented": audit.get("implemented", True),
            "valid": audit.get("valid"),
            "errors": audit.get("errors", []),
            "response": None,
        }

    summary = audit["summary"]
    claims = request_json.get("claims", []) or []
    unsupported_statements = [str(item) for item in (request_json.get("unsupported_claims", []) or [])]
    orphan_refs = summary.get("orphan_evidence_refs", []) or []
    span_orphans = summary.get("span_orphans", []) or []

    claim_count = len(claims)
    # Grounded means the quote text was found inside the cited evidence
    # content, not merely that a supporting_quotes entry exists
    # (summary.grounded_claim_count counts declarations; declarations are what
    # the 2026-09-26 fabricated-quote bypass fed on).
    evidence_by_id = {item.get("evidence_id"): item for item in (request_json.get("evidence") or [])}
    grounded_claim_count = sum(1 for claim in claims if _claim_has_matched_quote(claim, evidence_by_id))
    unmatched_quote_claims = [claim for claim in claims if not _claim_has_matched_quote(claim, evidence_by_id)]

    unsafe_claims: list[dict] = []
    weak_claims: list[dict] = []
    seen_unsafe: set = set()
    for claim in claims:
        claim_id = claim["claim_id"]
        support_level = claim.get("support_level")
        if support_level == "unsupported":
            unsafe_claims.append(
                {
                    "claim_id": claim_id,
                    "claim": claim["claim"],
                    "reason": "claim declared with support_level unsupported",
                }
            )
            seen_unsafe.add(claim_id)
        elif support_level == "weak":
            weak_claims.append({"claim_id": claim_id, "claim": claim["claim"]})

    for entry in orphan_refs:
        claim_id = entry.get("claim_id")
        if claim_id in seen_unsafe:
            continue
        claim_text = next((c["claim"] for c in claims if c["claim_id"] == claim_id), "")
        missing = ", ".join(entry.get("missing_evidence_ids", []) or [])
        unsafe_claims.append(
            {"claim_id": claim_id, "claim": claim_text, "reason": f"cites evidence_id(s) not present: {missing}"}
        )
        seen_unsafe.add(claim_id)

    # A declared quote contradicted by supplied content is unsafe even when
    # another quote matches. Missing content remains an evidence gap.
    for claim in claims:
        if claim["claim_id"] in seen_unsafe:
            continue
        mismatch = any(
            isinstance(quote, dict)
            and _evidence_item_content_fields(evidence_by_id.get(quote.get("evidence_id")))
            and len(_normalize_quote_text(quote.get("quote") or quote.get("text") or ""))
            >= AGENT_OUTPUT_MIN_QUOTE_CHARS
            and not _quote_matches_evidence_content(
                quote.get("quote") or quote.get("text") or "", evidence_by_id.get(quote.get("evidence_id"))
            )
            for quote in (claim.get("supporting_quotes") or [])
        )
        if mismatch:
            unsafe_claims.append(
                {
                    "claim_id": claim["claim_id"],
                    "claim": claim["claim"],
                    "reason": "declared supporting quote does not appear in supplied source content",
                }
            )
            seen_unsafe.add(claim["claim_id"])

    evidence_ids = {item.get("evidence_id") for item in (request_json.get("evidence") or [])}
    corroborated_claim_count = sum(1 for claim in claims if _claim_is_corroborated(claim, evidence_ids))
    # A claim already listed as unsafe is reported once, under the sharper reason.
    uncorroborated_claims = [
        claim
        for claim in claims
        if claim["claim_id"] not in seen_unsafe and not _claim_is_corroborated(claim, evidence_ids)
    ]

    evidence_gaps: list[str] = [
        f"Claim {item['claim_id']} supplies a quote absent from the supplied source content."
        for item in unsafe_claims
        if item["reason"] == ("declared supporting quote does not appear in supplied source content")
    ]
    for entry in orphan_refs:
        missing = ", ".join(entry.get("missing_evidence_ids", []) or [])
        evidence_gaps.append(f"Claim {entry.get('claim_id')} cites evidence not supplied: {missing}.")
    for entry in span_orphans:
        evidence_gaps.append(
            f"Claim {entry.get('claim_id')} quote attributed to evidence {entry.get('evidence_id')} "
            f"({entry.get('reason')})."
        )
    for claim in unmatched_quote_claims:
        if claim["claim_id"] in seen_unsafe:
            continue
        evidence_gaps.append(
            (
                f"Claim {claim['claim_id']} supplies supporting_quotes whose text does not appear in the cited "
                "evidence content; a caller-declared quote is not corroboration."
                if claim.get("supporting_quotes")
                else f"Claim {claim['claim_id']} has no supporting quote matched to cited evidence content; "
                "provide source content and an attributable verbatim excerpt."
            )
        )
    for claim in uncorroborated_claims:
        evidence_gaps.append(
            f"Claim {claim['claim_id']} declares support_level {claim.get('support_level')} "
            f"but cites no evidence present in the supplied pack."
        )

    corroborated_weight = sum(
        AGENT_OUTPUT_SUPPORT_LEVEL_WEIGHTS.get(claim.get("support_level"), 0.0)
        for claim in claims
        if _claim_is_corroborated(claim, evidence_ids)
    )
    if claim_count:
        raw_score = round(corroborated_weight / claim_count * 100)
    else:
        raw_score = 0
    readiness_score = max(0, raw_score - 10 * len(unsafe_claims) - 5 * len(unsupported_statements))
    # A declared direct support is not a grounded claim: when no quote was
    # matched against evidence content, the pack scores nothing (parity with
    # the worker gate).
    if not grounded_claim_count:
        readiness_score = 0

    if unsafe_claims or unsupported_statements:
        verdict = "block_unsafe_claims"
        readiness_score = min(readiness_score, 49)
    elif not claim_count:
        verdict = "insufficient_information"
    elif not corroborated_claim_count:
        # Nothing in the request backs anything in it. The declared levels are
        # the caller's own word, so there is no material here to verdict on.
        verdict = "insufficient_information"
        readiness_score = 0
    elif weak_claims or span_orphans:
        verdict = "verify_before_relay"
    else:
        # Every pack reaching this gate is caller-declared and nothing here
        # verifies it externally, so the ceiling is verify_before_relay with
        # mandatory human review. Issuing allow_relay / trust high for
        # unverified caller input is how a fabricated quote with a made-up URL
        # scored relay-ready 100/100 on 2026-09-26.
        verdict = "verify_before_relay"

    if uncorroborated_claims:
        readiness_score = min(readiness_score, AGENT_OUTPUT_UNCORROBORATED_READINESS_CAP)
    # Structural-only scoring never enters the review_ready band.
    readiness_score = min(readiness_score, AGENT_OUTPUT_UNCORROBORATED_READINESS_CAP)

    if verdict == "insufficient_information":
        readiness_label = "insufficient_information"
    elif verdict == "block_unsafe_claims":
        readiness_label = "not_decision_ready"
    elif readiness_score >= 50:
        readiness_label = "partial"
    else:
        readiness_label = "not_decision_ready"

    if verdict == "block_unsafe_claims":
        trust_signal = "low"
    elif verdict in {"insufficient_information", "not_decision_ready"}:
        trust_signal = "unknown"
    elif verdict == "verify_before_relay":
        trust_signal = "medium"
    else:
        # allow_relay is unreachable from caller-declared packs; nothing here
        # may report trust "high".
        trust_signal = "medium_high"

    owner_actions: list[str] = [
        f"Supply cited source content and a matching supporting quote for claim {claim['claim_id']}, "
        "or mark it unsupported."
        for claim in unmatched_quote_claims
    ]
    for item in unsafe_claims:
        owner_actions.append(f"Ground or remove claim {item['claim_id']}: {item['reason']}.")
    for statement in unsupported_statements:
        owner_actions.append(f"Supply source-backed evidence for the unsupported statement: {statement}")
    for item in weak_claims:
        owner_actions.append(f"Strengthen weak claim {item['claim_id']} with direct supporting evidence.")
    for claim in uncorroborated_claims:
        owner_actions.append(
            f"Cite supplied evidence for claim {claim['claim_id']}: a declared support_level of "
            f"{claim.get('support_level')} is a caller assertion until an evidence_id in the pack backs it."
        )

    response = {
        "verdict": verdict,
        "trust_signal": trust_signal,
        "readiness_score": readiness_score,
        "readiness_label": readiness_label,
        "claim_count": claim_count,
        "grounded_claim_count": grounded_claim_count,
        "unsafe_claims": unsafe_claims,
        "weak_claims": weak_claims,
        "unsupported_statements": unsupported_statements,
        "evidence_gaps": evidence_gaps,
        "owner_actions": owner_actions,
        "watch_next": [
            "producing agent revises claims after this verdict",
            "new evidence supplied for previously unsupported or orphaned claims",
            "cited source freshness or provenance change",
        ],
        "human_review_required": verdict != "allow_relay",
        "not_advice_notice": AGENT_OUTPUT_VERIFICATION_NOT_ADVICE_NOTICE,
        "limitations": [
            "Schema-level and structural only. Does not verify that any claim or quote is factually true.",
            "Does not fetch or validate cited sources; it checks declared support structure only.",
            "Caller-declared evidence is never externally verified here, so allow_relay and trust high are "
            "never issued from this gate: the best possible routing is verify_before_relay with mandatory "
            "human review. A quote counts as grounded only when its text appears in the cited evidence content.",
        ],
    }

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="agent_output_verification", request=request_json)
    response_validation = _validate_json(response, "agent-output-verification-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


PRE_ACTION_POLICY_VERSION = "pre-action-check.v1"
PRE_ACTION_NOT_AUTHORIZATION_NOTICE = (
    "Pre-action evidence-readiness routing only. The caller remains responsible for authenticating the actor, "
    "enforcing the returned decision, storing and validating any approval record, and authorizing or performing "
    "the action. A continue decision is not approval, clearance, authorization, or factual verification."
)


def _deduplicated_strings(items: list[str]) -> list[str]:
    """Return non-empty strings once, preserving their first-seen order."""
    result: list[str] = []
    seen: set[str] = set()
    for item in items:
        text = str(item).strip()
        if text and text not in seen:
            seen.add(text)
            result.append(text)
    return result


def pre_action_check(request_json: dict) -> dict:
    """Route a caller-controlled action using evidence, policy checks, and risk.

    The function is stateless. A caller can resubmit the same ``run_id`` after
    adding evidence or an externally stored approval reference. It reports
    readiness only and never authenticates, authorizes, enforces, or performs
    the requested action.
    """
    request_validation = _validate_json(request_json, "pre-action-check-request.schema.json")
    if not request_validation.get("valid"):
        return {
            "implemented": request_validation.get("implemented", True),
            "valid": request_validation.get("valid"),
            "errors": request_validation.get("errors", []),
            "response": None,
        }

    audit_request = {
        key: request_json[key] for key in ("claims", "evidence", "unsupported_claims") if key in request_json
    }
    verification_result = agent_output_verification(audit_request)
    if not verification_result.get("valid"):
        return {
            "implemented": verification_result.get("implemented", True),
            "valid": verification_result.get("valid"),
            "errors": verification_result.get("errors", []),
            "response": None,
        }

    verification = verification_result["response"]
    policy_context = request_json.get("policy_context") or {}
    policy_profile = policy_context.get("profile", "default")
    policy_checks = list(policy_context.get("checks") or [])
    failed_checks = [item for item in policy_checks if item.get("status") == "failed"]
    evidence_checks = [item for item in policy_checks if item.get("status") == "needs_evidence"]
    approval = request_json.get("approval") or {"status": "not_requested"}
    approval_status = approval.get("status", "not_requested")

    verification_gaps = list(verification.get("evidence_gaps") or [])
    unsafe_gaps = [
        f"Claim {item.get('claim_id')}: {item.get('reason')}" for item in verification.get("unsafe_claims", [])
    ]
    unsupported_gaps = [f"Unsupported statement: {item}" for item in verification.get("unsupported_statements", [])]
    failed_policy_gaps = [
        item.get("evidence_gap") or f"Policy check {item.get('check_id')} failed." for item in failed_checks
    ]
    policy_evidence_gaps = [
        item.get("evidence_gap") or f"Policy check {item.get('check_id')} needs evidence." for item in evidence_checks
    ]
    blocking_gaps = _deduplicated_strings(verification_gaps + unsafe_gaps + unsupported_gaps + failed_policy_gaps)
    evidence_requests = _deduplicated_strings(list(verification.get("owner_actions") or []) + policy_evidence_gaps)

    if approval_status == "rejected":
        decision = "stop"
        reason_code = "approval_rejected"
    elif failed_checks:
        decision = "stop"
        reason_code = "policy_check_failed"
    elif verification.get("verdict") == "block_unsafe_claims":
        decision = "stop"
        reason_code = "unsafe_claims"
    elif (
        evidence_checks
        or verification.get("verdict") != "verify_before_relay"
        or verification.get("weak_claims")
        or verification.get("evidence_gaps")
        or verification.get("grounded_claim_count") != verification.get("claim_count")
    ):
        decision = "request_evidence"
        reason_code = "evidence_gaps"
    else:
        # Only a fully quote-matched pack reaches the risk-tier approval gate,
        # and its verdict is still verify_before_relay (the best a
        # caller-declared pack can earn since 2026-09-26): structurally
        # consistent, never externally verified here.
        approval_risk_tiers = {"high", "critical"}
        if policy_profile == "agentic_interaction_trust":
            approval_risk_tiers.add("medium")
        if request_json["risk_tier"] in approval_risk_tiers and approval_status != "approved":
            decision = "require_approval"
            reason_code = "approval_required_for_risk"
        else:
            decision = "continue"
            reason_code = "evidence_ready"

    response = {
        "decision_id": str(uuid.uuid4()),
        "run_id": request_json["run_id"],
        "policy_version": PRE_ACTION_POLICY_VERSION,
        "decision": decision,
        "reason_code": reason_code,
        "blocking_gaps": blocking_gaps,
        "evidence_requests": evidence_requests,
        "approval_required": decision == "require_approval",
        "human_review_required": decision == "require_approval",
        "verification": verification,
        "policy_checks": policy_checks,
        "not_authorization_notice": PRE_ACTION_NOT_AUTHORIZATION_NOTICE,
        "limitations": [
            "Uses caller-supplied claims, evidence, policy-check results, risk tier, and approval reference.",
            "Does not authenticate the actor, inspect the target system, store state, or perform the action.",
            "Does not sign the decision receipt; decision_id is a correlation identifier only.",
        ],
    }
    response.update(evaluation_contract(response))
    response_validation = _validate_json(response, "pre-action-check-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


GROUNDED_CHECK_NOT_ADVICE_NOTICE = (
    "Corpus-grounding triage only. Checks whether caller-supplied corpus text lexically supports "
    "each claim. It does not verify that any claim is factually true in the world, does not fetch or "
    "discover sources, does not score source reliability, and does not provide legal, compliance, "
    "sanctions, financial, or investment advice. Human review is required before acting on any result."
)


def grounded_check(request_json: dict) -> dict:
    """Check whether a caller-supplied corpus lexically supports each claim.

    Deterministic and local-text only: morphology-aware IDF term overlap against
    each corpus document plus presence checks for declared quotes. Honest scope: this is
    claim-to-corpus consistency, not factual-truth verification — a claim can be
    grounded in a corpus that is itself wrong, and a true claim phrased
    differently from the corpus can score as ungrounded.
    """
    base = _validate_json(request_json, "grounded-check-request.schema.json")
    if not base.get("valid"):
        return {
            "implemented": base.get("implemented", True),
            "valid": base.get("valid"),
            "errors": base.get("errors", []),
            "response": None,
        }

    corpus_items = request_json.get("corpus", []) or []
    corpus_ids = [doc["corpus_id"] for doc in corpus_items]
    duplicate_ids = sorted({cid for cid in corpus_ids if corpus_ids.count(cid) > 1})
    claim_ids = [claim["claim_id"] for claim in (request_json.get("claims", []) or [])]
    duplicate_ids += sorted({cid for cid in claim_ids if claim_ids.count(cid) > 1})
    if duplicate_ids:
        return {
            "implemented": True,
            "valid": False,
            "errors": [f"duplicate corpus_id/claim_id values: {', '.join(duplicate_ids)}"],
            "response": None,
        }

    corpus_raw = {doc["corpus_id"]: doc["text"] for doc in corpus_items}
    corpus_index = GroundingIndex(corpus_raw)

    results: list[dict] = []
    owner_actions: list[str] = []
    status_counts = {"grounded": 0, "weakly_grounded": 0, "ungrounded": 0}

    for claim in request_json.get("claims", []) or []:
        claim_id = claim["claim_id"]
        match = corpus_index.match(claim["claim_text"])
        best_corpus_id = match.document_id
        best_coverage = match.coverage
        missing_terms = sorted(match.missing_terms)
        unmatched_numbers = list(match.unmatched_numbers)

        quote_checks: list[dict] = []
        quote_statuses: list[str] = []
        for declared in claim.get("quotes", []) or []:
            cid = declared["corpus_id"]
            if cid not in corpus_raw:
                details = {"status": "missing_corpus_text"}
            else:
                details = _quote_check(declared["quote"], corpus_raw[cid])
            quote_checks.append({"corpus_id": cid, **details})
            quote_statuses.append(details["status"])

        # Quote presence validates the quotation, not support for the claim.
        # A missing quotation source is no more grounded than an absent quote.
        if best_coverage >= 0.75:
            status = "grounded"
        elif best_coverage >= 0.4:
            status = "weakly_grounded"
        else:
            status = "ungrounded"
        missing_quote_source = "missing_corpus_text" in quote_statuses
        absent_quote = "absent" in quote_statuses
        if missing_quote_source or absent_quote:
            status = "ungrounded"
        if unmatched_numbers and status == "grounded":
            status = "weakly_grounded"

        # Same blind spot as the evidence-packet check: negation cues are stopwords
        # and never reach the coverage ratio, so a claim can contradict the corpus
        # sentence it matches and still score as grounded.
        affirmative, negative = corpus_index.conflicting_excerpts(claim["claim_text"])
        if affirmative:
            status = "weakly_grounded" if status == "grounded" else status
            owner_actions.append(_conflicting_excerpt_action(claim_id, affirmative, negative))
        polarity_conflict: list[str] = []
        if not affirmative and status == "grounded" and best_corpus_id is not None:
            polarity_conflict = corpus_index.polarity_conflicts(claim["claim_text"], best_corpus_id)
            if polarity_conflict:
                status = "weakly_grounded"

        status_counts[status] += 1

        best_passage = None
        if best_corpus_id is not None and match.best_passage:
            best_passage = {"corpus_id": best_corpus_id, "excerpt": match.best_passage}

        if missing_quote_source:
            missing_ids = sorted(
                {check["corpus_id"] for check in quote_checks if check["status"] == "missing_corpus_text"}
            )
            owner_actions.append(
                f"Supply corpus text for quote source(s) cited by claim {claim_id}: {', '.join(missing_ids)}."
            )
        if absent_quote:
            owner_actions.append(
                f"Fix or remove misquoted fragment(s) cited by claim {claim_id}: "
                "quote not found in the named corpus text."
            )
        if status == "ungrounded" and not (missing_quote_source or absent_quote):
            owner_actions.append(
                f"Supply corpus text that supports claim {claim_id}, rephrase it to match the evidence, or remove it."
            )
        if unmatched_numbers:
            owner_actions.append(
                f"Verify numeric value(s) in claim {claim_id} against a source: "
                f"{', '.join(unmatched_numbers)} not supported by a relevant number-bearing sentence "
                "in the supplied corpus."
            )
        if polarity_conflict:
            owner_actions.append(
                f"Claim {claim_id} and its closest sentence in corpus {best_corpus_id} disagree on "
                f"negation ({', '.join(polarity_conflict)}); confirm the claim asserts what the corpus asserts."
            )

        results.append(
            {
                "claim_id": claim_id,
                "grounding_status": status,
                "coverage": round(best_coverage, 3),
                "best_passage": best_passage,
                "missing_terms": missing_terms,
                "unmatched_numbers": unmatched_numbers,
                "quote_checks": quote_checks,
            }
        )

    if status_counts["ungrounded"]:
        grounding_signal = "ungrounded"
    elif status_counts["weakly_grounded"]:
        grounding_signal = "partially_grounded"
    else:
        grounding_signal = "grounded"

    response = {
        "grounding_signal": grounding_signal,
        "claim_count": len(results),
        "corpus_count": len(corpus_items),
        "grounded_claim_count": status_counts["grounded"],
        "weakly_grounded_claim_count": status_counts["weakly_grounded"],
        "ungrounded_claim_count": status_counts["ungrounded"],
        "results": results,
        "owner_actions": owner_actions,
        "human_review_required": True,
        "not_advice_notice": GROUNDED_CHECK_NOT_ADVICE_NOTICE,
        "limitations": [
            "Weighted lexical matching only: paraphrased support can be under-detected (false ungrounded) and "
            "topical overlap without actual support can be over-detected (false grounded).",
            "Corpus quality and completeness are the caller's responsibility; grounding in a wrong "
            "corpus does not make a claim true.",
            "No live retrieval, no source discovery, no factual-truth verification.",
        ],
    }

    response_validation = _validate_json(response, "grounded-check-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


def discover_evidence_sources(request_json: dict, *, limit: int = 5) -> dict:
    """Rank every source in the packet against every claim, before the packet is checked.

    Takes the evidence-packet request shape: the claims and the corpus. Returns,
    per claim, the literal patterns it produced and the sources those patterns
    reached, with the line that matched. Exhaustive and deterministic — every
    source is scanned for every claim, nothing is sampled, and no model is
    called.

    It answers a question ``check_evidence_packet`` cannot: that check reads
    only the sources a claim already names, so a claim pointed at the wrong
    document comes back with weak support and no reason. Discovery names the
    sources the claim's own numbers and terms reach, and the ones it cites where
    nothing occurs at all.

    Candidates are places to look. Nothing here verifies a claim.
    """
    base = _validate_json(request_json, "evidence-packet-request.schema.json")
    if not base.get("valid"):
        return {
            "implemented": base.get("implemented", True),
            "valid": base.get("valid"),
            "errors": base.get("errors", []),
            "response": None,
        }

    from agenda_intelligence.discovery import discover_sources

    response = discover_sources(request_json, limit=limit)
    response["run_provenance"] = _run_provenance(request_json, "source-discovery-response.schema.json")
    return {"implemented": True, "valid": True, "errors": [], "response": response}


def _conflicting_excerpt_action(claim_id: str, affirmative: list[str], negative: list[str]) -> str:
    return (
        f"Resolve conflicting excerpts for claim {claim_id}: affirmative in {', '.join(affirmative)}; "
        f"negative in {', '.join(negative)}. Check dates, scope and applicability before using the claim."
    )


def check_evidence_packet(request_json: dict, *, _allow_report_rounding: bool = False) -> dict:
    """Check an AI-output evidence packet before human review.

    The check is deterministic and deliberately narrow: it validates claim to
    source references, verifies declared quotes, and reports weighted lexical
    overlap against the sources each claim names. It does not assess source
    authority, factual truth, or whether an action should be allowed.
    """
    base = _validate_json(request_json, "evidence-packet-request.schema.json")
    if not base.get("valid"):
        return {
            "implemented": base.get("implemented", True),
            "valid": base.get("valid"),
            "errors": base.get("errors", []),
            "response": None,
        }

    source_items = request_json.get("sources", []) or []
    source_ids = [source["source_id"] for source in source_items]
    claim_ids = [claim["claim_id"] for claim in request_json.get("claims", []) or []]
    duplicate_source_ids = sorted({source_id for source_id in source_ids if source_ids.count(source_id) > 1})
    duplicate_claim_ids = sorted({claim_id for claim_id in claim_ids if claim_ids.count(claim_id) > 1})
    if duplicate_source_ids or duplicate_claim_ids:
        errors = []
        if duplicate_source_ids:
            errors.append(f"duplicate source_id values: {', '.join(duplicate_source_ids)}")
        if duplicate_claim_ids:
            errors.append(f"duplicate claim_id values: {', '.join(duplicate_claim_ids)}")
        return {"implemented": True, "valid": False, "errors": errors, "response": None}

    sources = {source["source_id"]: source for source in source_items}
    source_index = GroundingIndex(
        {source_id: source["text"] for source_id, source in sources.items()},
        allow_report_rounding=_allow_report_rounding,
    )

    results: list[dict] = []
    owner_actions: list[str] = []
    seen_actions: set[str] = set()
    counts = {name: 0 for name in ("packet_complete", "source_review_required", "packet_incomplete")}

    def add_action(action: str) -> None:
        if action not in seen_actions:
            seen_actions.add(action)
            owner_actions.append(action)

    for claim in request_json.get("claims", []) or []:
        claim_id = claim["claim_id"]
        referenced_source_ids = list(claim.get("source_ids", []) or [])
        referenced_source_set = set(referenced_source_ids)
        missing_source_ids = sorted(source_id for source_id in referenced_source_ids if source_id not in sources)
        valid_source_ids = [source_id for source_id in referenced_source_ids if source_id in sources]
        structural_issues: list[str] = []
        review_issues: list[str] = []

        if not referenced_source_ids:
            structural_issues.append("no_source_reference")
            add_action(f"Add at least one source reference for claim {claim_id}.")
        if missing_source_ids:
            structural_issues.extend(f"missing_source:{source_id}" for source_id in missing_source_ids)
            add_action(f"Supply source(s) referenced by claim {claim_id}: {', '.join(missing_source_ids)}.")

        quote_checks: list[dict] = []
        for quote in claim.get("quotes", []) or []:
            source_id = quote["source_id"]
            if source_id not in sources:
                status = "missing_source"
                structural_issues.append(f"quote_source_missing:{source_id}")
                add_action(f"Supply source {source_id} used by a quote in claim {claim_id}.")
            elif source_id not in referenced_source_set:
                status = "source_not_declared"
                structural_issues.append(f"quote_source_not_declared:{source_id}")
                add_action(f"Add source {source_id} to claim {claim_id}.source_ids or remove its quote.")
            else:
                details = _quote_check(quote["text"], sources[source_id]["text"])
                status = details["status"]
                if status == "absent":
                    structural_issues.append(f"quote_absent:{source_id}")
                    add_action(f"Fix or remove the quote from source {source_id} in claim {claim_id}.")
                exact_span = _find_quote_fragment(quote["text"], sources[source_id]["text"])
                if status == "present" and exact_span is not None:
                    details.update(start_char=exact_span[0], end_char=exact_span[1])
                quote_checks.append({"source_id": source_id, **details})
                continue
            quote_checks.append({"source_id": source_id, "status": status})

        match = source_index.match(claim["text"], valid_source_ids)
        best_source_id = match.document_id
        best_coverage = match.coverage
        unmatched_numbers = list(match.unmatched_numbers)
        derivation_checks, accepted = check_derivations(
            claim, sources, enabled=request_json.get("derived_numbers", False)
        )
        # Discharge only declared result displays whose every occurrence has
        # the expected numeric/unit key. No inferred conversion or pooled sums.
        table_mismatches = {number for check in match.table_checks for number in check["unmatched_numbers"]}
        unmatched_numbers = [
            number for number in unmatched_numbers if number not in accepted or number in table_mismatches
        ]
        if any(check["status"] == "invalid" for check in derivation_checks):
            review_issues.append("invalid_derivation")
            add_action(f"Review explicit arithmetic declarations for claim {claim_id}.")
        if best_coverage >= 0.75:
            lexical_status = "supported"
        elif best_coverage >= 0.4:
            lexical_status = "weak"
        else:
            lexical_status = "unsupported"
        if unmatched_numbers and lexical_status == "supported":
            lexical_status = "weak"

        # Term overlap cannot tell "the board approved it" from "the board did not
        # approve it": the cue is a stopword and never reaches the coverage ratio.
        # Where the claim and its best-matching passage disagree on negation, the
        # packet is not complete, whatever the overlap says.
        affirmative, negative = source_index.conflicting_excerpts(claim["text"], valid_source_ids)
        if affirmative:
            lexical_status = "weak" if lexical_status == "supported" else lexical_status
            review_issues.append("explicit_evidence_conflict")
            add_action(_conflicting_excerpt_action(claim_id, affirmative, negative))
        polarity_conflict: list[str] = []
        if not affirmative and lexical_status == "supported" and best_source_id:
            polarity_conflict = source_index.polarity_conflicts(claim["text"], best_source_id)
            if polarity_conflict:
                lexical_status = "weak"

        consistency = consistency_issues(claim["text"], [sources[sid]["text"] for sid in valid_source_ids])
        if consistency:
            lexical_status = "weak" if lexical_status == "supported" else lexical_status
            review_issues.extend(consistency)
            if "lexical_support_bound_direction_mismatch" in consistency:
                add_action(
                    f"Review upper/lower bound direction against the closest source context for claim {claim_id}."
                )
            if "lexical_support_confusable_identifier" in consistency:
                add_action(f"Review distinct Cyrillic/Latin confusable identifier spelling in claim {claim_id}.")

        completion_unconfirmed = lexical_status == "supported" and source_index.completion_unconfirmed(
            claim["text"], valid_source_ids
        )
        if completion_unconfirmed:
            lexical_status = "weak"
            review_issues.append("lexical_support_completion_unconfirmed")
            add_action(
                f"Claim {claim_id} reports completion, but the matching text directs that action. "
                "Supply a dated record that confirms completion, or describe it as a directive."
            )

        if polarity_conflict:
            review_issues.append("lexical_support_polarity_mismatch")
            add_action(
                f"Claim {claim_id} and its closest sentence in source {best_source_id} "
                f"disagree on negation ({', '.join(polarity_conflict)}); confirm the claim "
                f"asserts what the source asserts."
            )
        elif lexical_status == "weak" and not affirmative and not completion_unconfirmed:
            review_issues.append("lexical_support_weak")
            add_action(f"Review the claim-to-source mapping for claim {claim_id}; lexical support is weak.")
        elif lexical_status == "unsupported" and valid_source_ids:
            review_issues.append("lexical_support_unsupported")
            add_action(f"Revise claim {claim_id} or supply a source whose text supports it.")
        if unmatched_numbers:
            review_issues.append("unmatched_numbers")
            add_action(
                f"Verify numeric value(s) in claim {claim_id}: "
                f"{', '.join(unmatched_numbers)} not supported by a relevant number-bearing sentence "
                "in its referenced sources."
            )

        if structural_issues:
            packet_status = "packet_incomplete"
        elif review_issues:
            packet_status = "source_review_required"
        else:
            packet_status = "packet_complete"
        counts[packet_status] += 1

        diagnostic_spans = {}
        if best_source_id and match.best_sentence:
            sentence_start = sources[best_source_id]["text"].find(match.best_sentence)
            if sentence_start >= 0:
                diagnostic_spans = {"start_char": sentence_start, "end_char": sentence_start + len(match.best_sentence)}
        results.append(
            {
                "claim_id": claim_id,
                "packet_status": packet_status,
                "referenced_source_ids": referenced_source_ids,
                "missing_source_ids": missing_source_ids,
                "quote_checks": quote_checks,
                "lexical_support": {
                    "status": lexical_status,
                    "coverage": round(best_coverage, 3),
                    "best_source_id": best_source_id,
                    "unmatched_numbers": unmatched_numbers,
                    **diagnostic_spans,
                    **({"table_checks": list(match.table_checks)} if match.table_checks else {}),
                },
                **({"derivation_checks": derivation_checks} if derivation_checks else {}),
                "issues": structural_issues + review_issues,
            }
        )

    if counts["packet_incomplete"]:
        packet_status = "packet_incomplete"
    elif counts["source_review_required"]:
        packet_status = "source_review_required"
    else:
        packet_status = "packet_complete"

    response: dict = {
        "packet_status": packet_status,
        "factuality_status": "not_assessed",
        "claim_count": len(results),
        "source_count": len(source_items),
        "counts": counts,
        "claims": results,
        "owner_actions": owner_actions,
        "human_review_required": True,
        "limitations": [
            "Packet completeness is not factual truth, source authority, compliance clearance, or authorization.",
            "Weighted lexical matching can miss valid paraphrases and can overstate support when terms overlap "
            "without entailment.",
            "Unicode tokenization includes conservative English and Russian inflection folding, but does not "
            "perform full morphology, translation, or cross-language entailment.",
            "No source discovery or live retrieval is performed; the caller controls the supplied source set.",
        ],
    }
    if request_json.get("derived_numbers"):
        response["limitations"].append(
            "Opt-in derivations check declared arithmetic and verbatim operands only, not whether entities, "
            "periods, units or the operation are appropriate. No rounding or unit conversion is inferred."
        )
    response_validation = _validate_json(response, "evidence-packet-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


def build_repair_prompt(request_json: dict, response_json: dict | None = None) -> str:
    """Generate structured instructions for an LLM agent to self-correct an evidence packet.

    Inspects validation errors and claim-level issues (missing sources, misquoted
    excerpts, unmatched numbers, polarity/negation mismatches, weak lexical support)
    and formats actionable revision guidance.
    """
    if response_json is None:
        check_result = check_evidence_packet(request_json)
        if not check_result.get("valid"):
            errors_str = "\n".join(f"- {err}" for err in check_result.get("errors", []))
            return (
                "# Evidence Packet Schema Repair Instructions\n\n"
                "The submitted evidence packet is invalid according to `evidence-packet-request.schema.json`.\n\n"
                "## Validation Errors\n"
                f"{errors_str}\n\n"
                "Please fix these structural errors and format the JSON strictly following the schema."
            )
        response_json = check_result.get("response") or {}

    packet_status = response_json.get("packet_status", "unknown")
    if packet_status == "packet_complete":
        return (
            "# Evidence Packet Status: Complete\n\n"
            "No deterministic repair flagged by the evidence-packet checks. "
            "Factuality was not assessed; human review is still required before relying on the claims."
        )

    claims_by_id = {c.get("claim_id"): c for c in request_json.get("claims", []) or []}
    claims_issues = response_json.get("claims", []) or []

    lines = [
        "# Evidence Packet Repair Instructions",
        "",
        f"Your evidence packet check returned status `{packet_status}`.",
        (
            "Please review the claim-specific diagnostics below and revise your packet "
            "to satisfy deterministic evidence verification."
        ),
        "",
        "## Claim Diagnostics",
    ]

    for item in claims_issues:
        c_status = item.get("packet_status", "packet_complete")
        if c_status == "packet_complete":
            continue

        cid = item.get("claim_id", "unknown")
        claim_data = claims_by_id.get(cid, {})
        claim_text = claim_data.get("text", "")
        issues = item.get("issues", [])
        lexical = item.get("lexical_support", {})

        lines.append(f"\n### Claim `{cid}`")
        if claim_text:
            lines.append(f'> "{claim_text}"')
        lines.append(f"- **Status**: `{c_status}`")

        for issue in issues:
            if issue == "no_source_reference":
                lines.append(
                    "- **Missing Reference**: The claim has no `source_ids`. "
                    "Attach at least one source ID from declared `sources`."
                )
            elif issue.startswith("missing_source:"):
                missing_sid = issue.split(":", 1)[1]
                lines.append(
                    f"- **Undeclared Source ID**: Referenced source `{missing_sid}` is not in `sources`. "
                    f"Supply its source text or update `source_ids`."
                )
            elif issue.startswith("quote_source_missing:"):
                missing_sid = issue.split(":", 1)[1]
                lines.append(
                    f"- **Quote Source Missing**: Quote references source `{missing_sid}`, "
                    f"which is missing from `sources`."
                )
            elif issue.startswith("quote_source_not_declared:"):
                undeclared_sid = issue.split(":", 1)[1]
                lines.append(
                    f"- **Quote Source Not Declared**: Quote cites source `{undeclared_sid}`, "
                    f"but `{undeclared_sid}` is not in `claim.source_ids`."
                )
            elif issue.startswith("quote_absent:"):
                absent_sid = issue.split(":", 1)[1]
                lines.append(
                    f"- **Misquoted / Absent Quote**: A quote attributed to source `{absent_sid}` "
                    f"was not found in the source text. Provide an exact verbatim excerpt "
                    f"(use `...` to omit intermediate words if needed) or remove the quote."
                )
            elif issue == "lexical_support_polarity_mismatch":
                lines.append(
                    "- **Negation / Polarity Conflict**: The claim and its matching source sentence "
                    "disagree on polarity (negation/denial cues). "
                    "Verify that the claim asserts what the source asserts."
                )
            elif issue == "lexical_support_completion_unconfirmed":
                lines.append(
                    "- **Completion Unconfirmed**: The matching text directs an action. "
                    "Cite a dated record of its completion, or describe it as a directive."
                )
            elif issue == "explicit_evidence_conflict":
                lines.append(
                    "- **Conflicting Excerpts**: Supplied excerpts assert and deny the same plainly stated "
                    "proposition. Compare their dates and scope before relying on the claim."
                )
            elif issue == "lexical_support_bound_direction_mismatch":
                lines.append("- **Bound Direction**: Review the upper/lower bound against its cited context.")
            elif issue == "lexical_support_confusable_identifier":
                lines.append("- **Confusable Spelling**: Review distinct Latin/Cyrillic identifier spellings.")
            elif issue == "unmatched_numbers":
                nums = lexical.get("unmatched_numbers", [])
                lines.append(
                    f"- **Unmatched Numbers / Figures**: Numeric token(s) {nums} appear in the claim "
                    f"but were not found in the cited source text. Ensure all numbers and stats match the source."
                )
            elif issue == "lexical_support_weak":
                cov = lexical.get("coverage", 0.0)
                lines.append(
                    f"- **Weak Lexical Support**: Lexical term overlap is only {int(cov * 100)}%. "
                    f"Use terminology and facts grounded in the cited source."
                )
            elif issue == "lexical_support_unsupported":
                lines.append(
                    "- **Unsupported Claim**: The claim terms have insufficient overlap with the cited source. "
                    "Revise the claim or cite a relevant source."
                )

    owner_actions = response_json.get("owner_actions", [])
    if owner_actions:
        lines.append("\n## Recommended Action Items")
        for i, action in enumerate(owner_actions, 1):
            lines.append(f"{i}. {action}")

    lines.append("\n## Expected Output Shape")
    lines.append(
        "Return the updated JSON conforming to `evidence-packet-request.schema.json` "
        "with resolved references, exact quotes, and grounded claims."
    )

    return "\n".join(lines)


def verify_claims(request_json: dict) -> dict:
    """Issue bounded factual verdicts from caller-supplied source records.

    This is deliberately separate from lexical grounding. It evaluates source
    freshness, authority, independence, conflicts, jurisdiction, and exact
    subject identifiers as of a declared date; it does not discover sources.
    """
    base = _validate_json(request_json, "claim-verification-request.schema.json")
    if not base.get("valid"):
        return {"implemented": True, "valid": False, "errors": base.get("errors", []), "response": None}

    evidence = {item["evidence_id"]: item for item in request_json["evidence"]}
    if len(evidence) != len(request_json["evidence"]):
        return {"implemented": True, "valid": False, "errors": ["duplicate evidence_id values"], "response": None}
    claim_ids = [item["claim_id"] for item in request_json["claims"]]
    if len(set(claim_ids)) != len(claim_ids):
        return {"implemented": True, "valid": False, "errors": ["duplicate claim_id values"], "response": None}

    readiness = request_json.get("readiness_profile") == power_readiness.PROFILE
    if readiness:
        errors = power_readiness.profile_errors(request_json)
        if errors:
            return {"implemented": True, "valid": False, "errors": errors, "response": None}

    try:
        as_of = date.fromisoformat(request_json["as_of"])
        retrieved_dates = {
            item["evidence_id"]: date.fromisoformat(item["retrieved_at"]) for item in request_json["evidence"]
        }
    except ValueError as exc:
        return {"implemented": True, "valid": False, "errors": [f"invalid ISO date: {exc}"], "response": None}
    results = []
    counts = {name: 0 for name in ("verified", "contradicted", "partially_supported", "unresolved", "not_verifiable")}
    actions = []
    for claim in request_json["claims"]:
        reasons: list[str] = []
        used: list[str] = []
        stale: list[str] = []
        excluded: list[dict] = []
        if claim["claim_kind"] != "world_fact":
            verdict = "not_verifiable"
            reasons.append(f"claim_kind={claim['claim_kind']} requires judgment or future observation")
        else:
            candidates = []
            for evidence_id in claim["evidence_ids"]:
                item = evidence.get(evidence_id)
                if item is None:
                    excluded.append({"evidence_id": evidence_id, "reason": "missing_evidence"})
                    continue
                age = (as_of - retrieved_dates[evidence_id]).days
                if age < 0:
                    excluded.append({"evidence_id": evidence_id, "reason": "retrieved_after_as_of"})
                    continue
                if age > claim["freshness_horizon_days"]:
                    stale.append(evidence_id)
                    continue
                claim_subjects = set(claim.get("subject_identifiers", []))
                evidence_subjects = set(item.get("subject_identifiers", []))
                if claim_subjects and not (claim_subjects & evidence_subjects):
                    excluded.append({"evidence_id": evidence_id, "reason": "subject_identity_mismatch"})
                    continue
                jurisdiction = claim.get("jurisdiction")
                if jurisdiction and jurisdiction not in item.get("jurisdictions", []):
                    excluded.append({"evidence_id": evidence_id, "reason": "jurisdiction_mismatch"})
                    continue
                if (
                    readiness
                    and claim["claim_id"] in power_readiness.CRITERIA
                    and item["stance"] == "supports"
                    and not power_readiness.relevant_support(item, claim["claim_id"])
                ):
                    excluded.append({"evidence_id": evidence_id, "reason": "readiness_document_kind_mismatch"})
                    continue
                candidates.append(item)
                used.append(evidence_id)

            authoritative = [i for i in candidates if i["source_class"] in {"authoritative_primary", "primary"}]
            support_groups = {i["source_group"] for i in authoritative if i["stance"] == "supports"}
            contradict_groups = {i["source_group"] for i in authoritative if i["stance"] == "contradicts"}
            if support_groups and contradict_groups:
                verdict = "unresolved"
                reasons.append("current authoritative sources conflict")
            elif contradict_groups:
                verdict = "contradicted"
                reasons.append("current authoritative evidence contradicts the claim")
            elif (
                readiness
                and claim["claim_id"] in power_readiness.CRITERIA
                and support_groups
                and not power_readiness.role_independence(
                    [i for i in authoritative if i["stance"] == "supports"], claim["claim_id"]
                )
            ):
                verdict = "partially_supported"
                reasons.append("required document and independent review roles are not supported by distinct groups")
            elif len(support_groups) >= claim["min_independent_sources"]:
                verdict = "verified"
                reasons.append("fresh independent authoritative support meets the declared threshold")
            elif support_groups:
                verdict = "partially_supported"
                reasons.append("authoritative support exists but does not meet the independence threshold")
            else:
                verdict = "unresolved"
                reasons.append("no fresh in-scope authoritative support or contradiction")
            if stale:
                reasons.append("one or more cited records are stale")
            if excluded:
                reasons.append("one or more cited records were excluded")

        counts[verdict] += 1
        if verdict != "verified":
            actions.append(f"Review claim {claim['claim_id']}: {reasons[0]}.")
        results.append(
            {
                "claim_id": claim["claim_id"],
                "verdict": verdict,
                "reasons": reasons,
                "used_evidence_ids": used,
                "stale_evidence_ids": stale,
                "excluded_evidence": excluded,
            }
        )

    response = {
        "as_of": request_json["as_of"],
        "verdict_basis": "supplied_evidence_as_of",
        "claim_count": len(results),
        "counts": counts,
        "results": results,
        "owner_actions": actions,
        "human_review_required": True,
        "limitations": [
            "No source discovery or live retrieval; completeness of the evidence set is the caller's responsibility.",
            "Identity matching uses exact caller-supplied identifiers; it is not entity resolution.",
            "A verified verdict means the declared evidence threshold is met "
            "as of the declared date, not absolute truth.",
        ],
        "provenance": _run_provenance(request_json, "claim-verification-response.schema.json"),
    }
    if readiness:
        response["readiness_screen"] = power_readiness.screen(results)
        response["limitations"].append(
            "The data-center profile checks caller-classified document types, identity and evidence thresholds only; "
            "it does not authenticate documents, calculate power or uptime, "
            "assess engineering safety, or grant approvals. "
            "Retrieval freshness is not the date of underlying evidence."
        )

    checked = _validate_json(response, "claim-verification-response.schema.json")
    return {
        "implemented": True,
        "valid": checked.get("valid"),
        "errors": checked.get("errors", []),
        "response": response,
    }


def _source_plan(category: str) -> dict:
    try:
        requirements = _load_manifest().get("source_acquisition", {}).get("requirements", {})
        if category not in requirements:
            return {
                "implemented": True,
                "category": category,
                "plan": None,
                "error": f"Unknown source category: {category}",
            }
        relative_path = requirements[category]
        return {
            "implemented": True,
            "category": category,
            "path": relative_path,
            "plan": _load_data_json(relative_path),
            "error": None,
        }
    except Exception as e:
        return {"implemented": True, "category": category, "plan": None, "error": str(e)}


SOURCE_COVERAGE_ALIASES = {
    "sanctions_list": [
        "sanctions list",
        "sdn list",
        "ofac",
        "eu consolidated list",
        "consolidated list",
        "designation list",
    ],
    "legal_text": ["legal", "legal text", "law", "regulation", "legal instrument"],
    "legal_or_policy_text": ["legal", "policy text", "legal text", "law", "regulation"],
    "legal_or_regulatory_text": ["legal", "regulatory text", "legal text", "law", "regulation"],
    "regulator_guidance": ["regulator", "guidance", "faq"],
    "license_or_general_authorization": ["license", "licence", "general authorization", "general licence"],
    "official_government_source": ["official", "government", "ministry"],
    "official_statement": ["official", "statement"],
    "company_filing": ["filing", "company filing"],
    "market_price_data": ["market", "price", "price data"],
    "technical_standard": ["technical", "standard"],
}


def _normalize_source_term(value: object) -> str:
    import re
    import unicodedata

    text = unicodedata.normalize("NFKC", str(value or "")).lower().replace("_", " ")
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _term_matches_text(term: str, text: str) -> bool:
    normalized = _normalize_source_term(term)
    if not normalized:
        return False
    if normalized in text:
        return True
    tokens = [token for token in normalized.split() if token not in {"or", "and"}]
    return bool(tokens) and all(token in text for token in tokens)


def _source_match_terms(required_source: str, source_text: str) -> list[str]:
    terms = [required_source] + SOURCE_COVERAGE_ALIASES.get(required_source, [])
    return [term for term in terms if _term_matches_text(term, source_text)]


def _source_text(source: dict) -> str:
    parts: list[str] = []
    for key in ["name", "url", "source_type", "freshness"]:
        if source.get(key):
            parts.append(str(source[key]))
    supports = source.get("supports") or []
    if isinstance(supports, list):
        parts.extend(str(value) for value in supports)
    return _normalize_source_term(" ".join(parts))


def _source_ref(source: dict, source_index: int) -> dict:
    return {
        "source_index": source_index,
        "evidence_id": source.get("evidence_id"),
        "name": source.get("name"),
        "url": source.get("url"),
        "source_type": source.get("source_type"),
    }


def _evidence_sources(evidence_json: dict) -> list[dict]:
    sources: list[dict] = []
    for claim in evidence_json.get("claims", []) or []:
        sources.extend(source for source in claim.get("sources", []) or [] if isinstance(source, dict))
    for key in ["sources", "evidence"]:
        sources.extend(source for source in evidence_json.get(key, []) or [] if isinstance(source, dict))
    return sources


_RESERVED_LINK_HOSTS = {"example.com", "example.org", "example.net", "localhost"}
_RESERVED_LINK_TLDS = (".example", ".test", ".invalid", ".localhost")
_LINK_PLACEHOLDER_TOKENS = {"tbd", "n/a", "na", "none", "xxx", "todo", "pending", "url"}


def _classify_source_url(url: str) -> str:
    """Classify a cited source URL by structural well-formedness.

    Returns ``well_formed``, ``illustrative`` (a documented placeholder host
    such as example.com — the repo's own example convention, not a defect), or
    ``malformed``. Structural lint only: it does not fetch the URL, verify that
    a page exists, perform live retrieval, or check content.
    """
    raw = (url or "").strip()
    if not raw or raw.lower() in _LINK_PLACEHOLDER_TOKENS:
        return "malformed"
    parsed = urlparse(raw)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return "malformed"
    host = (parsed.hostname or "").lower()
    if host in _RESERVED_LINK_HOSTS or host.endswith(_RESERVED_LINK_TLDS):
        return "illustrative"
    return "well_formed"


def _link_integrity(sources: list[dict]) -> Optional[dict]:
    """Observe-only structural lint of cited source URLs.

    Returns a diagnostic block only when at least one supplied source carries a
    malformed URL; returns ``None`` otherwise so callers omit the field and
    leave existing output byte-identical. Never fetches URLs, never performs
    live retrieval, and never changes a triage recommendation or evidence gap.
    """
    checked = 0
    well_formed = 0
    illustrative = 0
    flagged: list[dict] = []
    for source in sources:
        if not isinstance(source, dict):
            continue
        url = source.get("url")
        if not isinstance(url, str) or not url.strip():
            continue
        checked += 1
        verdict = _classify_source_url(url)
        if verdict == "well_formed":
            well_formed += 1
        elif verdict == "illustrative":
            illustrative += 1
        else:
            entry: dict = {"url": url, "reason": "url is not a well-formed http(s) link"}
            if isinstance(source.get("id"), str):
                entry["source_id"] = source["id"]
            if isinstance(source.get("source_type"), str):
                entry["source_type"] = source["source_type"]
            flagged.append(entry)
    if not flagged:
        return None
    return {
        "checked": checked,
        "well_formed": well_formed,
        "illustrative": illustrative,
        "flagged": flagged,
    }


def source_coverage(evidence_json: dict, category: Optional[str] = None) -> dict:
    """Diagnose whether an evidence pack covers a category's source plan.

    This is a source-plan coverage diagnostic, not schema validation and not
    factual verification.
    """
    category = category or evidence_json.get("source_category")
    if not category:
        return {
            "implemented": True,
            "category": None,
            "valid_category": False,
            "error": "Missing source category: pass category or set evidence_json.source_category",
        }

    plan_result = _source_plan(category)
    if plan_result.get("error"):
        return {
            "implemented": True,
            "category": category,
            "valid_category": False,
            "error": plan_result["error"],
        }

    plan = plan_result["plan"]
    required = plan.get("must_check", []) or []
    supporting = plan.get("supporting_sources", []) or []
    sources = _evidence_sources(evidence_json)
    combined_text = " ".join(part for part in (_source_text(source) for source in sources) if part)

    explicit_missing = evidence_json.get("required_but_missing_sources", []) or []
    explicit_missing_text = " ".join(_normalize_source_term(item) for item in explicit_missing)

    covered_required: list[str] = []
    missing_required: list[str] = []
    required_source_details: list[dict] = []
    for required_source in required:
        aliases = SOURCE_COVERAGE_ALIASES.get(required_source, [])
        is_explicitly_missing = _term_matches_text(required_source, explicit_missing_text) or any(
            _term_matches_text(alias, explicit_missing_text) for alias in aliases
        )
        matched_sources = []
        for source_index, source in enumerate(sources):
            matched_terms = _source_match_terms(required_source, _source_text(source))
            if matched_terms:
                matched_sources.append({**_source_ref(source, source_index), "matched_terms": matched_terms})
        is_covered = bool(matched_sources)
        if is_covered and not is_explicitly_missing:
            covered_required.append(required_source)
            status = "covered"
        else:
            missing_required.append(required_source)
            status = "explicitly_missing" if is_explicitly_missing else "missing"
        required_source_details.append(
            {
                "required_source": required_source,
                "status": status,
                "matched_sources": matched_sources,
            }
        )

    covered_supporting = [
        source
        for source in supporting
        if _term_matches_text(source, combined_text)
        or any(_term_matches_text(alias, combined_text) for alias in SOURCE_COVERAGE_ALIASES.get(source, []))
    ]
    coverage_pct = round((len(covered_required) / len(required)) * 100, 1) if required else 100.0

    return {
        "implemented": True,
        "category": category,
        "valid_category": True,
        "required_sources": required,
        "covered_required_sources": covered_required,
        "missing_required_sources": missing_required,
        "required_source_details": required_source_details,
        "supporting_sources_present": covered_supporting,
        "coverage_pct": coverage_pct,
        "source_count": len(sources),
        "explicit_missing_sources": explicit_missing,
        "strict_gate_passed": not missing_required,
        "note": (
            "Source-plan coverage diagnostic only. Does not validate factual truth, "
            "discover sources, or change base validate-evidence schema semantics."
        ),
        "error": None,
    }


def score_output(before_text: str, after_text: str) -> dict:
    """Score a before/after output pair with the marker rubric used by examples."""
    if not before_text.strip():
        return {"implemented": True, "score": None, "error": "before_text must not be empty"}
    if not after_text.strip():
        return {"implemented": True, "score": None, "error": "after_text must not be empty"}
    result = score_before_after(before_text, after_text)
    result["error"] = None
    return result


WEEKLY_DELTA_RULES: list[dict[str, Any]] = [
    {
        "id": "lender_follow_up",
        "workstream": "Financing / lenders",
        "keywords": ["lender", "bank", "financing", "follow-up", "follow up", "term sheet", "term-sheet"],
        "proves": "Financing workstream activity or lender interaction is present.",
        "does_not_prove": "Committed capital, term-sheet readiness, credit approval, or financial close.",
        "evidence_state": "activity-only",
        "claim_type": "financing",
        "unsafe_claim": "Financing is progressing well.",
        "evidence_required": (
            "Lender requirements checklist, term-sheet path, conditions precedent, and next evidence requested."
        ),
        "owner": "CFO / M&A",
    },
    {
        "id": "customer_interest",
        "workstream": "Demand / offtake",
        "keywords": ["loi", "letter of intent", "customer", "client", "offtake", "prepayment", "demand"],
        "proves": "A demand signal or customer interaction exists.",
        "does_not_prove": "Binding demand, volume, term, pricing, credit support, or budget-owner approval.",
        "evidence_state": "weak evidence",
        "claim_type": "demand",
        "unsafe_claim": "Demand is secured.",
        "evidence_required": (
            "Redacted customer evidence with volume, term, pricing logic, budget owner, and binding status."
        ),
        "owner": "Commercial / CFO",
    },
    {
        "id": "vendor_procurement",
        "workstream": "Procurement / RFP",
        "keywords": ["rfp", "proposal", "vendor", "integrator", "oem", "tco", "shortlist"],
        "proves": "Procurement workstream activity or vendor evidence is present.",
        "does_not_prove": "Comparable pricing, deliverability, warranty, service model, or restriction clearance.",
        "evidence_state": "partial",
        "claim_type": "procurement",
        "unsafe_claim": "Procurement is ready for shortlist.",
        "evidence_required": (
            "Comparable proposal matrix, TCO, delivery terms, warranties, service model, and restriction review."
        ),
        "owner": "Procurement / CTO",
    },
    {
        "id": "partner_jv",
        "workstream": "Vendor / partner diligence",
        "keywords": [
            "partner",
            "jv",
            "joint venture",
            "localization",
            "lower capex",
            "cheaper",
            "cost reduction",
        ],
        "proves": "A partner route or alternative structure was introduced.",
        "does_not_prove": "Deliverability, customer commitments, economics, references, or restriction clearance.",
        "evidence_state": "new weak evidence",
        "claim_type": "partner-diligence",
        "unsafe_claim": "The partner route improves economics or reduces CAPEX.",
        "evidence_required": (
            "Written offer, scope, exclusions, references, customer proof, TCO comparison, and restriction assumptions."
        ),
        "owner": "PMO / procurement",
    },
    {
        "id": "tax_customs",
        "workstream": "Tax / customs / incentives",
        "keywords": ["tax", "customs", "vat", "import duty", "incentive", "exemption", "offset"],
        "proves": "A tax, customs, or incentive workstream is active.",
        "does_not_prove": "Applicability, clearance, final treatment, or model-ready benefit.",
        "evidence_state": "unresolved",
        "claim_type": "tax-customs",
        "unsafe_claim": "Tax or customs treatment improves economics.",
        "evidence_required": (
            "Adviser-reviewed memo or official-source-backed applicability analysis plus model sensitivity."
        ),
        "owner": "Tax / legal",
    },
    {
        "id": "authority_governance",
        "workstream": "Governance / public authority",
        "keywords": [
            "public authority",
            "public-authority",
            "ministry",
            "government",
            "resolution",
            "regulator",
        ],
        "proves": "Governance or public-authority engagement is active.",
        "does_not_prove": "Approved framework, final mandate, or resolved regulatory position.",
        "evidence_state": "activity-only",
        "claim_type": "governance",
        "unsafe_claim": "Public-authority support is resolved.",
        "evidence_required": ("Approved decision log, final comments, signed mandate, or source-backed position."),
        "owner": "PMO / legal",
    },
    {
        "id": "risk_register",
        "workstream": "Risk register",
        "keywords": ["risk", "risk register", "mitigation", "contingency", "cost increase", "delay"],
        "proves": "A risk topic is visible.",
        "does_not_prove": "Risk ownership, mitigation, trigger, contingency, or committee-ready treatment.",
        "evidence_state": "partial",
        "claim_type": "risk",
        "unsafe_claim": "Project risks are mitigated.",
        "evidence_required": (
            "Owner, trigger, mitigation, deadline, contingency, and evidence required for each material risk."
        ),
        "owner": "PMO / risk owner",
    },
    {
        "id": "committee_readiness",
        "workstream": "Committee / FID readiness",
        "keywords": ["committee", "fid", "ready for", "board", "investment committee"],
        "proves": "A decision moment is being discussed.",
        "does_not_prove": "Decision readiness or evidence sufficiency.",
        "evidence_state": "decision-pressure",
        "claim_type": "decision-readiness",
        "unsafe_claim": "The project is ready for committee or FID approval.",
        "evidence_required": (
            "Completed owner-action table, source pack, unresolved-blocker list, and unsafe-claims review."
        ),
        "owner": "PMO / committee secretary",
    },
]


def _status_lines(status_text: str) -> list[str]:
    lines: list[str] = []
    for raw in status_text.splitlines():
        stripped = raw.strip(" \t-*•")
        if not stripped:
            continue
        lowered = stripped.lower()
        if "this input is synthetic" in lowered or "not based on a real project" in lowered:
            continue
        if len(stripped) > 220:
            parts = re.split(r"(?<=[.!?])\s+", stripped)
            lines.extend(part.strip() for part in parts if part.strip())
        else:
            lines.append(stripped)
    if not lines and status_text.strip():
        lines = [part.strip() for part in re.split(r"(?<=[.!?])\s+", status_text.strip()) if part.strip()]
    return lines


def _line_matches_rule(line: str, rule: dict) -> bool:
    lowered = line.lower()
    return any(keyword in lowered for keyword in rule["keywords"])


def _weekly_delta_bucket(matched_rule_ids: set[str], missing_required_sources: list[str]) -> tuple[str, str]:
    if not matched_rule_ids:
        return "unclear_due_to_missing_evidence", "insufficient_redacted_evidence"
    if {"committee_readiness", "customer_interest", "lender_follow_up"} <= matched_rule_ids:
        return "unclear_due_to_missing_evidence", "escalate_before_committee"
    if "committee_readiness" in matched_rule_ids:
        return "unclear_due_to_missing_evidence", "escalate_before_committee"
    if "vendor_procurement" in matched_rule_ids and (
        "customer_interest" in matched_rule_ids or "partner_jv" in matched_rule_ids
    ):
        return "improved", "escalate_before_RFP_shortlist"
    if missing_required_sources:
        return "unchanged", "not_decision_ready"
    return "improved", "ready_for_human_review"


def _render_weekly_delta_markdown(payload: dict) -> str:
    def table(headers: list[str], rows: list[list[str]]) -> str:
        out = ["| " + " | ".join(headers) + " |", "| " + " | ".join("---" for _ in headers) + " |"]
        for row in rows:
            out.append("| " + " | ".join(str(cell).replace("\n", " ") for cell in row) + " |")
        return "\n".join(out)

    rows = payload["status_to_evidence"]
    claims = payload["new_claims"]
    actions = payload["owner_actions"]
    unsafe = payload["unsafe_to_repeat_claims"]

    parts = [
        "# Weekly Status Decision-Readiness Delta",
        "",
        f"Project alias: {payload['project_alias']}",
        f"Decision moment: {payload['decision_moment']}",
        f"Source category: {payload['category']}",
        f"Readiness delta: `{payload['readiness_delta']}`",
        f"Next decision route: `{payload['next_decision_route']}`",
        "",
        "Boundary: evidence-readiness only. Not legal, compliance, procurement, tax, customs, financial, "
        "sanctions, export-control, or investment advice. Does not verify factual truth.",
        "",
        "## Status-To-Evidence Conversion",
        "",
        table(
            ["Status update", "What it proves", "What it does not prove", "Evidence state"],
            [[row["status_update"], row["proves"], row["does_not_prove"], row["evidence_state"]] for row in rows[:12]]
            or [["No matching status phrases found.", "Input was received.", "Decision readiness.", "insufficient"]],
        ),
        "",
        "## New Claims Introduced",
        "",
        table(
            ["Claim", "Claim type", "Evidence present", "Evidence gap", "Readiness"],
            [
                [
                    claim["claim"],
                    claim["claim_type"],
                    claim["evidence_present"],
                    claim["evidence_gap"],
                    claim["readiness"],
                ]
                for claim in claims
            ]
            or [
                [
                    "No claim candidates detected.",
                    "unknown",
                    "status text",
                    "manual review required",
                    "not assessable",
                ]
            ],
        ),
        "",
        "## Unsafe-To-Repeat Claims",
        "",
        table(
            ["Claim", "Why unsafe", "Evidence required before reuse", "Owner"],
            [
                [item["claim"], item["why_unsafe"], item["evidence_required_before_reuse"], item["owner"]]
                for item in unsafe
            ]
            or [["No unsafe claim pattern detected.", "Manual review still required.", "Source pack.", "PMO"]],
        ),
        "",
        "## Owner Actions",
        "",
        table(
            ["Priority", "Owner", "Action", "Evidence output expected"],
            [[item["priority"], item["owner"], item["action"], item["evidence_output_expected"]] for item in actions],
        ),
        "",
        "## Source-Plan Gaps",
        "",
    ]
    if payload["missing_required_sources"]:
        parts.extend(f"- {source}" for source in payload["missing_required_sources"])
    else:
        parts.append("- No source-plan gaps detected by this deterministic pass.")
    parts.extend(
        [
            "",
            "## Notes",
            "",
            "- Deterministic pass: keyword-based status-to-evidence conversion, not full semantic analysis.",
            "- Use this as a reviewer scaffold before committee, lender, RFP, or FID decisions.",
            "- Replace aliases and source IDs only inside private workflows; "
            "public examples must remain synthetic or redacted.",
        ]
    )
    return "\n".join(parts)


def weekly_status_delta(
    status_text: str,
    category: str = "ai-infrastructure-bankability",
    project_alias: str = "ProjectCo",
    decision_moment: str = "committee review",
    source_type: str = "weekly status",
) -> dict:
    """Convert a redacted weekly/status note into a decision-readiness scaffold.

    Deterministic and stateless. It does not call an LLM, verify factual truth,
    or decide whether the project should proceed.
    """
    if not status_text.strip():
        return {"implemented": True, "valid": False, "error": "status_text must not be empty"}

    plan_result = _source_plan(category)
    if plan_result.get("error"):
        return {"implemented": True, "valid": False, "error": plan_result["error"]}
    plan = plan_result["plan"]

    status_rows: list[dict] = []
    claims_by_rule: dict[str, dict] = {}
    unsafe_by_rule: dict[str, dict] = {}
    matched_rule_ids: set[str] = set()

    for line in _status_lines(status_text):
        for rule in WEEKLY_DELTA_RULES:
            if not _line_matches_rule(line, rule):
                continue
            matched_rule_ids.add(rule["id"])
            status_rows.append(
                {
                    "status_update": line,
                    "rule_id": rule["id"],
                    "workstream": rule["workstream"],
                    "proves": rule["proves"],
                    "does_not_prove": rule["does_not_prove"],
                    "evidence_state": rule["evidence_state"],
                }
            )
            claims_by_rule.setdefault(
                rule["id"],
                {
                    "claim": rule["unsafe_claim"],
                    "claim_type": rule["claim_type"],
                    "evidence_present": f"{source_type} phrase matched: {rule['id']}",
                    "evidence_gap": rule["evidence_required"],
                    "risk_if_repeated": rule["does_not_prove"],
                    "readiness": "weak" if rule["evidence_state"] != "missing" else "missing",
                    "owner": rule["owner"],
                },
            )
            unsafe_by_rule.setdefault(
                rule["id"],
                {
                    "claim": rule["unsafe_claim"],
                    "why_unsafe": rule["does_not_prove"],
                    "evidence_required_before_reuse": rule["evidence_required"],
                    "owner": rule["owner"],
                },
            )

    detected_source_terms = {
        "lender_follow_up": "financing_or_lender_requirements",
        "vendor_procurement": "procurement_or_rfp",
        "partner_jv": "vendor_oem_integrator_delivery_evidence",
        "customer_interest": "demand_or_offtake_evidence",
        "tax_customs": "tax_customs_incentives",
        "authority_governance": "project_mandate_or_decision_moment",
        "risk_register": "risk_register",
    }
    covered_required = sorted(
        {
            detected_source_terms[rule_id]
            for rule_id in matched_rule_ids
            if rule_id in detected_source_terms and detected_source_terms[rule_id] in (plan.get("must_check", []) or [])
        }
    )
    missing_required = [source for source in (plan.get("must_check", []) or []) if source not in covered_required]
    readiness_delta, next_route = _weekly_delta_bucket(matched_rule_ids, missing_required)

    owner_actions = []
    for rule in WEEKLY_DELTA_RULES:
        if rule["id"] not in matched_rule_ids:
            continue
        owner_actions.append(
            {
                "priority": (
                    "P0" if rule["id"] in {"customer_interest", "tax_customs", "committee_readiness"} else "P1"
                ),
                "owner": rule["owner"],
                "action": f"Convert {rule['workstream']} status into source-backed evidence.",
                "evidence_output_expected": rule["evidence_required"],
            }
        )
    if not owner_actions:
        owner_actions.append(
            {
                "priority": "P0",
                "owner": "PMO",
                "action": "Reformat the status note with explicit workstreams, source IDs, and owner actions.",
                "evidence_output_expected": (
                    "Redacted source pack with claim, source, support level, evidence gap, and owner."
                ),
            }
        )

    payload = {
        "implemented": True,
        "valid": True,
        "error": None,
        "project_alias": project_alias,
        "decision_moment": decision_moment,
        "source_type": source_type,
        "category": category,
        "readiness_delta": readiness_delta,
        "next_decision_route": next_route,
        "status_to_evidence": status_rows,
        "new_claims": list(claims_by_rule.values()),
        "unsafe_to_repeat_claims": list(unsafe_by_rule.values()),
        "owner_actions": owner_actions,
        "covered_required_sources": covered_required,
        "missing_required_sources": missing_required,
        "source_plan_red_flags": plan.get("red_flags", []),
        "note": (
            "Deterministic evidence-readiness scaffold only. Does not verify factual truth, "
            "discover sources, or provide legal/compliance/procurement/tax/financial advice."
        ),
    }
    payload["markdown"] = _render_weekly_delta_markdown(payload)
    return payload


def _dated_source_ledger(request_json: dict) -> EvidenceLedger:
    """Accumulate caller-supplied dated sources before response assembly."""

    ledger = EvidenceLedger()
    records = request_json.get("dated_sources", [])
    review = review_source_records(records)
    invalid_indices = {issue["source_index"] for issue in review["issues"]}
    for index, source in enumerate(records):
        if not isinstance(source, dict) or index in invalid_indices:
            continue
        source_type = source.get("source_type")
        if isinstance(source_type, str):
            ledger.add_reference(
                str(source.get("id") or source_type),
                source_type=source_type,
                title=str(source.get("title") or ""),
                locator=str(source.get("url") or ""),
                metadata={
                    key: source[key]
                    for key in ("date", "source_type")
                    if key in source and source[key] not in ("", None)
                },
            )
    return ledger


def _supplied_source_types_from_ledger(source_ledger: EvidenceLedger) -> list[str]:
    source_types: list[str] = []
    for source in source_ledger.normalized_references():
        source_type = source.get("source_type")
        if isinstance(source_type, str):
            source_types.append(source_type)
    return list(dict.fromkeys(source_types))


def _supplied_source_types(request_json: dict) -> list[str]:
    return _supplied_source_types_from_ledger(_dated_source_ledger(request_json))


def _received_source_dates_from_ledger(source_ledger: EvidenceLedger) -> dict[str, str]:
    received_dates: dict[str, str] = {}
    for source in source_ledger.normalized_references():
        source_type = source.get("source_type")
        metadata = source.get("metadata") or {}
        date = metadata.get("date") if isinstance(metadata, dict) else None
        if (
            isinstance(source_type, str)
            and isinstance(date, str)
            and (source_type not in received_dates or date < received_dates[source_type])
        ):
            received_dates[source_type] = date
    return received_dates


def _evidence_gap_for_source(source_type: str) -> str:
    gaps = {
        "counterparty_registry_extract": "No counterparty registry extract supplied.",
        "beneficial_ownership_source": "No beneficial ownership source supplied.",
        "sanctions_list_extract": "No sanctions screening result supplied.",
        "customs_or_regulatory_source": "No customs or regulatory source supplied.",
        "insurance_clause_or_underwriter_note": "No insurance clause or underwriter note supplied.",
        "vessel_or_carrier_history": "No carrier, vessel, or rail-operator history supplied.",
    }
    return gaps.get(source_type, f"No {source_type} supplied.")


def _middle_corridor_triage_recommendation(request_json: dict, missing_sources: list[str]) -> str:
    if not request_json.get("dated_sources"):
        return "insufficient_information"
    if not missing_sources:
        return "ready_for_human_review"
    if request_json.get("decision_stage") == "pre_signature":
        return "escalate_before_signature"
    if request_json.get("decision_stage") == "pre_shipment":
        return "escalate_before_shipment"
    return "not_decision_ready"


def _middle_corridor_risk_signal(request_json: dict, missing_sources: list[str]) -> str:
    if not request_json.get("dated_sources"):
        return "unknown"
    if len(missing_sources) >= 4:
        return "medium_high"
    if missing_sources:
        return "medium"
    return "unknown"


def _middle_corridor_readiness(request_json: dict, supplied_sources: list[str]) -> tuple[int, str]:
    if not request_json.get("dated_sources") or not supplied_sources:
        return 0, "insufficient_information"

    required_present = len(
        [source_type for source_type in MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO if source_type in supplied_sources]
    )
    context_present = len(
        [source_type for source_type in MIDDLE_CORRIDOR_READINESS_CONTEXT if source_type in supplied_sources]
    )
    score = min(
        100,
        round(
            10
            + (required_present / len(MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO)) * 70
            + (context_present / len(MIDDLE_CORRIDOR_READINESS_CONTEXT)) * 20
        ),
    )
    if score >= 85 and required_present == len(MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO):
        return score, "review_ready"
    if score >= 50:
        return score, "partial"
    return score, "not_decision_ready"


def _middle_corridor_operational_decision(
    request_json: dict, triage_recommendation: str, risk_signal: str, readiness_score: int
) -> dict:
    """Logistics/ops-facing booking decision derived from the readiness score, risk signal, and stage.

    Restates the existing triage as the booking verb a forwarder/ops reader needs (quote, hold, or
    escalate?). Triage routing only - not clearance, approval, a sanctions determination, or advice.
    Incomplete required evidence routes to hold or escalation. Complete dossiers still
    require human sign-off before any commercial action.
    """
    gate = {
        "pre_signature": "quote / sign the booking",
        "pre_shipment": "accept the booking and release for loading",
        "in_transit": "let the shipment continue",
        "post_incident": "clear the shipment post-incident",
        "committee_review": "take the committee decision",
    }.get(request_json.get("decision_stage", ""), "take the next commercial step")
    if "escalate" in triage_recommendation or "high" in risk_signal:
        decision = "escalate"
        rationale = f"Route to compliance or legal before you {gate}."
    elif triage_recommendation != "ready_for_human_review" or readiness_score < 40:
        decision = "hold"
        rationale = f"Do not {gate} yet; request the missing evidence first."
    elif readiness_score < 70:
        decision = "proceed_with_conditions"
        rationale = f"Only {gate} after the evidence gaps are closed and assigned an owner."
    else:
        decision = "proceed"
        rationale = f"Evidence set looks complete; you may {gate}, subject to human sign-off."
    return {"decision": decision, "applies_to": gate, "rationale": rationale}


# Sanctions-relevant / high-risk jurisdictions for presence-flagging per ADR 0015.
# This is an escalation flag (route to human review), NOT a designation or legal
# conclusion. Comprehensively or sectorally sanctioned jurisdictions whose presence
# in a Middle Corridor counterparty set is a near-automatic human-review trigger.
# Lowercased; matched as substring against the counterparty jurisdiction field.
HIGH_RISK_JURISDICTIONS = {
    "russia": "Russia",
    "russian federation": "Russia",
    "belarus": "Belarus",
    "iran": "Iran",
    "north korea": "North Korea",
    "dprk": "North Korea",
    "syria": "Syria",
    "crimea": "Crimea",
    "donetsk": "Donetsk (non-government-controlled)",
    "luhansk": "Luhansk (non-government-controlled)",
}


# Re-export / circumvention-watch jurisdictions (ADR 0015 follow-up).
# These are NOT comprehensively or sectorally sanctioned. Their presence in a
# Middle Corridor counterparty set is a re-export / diversion watch item — verify
# end-use and onward destination — distinct from HIGH_RISK_JURISDICTIONS above and
# carrying a deliberately softer flag. Seeded with the most frequently cited
# parallel-import / transshipment corridors for sanctioned-origin goods.
# Lowercased; matched as substring against the counterparty jurisdiction field.
CIRCUMVENTION_WATCH_JURISDICTIONS = {
    "armenia": "Armenia",
    "georgia": "Georgia",
    "kyrgyzstan": "Kyrgyzstan",
    "uzbekistan": "Uzbekistan",
    "turkey": "Turkey",
    "turkiye": "Turkey",
    "united arab emirates": "United Arab Emirates",
    "uae": "United Arab Emirates",
}

# Jurisdictions where the EU has ACTUALLY activated its country-level
# anti-circumvention tool (Art. 12i-style country listing), as opposed to the
# broader circumvention-watch set above. Kyrgyzstan is the first activation, in
# the 20th sanctions package (2026-04): specific item categories (metalworking /
# CNC machining centres, telecom equipment) are restricted to the country to
# prevent onward re-export to Russia, and several regional financial institutions
# were transaction-banned in the same package. Sharper than circumvention-watch
# because a country-level restriction plus regional FI designations is live.
# Presence-flagging only; not a sanctions determination. Lowercased; substring
# match against the counterparty jurisdiction field.
COUNTRY_LEVEL_ANTI_CIRCUMVENTION = {
    "kyrgyzstan": "Kyrgyzstan",
}

# OFAC FAQ 1148 / 1151 named sectors of the Russian Federation economy. A
# counterparty operating in any of these (other than "other") is an FFI
# sanctions-exposure point under EO 14024 as amended by EO 14114. Presence-
# flagging based on the counterparty's declared sector(s); not a sanctions
# determination.
NAMED_SECTORS = {
    "technology": "technology",
    "defense_and_related_materiel": "defense and related materiel",
    "construction": "construction",
    "aerospace": "aerospace",
    "manufacturing": "manufacturing",
}

# Cutoff date for the OFAC FFI advisory "newly formed" red flag. Russia's
# further invasion of Ukraine on 2022-02-24 marked the start of the
# transshipment-hub pattern flagged in the advisory ("EXAMPLE OF HIGHER RISK
# CUSTOMER: A microelectronics exporter formed in March 2022 located in a
# high-risk jurisdiction"). Presence-flagging only; not a sanctions
# determination.
NEWLY_FORMED_COUNTERPARTY_CUTOFF = "2022-02-24"

# Additional transshipment-hub jurisdictions for the OFAC FFI advisory
# newly-formed red flag, drawn from the third-country hubs named across U.S.
# Treasury / BIS / partner advisories on Russia sanctions evasion (Miller &
# Chevalier and FPRI cite Kazakhstan, China, Hong Kong, and Cyprus as common
# transshipment points beyond the circumvention-watch list above). Used only
# by _newly_formed_counterparties, deliberately disjoint from HIGH_RISK and
# CIRCUMVENTION_WATCH so the existing presence / diversion flags are
# unaffected. Lowercased; substring match against counterparty jurisdiction.
TRANSSHIPMENT_HUB_JURISDICTIONS = {
    "kazakhstan": "Kazakhstan",
    "china": "China",
    "hong kong": "Hong Kong",
    "cyprus": "Cyprus",
}

# Deceptive-shipping-practice (DSP) indicators a maritime-leg sanctions review
# checks for, drawn from OFAC maritime guidance. Surfaced as a verification
# checklist when vessel / carrier history is not yet supplied. This is an
# evidence-gap checklist routed to human review — NOT vessel adjudication, AIS
# analysis, live retrieval, or insurance advice (ADR 0015 boundary).
VESSEL_DUE_DILIGENCE_INDICATORS = [
    "AIS continuity: check for extended transmission gaps or disablement over the voyage.",
    "Vessel identity consistency: check for MMSI / name / IMO manipulation or misclassification.",
    "Certificate-of-origin integrity: confirm shipping documents match declared cargo origin and destination.",
    "Ship-to-ship transfer history: check for undisclosed STS transfers along the route.",
    "Flag history: check for recent flag changes or registration with a high-risk registry.",
]

REEXPORT_CONTROL_INDICATORS = [
    "End-user statement: obtain a signed end-user / end-use statement naming the ultimate consignee.",
    "No-re-export clause: confirm the counterparty accepts a no-re-export / no-diversion contract clause.",
    "End-use consistency: check the stated end-use is consistent with the cargo type and the ordering party.",
    "Onward destination: confirm disclosure of any onward destination beyond the first delivery point.",
    "Order-vs-destination match: flag a stated end-user in a different country from the order origin.",
]

SOURCE_OF_FUNDS_INDICATORS = [
    "Source of funds: obtain evidence of the funds used for this deal (bank statement, loan or sale proceeds).",
    "Source of wealth: obtain evidence of the counterparty's overall wealth origin (business, prior trade).",
    "Consistency: check the declared source of funds fits the counterparty profile and the deal size.",
    "Payer match: confirm the paying entity and account match the contracting counterparty.",
    "Funds-jurisdiction flag: flag funds routed through a high-risk or sanctions-relevant jurisdiction.",
]

PEP_SCREENING_INDICATORS = [
    "PEP screening: screen each counterparty and its beneficial owners against PEP lists.",
    "Family and close associates: extend screening to immediate family and known close associates.",
    "Senior-management approval: confirm sign-off where a PEP relationship is identified.",
    "Source of funds/wealth: apply enhanced SOF/SOW checks for any identified PEP.",
    "Ongoing monitoring: apply enhanced monitoring for the duration of any PEP relationship.",
]

FRONT_COMPANY_INDICATORS = [
    "Business substance: confirm the counterparty is a real operating business, not a recently formed shell.",
    "Web and registry footprint: check for a verifiable web presence and a registry record that predates the deal.",
    "Address integrity: flag an address shared with multiple unrelated companies or with a sanctioned entity.",
    "Line-of-business fit: confirm the goods or service fit the counterparty's stated line of business.",
    "Representation: flag contact only via an intermediary with broad power of attorney, principals unavailable.",
]

# Middle Corridor connections that carry elevated sanctions-program exposure
# (OFAC Iran and Russia programs; sanctioned Caspian ports, operators, or
# vessels). Surfaced as a standing route-screening checklist. Presence-flagging
# routed to human review — NOT a sanctions determination, live screening, or
# legal advice (ADR 0015 boundary).
MIDDLE_CORRIDOR_SANCTIONS_EXPOSED_CONNECTIONS = [
    "Iran transit legs (Rasht-Astara rail, Bandar Abbas / Chabahar sea): screen for OFAC Iran-program exposure.",
    "Russia Northern Corridor overlaps (Russian rail or territory as a leg or fallback): screen for diversion.",
    "Sanctioned Caspian ports, operators, or flagged vessels: screen operator and vessel against designations.",
    "Onward connection into a sanctions-relevant jurisdiction: confirm ultimate consignee and destination first.",
]

# Substring triggers that presence-flag a sanctions-exposed segment named in the
# free-text route. Match on the declared route string only — presence-flagging,
# not adjudication or live screening (ADR 0015 boundary).
MIDDLE_CORRIDOR_SANCTIONS_EXPOSED_ROUTE_TERMS = [
    ("rasht", "Rasht-Astara (Iran) leg"),
    ("astara", "Rasht-Astara (Iran) leg"),
    ("bandar abbas", "Bandar Abbas (Iran) leg"),
    ("chabahar", "Chabahar (Iran) leg"),
    ("iran", "Iran transit leg"),
    ("northern corridor", "Russia Northern Corridor overlap"),
    ("russia", "Russia Northern Corridor overlap"),
    ("russian", "Russia Northern Corridor overlap"),
]

# Substring triggers that presence-flag a potential dual-use / export-controlled
# item named in the free-text cargo. Match on the
# declared cargo string only, including generic electronics as a review lead,
# not a CHPL membership finding — presence-flagging routed to human review, NOT an
# export-control classification, licensing determination, or live screening. This
# is the cargo-string dual-use flag deferred in ADR 0015, on the allowed side of
# its boundary.
MIDDLE_CORRIDOR_DUAL_USE_CARGO_TERMS = [
    ("dual-use", "declared dual-use goods"),
    ("dual use", "declared dual-use goods"),
    ("electronics", "declared electronics"),
    ("microcontroller", "microcontrollers"),
    ("microprocessor", "microprocessors"),
    ("integrated circuit", "integrated circuits"),
    ("semiconductor", "semiconductors"),
    ("microelectronic", "microelectronics"),
    ("fpga", "FPGAs / programmable logic"),
    ("transceiver", "RF transceivers"),
    ("rf module", "RF modules"),
    ("rf amplifier", "RF amplifiers"),
    ("oscillator", "oscillators"),
    ("gnss", "GNSS / navigation modules"),
    ("gps module", "GPS / navigation modules"),
    ("gyroscope", "gyroscopes / inertial sensors"),
    ("accelerometer", "accelerometers / inertial sensors"),
    ("inertial measurement", "inertial measurement units"),
    ("cnc", "CNC / machine tools"),
    ("machine tool", "machine tools"),
    ("ball bearing", "precision bearings"),
    ("uav", "UAV / drone components"),
    ("drone", "UAV / drone components"),
    ("thermal imaging", "thermal-imaging / night-vision optics"),
    ("night vision", "thermal-imaging / night-vision optics"),
    ("carbon fiber", "carbon-fibre materials"),
    ("carbon fibre", "carbon-fibre materials"),
]

# Customs-regime review items for the Middle Corridor: harmonized digital-customs
# transit (eTIR; adopted by Organization of Turkic States members) versus
# unharmonized national permitting, which remains a recurring barrier to
# private-sector corridor use. Surfaced as evidence-gap review prompts — NOT
# customs, legal, or compliance advice (ADR 0015 boundary).
MIDDLE_CORRIDOR_CUSTOMS_HARMONIZATION_INDICATORS = [
    "Permitting clarity: confirm licenses and permits needed at each crossing; flag any unharmonized leg.",
    "Harmonized transit: check which crossings run under eTIR or another harmonized digital-customs regime.",
    "Document acceptance: confirm transit documents are accepted at all crossings without re-declaration.",
    "Tariff consistency: confirm cargo tariff classification and duties are consistent across corridor states.",
    "Customs-rule change watch: flag recent customs-rule or enforcement changes at any crossing on the route.",
    "Rail gauge-change points: confirm transloading and gauge-change handling and capacity at Khorgos / Altynkol "
    "and at the Caspian rail-ferry interchange (the corridor is rail-dominant, not maritime).",
    "Caspian dwell exposure: flag demurrage, wagon-detention, and ferry-slot risk at Aktau / Kuryk and onward "
    "Black Sea ports.",
]


def _matched_sanctions_exposed_segments(route_text: str) -> list[str]:
    """Presence-flag sanctions-exposed corridor segments named in the route text.

    Case-insensitive substring match on the declared route string only. Per ADR
    0015 this is presence-flagging routed to human review, NOT a sanctions
    determination, live screening, or legal advice.
    """
    text = (route_text or "").lower()
    matched: list[str] = []
    for term, label in MIDDLE_CORRIDOR_SANCTIONS_EXPOSED_ROUTE_TERMS:
        if term in text and label not in matched:
            matched.append(label)
    return matched


def _matched_dual_use_cargo_terms(cargo_text: str) -> list[str]:
    """Presence-flag potential dual-use / export-controlled items named in the cargo text.

    Case-insensitive substring match on the declared cargo string only. Per ADR 0015
    (cargo-string dual-use detection) this is presence-flagging routed to human review,
    NOT an export-control classification, licensing determination, or live screening.
    """
    text = (cargo_text or "").lower()
    matched: list[str] = []
    for term, label in MIDDLE_CORRIDOR_DUAL_USE_CARGO_TERMS:
        if term in text and label not in matched:
            matched.append(label)
    return matched


def _high_risk_jurisdiction_counterparties(request_json: dict) -> list[dict]:
    """Flag counterparties domiciled in a sanctions-relevant / high-risk jurisdiction.

    Per ADR 0015 this is presence-flagging, not adjudication: it surfaces that a
    counterparty's declared jurisdiction matches a known high-risk list and routes
    to human review. It does not determine that a sanction applies.
    """
    flagged: list[dict] = []
    for cp in request_json.get("counterparties", []) or []:
        if not isinstance(cp, dict):
            continue
        jurisdiction = cp.get("jurisdiction")
        if not isinstance(jurisdiction, str):
            continue
        lowered = jurisdiction.lower()
        for token, label in HIGH_RISK_JURISDICTIONS.items():
            if token in lowered:
                flagged.append(
                    {
                        "name": cp.get("name", "unnamed counterparty"),
                        "role": cp.get("role", "unknown"),
                        "jurisdiction": jurisdiction,
                        "matched": label,
                    }
                )
                break
    return flagged


def _circumvention_watch_counterparties(request_json: dict) -> list[dict]:
    """Flag counterparties in a re-export / circumvention-watch jurisdiction.

    Softer sibling of _high_risk_jurisdiction_counterparties: these jurisdictions
    are not comprehensively sanctioned, but their presence is a re-export /
    diversion watch item. Presence-flagging only, not adjudication.
    """
    flagged: list[dict] = []
    for cp in request_json.get("counterparties", []) or []:
        if not isinstance(cp, dict):
            continue
        jurisdiction = cp.get("jurisdiction")
        if not isinstance(jurisdiction, str):
            continue
        lowered = jurisdiction.lower()
        # A comprehensively high-risk jurisdiction takes precedence over the
        # softer watch flag; do not double-flag the same counterparty.
        if any(token in lowered for token in HIGH_RISK_JURISDICTIONS):
            continue
        for token, label in CIRCUMVENTION_WATCH_JURISDICTIONS.items():
            if token in lowered:
                flagged.append(
                    {
                        "name": cp.get("name", "unnamed counterparty"),
                        "role": cp.get("role", "unknown"),
                        "jurisdiction": jurisdiction,
                        "matched": label,
                    }
                )
                break
    return flagged


def _named_sector_counterparties(request_json: dict) -> list[dict]:
    """Flag counterparties operating in an OFAC-named sector (FAQ 1148 / 1151).

    Per OFAC, foreign financial institutions are exposed to sanctions under
    EO 14024 as amended by EO 14114 for facilitating transactions involving
    persons operating in the technology, defense and related materiel,
    construction, aerospace, or manufacturing sectors of the Russian
    Federation economy. This is presence-flagging based on the counterparty's
    declared sector(s); it does not adjudicate whether a sanction applies.
    """
    flagged: list[dict] = []
    for cp in request_json.get("counterparties", []) or []:
        if not isinstance(cp, dict):
            continue
        sectors = cp.get("specified_sectors") or []
        if not isinstance(sectors, list):
            continue
        named = [NAMED_SECTORS[s] for s in sectors if isinstance(s, str) and s in NAMED_SECTORS]
        if not named:
            continue
        flagged.append(
            {
                "name": cp.get("name", "unnamed counterparty"),
                "role": cp.get("role", "unknown"),
                "sectors": named,
            }
        )
    return flagged


def _newly_formed_counterparties(request_json: dict) -> list[dict]:
    """Flag counterparties newly formed on or after 2022-02-24 in a high-risk
    or circumvention-watch jurisdiction.

    Mirrors the OFAC FFI advisory red flag: "EXAMPLE OF HIGHER RISK CUSTOMER:
    A microelectronics exporter formed in March 2022 located in a high-risk
    jurisdiction". Presence-flagging only; not a sanctions determination.
    """
    flagged: list[dict] = []
    for cp in request_json.get("counterparties", []) or []:
        if not isinstance(cp, dict):
            continue
        date_of_formation = cp.get("date_of_formation")
        if not isinstance(date_of_formation, str) or date_of_formation < NEWLY_FORMED_COUNTERPARTY_CUTOFF:
            continue
        jurisdiction = cp.get("jurisdiction")
        if not isinstance(jurisdiction, str):
            continue
        lowered = jurisdiction.lower()
        matched_label = None
        for source in (HIGH_RISK_JURISDICTIONS, CIRCUMVENTION_WATCH_JURISDICTIONS, TRANSSHIPMENT_HUB_JURISDICTIONS):
            for token, label in source.items():
                if token in lowered:
                    matched_label = label
                    break
            if matched_label is not None:
                break
        if matched_label is None:
            continue
        flagged.append(
            {
                "name": cp.get("name", "unnamed counterparty"),
                "role": cp.get("role", "unknown"),
                "jurisdiction": jurisdiction,
                "date_of_formation": date_of_formation,
                "matched": matched_label,
            }
        )
    return flagged


def _middle_corridor_top_risks(
    missing_sources: list[str],
    high_risk_jurisdictions: bool = False,
    circumvention_watch: bool = False,
    named_sector_present: bool = False,
    newly_formed_present: bool = False,
    dual_use_present: bool = False,
) -> list[str]:
    risks = ["sanctions adjacency", "Caspian crossing capacity and draft exposure"]
    if high_risk_jurisdictions:
        risks.insert(0, "counterparty in a sanctions-relevant / high-risk jurisdiction")
    if dual_use_present:
        risks.insert(0, "cargo includes a potential dual-use / export-controlled item")
    if circumvention_watch:
        risks.append("counterparty in a re-export / circumvention-watch jurisdiction")
    if named_sector_present:
        risks.append("counterparty operates in an OFAC-named sector under EO 14024")
    if newly_formed_present:
        risks.append("counterparty newly formed in a transshipment-risk jurisdiction")
    if "customs_or_regulatory_source" in missing_sources:
        risks.append("customs and documentation uncertainty")
    if "insurance_clause_or_underwriter_note" in missing_sources:
        risks.append("insurance exclusions or coverage limitations")
    if "counterparty_registry_extract" in missing_sources or "beneficial_ownership_source" in missing_sources:
        risks.append("counterparty and ownership uncertainty")
    if "vessel_or_carrier_history" in missing_sources:
        risks.append("carrier / vessel / rail-operator history gap")
    return list(dict.fromkeys(risks))


def _middle_corridor_exposure_layers(
    missing_sources: list[str],
    high_risk_jurisdictions: bool = False,
    circumvention_watch: bool = False,
    named_sector_present: bool = False,
    newly_formed_present: bool = False,
) -> dict:
    """Decompose the risk picture into the two layers a practitioner separates:
    home-jurisdiction legal / documentation posture (not assessed here) versus
    foreign / secondary-sanctions exposure. Structural decomposition only; not a
    legal or sanctions determination.
    """
    domestic_legal_layer = [
        (
            "Home-jurisdiction legal and licensing posture not assessed here "
            "(this product does not verify export-control licensing or documentation); "
            "confirm with qualified review."
        )
    ]
    if "customs_or_regulatory_source" in missing_sources:
        domestic_legal_layer.append("No customs or regulatory source supplied to review documentation posture.")

    foreign_sanctions_exposure_layer = [
        "Secondary / extraterritorial sanctions adjacency present; exposure not adjudicated."
    ]
    if high_risk_jurisdictions:
        foreign_sanctions_exposure_layer.append(
            "Counterparty in a sanctions-relevant / high-risk jurisdiction — escalation flag, not a determination."
        )
    if circumvention_watch:
        foreign_sanctions_exposure_layer.append(
            "Counterparty in a re-export / circumvention-watch jurisdiction — verify end-use and onward destination."
        )
    if named_sector_present:
        foreign_sanctions_exposure_layer.append(
            "Counterparty operates in an OFAC-named sector (FAQ 1148 / 1151) — FFI sanctions-exposure flag under "
            "EO 14024 / EO 14114, not a determination."
        )
    if newly_formed_present:
        foreign_sanctions_exposure_layer.append(
            "Counterparty newly formed in a transshipment-risk jurisdiction (OFAC FFI advisory red flag) — "
            "escalation flag for human review, not a determination."
        )
    if "sanctions_list_extract" in missing_sources:
        foreign_sanctions_exposure_layer.append(
            "No sanctions screening result supplied to review listed-party exposure."
        )
    if "beneficial_ownership_source" in missing_sources:
        foreign_sanctions_exposure_layer.append(
            "No beneficial ownership source — indirect / ownership-based exposure cannot be reviewed; the "
            "OFAC/EU 50 Percent Rule (aggregate blocked-person ownership) is a human-review step the file is "
            "not yet ready for."
        )
    return {
        "domestic_legal_layer": domestic_legal_layer,
        "foreign_sanctions_exposure_layer": foreign_sanctions_exposure_layer,
    }


def _middle_corridor_counterparty_readiness(
    request_json: dict, supplied_sources: list[str], missing_sources: list[str], source_ledger: EvidenceLedger
) -> dict:
    """Outward-facing reframe of the same evidence-gap picture, for the party that must
    PRESENT a due-diligence dossier to a bank, insurer, or counterparty under enhanced
    due diligence -- not the internal analyst deciding whether to escalate.

    Derived entirely from the required-before-go contract and supplied sources. Reports
    dossier-completeness only; not clearance, approval, sanctions advice, or compliance advice.
    """
    required_total = len(MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO)
    outstanding = [s for s in missing_sources if s in MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO]
    missing_count = len(outstanding)
    supplied_count = required_total - missing_count
    if not request_json.get("dated_sources") or not supplied_sources:
        status = "insufficient_information"
    elif missing_count == 0:
        status = "complete_for_review"
    elif supplied_count > 0:
        status = "partial"
    else:
        status = "incomplete"
    # Per-document ledger: EDD guidance prescribes tracking each required item with the
    # date it was received (chain-of-custody / "date requested, date received" practice).
    # date_received is the earliest supplied dated_source of that type, when present.
    received_dates = _received_source_dates_from_ledger(source_ledger)
    document_ledger = []
    for source_type in MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO:
        entry = {
            "source_type": source_type,
            "status": "received" if source_type in supplied_sources else "missing",
        }
        if source_type in received_dates:
            entry["date_received"] = received_dates[source_type]
        document_ledger.append(entry)
    return {
        "status": status,
        "required_total": required_total,
        "supplied_count": supplied_count,
        "missing_count": missing_count,
        "outstanding_documents": outstanding,
        "document_ledger": document_ledger,
        "presentable_note": (
            "Dossier-completeness view for presenting enhanced-due-diligence evidence to a bank, "
            "insurer, or counterparty. Tracks completeness of the required-before-go evidence set only; "
            "it is not clearance, approval, a sanctions determination, or compliance advice. Human review "
            "is required before any commercial action."
        ),
    }


def _middle_corridor_assessment_summary(
    request_json: dict,
    triage_recommendation: str,
    risk_signal: str,
    readiness_score: int,
    missing_sources: list[str],
    flag_count: int,
) -> str:
    """Short plain-text rationale for why the deterministic status is what it is.

    Template text built from the same branches that set the status fields; no LLM and no new
    logic. It separates "evidence missing" from "threat found". Not clearance, approval, or advice.
    """
    required_total = len(MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO)
    readiness_note = f"Readiness {readiness_score}/100 measures evidence completeness only, not deal quality."
    if not request_json.get("dated_sources"):
        return (
            "No dated sources were supplied, so nothing can be assessed yet. "
            f"The status is {triage_recommendation} and the risk signal is {risk_signal}: that means not assessed, "
            f"not low risk. {readiness_note}"
        )
    outstanding = [s for s in missing_sources if s in MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO]
    missing_count = len(outstanding)
    supplied_count = required_total - missing_count
    if missing_count == 0:
        coverage = f"All {required_total} evidence types required before go were supplied."
    elif supplied_count == 0:
        coverage = (
            f"None of the {required_total} evidence types required before go were supplied, "
            "so every required check is still open."
        )
    else:
        coverage = (
            f"{supplied_count} of {required_total} evidence types required before go were supplied; "
            f"{missing_count} still open ({', '.join(outstanding)})."
        )
    routing = {
        "escalate_before_signature": (
            "Because the deal is at the pre-signature stage, this routes to escalation before signature."
        ),
        "escalate_before_shipment": (
            "Because the deal is at the pre-shipment stage, this routes to escalation before loading."
        ),
        "ready_for_human_review": "The required set is complete, so the file is ready for human review.",
        "not_decision_ready": (
            "The deal stage does not call for an escalation route, so the file stays not decision ready "
            "until the open checks close."
        ),
    }.get(triage_recommendation, f"The routing status is {triage_recommendation}.")
    if risk_signal == "medium_high":
        signal = (
            "The risk signal is medium_high because 4 or more required sources are missing: "
            "it reflects missing evidence, not a found threat."
        )
    elif risk_signal == "medium":
        signal = (
            "The risk signal is medium because some required sources are missing: "
            "it reflects missing evidence, not a found threat."
        )
    else:
        signal = (
            f"The risk signal is {risk_signal}: a complete evidence set does not by itself show " "that no risk exists."
        )
    parts = [coverage, routing, signal]
    if flag_count:
        parts.append(
            f"{flag_count} separate flag(s) are listed under limitations; they are escalation leads "
            "for human review, not determinations."
        )
    parts.append(readiness_note)
    return " ".join(parts)


def middle_corridor_deal_risk(request_json: dict) -> dict:
    """Build a structured Middle Corridor deal-risk response.

    This is pre-compliance evidence triage only. It does not perform live
    retrieval, factual-truth verification, or legal/compliance/sanctions advice.
    """
    request_failure = _validation_failure(_validate_json(request_json, "middle-corridor-deal-risk-request.schema.json"))
    if request_failure is not None:
        return request_failure

    source_ledger = _dated_source_ledger(request_json)
    supplied_sources = _supplied_source_types_from_ledger(source_ledger)
    missing_sources = [
        source_type for source_type in MIDDLE_CORRIDOR_REQUIRED_BEFORE_GO if source_type not in supplied_sources
    ]
    flagged_jurisdictions = _high_risk_jurisdiction_counterparties(request_json)
    flagged_circumvention = _circumvention_watch_counterparties(request_json)
    flagged_named_sectors = _named_sector_counterparties(request_json)
    flagged_newly_formed = _newly_formed_counterparties(request_json)
    readiness_score, readiness_label = _middle_corridor_readiness(request_json, supplied_sources)
    triage_recommendation = _middle_corridor_triage_recommendation(request_json, missing_sources)
    risk_signal = _middle_corridor_risk_signal(request_json, missing_sources)
    matched_sanctions_segments = _matched_sanctions_exposed_segments(request_json.get("route", ""))
    matched_dual_use = _matched_dual_use_cargo_terms(request_json.get("cargo", ""))
    response = {
        "triage_recommendation": triage_recommendation,
        "risk_signal": risk_signal,
        "decision_readiness_score": readiness_score,
        "decision_readiness_label": readiness_label,
        "operational_decision": _middle_corridor_operational_decision(
            request_json, triage_recommendation, risk_signal, readiness_score
        ),
        "route": request_json["route"],
        "cargo": request_json["cargo"],
        "counterparties": request_json["counterparties"],
        "supplied_sources": supplied_sources,
        "minimum_sources_before_go": missing_sources,
        "evidence_gaps": [_evidence_gap_for_source(source_type) for source_type in missing_sources],
        "top_risks": _middle_corridor_top_risks(
            missing_sources,
            bool(flagged_jurisdictions),
            bool(flagged_circumvention),
            bool(flagged_named_sectors),
            bool(flagged_newly_formed),
            bool(matched_dual_use),
        ),
        "exposure_layers": _middle_corridor_exposure_layers(
            missing_sources,
            bool(flagged_jurisdictions),
            bool(flagged_circumvention),
            bool(flagged_named_sectors),
            bool(flagged_newly_formed),
        ),
        "watch_next": [
            "new sanctions designations",
            "Caspian ferry-slot, tonnage, or draft notice",
            "port delays or operator notices",
            "customs rule or enforcement changes",
            "carrier or vessel history updates",
            "insurance term changes",
        ],
        "human_review_required": True,
        "not_advice_notice": NOT_ADVICE_NOTICE,
        "counterparty_readiness": _middle_corridor_counterparty_readiness(
            request_json, supplied_sources, missing_sources, source_ledger
        ),
        "route_sanctions_exposure_indicators": list(MIDDLE_CORRIDOR_SANCTIONS_EXPOSED_CONNECTIONS),
        "customs_harmonization_indicators": list(MIDDLE_CORRIDOR_CUSTOMS_HARMONIZATION_INDICATORS),
        "run_provenance": _run_provenance(request_json, "middle-corridor-deal-risk-response.schema.json"),
    }
    limitations: list[str] = []
    if flagged_jurisdictions:
        named = ", ".join(f"{c['name']} ({c['role']}, {c['jurisdiction']})" for c in flagged_jurisdictions)
        limitations.append(
            "One or more counterparties are domiciled in a sanctions-relevant / high-risk jurisdiction "
            f"({named}); this is an escalation flag for human review, not a sanctions determination. "
            "Confirm end-use, ownership, and applicable restrictions before any commercial action."
        )
    if flagged_circumvention:
        named_cw = ", ".join(f"{c['name']} ({c['role']}, {c['jurisdiction']})" for c in flagged_circumvention)
        limitations.append(
            "One or more counterparties are domiciled in a re-export / circumvention-watch jurisdiction "
            f"({named_cw}); this is a diversion watch item for human review, not a sanctions determination. "
            "Verify end-use and onward destination before any commercial action."
        )
    if flagged_named_sectors:
        named_ns = ", ".join(
            f"{c['name']} ({c['role']}, sectors: {'/'.join(c['sectors'])})" for c in flagged_named_sectors
        )
        limitations.append(
            "One or more counterparties operate in an OFAC-named sector of the Russian Federation economy "
            f"({named_ns}); this is an FFI sanctions-exposure escalation flag under EO 14024 as amended by "
            "EO 14114, not a sanctions determination. Confirm end-use and applicable restrictions before any "
            "commercial action."
        )
    if flagged_newly_formed:
        named_nf = ", ".join(
            f"{c['name']} ({c['role']}, {c['jurisdiction']}, formed {c['date_of_formation']})"
            for c in flagged_newly_formed
        )
        limitations.append(
            "One or more counterparties were newly formed in a transshipment-risk jurisdiction "
            f"({named_nf}); this matches an OFAC FFI advisory red-flag pattern and is an escalation flag for "
            "human review, not a sanctions determination."
        )
    if matched_sanctions_segments:
        named_seg = ", ".join(matched_sanctions_segments)
        limitations.append(
            "The declared route references one or more connections flagged as sanctions-exposed "
            f"({named_seg}); this is a route-screening escalation flag for human review, not a sanctions "
            "determination. Screen the specific connection, its operators, and any onward destination "
            "before any commercial action."
        )
    if matched_dual_use:
        named_du = ", ".join(matched_dual_use)
        limitations.append(
            "The declared cargo references one or more potential dual-use / export-controlled items "
            f"({named_du}); this keyword-based review lead does not establish Common High Priority List "
            "membership and is not a classification or licensing determination. Obtain an "
            "end-use / end-user statement and confirm export-control classification before any commercial "
            "action."
        )
    if matched_dual_use and "end_user_or_reexport_evidence" not in supplied_sources:
        limitations.append(
            "The file presents a potential dual-use / export-controlled cargo but no end-user / re-export "
            "evidence is on hand; obtain a signed end-user statement before signature. This is an "
            "evidence-readiness gap for human review, not a licensing determination."
        )
    if limitations:
        response["limitations"] = limitations
    response["assessment_summary"] = _middle_corridor_assessment_summary(
        request_json, triage_recommendation, risk_signal, readiness_score, missing_sources, len(limitations)
    )
    if matched_sanctions_segments:
        response["route_sanctions_matched_segments"] = list(matched_sanctions_segments)
    if "vessel_or_carrier_history" in missing_sources:
        response["vessel_due_diligence_indicators"] = list(VESSEL_DUE_DILIGENCE_INDICATORS)
    if matched_dual_use or "end_user_or_reexport_evidence" not in supplied_sources:
        response["reexport_control_indicators"] = list(REEXPORT_CONTROL_INDICATORS)
    if "source_of_funds_or_wealth_evidence" not in supplied_sources:
        response["source_of_funds_indicators"] = list(SOURCE_OF_FUNDS_INDICATORS)
    if "pep_screening_evidence" not in supplied_sources:
        response["pep_screening_indicators"] = list(PEP_SCREENING_INDICATORS)
    if "business_substance_evidence" not in supplied_sources:
        response["front_company_indicators"] = list(FRONT_COMPANY_INDICATORS)
    if "shipment_value" in request_json:
        response["shipment_value"] = request_json["shipment_value"]
    link_integrity = _link_integrity(request_json.get("dated_sources", []) or [])
    if link_integrity is not None:
        response["link_integrity"] = link_integrity

    response["source_record_review"] = review_source_records(request_json.get("dated_sources", []), date_required=True)
    response["readiness_contract"] = _profile_readiness_contract(
        "middle_corridor_deal_risk",
        response,
        status_field="decision_readiness_label",
        routing_field="triage_recommendation",
        signal_field="risk_signal",
    )

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="kazakhstan", request=request_json)
    response_validation = _validate_json(response, "middle-corridor-deal-risk-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


# ---------------------------------------------------------------------------
# Agentic interaction trust (vertical worker)
# ---------------------------------------------------------------------------


def _agentic_evidence_gap_for_source(source_type: str) -> str:
    gaps = {
        "agent_identity_claim": "No agent identity claim supplied.",
        "operator_or_principal_authorization": "No operator or principal authorization supplied.",
        "agent_card_or_manifest": "No agent card or signed manifest supplied.",
        "tool_scope_or_permission_evidence": "No tool-scope or permission evidence supplied.",
        "session_authentication_evidence": "No session authentication evidence supplied.",
        "action_intent_evidence": "No action-intent evidence supplied.",
        "transaction_or_target_action_evidence": "No transaction or target-action evidence supplied.",
        "provider_policy_or_allowlist": "No provider policy or allowlist record supplied.",
    }
    return gaps.get(source_type, f"No {source_type} supplied.")


def _agentic_trust_readiness(request_json: dict, supplied_sources: list[str]) -> tuple[int, str]:
    if not request_json.get("dated_sources") or not supplied_sources:
        return 0, "insufficient_information"

    required_present = len([s for s in AGENTIC_INTERACTION_TRUST_REQUIRED_BEFORE_ACTION if s in supplied_sources])
    context_present = len([s for s in AGENTIC_INTERACTION_TRUST_READINESS_CONTEXT if s in supplied_sources])
    score = min(
        100,
        round(
            10
            + (required_present / len(AGENTIC_INTERACTION_TRUST_REQUIRED_BEFORE_ACTION)) * 70
            + (context_present / len(AGENTIC_INTERACTION_TRUST_READINESS_CONTEXT)) * 20
        ),
    )
    if score >= 85:
        return score, "review_ready"
    if score >= 50:
        return score, "partial"
    return score, "not_decision_ready"


def _agentic_trust_signal(request_json: dict, supplied_sources: list[str], missing_sources: list[str]) -> str:
    if not request_json.get("dated_sources"):
        return "unknown"
    if any(s.get("source_type") == "fraud_or_account_takeover_signal" for s in request_json.get("dated_sources", [])):
        return "low"
    if "rate_limit_or_abuse_signal" in supplied_sources and len(missing_sources) >= 4:
        return "unknown"
    if len(missing_sources) >= 5:
        return "unknown"
    return "medium"


def _agentic_triage_recommendation(request_json: dict, supplied_sources: list[str], missing_sources: list[str]) -> str:
    if not request_json.get("dated_sources"):
        return "insufficient_information"
    if any(s.get("source_type") == "fraud_or_account_takeover_signal" for s in request_json.get("dated_sources", [])):
        return "block_until_verified"

    target_surface = request_json.get("target_surface")
    decision_stage = request_json.get("decision_stage")
    if not missing_sources:
        return "escalate_to_human_review"
    if target_surface in {"checkout", "auth_flow", "account"} and len(missing_sources) <= 4:
        return "require_step_up"
    if target_surface in {"a2a_endpoint", "mcp_tool"} or "rate_limit_or_abuse_signal" in supplied_sources:
        return "escalate_to_human_review"
    if decision_stage in {"policy_review", "committee_review"}:
        return "not_decision_ready"
    return "escalate_to_human_review"


def _agentic_top_risk_dimensions(
    request_json: dict, supplied_sources: list[str], missing_sources: list[str]
) -> list[str]:
    dims: list[str] = []
    target_surface = request_json.get("target_surface")
    if "operator_or_principal_authorization" in missing_sources:
        dims.append("delegated action authority is not evidenced")
    if "agent_card_or_manifest" in missing_sources:
        dims.append("agent identity is declared but not independently anchored")
    if "tool_scope_or_permission_evidence" in missing_sources:
        dims.append("requested tool or action scope is not evidenced")
    if "action_intent_evidence" in missing_sources:
        dims.append("action intent is not evidenced")
    if target_surface == "checkout":
        dims.append("checkout action may need step-up before completion")
    if target_surface in {"a2a_endpoint", "mcp_tool"}:
        dims.append("agent endpoint invocation requires capability-scope review")
    if "rate_limit_or_abuse_signal" in supplied_sources:
        dims.append("abuse or burst pattern requires review before continued access")
    if any(s.get("source_type") == "fraud_or_account_takeover_signal" for s in request_json.get("dated_sources", [])):
        dims.append("fraud or account-takeover signal requires verification before action")
    return list(dict.fromkeys(dims))


def agentic_interaction_trust(request_json: dict) -> dict:
    """Build a structured agentic interaction trust response.

    This is evidence-readiness triage for agent-mediated actions. It does not
    perform live retrieval, identity verification, fraud adjudication,
    cybersecurity monitoring, transaction authorization, or autonomous
    allow/block decisions.
    """
    request_failure = _validation_failure(_validate_json(request_json, "agentic-interaction-trust-request.schema.json"))
    if request_failure is not None:
        return request_failure

    supplied_sources = _supplied_source_types(request_json)
    missing_sources = [
        source_type
        for source_type in AGENTIC_INTERACTION_TRUST_REQUIRED_BEFORE_ACTION
        if source_type not in supplied_sources
    ]
    readiness_score, readiness_label = _agentic_trust_readiness(request_json, supplied_sources)
    response = {
        "triage_recommendation": _agentic_triage_recommendation(request_json, supplied_sources, missing_sources),
        "trust_signal": _agentic_trust_signal(request_json, supplied_sources, missing_sources),
        "decision_readiness_score": readiness_score,
        "decision_readiness_label": readiness_label,
        "actor": request_json["actor"],
        "target_surface": request_json["target_surface"],
        "requested_action": request_json["requested_action"],
        "supplied_sources": supplied_sources,
        "minimum_sources_before_action": missing_sources,
        "evidence_gaps": [_agentic_evidence_gap_for_source(source_type) for source_type in missing_sources],
        "top_risk_dimensions": _agentic_top_risk_dimensions(request_json, supplied_sources, missing_sources),
        "watch_next": [
            "agent identity spoofing pattern",
            "unexpected tool-scope expansion",
            "checkout or transaction anomaly",
            "account takeover signal",
            "rate-limit or scraping burst",
            "provider allowlist or policy change",
            "mcp or a2a endpoint metadata change",
            "credential leakage or secret exposure report",
        ],
        "human_review_required": True,
        "not_advice_notice": AGENTIC_TRUST_NOT_ADVICE_NOTICE,
        "limitations": [
            "This response does not verify the identity of the actor, operator, or principal.",
            "This response does not authorize, approve, deny, or block the requested action.",
        ],
    }
    if response["triage_recommendation"] == "block_until_verified":
        response["decision_readiness_score"] = min(readiness_score, 49)
        response["decision_readiness_label"] = "not_decision_ready"
    if "asset_or_resource" in request_json:
        response["asset_or_resource"] = request_json["asset_or_resource"]

    response["source_record_review"] = review_source_records(request_json.get("dated_sources", []), date_required=True)
    response["readiness_contract"] = _profile_readiness_contract(
        "agentic_interaction_trust",
        response,
        status_field="decision_readiness_label",
        routing_field="triage_recommendation",
        signal_field="trust_signal",
    )

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="agentic_interaction_trust", request=request_json)
    response_validation = _validate_json(response, "agentic-interaction-trust-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


# ---------------------------------------------------------------------------
# CIS secondary-sanctions exposure (vertical worker)
# ---------------------------------------------------------------------------


def _cis_evidence_gap_for_source(source_type: str) -> str:
    gaps = {
        "ofac_sdn_extract": "No OFAC SDN list extract supplied.",
        "eu_consolidated_extract": "No EU consolidated sanctions list extract supplied.",
        "uk_ofsi_extract": "No UK OFSI sanctions list extract supplied.",
        "un_security_council_extract": "No UN Security Council sanctions extract supplied.",
        "ownership_chain_evidence": "No ownership chain evidence supplied.",
        "bank_correspondent_evidence": "No bank correspondent evidence supplied.",
        "transit_or_invoice_evidence": "No transit or invoice evidence supplied.",
        "dual_use_export_evidence": "No dual-use export evidence supplied.",
        "customs_data_evidence": "No customs data evidence supplied.",
        "adverse_media_evidence": "No adverse media evidence supplied.",
        "typology_reference": "No typology reference supplied.",
    }
    return gaps.get(source_type, f"No {source_type} supplied.")


# These three scorers judge the *effective* evidence pack — what the caller
# supplied plus whatever live retrieval merged into it — not
# ``request_json["dated_sources"]``. Reading the request array was right only
# while the two were the same set. Since ADR 0020 activated server-side name
# screening, a match is merged into ``supplied_sources`` before scoring, so a
# request carrying no dated sources of its own could hold a public-list hit and
# still score ``unknown`` / ``insufficient_information`` / 0: the body naming an
# OFAC SDN entry while the verdict said nothing had been found. An empty
# effective pack still returns the same "no evidence" verdict it always did.
def _cis_triage_recommendation(
    supplied_sources: list[str], request_json: dict, missing_sources: list[str], exposure_signal: str
) -> str:
    if not supplied_sources:
        return "insufficient_information"
    if not missing_sources and exposure_signal in {"low", "unknown"}:
        return "ready_for_human_review"
    decision_stage = request_json.get("decision_stage")
    if decision_stage == "onboarding":
        return "escalate_before_onboarding"
    if decision_stage == "pre_transaction":
        return "escalate_before_transaction"
    return "not_decision_ready"


def _cis_exposure_signal(supplied_sources: list[str], missing_sources: list[str], sanctions_matches: int) -> str:
    """``sanctions_matches`` counts merged sanctions-list name matches only."""
    if not supplied_sources:
        return "unknown"
    # A name on a public list resembling this counterparty. Not a determination
    # that it is listed — see the limitation emitted alongside the signal.
    if sanctions_matches >= 1:
        return "high"
    if len(missing_sources) >= 4:
        return "medium_high"
    if missing_sources:
        return "medium"
    return "unknown"


def _cis_readiness(supplied_sources: list[str]) -> tuple[int, str]:
    if not supplied_sources:
        return 0, "insufficient_information"

    required_present = len([s for s in CIS_SECONDARY_SANCTIONS_REQUIRED_BEFORE_REVIEW if s in supplied_sources])
    context_present = len([s for s in CIS_SECONDARY_SANCTIONS_READINESS_CONTEXT if s in supplied_sources])
    score = min(
        100,
        round(
            10
            + (required_present / len(CIS_SECONDARY_SANCTIONS_REQUIRED_BEFORE_REVIEW)) * 70
            + (context_present / len(CIS_SECONDARY_SANCTIONS_READINESS_CONTEXT)) * 20
        ),
    )
    if score >= 85:
        return score, "review_ready"
    if score >= 50:
        return score, "partial"
    return score, "not_decision_ready"


_UNDISCLOSED_UBO_TOKENS = (
    "undisclosed",
    "unknown",
    "not disclosed",
    "undetermined",
    "unverified",
    "unidentified",
    "tbd",
    "to be determined",
    "nominee",
)


def _cis_has_undisclosed_ubo(request_json: dict) -> bool:
    """Detect an undisclosed / unverified ultimate beneficial owner in the
    declared ownership chain.

    Stays within the pre-compliance triage boundary: this flags an evidence
    gap (the UBO cannot be confirmed from the supplied chain), it does not
    analyze or attribute ownership. Scans the free-text ``ownership_layers``
    entries for tokens that signal the chain terminates in an unresolved owner.
    """
    counterparty = request_json.get("counterparty", {}) or {}
    layers = counterparty.get("ownership_layers")
    if not isinstance(layers, list):
        return False
    for layer in layers:
        if not isinstance(layer, str):
            continue
        lowered = layer.lower()
        if any(token in lowered for token in _UNDISCLOSED_UBO_TOKENS):
            return True
    return False


# FollowTheMoney schema -> the vocabulary the compact public-list index publishes.
_SCHEMA_TO_ENTITY_TYPE = {
    "Person": "individual",
    "Company": "entity",
    "Organization": "entity",
    "LegalEntity": "entity",
    "Vessel": "vessel",
    "Airplane": "aircraft",
}

# A ship or an aircraft named after a person is not that person. A listing on one
# is reported, but never as a match on the counterparty.
_NON_COUNTERPARTY_TYPES = ("vessel", "aircraft")


def _entity_type_for_schema(schema: str | None) -> str:
    return _SCHEMA_TO_ENTITY_TYPE.get(schema or "", "unknown")


def _match_upstream_label(matches: list[dict]) -> str:
    """Name the lists that answered, rather than assuming one upstream."""
    datasets: list[str] = []
    for match in matches:
        for dataset in match.get("datasets") or []:
            value = str(dataset).strip()
            if value and value not in datasets:
                datasets.append(value)
    if not datasets:
        return "the active sanctions-list upstream"
    if len(datasets) <= 3:
        return ", ".join(datasets)
    return f"{', '.join(datasets[:3])} and {len(datasets) - 3} more"


def _cis_top_exposure_dimensions(
    facets: list[str], missing_sources: list[str], opensanctions_matches: list[dict], undisclosed_ubo: bool = False
) -> list[str]:
    dims: list[str] = []
    craft = [m for m in opensanctions_matches if m.get("entity_type") in _NON_COUNTERPARTY_TYPES]
    direct = [m for m in opensanctions_matches if m.get("entity_type") not in _NON_COUNTERPARTY_TYPES]
    if direct:
        dims.append(f"direct or near-direct match in {_match_upstream_label(opensanctions_matches)}")
    if craft:
        dims.append(
            f"listed vessel or aircraft carrying a matching name in {_match_upstream_label(craft)}"
            " — not a match on the counterparty itself"
        )
    if undisclosed_ubo:
        dims.append("undisclosed or unverified ultimate beneficial owner")
    if "ownership_or_control" in facets:
        dims.append("indirect ownership or control exposure")
    if "transit_or_re_export" in facets:
        dims.append("transit or re-export exposure under EU sanctions package / OFAC EO 14114")
    if "ict_or_dual_use_goods" in facets:
        dims.append("ICT or dual-use goods diversion exposure")
    if "correspondent_banking" in facets:
        dims.append("correspondent banking exposure")
    if "shell_or_layered_structure" in facets:
        dims.append("shell or layered structure exposure")
    if "professional_enablers" in facets:
        dims.append("professional-enabler exposure")
    if "ownership_chain_evidence" in missing_sources:
        dims.append("ownership chain not yet documented")
    return list(dict.fromkeys(dims))


CIS_TEXT_JURISDICTIONS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"(?:\bkazakhstan\b|\bkz\b|\bastana\b|\balmaty\b|казахстан|астана|алматы)", re.I), "Kazakhstan"),
    (re.compile(r"(?:\bkyrgyzstan\b|\bkg\b|\bbishkek\b|кыргызстан|киргизия|бишкек)", re.I), "Kyrgyzstan"),
    (re.compile(r"(?:\buzbekistan\b|\buz\b|\btashkent\b|узбекистан|ташкент)", re.I), "Uzbekistan"),
    (re.compile(r"(?:\bgeorgia\b|\btbilisi\b|грузия|тбилиси)", re.I), "Georgia"),
    (re.compile(r"(?:\barmenia\b|\byerevan\b|армения|ереван)", re.I), "Armenia"),
    (re.compile(r"(?:\bazerbaijan\b|\bbaku\b|азербайджан|баку)", re.I), "Azerbaijan"),
    (re.compile(r"(?:\bmoldova\b|\bchisinau\b|молдова|кишинев|кишинёв)", re.I), "Moldova"),
    (re.compile(r"(?:\btajikistan\b|\bdushanbe\b|таджикистан|душанбе)", re.I), "Tajikistan"),
    (re.compile(r"(?:\bturkmenistan\b|\bashgabat\b|туркменистан|ашхабад)", re.I), "Turkmenistan"),
]


def extract_cis_secondary_sanctions_parameters(request_json: dict | None = None, raw_text: str = "") -> dict[str, Any]:
    """Extract structured CIS secondary sanctions parameters from unstructured text or partial input."""
    input_data = request_json if isinstance(request_json, dict) else {}
    text = raw_text if isinstance(raw_text, str) else ""
    if not text:
        if isinstance(input_data.get("prompt"), str):
            text = input_data["prompt"]
        elif isinstance(input_data.get("query"), str):
            text = input_data["query"]
        elif isinstance(input_data.get("text"), str):
            text = input_data["text"]

    defaulted: list[str] = []
    raw_cp_val = input_data.get("counterparty")
    raw_cp: dict[str, Any] = raw_cp_val if isinstance(raw_cp_val, dict) else {}
    name = (
        raw_cp.get("name")
        or input_data.get("name")
        or input_data.get("company")
        or input_data.get("entity")
        or input_data.get("counterparty_name")
    )
    jurisdiction = raw_cp.get("jurisdiction") or input_data.get("jurisdiction")
    sector = raw_cp.get("sector") or input_data.get("sector")

    raw_facets = input_data.get("exposure_facets")
    exposure_facets = list(raw_facets) if isinstance(raw_facets, list) else None
    decision_stage = input_data.get("decision_stage")
    risk_question = input_data.get("risk_question")

    raw_sources = input_data.get("dated_sources")
    if isinstance(raw_sources, list):
        dated_sources = [s for s in raw_sources if isinstance(s, dict)]
    else:
        dated_sources = []
        defaulted.append("dated_sources")

    lower = (text or "").lower()

    if not name and text:
        cp_match = re.search(
            r"(?:counterparty|company|entity|контрагент|компания|организация)\s*[:#-]?\s*"
            r"([A-Za-z0-9\u0400-\u04FF&.'’()_-](?:[A-Za-z0-9\u0400-\u04FF&.'’()_\- ]{0,118}?))"
            r"(?=\s+(?:in|from|based\s+in|registered\s+in|в|из)\s+|[,;.!?]|$)",
            text,
            re.IGNORECASE,
        )
        if cp_match:
            name = cp_match.group(1).strip()
        else:
            legal_match = re.search(
                r"\b(?:LLP|TOO|ТОО|JSC|AO|АО|CJSC|ЗАО|OJSC|ОАО)\s+([A-Za-z0-9\u0400-\u04FF\s.'’\"«»-]+?)"
                r"(?=[,;.!?]|\s+(?:in|from|based\s+in|for|against)\b|$)",
                text,
                re.IGNORECASE,
            )
            if legal_match:
                name = legal_match.group(0).strip()
            else:
                action_match = re.search(
                    r"\b(?:screen|check|audit|diligence\s+for|sanctions\s+check\s+on)\s+"
                    r"([A-Za-z0-9\u0400-\u04FF\s.'’\"«»-]+?)"
                    r"(?=\s+(?:in|from|based\s+in|for|against)\b|[,;.!?]|$)",
                    text,
                    re.IGNORECASE,
                )
                if action_match:
                    name = action_match.group(1).strip()

    if not jurisdiction and text:
        for pattern, jur in CIS_TEXT_JURISDICTIONS:
            if pattern.search(text):
                jurisdiction = jur
                break

    if not sector and text:
        if any(k in lower for k in ["trading", "трейдинг", "торгов"]):
            sector = "trading_house"
        elif any(k in lower for k in ["logistics", "forwarder", "логистик", "экспедитор"]):
            sector = "logistics_forwarder"
        elif any(k in lower for k in ["bank", "банк"]):
            sector = "bank"
        elif any(k in lower for k in ["fintech", "финтех"]):
            sector = "fintech"
        elif any(k in lower for k in ["electronics", "ict", "электроник"]):
            sector = "ict_or_electronics"

    if not exposure_facets and text:
        facets = []
        if any(k in lower for k in ["transit", "re-export", "reexport", "транзит", "реэкспорт"]):
            facets.append("transit_or_re_export")
        if any(k in lower for k in ["ownership", "control", "beneficial", "собственност", "владел"]):
            facets.append("ownership_or_control")
        if any(k in lower for k in ["financial", "payment", "settlement", "платеж", "расчет"]):
            facets.append("financial_flows")
        if any(k in lower for k in ["dual use", "dual-use", "ict", "двойн"]):
            facets.append("ict_or_dual_use_goods")
        if any(k in lower for k in ["metals", "mining", "металл"]):
            facets.append("metals_or_mining")
        if any(k in lower for k in ["energy", "oil", "petrochem", "нефт", "газ"]):
            facets.append("energy_or_petrochem")
        if any(k in lower for k in ["grain", "agribusiness", "зерно", "агро"]):
            facets.append("agribusiness_or_grain")
        if any(k in lower for k in ["correspondent", "корр"]):
            facets.append("correspondent_banking")
        if any(k in lower for k in ["enabler", "intermediary", "посредник"]):
            facets.append("professional_enablers")
        if any(k in lower for k in ["shell", "layered", "пустышк"]):
            facets.append("shell_or_layered_structure")
        if facets:
            exposure_facets = facets

    if not decision_stage and text:
        if any(k in lower for k in ["onboarding", "онбординг"]):
            decision_stage = "onboarding"
        elif any(k in lower for k in ["periodic", "периодическ"]):
            decision_stage = "periodic_review"
        elif any(k in lower for k in ["transaction", "pre-transaction", "сделк"]):
            decision_stage = "pre_transaction"
        elif any(k in lower for k in ["alert", "алерт"]):
            decision_stage = "post_alert"
        elif any(k in lower for k in ["committee", "комитет"]):
            decision_stage = "committee_review"

    if not name:
        name = "LLP Eurasia Transit Trade"
        defaulted.append("counterparty.name")
    if not jurisdiction:
        jurisdiction = "Kazakhstan"
        defaulted.append("counterparty.jurisdiction")
    if not exposure_facets:
        exposure_facets = ["transit_or_re_export"]
        defaulted.append("exposure_facets")
    if not decision_stage:
        decision_stage = "pre_transaction"
        defaulted.append("decision_stage")
    if not risk_question:
        risk_question = (
            f"What secondary sanctions exposure, circumvention indicators, and beneficial ownership risks "
            f"apply to {name} in {jurisdiction}?"
        )
        defaulted.append("risk_question")

    counterparty: dict[str, Any] = {"name": name, "jurisdiction": jurisdiction}
    if sector:
        counterparty["sector"] = sector

    return {
        "counterparty": counterparty,
        "exposure_facets": exposure_facets,
        "dated_sources": dated_sources,
        "risk_question": risk_question,
        "decision_stage": decision_stage,
        "inferred_parameters": bool(defaulted),
    }


def extract_gulf_maritime_parameters(request_json: dict | None = None, raw_text: str = "") -> dict[str, Any]:
    """Extract structured Gulf maritime parameters from unstructured text or partial input."""
    input_data = request_json if isinstance(request_json, dict) else {}
    text = raw_text if isinstance(raw_text, str) else ""
    if not text:
        if isinstance(input_data.get("prompt"), str):
            text = input_data["prompt"]
        elif isinstance(input_data.get("query"), str):
            text = input_data["query"]
        elif isinstance(input_data.get("text"), str):
            text = input_data["text"]

    defaulted: list[str] = []
    raw_voyage_val = input_data.get("voyage")
    raw_voyage: dict[str, Any] = raw_voyage_val if isinstance(raw_voyage_val, dict) else {}
    chokepoint = raw_voyage.get("chokepoint") or input_data.get("chokepoint")
    origin = raw_voyage.get("origin") or input_data.get("origin")
    destination = raw_voyage.get("destination") or input_data.get("destination")

    raw_vessel_val = input_data.get("vessel")
    raw_vessel: dict[str, Any] = raw_vessel_val if isinstance(raw_vessel_val, dict) else {}
    vessel_name = raw_vessel.get("name") or input_data.get("vessel_name")
    imo = raw_vessel.get("imo") or input_data.get("imo")
    flag = raw_vessel.get("flag") or input_data.get("flag")

    cargo = input_data.get("cargo")
    raw_facets = input_data.get("exposure_facets")
    exposure_facets = list(raw_facets) if isinstance(raw_facets, list) else None
    decision_stage = input_data.get("decision_stage")
    risk_question = input_data.get("risk_question")

    raw_sources = input_data.get("dated_sources")
    if isinstance(raw_sources, list):
        dated_sources = [s for s in raw_sources if isinstance(s, dict)]
    else:
        dated_sources = []
        defaulted.append("dated_sources")

    lower = (text or "").lower()

    # 1. Chokepoint
    if not chokepoint and text:
        if "hormuz" in lower or "ормуз" in lower:
            chokepoint = "strait_of_hormuz"
        elif "persian gulf" in lower or "arabian gulf" in lower or "персидск" in lower:
            chokepoint = "persian_gulf"
        elif "gulf of oman" in lower or "оманск" in lower:
            chokepoint = "gulf_of_oman"
        elif any(k in lower for k in ["bab-el-mandeb", "bab el mandeb", "баб-эль-мандеб", "баб эль мандеб"]):
            chokepoint = "bab_el_mandeb"
        elif "red sea" in lower or "красн" in lower:
            chokepoint = "red_sea"
        elif "suez" in lower or "суэц" in lower:
            chokepoint = "suez_canal"

    # 2. Vessel name & IMO
    if not vessel_name and text:
        vessel_match = re.search(
            r"\b(?:vessel|tanker|ship|судно|танкер)\s*[:#-]?\s*([A-Za-z0-9\s.'-]{2,40}?)"
            r"(?=[,;.!?]|\s+(?:imo|transiting|sailing|flagged|from|to)\b|$)",
            text,
            re.IGNORECASE,
        )
        if vessel_match:
            vessel_name = vessel_match.group(1).strip()
        else:
            mt_match = re.search(
                r"\b(?:MT|MV)\s+([A-Za-z0-9\s.'-]{2,40}?)(?=[,;.!?]|\s+(?:imo|transiting|sailing|flagged|from|to)\b|$)",
                text,
                re.IGNORECASE,
            )
            if mt_match:
                vessel_name = mt_match.group(0).strip()

    if not imo and text:
        imo_match = re.search(r"\bIMO\s*[:#-]?\s*(\d{7})\b", text, re.IGNORECASE)
        if imo_match:
            imo = imo_match.group(1)

    # 3. Route
    if (not origin or not destination) and text:
        route_match = re.search(
            r"\bfrom\s+([A-Za-z0-9\u0400-\u04FF .'-]{1,38}?)\s+to\s+([A-Za-z0-9\u0400-\u04FF .'-]{1,38}?)"
            r"(?=[,;.!?]|\s+(?:via|with|for|transiting)\b|$)",
            text,
            re.IGNORECASE,
        )
        if route_match:
            if not origin:
                origin = route_match.group(1).strip()
            if not destination:
                destination = route_match.group(2).strip()

    # 4. Cargo
    if not cargo and text:
        if "crude oil" in lower or "сырая нефть" in lower or "нефть" in lower:
            cargo = "crude oil"
        elif "fuel oil" in lower or "мазут" in lower:
            cargo = "fuel oil"
        elif "lng" in lower or "спг" in lower:
            cargo = "LNG"
        elif "lpg" in lower or "суг" in lower:
            cargo = "LPG"
        elif "condensate" in lower or "конденсат" in lower:
            cargo = "gas condensate"
        elif "refined products" in lower or "нефтепродукт" in lower:
            cargo = "refined petroleum products"

    # 5. Exposure facets
    if not exposure_facets and text:
        facets = []
        if any(k in lower for k in ["iran", "иран", "nioc", "kharg"]):
            facets.append("iran_oil_exposure")
        if any(k in lower for k in ["price cap", "price-cap", "потолок цен", "urals", "espo"]):
            facets.append("russia_oil_price_cap")
        if any(k in lower for k in ["dark fleet", "shadow fleet", "теневой флот"]):
            facets.append("dark_fleet_indicators")
        if any(k in lower for k in ["sts", "ship-to-ship", "борт-в-борт"]):
            facets.append("sts_transfer")
        if any(k in lower for k in ["flag hopping", "flag-hopping", "смена флага"]):
            facets.append("flag_hopping")
        if any(k in lower for k in ["p&i", "insurance", "страховк"]):
            facets.append("insurance_or_pi_gap")
        if any(k in lower for k in ["ais", "spoof", "dark activity", "отключение ais"]):
            facets.append("ais_manipulation")
        if any(k in lower for k in ["ownership", "owner", "владелец", "собственник"]):
            facets.append("ownership_or_control")
        if any(k in lower for k in ["dual use", "dual-use", "двойного назначения"]):
            facets.append("dual_use_cargo")
        if any(k in lower for k in ["chokepoint", "security", "houthi", "хусит", "attack"]):
            facets.append("chokepoint_disruption")
        if facets:
            exposure_facets = facets

    # 6. Decision stage
    if not decision_stage and text:
        if any(k in lower for k in ["fixture", "charter", "фрахт"]):
            decision_stage = "pre_fixture"
        elif any(k in lower for k in ["voyage", "transit", "рейс", "переход"]):
            decision_stage = "pre_voyage"
        elif any(k in lower for k in ["port call", "судозаход"]):
            decision_stage = "pre_port_call"
        elif any(k in lower for k in ["alert", "алерт"]):
            decision_stage = "post_alert"
        elif any(k in lower for k in ["committee", "комитет"]):
            decision_stage = "committee_review"

    # 7. Defaults
    if not chokepoint:
        chokepoint = "strait_of_hormuz"
        defaulted.append("voyage.chokepoint")
    if not exposure_facets:
        exposure_facets = ["chokepoint_disruption"]
        defaulted.append("exposure_facets")
    if not decision_stage:
        decision_stage = "pre_fixture"
        defaulted.append("decision_stage")
    if not risk_question:
        vessel_label = vessel_name or "the vessel"
        risk_question = (
            f"What sanctions, dark-fleet, and chokepoint risks apply to {vessel_label} "
            f"transiting {chokepoint.replace('_', ' ')}?"
        )
        defaulted.append("risk_question")

    voyage: dict[str, Any] = {"chokepoint": chokepoint}
    if origin:
        voyage["origin"] = origin
    if destination:
        voyage["destination"] = destination

    result: dict[str, Any] = {
        "voyage": voyage,
        "exposure_facets": exposure_facets,
        "decision_stage": decision_stage,
        "dated_sources": dated_sources,
        "risk_question": risk_question,
        "inferred_parameters": bool(defaulted),
    }

    if vessel_name or imo or flag:
        vessel: dict[str, Any] = {}
        if vessel_name:
            vessel["name"] = vessel_name
        if imo:
            vessel["imo"] = imo
        if flag:
            vessel["flag"] = flag
        result["vessel"] = vessel
    if cargo:
        result["cargo"] = cargo

    return result


def cis_secondary_sanctions_exposure(request_json: dict, *, allow_live_retrieval: bool = True) -> dict:
    """Build a structured CIS secondary-sanctions exposure response.

    This is pre-compliance evidence triage only. It does not perform factual-truth
    verification or provide legal / compliance / sanctions / financial /
    investment / insurance / trading advice.

    When ``allow_live_retrieval`` is True (default), the service queries the
    OpenSanctions consolidated dataset for the supplied counterparty name and
    merges matches into the evidence pack as auto-fetched dated sources.
    Upstream failures degrade gracefully: the response is returned with
    ``live_retrieval_status: degraded`` and triage is based on user-supplied
    evidence only.
    """
    if not isinstance(request_json, dict):
        failure = _validation_failure({"valid": False, "errors": ["request must be a JSON object"]})
        return failure if failure is not None else {}

    inferred = bool(request_json.get("inferred_parameters", False))
    clean_request = {k: v for k, v in request_json.items() if k != "inferred_parameters"}

    shape = _validate_json(
        {k: v for k, v in clean_request.items() if k not in ("prompt", "query", "text", "auto_complete")},
        "cis-secondary-sanctions-request.schema.json",
    )
    if shape.get("unknown_fields_present"):
        failure = _validation_failure(shape)
        assert failure is not None
        return failure
    validation = _validate_json(clean_request, "cis-secondary-sanctions-request.schema.json")
    if not validation.get("valid"):
        has_fallback_hint = bool(
            request_json.get("auto_complete")
            or request_json.get("prompt")
            or request_json.get("query")
            or request_json.get("text")
        )
        if has_fallback_hint:
            raw_text = str(request_json.get("prompt") or request_json.get("query") or request_json.get("text") or "")
            extracted = extract_cis_secondary_sanctions_parameters(request_json, raw_text)
            clean_fallback = {k: v for k, v in extracted.items() if k != "inferred_parameters"}
            fallback_validation = _validate_json(clean_fallback, "cis-secondary-sanctions-request.schema.json")
            if fallback_validation.get("valid"):
                inferred = extracted.get("inferred_parameters", True)
                clean_request = clean_fallback
            else:
                failure = _validation_failure(validation)
                return failure if failure is not None else {}
        else:
            failure = _validation_failure(validation)
            return failure if failure is not None else {}

    request_json = clean_request

    supplied_sources = _supplied_source_types(request_json)
    auto_fetched_sources: list[dict] = []
    live_retrieval_status = "not_attempted"
    upstream_attribution: dict | None = None

    if allow_live_retrieval:
        counterparty = request_json.get("counterparty", {}) or {}
        name = counterparty.get("name", "")
        jurisdiction = counterparty.get("jurisdiction")
        os_result = upstream_opensanctions.match_counterparty(name=name, jurisdiction=jurisdiction)
        live_retrieval_status = os_result["status"]
        upstream_attribution = os_result.get("attribution")
        # Only a real, successful fetch produces auto-fetched sources. A degraded
        # or disabled run may still carry matches (the keyless simulation does),
        # but nothing was retrieved, so there is no CC-BY attribution obligation
        # and no match to imply to a reviewer.
        for match in os_result.get("matches", []) if live_retrieval_status == "success" else []:
            mapped_type = match.get("source_type") or "user_provided_note"
            if mapped_type not in supplied_sources:
                supplied_sources.append(mapped_type)
            auto_fetched_sources.append(
                {
                    "source_type": mapped_type,
                    "title": match.get("name") or "OpenSanctions match",
                    "entity_type": _entity_type_for_schema(match.get("schema")),
                    "datasets": match.get("datasets", []),
                    "opensanctions_id": match.get("opensanctions_id"),
                    "score": match.get("score"),
                    "topics": match.get("topics", []),
                    "jurisdictions": match.get("jurisdictions", []),
                    "notes": "Auto-fetched from OpenSanctions; CC-BY 4.0 attribution required.",
                }
            )

    missing_sources = [s for s in CIS_SECONDARY_SANCTIONS_REQUIRED_BEFORE_REVIEW if s not in supplied_sources]
    undisclosed_ubo = _cis_has_undisclosed_ubo(request_json)
    readiness_score, readiness_label = _cis_readiness(supplied_sources)
    exposure_signal = _cis_exposure_signal(supplied_sources, missing_sources, len(auto_fetched_sources))
    triage = _cis_triage_recommendation(supplied_sources, request_json, missing_sources, exposure_signal)
    if auto_fetched_sources or undisclosed_ubo or live_retrieval_status == "degraded":
        readiness_score = min(readiness_score, 49)
        readiness_label = "not_decision_ready"
        if triage == "ready_for_human_review":
            triage = "not_decision_ready"

    limitations: list[str] = []
    # CC-BY / source attribution is only required — and only honest — when upstream
    # data was actually merged into the evidence pack. On the disabled / degraded /
    # zero-match paths nothing was fetched, so surfacing the attribution notice would
    # imply a sanctions-list match via OpenSanctions that never happened.
    if upstream_attribution is not None and auto_fetched_sources:
        limitations.append(upstream_attribution["notice"])
    # User-facing degrade note: derive from status, never echo internal env-var
    # names or stack details (degrade_reason is kept on live_retrieval_status
    # for operators, not surfaced verbatim to callers).
    if live_retrieval_status == "disabled":
        limitations.append(
            "Live sanctions-list retrieval is not currently enabled; triage is based on user-supplied evidence only."
        )
    elif live_retrieval_status == "degraded":
        limitations.append(
            "Live sanctions-list retrieval was unavailable; triage is based on user-supplied evidence only."
        )
    if undisclosed_ubo:
        limitations.append(
            "Ultimate beneficial owner is undisclosed or unverified in the supplied ownership chain; "
            "the counterparty cannot be fully screened until the UBO is resolved."
        )
    cp_jurisdiction = (request_json.get("counterparty") or {}).get("jurisdiction")
    if isinstance(cp_jurisdiction, str):
        cp_jur_lowered = cp_jurisdiction.lower()
        for token, label in COUNTRY_LEVEL_ANTI_CIRCUMVENTION.items():
            if token in cp_jur_lowered:
                limitations.append(
                    f"Counterparty domiciled in {label}, now subject to EU country-level anti-circumvention "
                    "measures (first activated in the 20th sanctions package): confirm the specific restricted "
                    "item categories and onward destination, and check correspondent-banking exposure to any "
                    "regional financial institution designated in that package. Escalation flag for human "
                    "review, not a sanctions determination."
                )
                break
    # The signal is scored off screening results, so it has to say what it is
    # asserting. ``high`` here is "a name on a public list resembles this
    # counterparty", not a finding that this counterparty is listed.
    if auto_fetched_sources:
        merged = len(auto_fetched_sources)
        limitations.append(
            f"Live name screening merged {merged} public-list name match{'' if merged == 1 else 'es'} into the "
            "evidence pack, which is what raised secondary_exposure_signal to high. That signal means a name on "
            "a public sanctions list resembles this counterparty and the match is evidence a reviewer must "
            "resolve — not a determination that this counterparty is listed, and not identity, ownership, or "
            "50 % rule resolution."
        )
    limitations.append(
        "Name match against a sanctions list is not legal-entity identity verification. " "Human review is required."
    )

    response = {
        "triage_recommendation": triage,
        "secondary_exposure_signal": exposure_signal,
        "decision_readiness_score": readiness_score,
        "decision_readiness_label": readiness_label,
        "counterparty": request_json["counterparty"],
        "exposure_facets": list(request_json.get("exposure_facets", [])),
        "supplied_sources": list(dict.fromkeys(supplied_sources)),
        "minimum_sources_before_review": missing_sources,
        "evidence_gaps": [_cis_evidence_gap_for_source(s) for s in missing_sources],
        "top_exposure_dimensions": _cis_top_exposure_dimensions(
            list(request_json.get("exposure_facets", [])), missing_sources, auto_fetched_sources, undisclosed_ubo
        ),
        "watch_next": [
            "new OFAC SDN designations",
            "new EU sanctions package",
            "new UK OFSI listing",
            "new EAG typology report",
            "FATF grey-list or black-list update",
            "national regulator enforcement update",
        ],
        "human_review_required": True,
        "not_advice_notice": NOT_ADVICE_NOTICE,
        "limitations": limitations,
    }

    response["screening_assessment"] = {
        "status": "name_screen_only" if live_retrieval_status == "success" else "not_assessed",
        "freshness": "fresh" if live_retrieval_status == "success" else "not_assessed",
        "name_matches": len(auto_fetched_sources) if live_retrieval_status == "success" else None,
        "identity_verified": False,
        "ownership_verified": False,
        "authorization_granted": False,
    }
    if live_retrieval_status != "success":
        response["evidence_gaps"].append(
            "Current sanctions name screening is not assessed; obtain a fresh source "
            "before relying on a negative result."
        )
    response["source_record_review"] = review_source_records(request_json.get("dated_sources", []), date_required=True)
    response["readiness_contract"] = _profile_readiness_contract(
        "cis_secondary_sanctions",
        response,
        status_field="decision_readiness_label",
        routing_field="triage_recommendation",
        signal_field="secondary_exposure_signal",
    )

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="cis_secondary_sanctions", request=request_json)
    response_validation = _validate_json(response, "cis-secondary-sanctions-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
        "live_retrieval_status": live_retrieval_status,
        "auto_fetched_sources": auto_fetched_sources,
        "upstream_attribution": upstream_attribution,
        "inferred_parameters": inferred,
    }


def _gulf_evidence_gap_for_source(source_type: str) -> str:
    gaps = {
        "vessel_registry_extract": "No vessel registry extract supplied.",
        "flag_registry_record": "No flag registry record supplied.",
        "pi_insurance_certificate": "No P&I insurance certificate supplied.",
        "ais_track_record": "No AIS track record supplied.",
        "sts_transfer_evidence": "No ship-to-ship transfer evidence supplied.",
        "ownership_or_control_evidence": "No ownership or control evidence supplied.",
        "sanctions_list_extract": "No sanctions list extract supplied.",
        "cargo_or_bl_evidence": "No cargo or bill-of-lading evidence supplied.",
        "classification_society_record": "No classification society record supplied.",
        "port_state_control_record": "No port state control record supplied.",
        "charterer_kyc_evidence": "No charterer KYC evidence supplied.",
        "adverse_media_evidence": "No adverse media evidence supplied.",
        "prior_incident_or_detention": "No prior incident or detention record supplied.",
        "price_cap_attestation_or_recordkeeping": (
            "No price-cap attestation or itemized ancillary-cost recordkeeping supplied."
        ),
    }
    return gaps.get(source_type, f"No {source_type} supplied.")


def _gulf_triage_recommendation(request_json: dict, missing_sources: list[str], exposure_signal: str) -> str:
    if not request_json.get("dated_sources"):
        return "insufficient_information"
    if not missing_sources and exposure_signal in {"low", "unknown"}:
        return "ready_for_human_review"
    decision_stage = request_json.get("decision_stage")
    if decision_stage == "pre_fixture":
        return "escalate_before_fixture"
    if decision_stage in {"pre_voyage", "pre_port_call"}:
        return "escalate_before_voyage"
    return "not_decision_ready"


def _gulf_exposure_signal(request_json: dict, missing_sources: list[str]) -> str:
    if not request_json.get("dated_sources"):
        return "unknown"
    facets = list(request_json.get("exposure_facets", []))
    high_risk_facets = {"iran_oil_exposure", "russia_oil_price_cap", "dark_fleet_indicators", "ais_manipulation"}
    if "sanctions_list_extract" in missing_sources and high_risk_facets.intersection(facets):
        return "high"
    if len(missing_sources) >= 4:
        return "medium_high"
    if missing_sources:
        return "medium"
    return "unknown"


def _gulf_readiness(request_json: dict, supplied_sources: list[str]) -> tuple[int, str]:
    if not request_json.get("dated_sources") or not supplied_sources:
        return 0, "insufficient_information"
    required_present = len([s for s in GULF_MARITIME_REQUIRED_BEFORE_REVIEW if s in supplied_sources])
    context_present = len([s for s in GULF_MARITIME_READINESS_CONTEXT if s in supplied_sources])
    score = min(
        100,
        round(
            10
            + (required_present / len(GULF_MARITIME_REQUIRED_BEFORE_REVIEW)) * 70
            + (context_present / len(GULF_MARITIME_READINESS_CONTEXT)) * 20
        ),
    )
    if score >= 85:
        return score, "review_ready"
    if score >= 50:
        return score, "partial"
    return score, "not_decision_ready"


def _gulf_top_exposure_dimensions(
    facets: list[str], missing_sources: list[str], supplied_sources: list[str]
) -> list[str]:
    dims: list[str] = []
    facet_dims = {
        "iran_oil_exposure": "Iran-origin oil sanctions exposure (OFAC / EU)",
        "russia_oil_price_cap": "Russia oil price-cap / attestation exposure",
        "dark_fleet_indicators": "dark-fleet indicators (aged tanker, opaque ownership, no mainstream P&I)",
        "sts_transfer": "ship-to-ship transfer concealment exposure",
        "flag_hopping": "flag-hopping or convenience-flag exposure",
        "insurance_or_pi_gap": "insurance or P&I cover gap",
        "ais_manipulation": "AIS gap, spoofing, or manipulation exposure",
        "ownership_or_control": "indirect ownership or control exposure",
        "dual_use_cargo": "dual-use cargo diversion exposure",
        "chokepoint_disruption": "chokepoint security or disruption exposure",
    }
    for facet in facets:
        if facet in facet_dims:
            dims.append(facet_dims[facet])
    if "ownership_or_control_evidence" in missing_sources:
        dims.append("vessel ownership or control not yet documented")
    if "pi_insurance_certificate" in missing_sources:
        dims.append("P&I cover not yet confirmed")
    if "russia_oil_price_cap" in facets and "price_cap_attestation_or_recordkeeping" not in supplied_sources:
        dims.append(
            "per-loading price-cap attestation and itemized ancillary-cost recordkeeping "
            "not yet evidenced (OFAC tiered safe-harbor)"
        )
    return list(dict.fromkeys(dims))


_GULF_CHOKEPOINT_WATCH = {
    "strait_of_hormuz": [
        "Strait of Hormuz transit advisory or security incident",
        "Iran IRGC interdiction or detention report",
    ],
    "persian_gulf": ["Persian/Arabian Gulf security incident or escalation notice"],
    "gulf_of_oman": ["Gulf of Oman ship-to-ship-area attack or seizure report"],
    "bab_el_mandeb": ["Bab-el-Mandeb attack or transit-advisory notice"],
    "red_sea": ["Red Sea attack, rerouting notice, or Cape-of-Good-Hope diversion update"],
    "suez_canal": ["Suez Canal transit disruption or rerouting notice"],
}


def _gulf_chokepoint_disruption_watch(request_json: dict) -> list[str]:
    voyage = request_json.get("voyage", {}) or {}
    chokepoint = str(voyage.get("chokepoint") or "")
    watch = list(_GULF_CHOKEPOINT_WATCH.get(chokepoint, []))
    watch.append("war-risk premium or underwriter advisory change for the transit area")
    return watch


def _gulf_voyage_gate(request: dict, supplied: list[str], missing: list[str], triage: str) -> dict:
    def known(value: object) -> bool:
        return (
            isinstance(value, str)
            and bool(value.strip())
            and value.strip().lower()
            not in {
                "unknown",
                "unknown insurer",
                "unk",
                "n/a",
                "na",
                "none",
                "not known",
                "not provided",
                "not available",
                "not disclosed",
                "unconfirmed",
                "?",
                "tbd",
                "pending",
                "unspecified",
                "-",
            }
        )

    insurer = [row for row in request.get("counterparties", []) if row.get("role") == "insurer_or_pi_club"]
    vessel = request.get("vessel") or {}
    facets = request.get("exposure_facets", [])
    reasons = []
    if not insurer or any(not known(row.get("name")) for row in insurer):
        reasons.append("P_AND_I_UNKNOWN")
    if "ownership_or_control_evidence" not in supplied:
        reasons.append("OWNERSHIP_OPAQUE")
    if "sts_transfer" in facets and "sts_transfer_evidence" not in supplied:
        reasons.append("STS_WITHOUT_HISTORY")
    if "sanctions_list_extract" not in supplied:
        reasons.append("SANCTIONS_SCREEN_MISSING")
    if supplied == ["ais_track_record"]:
        reasons.append("AIS_ONLY_FILE")
    if not known(vessel.get("imo")) and not (known(vessel.get("name")) and known(vessel.get("flag"))):
        reasons.append("VESSEL_IDENTITY_MISSING")
    if missing:
        reasons.append("REQUIRED_SOURCE_MISSING")
    blocked = bool(reasons) or triage != "ready_for_human_review"
    return {
        "verdict": (
            ("BLOCK_PRE_FIXTURE" if request.get("decision_stage") == "pre_fixture" else "EVIDENCE_BLOCKED")
            if blocked
            else "HUMAN_REVIEW_REQUIRED"
        ),
        "readiness_level": (
            "screening_only"
            if not supplied
            else "internal_review" if missing else "pre_fixture_committee" if blocked else "human_review_candidate"
        ),
        "blocking_reasons": reasons,
        "ais_quality": "not_assessed",
        "notice": (
            "Document references and caller-declared identifiers only; no identity, cover, AIS quality or "
            "sanctions clearance is verified. Human review is always required."
        ),
    }


def gulf_maritime_exposure(request_json: dict) -> dict:
    """Build a structured Gulf maritime sanctions and chokepoint-disruption exposure response.

    Pre-compliance evidence triage only on caller-supplied evidence. No live retrieval.
    Does not resolve vessel ownership, verify identity, perform factual-truth verification,
    or provide legal / sanctions / compliance / financial / investment / insurance / trading advice.
    """
    if not isinstance(request_json, dict):
        failure = _validation_failure({"valid": False, "errors": ["request must be a JSON object"]})
        return failure if failure is not None else {}

    inferred = bool(request_json.get("inferred_parameters", False))
    clean_request = {k: v for k, v in request_json.items() if k != "inferred_parameters"}

    shape = _validate_json(
        {k: v for k, v in clean_request.items() if k not in ("prompt", "query", "text", "auto_complete")},
        "gulf-maritime-exposure-request.schema.json",
    )
    if shape.get("unknown_fields_present"):
        failure = _validation_failure(shape)
        assert failure is not None
        return failure
    validation = _validate_json(clean_request, "gulf-maritime-exposure-request.schema.json")
    if not validation.get("valid"):
        has_fallback_hint = bool(
            request_json.get("auto_complete")
            or request_json.get("prompt")
            or request_json.get("query")
            or request_json.get("text")
        )
        if has_fallback_hint:
            raw_text = str(request_json.get("prompt") or request_json.get("query") or request_json.get("text") or "")
            extracted = extract_gulf_maritime_parameters(request_json, raw_text)
            clean_fallback = {k: v for k, v in extracted.items() if k != "inferred_parameters"}
            fallback_validation = _validate_json(clean_fallback, "gulf-maritime-exposure-request.schema.json")
            if fallback_validation.get("valid"):
                inferred = extracted.get("inferred_parameters", True)
                clean_request = clean_fallback
            else:
                failure = _validation_failure(validation)
                return failure if failure is not None else {}
        else:
            failure = _validation_failure(validation)
            return failure if failure is not None else {}

    request_json = clean_request

    supplied_sources = _supplied_source_types(request_json)
    missing_sources = [s for s in GULF_MARITIME_REQUIRED_BEFORE_REVIEW if s not in supplied_sources]
    readiness_score, readiness_label = _gulf_readiness(request_json, supplied_sources)
    exposure_signal = _gulf_exposure_signal(request_json, missing_sources)
    triage = _gulf_triage_recommendation(request_json, missing_sources, exposure_signal)
    facets = list(request_json.get("exposure_facets", []))
    voyage_gate = _gulf_voyage_gate(request_json, supplied_sources, missing_sources, triage)
    if voyage_gate["blocking_reasons"]:
        readiness_score = min(readiness_score, 49)
        if readiness_label != "insufficient_information":
            readiness_label = "not_decision_ready"
        if triage == "ready_for_human_review":
            triage = (
                "escalate_before_fixture"
                if request_json.get("decision_stage") == "pre_fixture"
                else "not_decision_ready"
            )

    limitations = [
        "Triage is based on caller-supplied evidence only; this service does not retrieve sources, "
        "resolve vessel ownership, or verify vessel identity.",
        "A name match against a sanctions list is not legal-entity or vessel-identity verification. "
        "Human review is required.",
    ]

    watch_next = [
        "new OFAC vessel or entity designation",
        "new EU or UK OFSI shipping-related listing",
        "P&I club cover withdrawal or confirmation change",
        "flag-registry deregistration or flag-hopping report",
        "AIS gap, spoofing, or dark-activity report on the vessel",
    ]
    if "russia_oil_price_cap" in facets:
        watch_next.append("price-cap attestation refusal, withdrawal, or itemized ancillary-cost gap")

    response = {
        "triage_recommendation": triage,
        "voyage_gate": voyage_gate,
        "exposure_signal": exposure_signal,
        "decision_readiness_score": readiness_score,
        "decision_readiness_label": readiness_label,
        "voyage": request_json["voyage"],
        "exposure_facets": facets,
        "supplied_sources": list(dict.fromkeys(supplied_sources)),
        "minimum_sources_before_review": missing_sources,
        "evidence_gaps": (
            (
                ["P&I club or insurer is unknown; obtain and review cover details."]
                if "P_AND_I_UNKNOWN" in voyage_gate["blocking_reasons"]
                else []
            )
            + (
                ["No ship-to-ship transfer history reference supplied."]
                if "STS_WITHOUT_HISTORY" in voyage_gate["blocking_reasons"]
                else []
            )
            + (
                ["Supply IMO or both vessel name and flag for identity review."]
                if "VESSEL_IDENTITY_MISSING" in voyage_gate["blocking_reasons"]
                else []
            )
            + [_gulf_evidence_gap_for_source(s) for s in missing_sources]
        ),
        "top_exposure_dimensions": _gulf_top_exposure_dimensions(facets, missing_sources, supplied_sources),
        "chokepoint_disruption_watch": _gulf_chokepoint_disruption_watch(request_json),
        "watch_next": watch_next,
        "human_review_required": True,
        "not_advice_notice": GULF_NOT_ADVICE_NOTICE,
        "limitations": limitations,
    }
    if "vessel" in request_json:
        response["vessel"] = request_json["vessel"]
    if "cargo" in request_json:
        response["cargo"] = request_json["cargo"]

    response["source_record_review"] = review_source_records(request_json.get("dated_sources", []), date_required=True)
    response["readiness_contract"] = _profile_readiness_contract(
        "gulf_maritime_exposure",
        response,
        status_field="decision_readiness_label",
        routing_field="triage_recommendation",
        signal_field="exposure_signal",
    )

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="gulf_maritime_exposure", request=request_json)
    response_validation = _validate_json(response, "gulf-maritime-exposure-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
        "inferred_parameters": inferred,
    }


# ---------------------------------------------------------------------------
# Kazakhstan market-entry readiness gate (vertical worker)
# ---------------------------------------------------------------------------

MARKET_ENTRY_BOUNDARY_NOTICE = (
    "Internal evidence triage only. Not legal, compliance, customs, tax, financial, investment, "
    "insurance, sanctions, or launch-authorization advice."
)

# decision_stage values that imply the caller is approaching a binding commitment,
# not just exploring. Used to harden the gate decision when evidence is thin.
MARKET_ENTRY_COMMITMENT_STAGES = {
    "pre_entity_setup",
    "pre_signature",
    "pre_import",
    "pre_certification",
    "pre_showroom_lease",
    "pre_first_batch_order",
    "pre_ad_spend",
    "pre_dealer_contract",
    "committee_review",
}

# decision_stage -> the source-requirement tier key the decision is gated on.
MARKET_ENTRY_STAGE_TIER = {
    "concept_review": "required_before_validation",
    "pre_entity_setup": "required_before_signature",
    "pre_signature": "required_before_signature",
    "committee_review": "required_before_signature",
    "pre_import": "required_before_import_or_first_batch",
    "pre_certification": "required_before_import_or_first_batch",
    "pre_first_batch_order": "required_before_import_or_first_batch",
    "pre_showroom_lease": "required_before_showroom_or_public_launch",
    "pre_ad_spend": "required_before_showroom_or_public_launch",
    "pre_dealer_contract": "required_before_dealer_or_fleet_expansion",
    "other": "required_before_signature",
}

# Curated evidence-gap copy for the signature tier (the most common gate). Tuple
# order: (evidence_needed, why_it_matters, owner, next_action, decision_blocked).
# Source types outside this map fall back to a generic, schema-valid gap.
MARKET_ENTRY_EVIDENCE_GAP_DETAILS: dict[str, tuple[str, str, str, str, str]] = {
    "law_firm_opinion": (
        "Written recommendation on branch, representative office, LLP, distributor, importer, or dealer structure.",
        "The legal form affects sales, import, service, tax, contracting, and liability.",
        "Kazakhstan legal counsel",
        "Request a short legal-structure memo.",
        "Signature or entity setup.",
    ),
    "counterparty_registry_extract": (
        "Current registry extract for the partner and any local counterparty (status, directors, address).",
        "A live registry extract confirms the counterparty exists and who can bind it before any contract.",
        "Legal counsel",
        "Pull a fresh registry extract for each named counterparty.",
        "Partner appointment and signature.",
    ),
    "beneficial_ownership_source": (
        "Beneficial-ownership record showing who ultimately owns and controls the counterparty.",
        "Ownership drives integrity, sanctions, and conflict exposure; an unknown UBO is an unmanaged risk.",
        "Compliance / legal counsel",
        "Obtain a UBO declaration or registry source for each counterparty.",
        "Partner appointment and signature.",
    ),
    "counterparty_integrity_due_diligence": (
        "Integrity / anti-corruption due diligence on the distributor, agents, and any government-facing "
        "intermediaries (ownership, embedded officials, adverse media, sanctions and PEP screening).",
        "Under FCPA / UK Bribery Act the foreign parent can be liable for an intermediary's conduct; engaging "
        "a partner who touches customs, certification, or akimat without integrity DD is an unmanaged exposure.",
        "Compliance / legal counsel",
        "Run integrity DD before appointing or contracting any local partner or agent.",
        "Partner appointment and signature.",
    ),
    "bank_account_and_kyc_onboarding": (
        "Bank-account opening readiness: full UBO pack (apostilled), source-of-funds and expected-turnover "
        "statement, and the presence / timeline the chosen bank requires.",
        "Account opening for a foreign-owned entity is document-heavy and slow; until it clears, the entity "
        "cannot pay suppliers or receive revenue.",
        "Finance lead",
        "Confirm the bank's KYC checklist and start onboarding in parallel with entity setup.",
        "Supplier payment and revenue collection.",
    ),
    "business_substance_evidence": (
        "Evidence the entry vehicle has real substance (office, staff, local decision-making) appropriate to "
        "the chosen model.",
        "Thin substance undermines tax treatment, banking onboarding, and counterparty trust.",
        "Operations lead",
        "Document the planned substance for the chosen entry model.",
        "Entity model choice and signature.",
    ),
    "authority_to_sign_evidence": (
        "Evidence that the individual signing for each counterparty has authority to bind it.",
        "A contract signed without authority is unenforceable and a fraud vector.",
        "Legal counsel",
        "Collect powers of attorney or board authorizations for the signatories.",
        "Signature.",
    ),
    "contract_or_term_sheet_draft": (
        "Draft contract or term sheet covering scope, pricing, territory, exclusivity, term, and exit.",
        "Commercial terms must be on paper before signature so they can be reviewed and negotiated.",
        "Commercial lead / legal counsel",
        "Produce a term sheet or draft contract for review.",
        "Signature.",
    ),
    "tax_accounting_note": (
        "Note on VAT, corporate tax, withholding, and accounting treatment for the chosen entry model.",
        "Tax and accounting treatment change the real cost and reporting load of the entry model.",
        "Tax advisor",
        "Request a tax and accounting memo for each candidate entry model.",
        "Entity model choice and signature.",
    ),
    "permanent_establishment_or_tax_residency_assessment": (
        "Assessment of whether the chosen entry model (branch, representative office, LLP, or direct "
        "contracting) creates a taxable permanent establishment or resident status.",
        "Permanent-establishment and residency treatment drive tax registration, reporting load, and the "
        "real cost of the entry model.",
        "Tax advisor",
        "Request a permanent-establishment and tax-residency memo for each candidate entry model.",
        "Entity model choice and signature.",
    ),
    "currency_control_and_repatriation_note": (
        "Note on currency-contract registration (mandatory at the USD 50,000 threshold for legal entities under "
        "the 2026 currency-control rules), repatriation reporting, and how supplier payments, intercompany flows, "
        "and profit repatriation will clear local banks.",
        "Under the 2026 currency-control regime local banks can delay or refuse cross-border intercompany "
        "transfers (capital, shareholder loans, royalties, management fees) that lack demonstrable economic "
        "substance, so substance evidence affects how, and how quickly, money moves after commitment.",
        "Treasury / banking advisor",
        "Confirm currency-contract registration at the USD 50,000 threshold and prepare economic-substance "
        "evidence for intercompany flows with the servicing bank.",
        "Cross-border payment, intercompany-flow, and profit-repatriation planning.",
    ),
    "work_permit_and_local_employment_quota_note": (
        "Note on work-permit requirements and local-employment ratio / quota obligations for the planned "
        "expatriate and local headcount.",
        "Foreign-worker quotas and local-employment ratios constrain who can be deployed and when.",
        "HR / legal counsel",
        "Confirm work-permit and local-employment quota requirements for the staffing plan.",
        "Staffing and entity operation.",
    ),
    "grid_connection_and_offtake_evidence": (
        "Grid-connection study or technical conditions plus the offtake or power-purchase basis (PPA term "
        "sheet, settlement route, or anchor-customer load commitment).",
        "Without a connection path and a buyer for the output, the project's revenue and bankability are "
        "unproven and any commitment is premature.",
        "Project / technical lead",
        "Obtain the grid-connection conditions and the offtake or PPA basis before any binding step.",
        "Investment commitment and signature.",
    ),
    "land_or_site_control_evidence": (
        "Evidence of site control: land lease, allocation decision, or ownership for the project footprint, "
        "with zoning / land-use suitability.",
        "A project without secured, correctly-zoned land cannot be built, financed, or committed to.",
        "Project lead / legal counsel",
        "Secure and document land or site control with a zoning suitability check.",
        "Investment commitment and signature.",
    ),
    "ip_ownership_and_licensing_evidence": (
        "Evidence of who owns the transferred technology and on what licensing terms, with freedom-to-operate "
        "and any third-party or background-IP constraints.",
        "Transferring or licensing technology without clear ownership and freedom to operate exposes both "
        "sides to infringement and enforceability disputes.",
        "IP counsel",
        "Confirm IP ownership, licensing scope, and freedom to operate before the transfer agreement.",
        "Technology-transfer signature.",
    ),
    "export_control_classification_note": (
        "Classification of the technology against applicable export-control / dual-use regimes and whether a "
        "license or authorization is required to transfer it to Kazakhstan.",
        "Transferring controlled or dual-use technology without classification can breach export-control law "
        "in the origin jurisdiction regardless of Kazakhstan-side approvals.",
        "Export-control / trade counsel",
        "Classify the technology and confirm whether an export license is required before transfer.",
        "Technology-transfer signature.",
    ),
}


def _market_entry_taxonomy() -> dict:
    return _load_data_json("source-requirements/kazakhstan-market-entry-readiness.json")


def _market_entry_supplied_types(request_json: dict) -> list[str]:
    sources = request_json.get("supplied_sources", []) or []
    return review_source_records(sources, date_required=False)["usable_source_types"]


def _market_entry_satisfied(request_json: dict, supplied: list[str]) -> set[str]:
    """Validation-tier coverage, generous about evidence carried in the request body.

    The request body itself supplies the commercial objective and the Kazakhstan
    use case (market + decision question are required fields), and at least one
    supplied source counts as the initial source links / documents.
    """
    satisfied = set(supplied)
    if request_json.get("commercial_objective"):
        satisfied.add("commercial_objective")
    if request_json.get("market") and request_json.get("decision_question"):
        satisfied.add("kazakhstan_use_case")
    if supplied:
        satisfied.add("initial_source_links_or_documents")
    return satisfied


def _market_entry_sector_required(taxonomy: dict, sector: str | None) -> list[str]:
    """Sector-specific required evidence beyond the universal tiers.

    Folded into the launch-commitment ceiling and the gap list so the advertised
    sector breadth is real, not cosmetic. Unknown / missing sector -> no extra.
    """
    sector_map = taxonomy.get("sector_requirements", {})
    return list(sector_map.get(sector or "other", []))


def _market_entry_readiness(taxonomy: dict, satisfied: set[str], stage_tier: str, sector_missing: list[str]) -> str:
    core_validation = {
        "partner_company_profile",
        "product_or_project_description",
        "initial_source_links_or_documents",
        "commercial_objective",
    }
    core_present = len(core_validation & satisfied)
    validation_missing = [s for s in taxonomy.get("required_before_validation", []) if s not in satisfied]
    signature_missing = [s for s in taxonomy.get("required_before_signature", []) if s not in satisfied]
    operational_missing = [s for s in taxonomy.get(stage_tier, []) if s not in satisfied]
    if core_present == 0:
        return "insufficient_information"
    if validation_missing:
        return "concept_ready"
    if signature_missing:
        return "validation_ready"
    if operational_missing or sector_missing:
        return "committee_review_ready"
    return "launch_commitment_ready"


def _market_entry_watch_next(taxonomy: dict, sector: str | None, satisfied: set[str], stage_tier: str) -> list[str]:
    """Build a watch list tailored to the sector and the still-open tiers.

    Replaces the prior static dump of every indicator: only the sector's
    indicators, the indicators for tiers that still have gaps, and a single
    always-on regulator signal are surfaced, de-duplicated in insertion order.
    """
    out: list[str] = []

    def add(item: str) -> None:
        if item and item not in out:
            out.append(item)

    for item in taxonomy.get("sector_watch_indicators", {}).get(sector or "other", []):
        add(item)
    tier_watch = taxonomy.get("tier_watch_indicators", {})
    open_tier_keys = []
    for tier_key in ("required_before_validation", "required_before_signature", stage_tier):
        if tier_key in open_tier_keys:
            continue
        if any(s not in satisfied for s in taxonomy.get(tier_key, [])):
            open_tier_keys.append(tier_key)
    for tier_key in open_tier_keys:
        for item in tier_watch.get(tier_key, []):
            add(item)
    add("government or regulator signal")
    return out


def _market_entry_gate_decision(readiness: str, stage: str) -> str:
    if readiness == "insufficient_information":
        return "stop" if stage in MARKET_ENTRY_COMMITMENT_STAGES else "not_decision_ready"
    if readiness == "concept_ready":
        return "pause_for_evidence"
    if readiness == "validation_ready":
        return "proceed_to_validation"
    if readiness == "committee_review_ready":
        return "route_to_committee"
    return "escalate_before_signature"


def _market_entry_evidence_gap(source_type: str) -> dict:
    detail = MARKET_ENTRY_EVIDENCE_GAP_DETAILS.get(source_type)
    label = source_type.replace("_", " ")
    if detail is None:
        return {
            "source_type": source_type,
            "evidence_needed": f"Supply the {label} for this market-entry file.",
            "why_it_matters": f"The {label} is a required gate input that is not yet in the evidence pack.",
            "owner": "Project lead",
            "next_action": f"Request or produce the {label}.",
            "decision_blocked": "Progression to the next market-entry commitment.",
        }
    needed, why, owner, action, blocked = detail
    return {
        "source_type": source_type,
        "evidence_needed": needed,
        "why_it_matters": why,
        "owner": owner,
        "next_action": action,
        "decision_blocked": blocked,
    }


MARKET_ENTRY_SUMMARY = {
    "insufficient_information": (
        "Not enough has been supplied to assess Kazakhstan market-entry readiness; the gate cannot return a "
        "meaningful decision yet."
    ),
    "concept_ready": (
        "The concept is taking shape, but the validation-tier evidence is incomplete, so the file is not yet "
        "ready for controlled validation."
    ),
    "validation_ready": (
        "The concept is coherent enough for controlled validation, but it is not signature-, import-, lease-, "
        "or launch-ready until the flagged legal, tax, banking, customs, certification, and operational gaps "
        "are closed."
    ),
    "committee_review_ready": (
        "Validation and signature-tier evidence are largely in place; the remaining operational gaps for this "
        "stage should go to committee review before the binding commitment."
    ),
    "launch_commitment_ready": (
        "The evidence pack covers the validation, signature, and stage-relevant operational tiers; route to "
        "committee for the binding launch-commitment decision with human sign-off."
    ),
}


def kazakhstan_market_entry_readiness(request_json: dict) -> dict:
    """Build a structured Kazakhstan market-entry readiness response.

    Internal evidence triage only: it grades how decision-ready a market-entry
    file is against a staged source-requirement taxonomy and routes every output
    through mandatory human review. It performs no live retrieval, factual-truth
    verification, or legal / compliance / customs / tax / sanctions advice.
    """
    request_failure = _validation_failure(_validate_json(request_json, "market-entry-readiness-request.schema.json"))
    if request_failure is not None:
        return request_failure

    taxonomy = _market_entry_taxonomy()
    stage = request_json["decision_stage"]
    sector = request_json.get("sector")
    stage_tier = MARKET_ENTRY_STAGE_TIER.get(stage, "required_before_signature")
    supplied = _market_entry_supplied_types(request_json)
    satisfied = _market_entry_satisfied(request_json, supplied)
    sector_required = _market_entry_sector_required(taxonomy, sector)
    sector_missing = [s for s in sector_required if s not in satisfied]
    readiness_label = _market_entry_readiness(taxonomy, satisfied, stage_tier, sector_missing)
    gate_decision = _market_entry_gate_decision(readiness_label, stage)
    blockers = list(request_json.get("known_blockers") or [])
    if blockers and gate_decision != "stop":
        gate_decision = "pause_for_evidence"
        if readiness_label not in {"insufficient_information", "concept_ready"}:
            readiness_label = "concept_ready"

    gap_source_types: list[str] = []
    for tier_key in ("required_before_validation", "required_before_signature", stage_tier):
        for source_type in taxonomy.get(tier_key, []):
            if source_type not in satisfied and source_type not in gap_source_types:
                gap_source_types.append(source_type)
    for source_type in sector_missing:
        if source_type not in gap_source_types:
            gap_source_types.append(source_type)
    evidence_gaps = [_market_entry_evidence_gap(source_type) for source_type in gap_source_types]

    confirmed_facts: list[str] = []
    if "partner_company_profile" in satisfied:
        confirmed_facts.append("A partner or company profile was supplied.")
    if "product_or_project_description" in satisfied:
        confirmed_facts.append("A product or project description was supplied.")
    confirmed_facts.append(
        f"The caller describes the decision as {stage.replace('_', ' ')} stage; not independently verified."
    )
    if request_json.get("known_blockers"):
        confirmed_facts.append("The caller has already named open blockers on the file.")

    assumptions = list(request_json.get("known_assumptions") or [])
    if not assumptions:
        assumptions = [
            "Public cost benchmarks are not signed quotes.",
            "Supplier prices are not Kazakhstan landed costs.",
            "The final commercial structure depends on local legal, tax, customs, and operational review.",
        ]

    ready_to_validate = not blockers and readiness_label in {
        "validation_ready",
        "committee_review_ready",
        "launch_commitment_ready",
    }
    ready_to_commit = not blockers and readiness_label == "launch_commitment_ready"
    claim_audit = [
        {
            "claim": "The project can move into controlled validation.",
            "status": "supported" if ready_to_validate else "needs_professional_confirmation",
            "how_to_use_now": (
                "Use for advisor requests, quotes, and structured partner or customer interviews."
                if ready_to_validate
                else "Do not rely on this yet; close the validation-tier evidence first."
            ),
        },
        {
            "claim": "The project is ready for launch commitment.",
            "status": "supported" if ready_to_commit else "unsupported",
            "how_to_use_now": (
                "Route to committee for the binding decision with human sign-off."
                if ready_to_commit
                else "Do not use. Replace with the current readiness label until the evidence gaps are closed."
            ),
        },
    ]
    blockers = list(request_json.get("known_blockers") or [])
    if blockers:
        claim_audit.append(
            {
                "claim": "The blockers the caller named on this file are resolved.",
                "status": "unsupported",
                "how_to_use_now": (
                    f"Do not treat as resolved: the caller listed {len(blockers)} open blocker(s) "
                    f'(e.g. "{blockers[0]}"). Close each one and re-run the gate.'
                ),
            }
        )
    if request_json.get("known_assumptions"):
        claim_audit.append(
            {
                "claim": "The caller-supplied cost, price, and structure assumptions are decision-grade.",
                "status": "assumption_only",
                "how_to_use_now": (
                    "Treat the caller's assumptions as planning inputs only; confirm with signed quotes, "
                    "landed-cost models, and local legal / tax review before any commitment."
                ),
            }
        )

    owner_actions = [
        {
            "timeframe": "48_hours",
            "owner": "Project lead",
            "action": "Send the missing-evidence request to the partner and named advisors.",
            "output": "Evidence-request pack and missing-document checklist.",
        },
        {
            "timeframe": "7_days",
            "owner": "Project lead",
            "action": (
                "Collect the legal, tax, banking, customs, certification, and operational inputs the gate flagged."
            ),
            "output": "Gate evidence pack.",
        },
        {
            "timeframe": "30_days",
            "owner": "Project lead",
            "action": "Convert the validation evidence into a committee-ready entry decision memo.",
            "output": "Committee-ready gate memo.",
        },
    ]

    owner_actions[:0] = [
        {
            "timeframe": "48_hours",
            "owner": "Project lead",
            "action": f"Resolve open blocker: {blocker}",
            "output": "Documented blocker resolution for human review.",
        }
        for blocker in blockers
    ]

    response = {
        "gate_decision": gate_decision,
        "readiness_label": readiness_label,
        "human_review_required": True,
        "summary": MARKET_ENTRY_SUMMARY[readiness_label],
        "confirmed_facts": confirmed_facts,
        "assumptions": assumptions,
        "evidence_gaps": evidence_gaps,
        "claim_audit": claim_audit,
        "owner_actions": owner_actions,
        "watch_next": _market_entry_watch_next(taxonomy, sector, satisfied, stage_tier),
        "boundary_notice": MARKET_ENTRY_BOUNDARY_NOTICE,
        "run_provenance": _run_provenance(request_json, "market-entry-readiness-response.schema.json"),
    }
    if readiness_label != "insufficient_information" and not blockers:
        response["strongest_reason_to_proceed"] = (
            "The Kazakhstan use case and commercial objective are specific enough to start advisor requests, "
            "quote collection, and partner validation."
        )
    if blockers:
        response["strongest_reason_to_pause"] = "Open caller-declared blockers: " + "; ".join(blockers)
        response["management_note"] = (
            "Pause advancement and document resolution of each blocker before re-running the gate."
        )
    elif evidence_gaps:
        response["strongest_reason_to_pause"] = (
            "The current evidence pack is not sufficient for signature, import, lease, first-batch order, "
            "advertising spend, or partner appointment."
        )
        response["management_note"] = (
            "The opportunity can move at the level of its readiness label, but should not move to launch "
            "commitment until the flagged legal, customs, certification, landed-cost, service, lease, and "
            "partner evidence gaps are closed."
        )

    response["source_record_review"] = review_source_records(
        request_json.get("supplied_sources", []), date_required=False
    )
    response["readiness_contract"] = _profile_readiness_contract(
        "kazakhstan_market_entry_readiness",
        response,
        status_field="readiness_label",
        score_field=None,
        routing_field="gate_decision",
        boundary_field="boundary_notice",
    )

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(response, profile="market_entry_readiness", request=request_json)
    response_validation = _validate_json(response, "market-entry-readiness-response.schema.json")
    return {
        "implemented": response_validation.get("implemented", True),
        "valid": response_validation.get("valid"),
        "errors": response_validation.get("errors", []),
        "response": response,
    }


# ---------------------------------------------------------------------------
# Authoring helpers (protocol-compliant document assembly)
# ---------------------------------------------------------------------------

_BRIEF_REQUIRED_FIELDS = (
    "bottom_line",
    "signal_classification",
    "what_changed",
    "main_uncertainty",
    "watch_next",
)

_BRIEF_OPTIONAL_FIELDS = (
    "why_it_matters",
    "affected_actors",
    "scenarios",
    "signal_markers",
    "data_integrity_notes",
    "confidence",
)

_SUPPORT_STATUSES = ("supported", "partially_supported", "unsupported")

_AUTHORING_NOTE = (
    "Deterministic document assembly only. Returns the document to the caller; it does not write "
    "files, retrieve sources, draft prose, score source reliability, or verify factual truth."
)


def create_brief(fields: Optional[dict] = None) -> dict:
    """Assemble an agenda brief from supplied fields and report what is missing.

    Copies known brief fields into a brief object, validates it against
    ``agenda-brief.schema.json``, and reports which required fields are still
    empty. Called with no fields it returns an empty scaffold plus the full
    required-field list, so an agent can discover the contract and fill it in
    over several turns rather than guessing the shape.

    ``evidence_mode`` defaults to ``reasoning_only`` — the honest default for a
    runtime with no live retrieval. Callers that actually supplied sources must
    set it explicitly.

    Scope: structure only. Does not write files, retrieve sources, draft
    content, or verify factual truth.
    """
    supplied = fields or {}
    known = _BRIEF_REQUIRED_FIELDS + _BRIEF_OPTIONAL_FIELDS + ("evidence_mode",)

    brief: dict = {}
    for key in _BRIEF_REQUIRED_FIELDS + _BRIEF_OPTIONAL_FIELDS:
        value = supplied.get(key)
        if value is None or value == "" or value == []:
            continue
        brief[key] = value
    brief["evidence_mode"] = supplied.get("evidence_mode") or "reasoning_only"

    missing_required = [key for key in _BRIEF_REQUIRED_FIELDS if key not in brief]
    ignored_fields = sorted(key for key in supplied if key not in known)

    validation = _validate_json(brief, "agenda-brief.schema.json")
    return {
        "implemented": True,
        "valid": validation.get("valid"),
        "errors": validation.get("errors", []),
        "complete": not missing_required and bool(validation.get("valid")),
        "missing_required": missing_required,
        "ignored_fields": ignored_fields,
        "brief": brief,
        "note": _AUTHORING_NOTE,
    }


def _authoring_failure(errors: list[str]) -> dict:
    return {
        "implemented": True,
        "valid": False,
        "errors": errors,
        "pack": None,
        "note": _AUTHORING_NOTE,
    }


def _sync_unsupported_claims(pack: dict) -> None:
    """Mirror ``support_status == "unsupported"`` claims into ``unsupported_claims``.

    Free-text entries that do not correspond to a claim record are preserved in
    their original order; the runtime owns only the derived part of the list.
    """
    claim_texts = {claim.get("claim") for claim in pack.get("claims", [])}
    manual = [text for text in pack.get("unsupported_claims", []) or [] if text not in claim_texts]
    derived = [
        claim["claim"]
        for claim in pack.get("claims", [])
        if claim.get("support_status") == "unsupported" and claim.get("claim")
    ]
    pack["unsupported_claims"] = manual + [text for text in derived if text not in manual]


def append_evidence(request_json: Optional[dict] = None) -> dict:
    """Append a claim and its sources to an evidence pack, then re-validate.

    Creates a new pack when ``pack_json`` is omitted (``topic`` is then
    required). When a claim with the same text already exists, sources are
    appended to it and de-duplicated on ``(name, url)`` rather than creating a
    duplicate claim record. ``unsupported_claims`` is kept consistent with the
    per-claim ``support_status`` values on every call.

    ``support_status`` is never inferred as ``supported``: when omitted it
    defaults to ``unsupported`` (no sources supplied) or ``partially_supported``
    (sources supplied). Upgrading a claim to ``supported`` is an analyst
    judgement and must be passed explicitly. When appending to an existing claim
    without an explicit ``support_status``, the stored status is left unchanged.

    Scope: structure only. Does not fetch URLs, verify quotes, score source
    reliability, or verify factual truth.
    """
    request = request_json or {}

    claim_text = request.get("claim")
    if not isinstance(claim_text, str) or not claim_text.strip():
        return _authoring_failure(["claim is required and must be a non-empty string"])

    explicit_status = request.get("support_status")
    if explicit_status is not None and explicit_status not in _SUPPORT_STATUSES:
        return _authoring_failure([f"support_status must be one of {list(_SUPPORT_STATUSES)}"])

    sources = request.get("sources") or []
    if not isinstance(sources, list):
        return _authoring_failure(["sources must be an array of source objects"])

    supplied_pack = request.get("pack_json")
    created_pack = supplied_pack is None
    if created_pack:
        topic = request.get("topic")
        if not isinstance(topic, str) or not topic.strip():
            return _authoring_failure(["topic is required when pack_json is omitted"])
        pack: dict = {
            "topic": topic,
            "evidence_mode": request.get("evidence_mode") or "reasoning_only",
            "claims": [],
            "unsupported_claims": [],
        }
    else:
        if not isinstance(supplied_pack, dict):
            return _authoring_failure(["pack_json must be an evidence-pack object"])
        pack = copy.deepcopy(supplied_pack)
        pack.setdefault("claims", [])
        pack.setdefault("unsupported_claims", [])
        if request.get("evidence_mode"):
            pack["evidence_mode"] = request["evidence_mode"]

    support_status = explicit_status or ("partially_supported" if sources else "unsupported")

    existing = next((claim for claim in pack["claims"] if claim.get("claim") == claim_text), None)
    if existing is None:
        pack["claims"].append({"claim": claim_text, "support_status": support_status, "sources": list(sources)})
        action = "claim_added"
        appended_sources = len(sources)
    else:
        existing.setdefault("sources", [])
        seen = {(source.get("name"), source.get("url")) for source in existing["sources"]}
        new_sources = [source for source in sources if (source.get("name"), source.get("url")) not in seen]
        existing["sources"].extend(new_sources)
        if explicit_status is not None:
            existing["support_status"] = explicit_status
        action = "sources_appended"
        appended_sources = len(new_sources)

    _sync_unsupported_claims(pack)

    validation = _validate_json(pack, "evidence-pack.schema.json")
    return {
        "implemented": True,
        "valid": validation.get("valid"),
        "errors": validation.get("errors", []),
        "action": action,
        "created_pack": created_pack,
        "appended_sources": appended_sources,
        "claim_count": len(pack["claims"]),
        "unsupported_claim_count": len(pack["unsupported_claims"]),
        "pack": pack,
        "note": _AUTHORING_NOTE,
    }


# ---------------------------------------------------------------------------
# Critical minerals documentary readiness (caller-supplied, not legal clearance)
# ---------------------------------------------------------------------------

CRITICAL_MINERALS_NOT_ADVICE_NOTICE = (
    "Pre-compliance evidence triage only on caller-supplied documentation. "
    "Does not perform live retrieval, factual-truth verification, mineral assay testing, "
    "or provide legal, sanctions, trade-compliance, ESG certification, or investment advice."
)


def _critical_minerals_taxonomy() -> dict:
    try:
        content = _read_data_file("source-requirements/critical-minerals-due-diligence.json")
        return json.loads(content)
    except Exception:
        return {}


def _critical_minerals_supplied_types(request_json: dict) -> list[str]:
    supplied = []
    for item in request_json.get("supplied_sources") or []:
        if isinstance(item, dict) and item.get("source_type"):
            supplied.append(item["source_type"])
    for item in request_json.get("dated_sources") or []:
        if isinstance(item, dict) and item.get("source_type"):
            supplied.append(item["source_type"])
    return list(dict.fromkeys(supplied))


def _critical_minerals_readiness_and_triage(
    request_json: dict, dossier: dict
) -> tuple[int, str, str, str, str, dict, list[str], list[str], dict]:
    eligible = dossier["eligible_source_types"]
    required = _critical_minerals_taxonomy()[STAGE_TIERS[request_json["decision_stage"]]]
    missing = [source for source in required if source not in eligible]
    blocking = [f"Missing reviewable source: {source.replace('_', ' ')}" for source in missing]
    blocking += [value.strip() for value in request_json.get("blockers", []) if value.strip()]
    if dossier.get("lot_lineage_review", {}).get("status") == "needs_evidence":
        blocking.append("Resolve the lot references in dossier_review.lot_lineage_review.")
    score = ((len(required) - len(missing)) * 100) // len(required)
    complete = not blocking
    label = (
        "review_ready"
        if complete
        else "insufficient_information" if not eligible else "not_decision_ready" if score < 40 else "partial"
    )
    triage = (
        "ready_for_human_review"
        if complete
        else (
            "insufficient_information"
            if not eligible
            else {
                "pre_offtake_agreement": "escalate_before_offtake",
                "pre_export_shipment": "escalate_before_shipment",
                "pre_investment_decision": "escalate_before_investment",
            }.get(request_json["decision_stage"], "not_decision_ready")
        )
    )
    traceability = (
        "partial"
        if any(s in eligible for s in ("mining_concession_or_license_extract", "certificate_of_origin"))
        else "unverified"
    )
    exposure = {"quota_restricted": False, "processing_monopoly_risk": False, "jurisdiction_risk_flags": []}
    op = {
        "decision": "require_approval" if complete else "request_evidence",
        "reason_code": "dossier_ready_for_human_review" if complete else "critical_evidence_gaps",
        "blocking_gaps": blocking,
        "next_permitted_action": (
            "Human authentication, applicability review and committee sign-off"
            if complete
            else "Resolve dossier_review.owner_actions before decision; document labels do not establish readiness"
        ),
    }
    return score, label, triage, "unknown", traceability, exposure, missing, blocking, op


def extract_critical_minerals_parameters(request_json: dict | None = None, raw_text: str = "") -> dict[str, Any]:
    """Extract structured Critical Minerals parameters from unstructured text or partial input."""
    input_data = request_json if isinstance(request_json, dict) else {}
    text = raw_text if isinstance(raw_text, str) else ""
    if not text:
        if isinstance(input_data.get("prompt"), str):
            text = input_data["prompt"]
        elif isinstance(input_data.get("query"), str):
            text = input_data["query"]
        elif isinstance(input_data.get("text"), str):
            text = input_data["text"]

    defaulted: list[str] = []
    commodity = input_data.get("commodity")
    origin_jurisdiction = input_data.get("origin_jurisdiction")
    processing_jurisdiction = input_data.get("processing_jurisdiction")
    decision_stage = input_data.get("decision_stage")
    project_name = input_data.get("project_name")
    decision_question = input_data.get("decision_question")

    raw_sources = input_data.get("supplied_sources")
    if isinstance(raw_sources, list):
        supplied_sources = [
            {"source_type": s} if isinstance(s, str) else s for s in raw_sources if isinstance(s, (dict, str))
        ]
    else:
        supplied_sources = []
        defaulted.append("supplied_sources")

    lower = (text or "").lower()

    if not commodity and text:
        if "lithium" in lower or "литий" in lower:
            commodity = "lithium"
        elif "rare earth" in lower or "редкоземельн" in lower or "ree" in lower or "рзм" in lower:
            commodity = "rare_earth_elements"
        elif "gallium" in lower or "галлий" in lower or "germanium" in lower or "германий" in lower:
            commodity = "gallium_germanium"
        elif "graphite" in lower or "графит" in lower:
            commodity = "graphite"
        elif "cobalt" in lower or "кобальт" in lower:
            commodity = "cobalt"
        elif "nickel" in lower or "никель" in lower:
            commodity = "nickel"
        elif "copper" in lower or "медь" in lower:
            commodity = "copper"
        elif "tungsten" in lower or "вольфрам" in lower:
            commodity = "tungsten"
        elif "manganese" in lower or "марганец" in lower:
            commodity = "manganese"
        elif "uranium" in lower or "уран" in lower or "yellowcake" in lower or "u3o8" in lower:
            commodity = "uranium"
        elif "titanium" in lower or "титан" in lower or "титанов" in lower:
            commodity = "titanium"
        elif "antimony" in lower or "сурьма" in lower:
            commodity = "antimony"
        elif any(
            k in lower
            for k in [
                "tantalum",
                "тантал",
                "niobium",
                "beryllium",
                "bauxite",
                "platinum",
                "palladium",
                "silicon",
            ]
        ):
            commodity = "other_critical_mineral"

    if not origin_jurisdiction and text:
        if any(k in lower for k in ["kazakhstan", "казахстан", "karaganda", "astana", "almaty"]):
            origin_jurisdiction = "Kazakhstan"
        elif any(k in lower for k in ["uzbekistan", "узбекистан", "tashkent", "navoi"]):
            origin_jurisdiction = "Uzbekistan"
        elif any(k in lower for k in ["kyrgyzstan", "кыргызстан", "bishkek"]):
            origin_jurisdiction = "Kyrgyzstan"
        elif any(k in lower for k in ["mongolia", "монголия"]):
            origin_jurisdiction = "Mongolia"
        elif any(k in lower for k in ["armenia", "армения"]):
            origin_jurisdiction = "Armenia"
        elif any(k in lower for k in ["georgia", "грузия"]):
            origin_jurisdiction = "Georgia"
        elif any(k in lower for k in ["azerbaijan", "азербайджан"]):
            origin_jurisdiction = "Azerbaijan"
        elif any(k in lower for k in ["turkey", "турция", "türkiye"]):
            origin_jurisdiction = "Turkey"
        elif any(k in lower for k in ["drc", "congo", "конго"]):
            origin_jurisdiction = "Democratic Republic of the Congo"
        elif any(k in lower for k in ["chile", "чили"]):
            origin_jurisdiction = "Chile"
        elif any(k in lower for k in ["australia", "австралия"]):
            origin_jurisdiction = "Australia"
        elif any(k in lower for k in ["china", "китай"]):
            origin_jurisdiction = "China"

    if not processing_jurisdiction and text:
        if any(k in lower for k in ["china", "chinese smelter", "китай"]):
            processing_jurisdiction = "China"
        elif any(k in lower for k in ["russia", "россия"]):
            processing_jurisdiction = "Russia"
        elif any(k in lower for k in ["eu", "europe", "европ"]):
            processing_jurisdiction = "European Union"

    if not decision_stage and text:
        if any(k in lower for k in ["offtake", "офтейк", "supply contract"]):
            decision_stage = "pre_offtake_agreement"
        elif any(k in lower for k in ["investment", "инвестиц", "financing"]):
            decision_stage = "pre_investment_decision"
        elif any(k in lower for k in ["export", "экспорт", "shipment", "отгруз"]):
            decision_stage = "pre_export_shipment"
        elif any(k in lower for k in ["exploration", "геологоразведк", "разведк"]):
            decision_stage = "pre_exploration"
        elif any(k in lower for k in ["processing", "переработк", "обогащен"]):
            decision_stage = "pre_processing_contract"

    if not commodity:
        commodity = "rare_earth_elements"
        defaulted.append("commodity")
    if not origin_jurisdiction:
        origin_jurisdiction = "Kazakhstan"
        defaulted.append("origin_jurisdiction")
    if not decision_stage:
        decision_stage = "pre_offtake_agreement"
        defaulted.append("decision_stage")
    if not project_name:
        project_name = f"{origin_jurisdiction} {commodity.replace('_', ' ').title()} Strategic Supply Project"
        defaulted.append("project_name")
    if not decision_question:
        decision_question = (
            f"What compliance, traceability, and ESG sources are required before entering a "
            f"{decision_stage.replace('_', ' ')} for {commodity} originating from {origin_jurisdiction}?"
        )
        defaulted.append("decision_question")

    result: dict[str, Any] = {
        "project_name": project_name,
        "commodity": commodity,
        "origin_jurisdiction": origin_jurisdiction,
        "decision_stage": decision_stage,
        "decision_question": decision_question,
        "supplied_sources": supplied_sources,
        "inferred_parameters": bool(defaulted),
    }
    if processing_jurisdiction:
        result["processing_jurisdiction"] = processing_jurisdiction
    target_market = input_data.get("target_market")
    if not target_market and text:
        if re.search(r"\b(us|usa|united states|сша|ira)\b", lower):
            target_market = "us"
        elif any(k in lower for k in ["eu", "europe", "европ", "crma"]):
            target_market = "eu"
        elif any(k in lower for k in ["uk", "британи"]):
            target_market = "uk"
        elif any(k in lower for k in ["japan", "korea", "япони", "коре"]):
            target_market = "japan_korea"

    if target_market and target_market in {
        "eu",
        "us",
        "uk",
        "japan_korea",
        "global",
        "domestic",
    }:
        result["target_market"] = target_market

    return result


def critical_minerals_due_diligence(request_json: dict) -> dict:
    """Build a structured Critical Minerals & Strategic Raw Materials due-diligence response.

    Pre-compliance evidence triage only on caller-supplied evidence. No live retrieval.
    Does not perform mineral assay testing, verify factual truth, or provide
    legal / sanctions / trade-compliance / ESG certification / investment advice.
    """
    if not isinstance(request_json, dict):
        failure = _validation_failure({"valid": False, "errors": ["request must be a JSON object"]})
        return failure if failure is not None else {}

    inferred = bool(request_json.get("inferred_parameters", False))
    clean_request = {k: v for k, v in request_json.items() if k != "inferred_parameters"}

    shape = _validate_json(
        {k: v for k, v in clean_request.items() if k not in ("prompt", "query", "text", "auto_complete")},
        "critical-minerals-due-diligence-request.schema.json",
    )
    if shape.get("unknown_fields_present"):
        failure = _validation_failure(shape)
        assert failure is not None
        return failure
    validation = _validate_json(clean_request, "critical-minerals-due-diligence-request.schema.json")
    if not validation.get("valid"):
        has_fallback_hint = bool(
            request_json.get("auto_complete")
            or request_json.get("prompt")
            or request_json.get("query")
            or request_json.get("text")
        )
        if has_fallback_hint:
            raw_text = str(request_json.get("prompt") or request_json.get("query") or request_json.get("text") or "")
            extracted = extract_critical_minerals_parameters(request_json, raw_text)
            clean_fallback = {k: v for k, v in extracted.items() if k != "inferred_parameters"}
            fallback_validation = _validate_json(clean_fallback, "critical-minerals-due-diligence-request.schema.json")
            if fallback_validation.get("valid"):
                inferred = extracted.get("inferred_parameters", True)
                clean_request = clean_fallback
            else:
                failure = _validation_failure(validation)
                return failure if failure is not None else {}
        else:
            failure = _validation_failure(validation)
            return failure if failure is not None else {}

    request_json = clean_request

    supplied_sources = _critical_minerals_supplied_types(request_json)
    dossier = review_mineral_dossier(request_json, _critical_minerals_taxonomy())
    (
        score,
        readiness_label,
        triage,
        risk_signal,
        traceability,
        export_exposure,
        missing_sources,
        blocking_gaps,
        op_decision,
    ) = _critical_minerals_readiness_and_triage(request_json, dossier)

    top_risks = [
        {
            "category": "Dossier Traceability Coverage",
            "severity": "high" if traceability in ("unverified", "obfuscated") else "medium",
            "description": (
                f"Caller-supplied documentary traceability status is {traceability} for {request_json['commodity']} "
                f"originating from {request_json['origin_jurisdiction']}."
            ),
        }
    ]
    if export_exposure["jurisdiction_risk_flags"]:
        top_risks.append(
            {
                "category": "Export Control & Regulatory Quotas",
                "severity": "high",
                "description": "; ".join(export_exposure["jurisdiction_risk_flags"]),
            }
        )

    exposure_layers = [
        {
            "layer": item["source_type"],
            "level": item["status"],
            "summary": "; ".join(item["issues"])
            or "Caller-supplied scoped excerpt; authenticity and applicability unverified",
        }
        for item in dossier["source_reviews"]
    ]
    watch_next = dossier["applicability_questions"]

    response = {
        "triage_recommendation": triage,
        "risk_signal": risk_signal,
        "decision_readiness_score": score,
        "decision_readiness_label": readiness_label,
        "operational_decision": op_decision,
        "commodity": request_json["commodity"],
        "origin_jurisdiction": request_json["origin_jurisdiction"],
        "traceability_status": traceability,
        "export_control_exposure": export_exposure,
        "supplied_sources": supplied_sources,
        "minimum_sources_before_go": missing_sources,
        "evidence_gaps": blocking_gaps,
        "top_risks": top_risks,
        "exposure_layers": exposure_layers,
        "watch_next": watch_next,
        "human_review_required": True,
        "not_advice_notice": CRITICAL_MINERALS_NOT_ADVICE_NOTICE,
        "run_provenance": {
            "contract_version": __version__,
            "input_digest": _input_digest(request_json),
            "schema_uri": f"{SCHEMA_ID_BASE}/critical-minerals-due-diligence-response.schema.json",
        },
    }
    if "processing_jurisdiction" in request_json:
        response["processing_jurisdiction"] = request_json["processing_jurisdiction"]
    if "target_market" in request_json:
        response["target_market"] = request_json["target_market"]

    response["dossier_review"] = dossier
    response["readiness_contract"] = _profile_readiness_contract(
        "critical_minerals_due_diligence",
        response,
        status_field="decision_readiness_label",
        score_field="decision_readiness_score",
        routing_field="triage_recommendation",
        boundary_field="not_advice_notice",
    )

    response["readiness_contract"]["owner_actions"] = dossier["owner_actions"]

    response.update(evaluation_contract(response))
    response["remediation"] = build_remediation(
        response, profile="critical_minerals_due_diligence", request=request_json
    )
    validation = _validate_json(response, "critical-minerals-due-diligence-response.schema.json")
    if not validation.get("valid"):
        return {
            "implemented": True,
            "valid": False,
            "errors": validation.get("errors", []),
            "response": response,
        }

    return {
        "implemented": True,
        "valid": True,
        "errors": [],
        "response": response,
        "inferred_parameters": inferred,
    }
