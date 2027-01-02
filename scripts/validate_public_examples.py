#!/usr/bin/env python3
"""Validate public JSON examples and runnable documentation commands."""

from __future__ import annotations

import hashlib
import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path

from jsonschema import ValidationError, validate

ROOT = Path(__file__).resolve().parents[1]
# The legacy scripts/agenda_intelligence.py wrapper shadows the package when
# running this file by path. Validate from the actual source package instead.
sys.path.insert(0, str(ROOT / "src"))
LOCAL_ENV = {
    **os.environ,
    "PYTHONPATH": os.pathsep.join(part for part in [str(ROOT / "src"), os.environ.get("PYTHONPATH", "")] if part),
}
NON_ASCII_HYPHENS = "\u2010\u2011\u2012\u2013\u2014\u2015\u2212"
DOCS_WITH_COMMANDS = [
    ROOT / "README.md",
    ROOT / "docs" / "quickstart.md",
    ROOT / "docs" / "tutorial.md",
]

MANUAL_DOC_COMMANDS = [
    "agenda-intelligence --help",
    "agenda-intelligence start technology-ai",
    "agenda-intelligence validate-brief examples/agenda-brief.json",
    "agenda-intelligence validate-evidence examples/source/evidence-pack.json",
    "agenda-intelligence source-plan technology-ai",
    "agenda-intelligence score examples/agenda-brief.json",
    "agenda-intelligence score examples/agenda-brief.json --evidence examples/source/evidence-pack.json",
    "agenda-intelligence score examples/before-after/eu-ai-act.md",
    "agenda-intelligence score examples/before-after/sanctions-routing.md",
    "agenda-intelligence score examples/before-after/red-sea-shipping.md",
    "agenda-intelligence memo-quality-bench tests/fixtures/memo_quality --format json",
    "agenda-intelligence weekly-delta-bench tests/fixtures/weekly_delta --format json",
    "agenda-intelligence review-answer examples/output-verification/rag-answer.json --format json",
    "agenda-intelligence review-answer examples/output-verification/rag-answer-revised.json --strict",
]


def load_json(path: Path) -> object:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON in {path.relative_to(ROOT)}: {exc}") from exc


def validate_with_schema(path: Path, schema: object, label: str) -> None:
    try:
        validate(load_json(path), schema)
    except ValidationError as exc:
        where = "/".join(str(part) for part in exc.absolute_path) or "<root>"
        raise SystemExit(f"{path.relative_to(ROOT)} failed {label} schema at {where}: {exc.message}") from exc


def validate_a2a_jsonrpc_example(path: Path) -> None:
    data = load_json(path)
    if not isinstance(data, dict):
        raise SystemExit(f"{path.relative_to(ROOT)} is not a JSON object")
    if data.get("jsonrpc") != "2.0":
        raise SystemExit(f"{path.relative_to(ROOT)} must set jsonrpc to 2.0")
    if not isinstance(data.get("id"), str):
        raise SystemExit(f"{path.relative_to(ROOT)} must include a string id")
    if data.get("method") not in {"agent/card", "message/send"}:
        raise SystemExit(f"{path.relative_to(ROOT)} must use a supported A2A example method")
    if data.get("method") == "message/send" and not isinstance(data.get("params"), dict):
        raise SystemExit(f"{path.relative_to(ROOT)} message/send example must include params")


