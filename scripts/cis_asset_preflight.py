"""CIS-only protected metadata and canonical public snapshot observation.

No deployment authority. In particular, no asset session, upload, PATCH, or
version activation. The additional modern version-detail GET is constrained to
one already verified active CIS version (no modules or source requested).
"""

import hashlib
import http.client
import importlib.util
import json
import os
import pathlib
import re
import ssl
import sys
from datetime import datetime, timedelta, timezone

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("cis_read_base", ROOT / "scripts/middle_cis_readonly.py")
base = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(base)
WORKFLOW = ".github/workflows/cis-asset-config-readonly.yml"
TARGET = "cis-secondary"
WORKER = base.TARGETS[TARGET]["worker"]
HOST = "sanctions-index.agendamcp.dpdns.org"
PATH = "/sanctions-name-index-compact.json"
SNAPSHOT_SHA256 = "73aabad08ad13988c55c056b2a0ce01824d435303fba1e7fe9604f2bae25a601"
SNAPSHOT_BYTES = 3_304_357
STAGES = {
    "configuration",
    "active_state",
    "routes",
    "domains",
    "legacy_version",
    "canonical_snapshot",
    "modern_asset_config",
    "final_state",
    "observation",
}


class Incomplete(Exception):
    def __init__(self, stage, category="assertion_mismatch"):
        self.stage = stage if stage in STAGES else "observation"
        self.category = (
            category if category in base.FAILURE_CATEGORIES | {"assertion_mismatch"} else "unexpected_failure"
        )
        super().__init__()


def authorized(env):
    sha = env.get("GITHUB_SHA", "")
    return (
        env.get("GITHUB_ACTIONS") == "true"
        and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        and env.get("GITHUB_REPOSITORY") == base.REPOSITORY
        and env.get("GITHUB_REF") == base.REF
        and env.get("GITHUB_WORKFLOW_REF") == f"{base.REPOSITORY}/{WORKFLOW}@{base.REF}"
        and env.get("GITHUB_RUN_ATTEMPT") == "1"
        and re.fullmatch(r"[a-f0-9]{40}", sha)
        and sha == env.get("REVIEWED_SHA") == env.get("GITHUB_WORKFLOW_SHA")
    )