def validate_examples() -> None:
    evidence_schema = load_json(ROOT / "schemas" / "v1" / "evidence-pack.schema.json")
    brief_schema = load_json(ROOT / "schemas" / "v1" / "agenda-brief.schema.json")
    audit_schema = load_json(ROOT / "schemas" / "v1" / "evidence-audit.schema.json")
    request_schema = load_json(ROOT / "schemas" / "v1" / "agenda-request.schema.json")
    grounded_check_schema = load_json(ROOT / "schemas" / "v1" / "grounded-check-request.schema.json")
    claim_verification_schema = load_json(ROOT / "schemas" / "v1" / "claim-verification-request.schema.json")
    evidence_packet_schema = load_json(ROOT / "schemas" / "v1" / "evidence-packet-request.schema.json")
    evidence_review_schema = load_json(ROOT / "schemas" / "v1" / "evidence-review-request.schema.json")
    pre_action_check_schema = load_json(ROOT / "schemas" / "v1" / "pre-action-check-request.schema.json")
    agent_financial_guard_schema = load_json(ROOT / "schemas" / "v1" / "agent-financial-guard-request.schema.json")
    m2m_escrow_arbiter_schema = load_json(ROOT / "schemas" / "v1" / "m2m-escrow-arbiter-request.schema.json")

    assurance_example_dir = ROOT / "examples" / "agent-control-assurance"
    inspect_example_dir = ROOT / "examples" / "agent-control-assurance-inspect" / "agenda_control_assurance_inspect"
    # Locally installed dependencies are not public evidence packets.
    json_files = sorted(
        path
        for path in (ROOT / "examples").glob("**/*.json")
        if not path.is_relative_to(assurance_example_dir / "node_modules")
        and not path.is_relative_to(inspect_example_dir / "node_modules")
    )
    if not json_files:
        raise SystemExit("No examples/**/*.json files found")

    trace_dir = ROOT / "examples" / "product-shell" / "full-analyze-trace"
    trace_request_files = {trace_dir / "01-request.json"}
    trace_doc_files = {
        trace_dir / "02-routing.json",
        trace_dir / "03-memo.json",
        trace_dir / "04-validation.json",
        trace_dir / "05-audit.json",
        trace_dir / "06-score.json",
    }
    commercial_fixture_dirs = {
        ROOT / "examples" / "kazakhstan-middle-corridor",
        ROOT / "examples" / "kazakhstan-market-entry-readiness",
        ROOT / "examples" / "cis-secondary-sanctions",
        ROOT / "examples" / "agentic-interaction-trust",
        ROOT / "examples" / "gulf-maritime-exposure",
        ROOT / "examples" / "critical-minerals-due-diligence",
        ROOT / "examples" / "dual-use-technology-export",
    }
    a2a_fixture_dir = ROOT / "examples" / "a2a"
    pre_action_fixture_dir = ROOT / "examples" / "pre-action-check"
    eu_watermark_dir = ROOT / "examples" / "eu-sanctions-watermark"
    eu_watermark_input = eu_watermark_dir / "incident-2026-12-27.json"
    eu_watermark_output = eu_watermark_dir / "receipt-2026-12-27.json"

    for path in json_files:
        data = load_json(path)

        if path.is_relative_to(ROOT / "examples" / "mcp-integration-check"):
            from agenda_intelligence.mcp_check import validate_config

            validate_config(data)
        elif path.is_relative_to(ROOT / "examples" / "report-review"):
            validate_with_schema(path, audit_schema, "report-review evidence-audit")
        elif path.name == "package.json":
            if not isinstance(data, dict) or data.get("private") is not True:
                raise SystemExit(f"Example package manifest must be private: {path.relative_to(ROOT)}")
        elif path == assurance_example_dir / "package-lock.json":
            # Dependency metadata, not an evidence packet. npm ci verifies
            # the locked tarballs; also check the manifest and pinned versions.
            manifest = load_json(assurance_example_dir / "package.json")
            if not isinstance(data, dict) or not isinstance(manifest, dict):
                raise SystemExit("Invalid control assurance dependency metadata")
            packages = data.get("packages")
            pinned = {"@agenda-intelligence/vizier-sdk": "0.5.18"}
            if (
                data.get("lockfileVersion") != 3
                or manifest.get("private") is not True
                or manifest.get("dependencies") != pinned
                or not isinstance(packages, dict)
                or set(packages) != {"", "node_modules/@agenda-intelligence/vizier-sdk", "node_modules/zod"}
                or packages.get("", {}).get("dependencies") != pinned
                or packages.get("node_modules/@agenda-intelligence/vizier-sdk", {}).get("version") != "0.5.18"
                or packages.get("node_modules/zod", {}).get("version") != "4.6.7"
            ):
                raise SystemExit("Control assurance example dependency lock does not match the tested versions")
        elif path == inspect_example_dir / "package-lock.json":
            # Fixed, synthetic Inspect adapter: check the tested SDK and
            # transitive dependency, their registry URLs, and tarball pins.
            manifest = load_json(inspect_example_dir / "package.json")
            pinned = {"@agenda-intelligence/vizier-sdk": "0.5.19"}
            sdk_url = "https://registry.npmjs.org/@agenda-intelligence/vizier-sdk/-/vizier-sdk-0.5.19.tgz"
            packages = data.get("packages") if isinstance(data, dict) else None
            sdk = packages.get("node_modules/@agenda-intelligence/vizier-sdk") if isinstance(packages, dict) else None
            zod = packages.get("node_modules/zod") if isinstance(packages, dict) else None
            if (
                not isinstance(data, dict)
                or data.get("lockfileVersion") != 3
                or not isinstance(manifest, dict)
                or manifest.get("private") is not True
                or manifest.get("type") != "module"
                or manifest.get("dependencies") != pinned
                or "scripts" in manifest
                or not isinstance(packages, dict)
                or set(packages) != {"", "node_modules/@agenda-intelligence/vizier-sdk", "node_modules/zod"}
                or not isinstance(packages.get(""), dict)
                or packages[""].get("dependencies") != pinned
                or not isinstance(sdk, dict)
                or sdk.get("version") != "0.5.19"
                or sdk.get("dependencies") != {"zod": "4.6.7"}
                or sdk.get("resolved") != sdk_url
                or sdk.get("integrity")
                != (
                    "sha512-glatebWQpkVEnyzcvgGfuwesjy8Dh3wUC+yKUT0dERe" "yca4+XBhB5ksCXq75v+RV76GJBAnNPFQFTPVwz+RhCQ=="
                )
                or not isinstance(zod, dict)
                or zod.get("version") != "4.6.7"
                or zod.get("resolved") != "https://registry.npmjs.org/zod/-/zod-4.6.7.tgz"
                or zod.get("integrity")
                != (
                    "sha512-g8W2D2kU6a8untc053fX1uVBKzM7yqAxW/3zwk83+6R" "yF2+SKOuV+c0wBDhUwzV1PaGapmZH+rmcUzPf+3CGwg=="
                )
            ):
                raise SystemExit("Inspect example dependency lock does not match the tested versions and tarballs")
        elif path in {eu_watermark_input, eu_watermark_output}:
            # This fixed, metadata-only example never certifies sanctions
            # coverage. Recompute the entire deterministic receipt from its
            # strict dossier and bind the exact input bytes; do not exempt it
            # from public-example validation or accept arbitrary new files.
            from eu_legal_watermark_receipt import (
                invalid_number,
                receipt,
                strict_object,
            )

            raw_input = eu_watermark_input.read_bytes()
            raw_output = eu_watermark_output.read_bytes()
            if len(raw_input) > 100_000 or len(raw_output) > 100_000:
                raise SystemExit("EU watermark example exceeds metadata-only size limits")
            try:
                dossier = json.loads(raw_input, object_pairs_hook=strict_object, parse_constant=invalid_number)
                actual = json.loads(raw_output, object_pairs_hook=strict_object, parse_constant=invalid_number)
                expected = receipt(dossier)
                expected["input_file_sha256"] = hashlib.sha256(raw_input).hexdigest()
            except (ValueError, TypeError, KeyError, AttributeError) as exc:
                raise SystemExit("EU watermark evidence or receipt is invalid") from exc
            if (
                actual != expected
                or actual.get("status") != "review_required"
                or actual.get("hold_clearance") is not False
                or actual.get("no_data_merge") is not True
                or actual.get("screening_verdict") is not None
                or actual.get("verified_missing_listings") is not None
            ):
                raise SystemExit("EU watermark receipt differs from deterministic non-authorizing evidence")
        elif path == ROOT / "examples" / "service-payment-reconciliation" / "fixture.json":
            # Exercise the public read-only diagnostic through its CLI. The
            # intentional review-required exit is part of the evidence contract.
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "reconcile_service_receipts.py"), str(path)],
                capture_output=True,
                text=True,
                check=False,
                timeout=10,
            )
            try:
                report = json.loads(result.stdout)
            except json.JSONDecodeError as exc:
                raise SystemExit("Service payment fixture did not produce a JSON report") from exc
            if (
                result.returncode != 2
                or report.get("status") != "review_required"
                or report.get("human_review_required") is not True
                or report.get("summary")
                != {
                    "delivery_record_count": 1,
                    "exact_address_warning_count": 1,
                    "incoming_record_count": 2,
                    "matched_record_count": 1,
                }
                or report.get("transfers")
                != [
                    {
                        "address_screening": {"roles": [], "status": "no_exact_match_in_supplied_snapshot"},
                        "delivery_index": 0,
                        "reasons": [],
                        "status": "records_matched",
                        "transfer_index": 0,
                    },
                    {
                        "address_screening": {
                            "roles": ["payer"],
                            "status": "exact_address_match_in_supplied_snapshot",
                        },
                        "reasons": ["unmatched_transfer"],
                        "status": "review_required",
                        "transfer_index": 1,
                    },
                ]
                or any(
                    report.get(field) is not False
                    for field in (
                        "authorization_granted",
                        "payout_authorized",
                        "refund_authorized",
                        "settlement_authorized",
                    )
                )
                or any(
                    report.get(field) != "not_assessed"
                    for field in ("sanctions_aml", "identity", "source_of_funds", "revenue_recognition")
                )
            ):
                raise SystemExit("Service payment fixture differs from expected non-authorizing evidence")
        elif path == ROOT / "examples" / "payment-delivery-review" / "results.json":
            # This is a recorded offline example result, not a public API
            # request or an authorization artifact. Its full replay equality
            # is separately asserted by test_payment_delivery_review_example.
            if (
                not isinstance(data, dict)
                or data.get("schema") != "agenda.synthetic-payment-delivery-review.example.v1"
                or data.get("synthetic") is not True
                or data.get("result") != "human_review_required"
                or data.get("release_allowed") is not False
                or data.get("retry_allowed") is not False
                or data.get("payment_reference")
                != {"payment_id": "fictional-payment-reference-01", "settlement_status": "not_assessed"}
            ):
                raise SystemExit("Payment delivery review fixture is not non-authorizing synthetic evidence")
            try:
                observations = data["delivery"]["observations"]
                claims = data["claim_review"]
                archive = data["archive_observations"]
                if (
                    data["delivery"]["preserved_binding_fields"] != 7
                    or [x["verdict"] for x in observations] != ["inconclusive", "matched"]
                    or claims["matching_mapping"]["status"] != "matched_declarations"
                    or claims["wrong_scope_mapping"]["status"] != "hold"
                    or claims["wrong_scope_mapping"]["rows"][0]["findings"] != ["scope_mismatch"]
                    or [
                        archive[key]["observed_records"]
                        for key in (
                            "early_duplicate_scenario",
                            "terminal_duplicate_scenario",
                            "terminal_single_control",
                        )
                    ]
                    != [1, 2, 1]
                    or archive["terminal_duplicate_scenario"]["review"]["snapshot_review"]["findings"]
                    != ["duplicate_effect"]
                    or any(
                        x["human_review_required"] is not True or x["authorization_granted"] is not False
                        for x in [*observations, *claims.values()]
                    )
                    or any(
                        x["review"]["human_review_required"] is not True
                        or x["review"]["retry_allowed"] is not False
                        or x["review"]["release_allowed"] is not False
                        or x["review"]["actual_finality"] != "not_assessed"
                        for x in archive.values()
                    )
                ):
                    raise ValueError("review values differ")
            except (KeyError, IndexError, TypeError, AttributeError, ValueError) as exc:
                raise SystemExit("Payment delivery review fixture differs from expected bounded evidence") from exc
        elif path == ROOT / "examples" / "product-pilot" / "session-template.json":
            # Only a blank template belongs in public examples. Actual pilot
            # measurements, consent and participant mappings remain private.
            fields = {
                "session_label",
                "product",
                "consent_recorded",
                "utc_date",
                "owner_practice",
                "comparison_method",
                "input_admitted",
                "domain_outcome_observed",
                "paid_completion_observed",
                "human_confirmed_useful_findings",
                "human_confirmed_false_holds",
                "human_unresolved_findings",
                "review_minutes_before",
                "review_minutes_assisted",
                "finding_changed_output",
                "voluntary_repeat_session",
            }
            validate_with_schema(
                path,
                {
                    "type": "object",
                    "additionalProperties": False,
                    "required": sorted(fields),
                    "properties": {field: {"type": "null"} for field in fields},
                },
                "blank-pilot-template",
            )
        elif path in trace_request_files:
            validate_with_schema(path, request_schema, "agenda-request")
        elif path in trace_doc_files:
            continue
        elif path == ROOT / "examples" / "shipment-recovery" / "fixture.json":
            # Public synthetic packet only. The Node regression suite exercises
            # the exact same fixture and asserts shortlist and issue codes.
            validate_with_schema(
                path,
                {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["as_of", "max_confirmation_age_minutes", "shipment", "offers"],
                    "properties": {
                        "as_of": {"type": "string", "format": "date-time"},
                        "max_confirmation_age_minutes": {"type": "integer", "minimum": 1, "maximum": 1440},
                        "shipment": {
                            "type": "object",
                            "required": [
                                "origin",
                                "destination",
                                "equipment",
                                "gross_kg",
                                "currency",
                                "pickup_by",
                                "deliver_by",
                                "empty_return_location",
                                "empty_return_by",
                                "release",
                                "required_extra_charges",
                            ],
                        },
                        "offers": {
                            "type": "array",
                            "minItems": 5,
                            "maxItems": 5,
                            "items": {
                                "type": "object",
                                "required": [
                                    "id",
                                    "origin",
                                    "destination",
                                    "equipment",
                                    "currency",
                                    "empty_return_location",
                                    "max_gross_kg",
                                    "availability",
                                    "valid_until",
                                    "pickup_at",
                                    "delivery_at",
                                    "empty_return_at",
                                    "checks",
                                    "price_confirmation",
                                    "charges_minor",
                                    "total_minor",
                                    "no_unpriced_exclusions",
                                ],
                                "properties": {
                                    "id": {"type": "string", "minLength": 1},
                                    "total_minor": {"type": "integer", "minimum": 0},
                                    "charges_minor": {"type": "object"},
                                    "no_unpriced_exclusions": {"type": "boolean"},
                                },
                            },
                        },
                    },
                },
                "shipment-recovery synthetic packet",
            )
        elif path.is_relative_to(a2a_fixture_dir):
            validate_a2a_jsonrpc_example(path)
        elif any(path.is_relative_to(directory) for directory in commercial_fixture_dirs):
            continue
        elif path.is_relative_to(ROOT / "examples" / "agent-financial-guard"):
            validate_with_schema(path, agent_financial_guard_schema, "agent-financial-guard-request")
        elif path.is_relative_to(ROOT / "examples" / "m2m-escrow-arbiter"):
            validate_with_schema(path, m2m_escrow_arbiter_schema, "m2m-escrow-arbiter-request")
        elif path.name.endswith(".evidence.json") or path.name == "evidence-pack.json":
            validate_with_schema(path, evidence_schema, "evidence-pack")
        elif path.name == "agenda-brief.json" or path.name.endswith(".brief.json"):
            validate_with_schema(path, brief_schema, "agenda-brief")
        elif path in {
            ROOT / "examples" / "output-verification" / "rag-answer.json",
            ROOT / "examples" / "output-verification" / "rag-answer-revised.json",
            ROOT / "examples" / "strategic-orientation" / "before.json",
            ROOT / "examples" / "strategic-orientation" / "after.json",
        }:
            if not isinstance(data, dict) or set(data) != {"answer", "sources"}:
                raise SystemExit(f"{path.relative_to(ROOT)} must contain exactly answer and sources")
            # Execute from the root, not this script's directory: the legacy
            # scripts/agenda_intelligence.py filename shadows the package.
            checked = subprocess.run(
                [sys.executable, "-m", "agenda_intelligence.cli", "review-answer", str(path), "--format", "json"],
                cwd=ROOT,
                env=LOCAL_ENV,
                capture_output=True,
                text=True,
            )
            if checked.returncode:
                raise SystemExit(f"{path.relative_to(ROOT)} failed RAG adapter contract: {checked.stderr}")
        elif path == ROOT / "examples" / "output-verification" / "replay-cases.json":
            if not isinstance(data, list) or not data:
                raise SystemExit(f"{path.relative_to(ROOT)} must contain replay cases")
            for case in data:
                if not isinstance(case, dict) or set(case) != {
                    "id",
                    "input",
                    "expected_next_action",
                    "expected_reason",
                }:
                    raise SystemExit(f"{path.relative_to(ROOT)} contains an invalid replay case")
                if case["expected_next_action"] not in {"block", "review", "insufficient"}:
                    raise SystemExit(f"{path.relative_to(ROOT)} contains an unsupported expected action")
                if not all(isinstance(case[key], str) and case[key] for key in ["id", "expected_reason"]):
                    raise SystemExit(f"{path.relative_to(ROOT)} requires nonempty case IDs and reason codes")
                try:
                    validate(case["input"], audit_schema)
                except ValidationError as exc:
                    raise SystemExit(
                        f"{path.relative_to(ROOT)} {case['id']} failed evidence-audit: {exc.message}"
                    ) from exc
        elif path.is_relative_to(ROOT / "examples" / "output-verification"):
            validate_with_schema(path, audit_schema, "evidence-audit")
        elif path.name.endswith(".audit.json"):
            validate_with_schema(path, audit_schema, "evidence-audit")
        elif path.is_relative_to(ROOT / "examples" / "grounded-check"):
            validate_with_schema(path, grounded_check_schema, "grounded-check-request")
        elif path.is_relative_to(ROOT / "examples" / "claim-verification") or path.is_relative_to(
            ROOT / "examples" / "data-center-power-readiness"
        ):
            validate_with_schema(path, claim_verification_schema, "claim-verification-request")
        elif path.is_relative_to(ROOT / "examples" / "evidence-packet"):
            validate_with_schema(path, evidence_packet_schema, "evidence-packet-request")
        elif path.is_relative_to(ROOT / "examples" / "evidence-review"):
            validate_with_schema(path, evidence_review_schema, "evidence-review-request")
        elif path.is_relative_to(pre_action_fixture_dir):
            if path.name == "replay-cases.json":
                replay = load_json(path)
                if not isinstance(replay, dict) or not isinstance(replay.get("base_request"), dict):
                    raise SystemExit(f"{path.relative_to(ROOT)} must contain a base_request object")
                try:
                    validate(replay["base_request"], pre_action_check_schema)
                except ValidationError as exc:
                    where = "/".join(str(part) for part in exc.absolute_path) or "<root>"
                    raise SystemExit(
                        f"{path.relative_to(ROOT)} base_request failed pre-action-check-request schema "
                        f"at {where}: {exc.message}"
                    ) from exc
                if not isinstance(replay.get("cases"), list) or len(replay["cases"]) != 20:
                    raise SystemExit(f"{path.relative_to(ROOT)} must contain exactly 20 replay cases")
            else:
                validate_with_schema(path, pre_action_check_schema, "pre-action-check-request")
        elif path.is_relative_to(ROOT / "examples" / "signed-completeness-receipt"):
            receipt_doc = load_json(path)
            if path.name.endswith("documents.json"):
                if not isinstance(receipt_doc, dict) or not isinstance(receipt_doc.get("documents"), list):
                    raise SystemExit(f"{path.relative_to(ROOT)} must be a document set with a documents list")
            elif (
                not isinstance(receipt_doc, dict)
                or receipt_doc.get("format") != "agenda-completeness-receipt+jws"
                or not isinstance(receipt_doc.get("token"), str)
            ):
                raise SystemExit(f"{path.relative_to(ROOT)} must be a completeness receipt (format and token)")
        elif path.name == "agenda-request.json" or path.name.endswith(".request.json"):
            validate_with_schema(path, request_schema, "agenda-request")
        else:
            raise SystemExit(f"No validation rule for public example JSON: {path.relative_to(ROOT)}")

    source_backed = sorted((ROOT / "examples" / "source-backed").glob("*.evidence.json"))
    if not source_backed:
        raise SystemExit("No examples/source-backed/*.evidence.json files found")
    for path in source_backed:
        data = load_json(path)
        if not isinstance(data, dict):
            raise SystemExit(f"{path.relative_to(ROOT)} is not a JSON object")
        if data.get("evidence_mode") not in {"live_source_backed", "mixed"}:
            raise SystemExit(f"{path.relative_to(ROOT)} must use live_source_backed or mixed evidence_mode")
        if data.get("evidence_mode") == "live_source_backed" and not data.get("retrieved_at"):
            raise SystemExit(f"{path.relative_to(ROOT)} missing retrieved_at for live source-backed evidence")
        if "example.com" in path.read_text(encoding="utf-8"):
            raise SystemExit(f"{path.relative_to(ROOT)} contains example.com; use real or clearly synthetic URLs")


def iter_shell_blocks(markdown: str) -> list[str]:
    return re.findall(r"```(?:bash|sh|shell)\n(.*?)```", markdown, flags=re.DOTALL)


def extract_runnable_commands(block: str) -> list[str]:
    commands: list[str] = []
    for raw_line in block.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.endswith("\\"):
            # Multiline continuations are common in documentation examples
            # (curl, pip with many flags). Only fail if the multiline command
            # is one the smoke test would otherwise execute, since silent
            # truncation of an agenda-intelligence command would mask coverage.
            if line.startswith(("agenda-intelligence ", "mkdir ", "cp ")):
                raise SystemExit(f"Multiline runnable command is not supported by doc smoke test: {line}")
            continue
        if any(ch in line for ch in NON_ASCII_HYPHENS):
            raise SystemExit(f"Non-ASCII hyphen in shell command: {line}")
        if "source-requirements/technology-ai/" in line:
            raise SystemExit(f"Directory-style technology-ai source path in shell command: {line}")
        # Installation, cloning, and cd snippets are copyable docs, but not useful as
        # package smoke tests inside CI. Local mkdir/cp setup lines are safe and keep
        # following validation commands runnable.
        if line.startswith(("pip ", "python -m pip ", "git ", "cd ")):
            continue
        if ">" in line or "<" in line:
            continue
        if line.startswith(("agenda-intelligence ", "mkdir ", "cp ")):
            commands.append(line)
    return commands