def modern_read(account, token, active):
    if (
        not re.fullmatch(r"[a-f0-9]{32}", account)
        or hashlib.sha256(account.encode("ascii")).hexdigest() != base.ACCOUNT_SHA256
        or not re.fullmatch(r"[A-Za-z0-9_-]{20,200}", token)
        or not isinstance(active, str)
        or not base.UUID.fullmatch(active)
    ):
        raise Incomplete("modern_asset_config", "credential_input_invalid")
    # Exact existing Worker and verified UUID, never `latest`, include=modules,
    # arbitrary account/Worker/path, redirect, proxy or retry.
    path = f"/client/v4/accounts/{account}/workers/workers/{WORKER}/versions/{active}"
    conn = http.client.HTTPSConnection("api.cloudflare.com", timeout=15, context=ssl.create_default_context())
    try:
        conn.request("GET", path, headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise Incomplete("modern_asset_config", base.http_failure(response.status))
        if (
            response.getheader("Location") is not None
            or response.getheader("Content-Encoding", "identity") != "identity"
            or response.headers.get_content_type() != "application/json"
        ):
            raise Incomplete("modern_asset_config", "malformed_http_response")
        raw = response.read(base.MAX_BYTES + 1)
        if len(raw) > base.MAX_BYTES:
            raise Incomplete("modern_asset_config", "malformed_http_response")
        try:
            data = json.loads(raw.decode("utf-8"), object_pairs_hook=base.unique, parse_constant=base.reject_number)
        except (ValueError, base.UnsafeResponse):
            raise Incomplete("modern_asset_config", "malformed_json") from None
        shape = base.envelope_shape(data)
        arrays = shape["errors_empty"] and shape["messages_empty"]
        null_pair = shape["errors_null"] and shape["messages_null"]
        if not (shape["object"] and shape["success_true"] and shape["result_object"] and (arrays or null_pair)):
            raise Incomplete("modern_asset_config", "malformed_envelope")
        return data["result"]
    except (OSError, http.client.HTTPException):
        raise Incomplete("modern_asset_config", "transport_error") from None
    finally:
        conn.close()


def asset_config_assertions(document, active):
    # Only fixed assertions leave the observation. Do not enumerate the
    # remainder of the response, bindings, URLs, or any identifiers.
    result = document if isinstance(document, dict) else {}
    assets = result.get("assets")
    config = assets.get("config") if isinstance(assets, dict) else None
    present = isinstance(config, dict)
    row = config if present else {}
    flags = {
        "modern_version_identity_matches": result.get("id") == active,
        "asset_config_present": present,
        "run_worker_first_matches": row.get("run_worker_first") is True,
        "html_handling_matches": row.get("html_handling") == "none",
        "not_found_handling_matches": row.get("not_found_handling") == "none",
        # Official modern config base_path default is root. An explicit null,
        # non-root or any unknown fields are not equivalent to the default.
        "base_path_matches": present and row.get("base_path", "/") == "/",
        "asset_config_fields_reviewed": present
        and set(row) <= {"run_worker_first", "html_handling", "not_found_handling", "base_path"},
    }
    flags["asset_config_matches"] = all(flags.values())
    return flags


def snapshot_bytes_assertions(raw, *, now=None):
    flags = {
        "snapshot_size_matches": len(raw) == SNAPSHOT_BYTES,
        "snapshot_digest_matches": hashlib.sha256(raw).hexdigest() == SNAPSHOT_SHA256,
    }
    if not all(flags.values()):
        return flags
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=base.unique, parse_constant=base.reject_number)
        date = datetime.fromisoformat(data["generated_at_utc"].replace("Z", "+00:00"))
        now = now or datetime.now(timezone.utc)
        summary = data["summary"]
        entries = data["entries"]
        present = {str(row[0]).upper() for row in entries if row}
        flags.update(
            {
                "snapshot_schema_matches": data.get("schema_version") == "sanctions-name-index-compact.v1",
                "snapshot_freshness_matches": date.tzinfo is not None
                and timedelta(0) <= now - date <= timedelta(days=3),
                "snapshot_count_gate_matches": isinstance(entries, list)
                and type(summary.get("name_count")) is int
                and len(entries) == summary["name_count"]
                and len(entries) >= 60_000
                and summary.get("source_count") == 4,
                "snapshot_canary_gate_matches": {"SBERBANK OF RUSSIA", "GAZPROM NEFT"} <= present,
            }
        )
    except (ValueError, KeyError, TypeError, AttributeError, IndexError, base.UnsafeResponse):
        flags["snapshot_schema_matches"] = False
    return flags


def public_snapshot():
    # Fresh public GET only. No Cloudflare headers/token, no cookies, no redirect.
    conn = http.client.HTTPSConnection(HOST, timeout=60, context=ssl.create_default_context())
    try:
        conn.request("GET", PATH, headers={"Accept": "application/json", "Cache-Control": "no-cache"})
        response = conn.getresponse()
        if response.status != 200:
            raise Incomplete("canonical_snapshot", base.http_failure(response.status))
        if (
            response.getheader("Location") is not None
            or response.getheader("Content-Encoding", "identity") != "identity"
            or response.headers.get_content_type() != "application/json"
        ):
            raise Incomplete("canonical_snapshot", "malformed_http_response")
        flags = snapshot_bytes_assertions(response.read(SNAPSHOT_BYTES + 1))
        flags["snapshot_origin_matches"] = response.getheader("x-agenda-snapshot-origin") == "worker-static-assets"
        flags["snapshot_eu_hold_header_matches"] = (
            response.getheader("x-agenda-snapshot-coverage") == "eu_package_22_verification_pending"
        )
        return flags
    except (OSError, http.client.HTTPException):
        raise Incomplete("canonical_snapshot", "transport_error") from None
    finally:
        conn.close()