def command_to_argv(command: str) -> list[str]:
    parts = shlex.split(command)
    if not parts:
        raise ValueError(command)
    if parts[0] != "agenda-intelligence":
        if parts[0] not in {"mkdir", "cp"}:
            raise ValueError(f"unsupported documentation command: {command}")
        return parts
    return [sys.executable, "-m", "agenda_intelligence.cli", *parts[1:]]


def run_command(command: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        command_to_argv(command),
        cwd=ROOT,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=LOCAL_ENV,
        check=False,
    )


def smoke_markdown_commands() -> None:
    runnable: list[tuple[Path, str]] = []
    for path in DOCS_WITH_COMMANDS:
        text = path.read_text(encoding="utf-8")
        for block in iter_shell_blocks(text):
            runnable.extend((path, cmd) for cmd in extract_runnable_commands(block))

    for command in MANUAL_DOC_COMMANDS:
        if command not in [cmd for _, cmd in runnable]:
            runnable.append((ROOT / "<manual-doc-command>", command))

    if not runnable:
        raise SystemExit("No runnable agenda-intelligence commands found in docs")

    cleanup_paths = [ROOT / "evidence-pack.json", ROOT / "evidence-review.md"]
    try:
        for path, command in runnable:
            result = run_command(command)
            if result.returncode != 0:
                raise SystemExit(
                    f"Markdown command failed in {path.relative_to(ROOT)}:\n"
                    f"  {command}\nSTDOUT:\n{result.stdout}\nSTDERR:\n{result.stderr}"
                )
    finally:
        for cleanup_path in cleanup_paths:
            cleanup_path.unlink(missing_ok=True)


def main() -> None:
    validate_examples()
    smoke_markdown_commands()
    print("OK: public examples and markdown commands validate")


if __name__ == "__main__":
    main()