def observe(query, modern, public, expected):
    target = base.TARGETS[TARGET]
    flags = {"independent_staged_byte_proof": False}
    stage = "active_state"
    try:
        first = base.state(query("deployments"), query("versions"))
        flags["active_latest_same"] = first[1] == first[2]
        if not flags["active_latest_same"]:
            raise Incomplete(stage)
        stage = "routes"
        flags["canonical_route_matches"] = (
            base.route_classification(query("routes"), target) == "snapshot_route_https_path"
        )
        if not flags["canonical_route_matches"]:
            raise Incomplete(stage)
        stage = "domains"
        flags["custom_domains_match"] = base.domain_matches(query("domains"), target)
        if not flags["custom_domains_match"]:
            raise Incomplete(stage)
        stage = "legacy_version"
        legacy = query("version", first[1])
        resources = legacy["resources"]
        named = resources.get("script", {}).get("named_handlers")
        bindings = base.binding_checks(resources, expected, target, version=True)
        flags.update(
            {
                "legacy_version_identity_matches": legacy["id"] == first[1],
                "named_snapshot_export_present": isinstance(named, list)
                and any(isinstance(row, dict) and row.get("name") == "CisSnapshotLookup" for row in named),
                "asset_descriptor_matches": bindings.get("snapshot_asset_descriptor_matches") is True,
                "eu_package_hold_matches": bindings.get("eu_package_hold_matches") is True,
                "version_bindings_match": bindings.get("descriptors_match") is True
                and bindings.get("reviewed_secret_descriptors_match") is True
                and bindings.get("secret_shapes_safe") is True,
            }
        )
        if not all(
            flags[key]
            for key in (
                "legacy_version_identity_matches",
                "named_snapshot_export_present",
                "asset_descriptor_matches",
                "eu_package_hold_matches",
                "version_bindings_match",
            )
        ):
            raise Incomplete(stage)
        stage = "canonical_snapshot"
        observed = public()
        flags.update(observed)
        # A stale exact snapshot prohibits rollout, but the new GET-only
        # routing evidence can still be gathered without any mutation. Do not
        # discard that evidence or rerun merely to diagnose config.
        if not all(value for key, value in observed.items() if key != "snapshot_freshness_matches"):
            raise Incomplete(stage)
        stage = "modern_asset_config"
        flags.update(asset_config_assertions(modern(first[1]), first[1]))
        if not flags["asset_config_matches"]:
            raise Incomplete(stage)
        stage = "final_state"
        flags["deployment_stable"] = base.state(query("deployments"), query("versions")) == first
        if not flags["deployment_stable"]:
            raise Incomplete(stage)
    except Exception as exc:
        # No raw exception, provider data or version IDs. Preserve only known
        # fixed stage and fixed assertions made so far. Never retry.
        return {
            "status": "asset_observation_incomplete",
            "stage": exc.stage if isinstance(exc, Incomplete) else stage,
            "category": (
                exc.category if isinstance(exc, (Incomplete, base.ObservationFailure)) else "unexpected_failure"
            ),
            **flags,
        }
    if flags.get("snapshot_freshness_matches") is not True:
        return {
            "status": "asset_config_observed_snapshot_blocked",
            "stage": "canonical_snapshot",
            "category": "assertion_mismatch",
            **flags,
        }
    return {"status": "asset_config_observed_not_authorized", **flags}


def main():
    if len(sys.argv) != 1 or not authorized(os.environ):
        print('{"status":"protected_dispatch_required"}')
        return 2
    account = os.environ.pop("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.pop("CLOUDFLARE_API_TOKEN", "")
    try:
        expected = base.configuration(base.CONFIG.read_bytes(), TARGET)
        report = observe(
            lambda k, v=None: base.read(TARGET, k, account, token, v),
            lambda active: modern_read(account, token, active),
            public_snapshot,
            expected,
        )
    except Exception:
        report = {"status": "asset_observation_incomplete", "stage": "configuration"}
    print(json.dumps(report, sort_keys=True))
    return 0 if report["status"] == "asset_config_observed_not_authorized" else 1


if __name__ == "__main__":
    raise SystemExit(main())
