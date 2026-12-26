#!/usr/bin/env python3
"""Protected, read-only historical Agenda comparison. No deployment."""

import base64
import hashlib
import json
import os
import pathlib
import re
import ssl
import sys
import urllib.error
import urllib.request

ACCOUNT_SHA256 = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845"


def endpoint(account_id):
    if (
        not isinstance(account_id, str)
        or not re.fullmatch(r"[a-f0-9]{32}", account_id)
        or hashlib.sha256(account_id.encode("ascii")).hexdigest() != ACCOUNT_SHA256
    ):
        return None
    return (
        "https://api.cloudflare.com/client/v4/accounts/"
        + account_id
        + "/workers/workers/agenda-intelligence-a2a/versions/9a686f47-8e08-479a-9c6f-31cf409f4e43"
        "?include=modules%2Csourcemaps"
    )


VERSION = "9a686f47-8e08-479a-9c6f-31cf409f4e43"
MAX_RESPONSE = 64 * 1024 * 1024
BINDING_TYPES = {
    "AGENDA_USAGE": "kv_namespace",
    "AGENSTRY_VERIFY_TOKEN": "plain_text",
    "AGENT_CARD_SIGNING_KEY": "secret_text",
    "AGENT_PROFILE": "plain_text",
    "BILLING_MODE": "plain_text",
    "CF_VERSION_METADATA": "version_metadata",
    "PAYMENT_LEDGER": "d1",
    "RATE_LIMIT_PER_HOUR": "plain_text",
    "RESEARCH_AI": "ai",
    "RESEARCH_DAILY_JOB_LIMIT": "plain_text",
    "RESEARCH_DB": "d1",
    "RESEARCH_ENABLED": "plain_text",
    "RESEARCH_WORKFLOW": "workflow",
    "STATS_TOKEN": "secret_text",
    "TASK_SCOPE_AUTH_REQUIRED": "plain_text",
    "VIZIER": "service",
    "VIZIER_BASE_URL": "plain_text",
    "WORKER_FREE_TRIAL": "plain_text",
    "X402_STANDARD": "plain_text",
}


HISTORICAL_COMMIT = "ad8a6d3cd4f7b5ea9f9d2aef4ccaa07e792bbeb4"
HISTORICAL_CONFIG_SHA = "87385c1efe05b74d25580fe24a28c4c26594c8cbecc02e8662e5863fbff9bb0c"
HISTORICAL_CODE_SHA = "82aca5cc1b7fd028d09fcfa16d5caa0ffacb2a76ad2ff539a1852062183ef570"
HISTORICAL_CODE_BYTES = 11798191
HISTORICAL_MAP = {
    "semantic_sha256": "1cdeb6eb2c372c88f340aa046084d2b47becd79e4f7e86f6f63b4edcecf15413",
    "sources": 167,
    "lines": 127090,
    "segments": 796592,
}
ACTIVE_DEPLOYMENT = "0e2eee65-ab1c-42c4-b98c-17640a984ee7"
WORKER = "agenda-intelligence-a2a"

SOURCE_MAP_LIMIT = 60 * 1024 * 1024
VLQ = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
SOURCE_PREFIXES = (
    "deploy/cloudflare-worker/src/",
    "source-requirements/",
    "examples/shipment-recovery/",
    "schemas/v1/",
)


def canonical_source(value):
    if not isinstance(value, str) or "\\" in value or "\x00" in value:
        raise ValueError("invalid source")
    matches = []
    for prefix in SOURCE_PREFIXES:
        if value.startswith(prefix):
            matches.append(value)
        matches.extend(value[m.start() + 1 :] for m in re.finditer("/" + re.escape(prefix), value))
    if len(matches) != 1:
        raise ValueError("unreviewed source")
    relative = matches[0]
    if any(p in ("", ".", "..") for p in relative.split("/")) or not re.fullmatch(r"[A-Za-z0-9_./@-]+", relative):
        raise ValueError("invalid source suffix")
    return relative


def decode_segment(raw):
    values = []
    value = shift = 0
    pending = False
    for c in raw:
        digit = VLQ.find(c)
        if digit < 0:
            raise ValueError("invalid VLQ")
        pending = True
        value += (digit & 31) << shift
        if value > 2**32:
            raise ValueError("invalid VLQ")
        if digit & 32:
            shift += 5
            if shift > 35:
                raise ValueError("invalid VLQ")
            continue
        magnitude = value >> 1
        values.append(-magnitude if value & 1 else magnitude)
        value = shift = 0
        pending = False
    if pending or len(values) not in (1, 4, 5):
        raise ValueError("invalid segment")
    return values


def map_projection(raw):
    if not isinstance(raw, bytes) or not 0 < len(raw) <= SOURCE_MAP_LIMIT:
        raise ValueError("map size")
    data = json.loads(raw)
    allowed = {"version", "file", "sourceRoot", "sources", "sourcesContent", "names", "mappings"}
    if (
        not isinstance(data, dict)
        or data.get("version") != 3
        or set(data) - allowed
        or not isinstance(data.get("sources"), list)
        or not 0 < len(data["sources"]) <= 100000
        or not isinstance(data.get("names"), list)
        or not len(data["names"]) <= 100000
        or not all(isinstance(n, str) for n in data["names"])
        or not isinstance(data.get("mappings"), str)
        or not data["mappings"]
        or ("sourceRoot" in data and not isinstance(data["sourceRoot"], str))
        or ("file" in data and data["file"] != "research-entry.js")
    ):
        raise ValueError("map shape")
    if "sourcesContent" in data and (
        not isinstance(data["sourcesContent"], list)
        or len(data["sourcesContent"]) != len(data["sources"])
        or any(v is not None and not isinstance(v, str) for v in data["sourcesContent"])
    ):
        raise ValueError("map source content shape")
    sources = [canonical_source(v) for v in data["sources"]]
    if len(set(sources)) != len(sources):
        raise ValueError("ambiguous source")
    digest = hashlib.sha256()

    def add(value):
        digest.update((json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode())

    # SourceRoot and checkout-prefix are platform-dependent, deliberately
    # ignored only after unique reviewed repository-relative suffix extraction.
    add(["sources", sorted(sources)])
    source = original_line = original_col = name = segments = 0
    rows = data["mappings"].split(";")
    for line, row in enumerate(rows):
        add(["line", line])
        generated = 0
        if not row:
            continue
        for raw_segment in row.split(","):
            v = decode_segment(raw_segment)
            if v[0] < 0:
                raise ValueError("generated column")
            generated += v[0]
            segments += 1
            if len(v) == 1:
                add([generated, None])
                continue
            source += v[1]
            original_line += v[2]
            original_col += v[3]
            if not 0 <= source < len(sources) or original_line < 0 or original_col < 0:
                raise ValueError("source mapping")
            symbol = None
            if len(v) == 5:
                name += v[4]
                if not 0 <= name < len(data["names"]):
                    raise ValueError("name mapping")
                symbol = data["names"][name]
            add([generated, sources[source], original_line, original_col, symbol])
    return {"semantic_sha256": digest.hexdigest(), "sources": len(sources), "lines": len(rows), "segments": segments}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def new_opener():
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    return urllib.request.build_opener(
        urllib.request.ProxyHandler({}),
        NoRedirect(),
        urllib.request.HTTPSHandler(context=context),
    )


def blocked(reason, http=None):
    result = {"status": "BLOCKED", "reason": reason, "deployment_ready": False}
    if http in (200, 301, 302, 303, 307, 308, 400, 401, 403, 404, 429, 500, 502, 503, 504):
        result["http"] = http
    return result


def inspect_result(body):
    if not isinstance(body, dict) or body.get("success") is not True or body.get("errors") != []:
        return blocked("api_result", 200)
    v = body.get("result")
    if not isinstance(v, dict) or v.get("id") != VERSION:
        return blocked("version_identity", 200)
    result = {
        "status": "GA_READ_RETURNED",
        "http": 200,
        "exact_version": True,
        "compatibility_date_matches": v.get("compatibility_date") == "2026-05-22",
        "compatibility_flags_match": v.get("compatibility_flags", []) == [],
        "binding_name_types_match": False,
        "secret_fields_redacted": False,
        "main_module_shape_matches": False,
        "source_map_shape_matches": False,
        "source_map_semantics_verified": False,
        "deployment_ready": False,
    }
    bindings = v.get("bindings")
    if (
        isinstance(bindings, list)
        and len(bindings) == len(BINDING_TYPES)
        and all(isinstance(b, dict) for b in bindings)
    ):
        names = [b.get("name") for b in bindings]
        if all(isinstance(n, str) for n in names) and len(set(names)) == len(names):
            result["binding_name_types_match"] = {b.get("name"): b.get("type") for b in bindings} == BINDING_TYPES
        secret = [b for b in bindings if b.get("type") == "secret_text"]
        result["secret_fields_redacted"] = len(secret) == 2 and all(set(b) <= {"name", "type"} for b in secret)
    modules = v.get("modules")
    if v.get("main_module") != "research-entry.js" or not isinstance(modules, list) or len(modules) != 2:
        result["status"] = "GA_READ_SHAPE_REVIEW"
        return result
    seen = set()
    for m in modules:
        if not isinstance(m, dict):
            return {**result, "status": "GA_READ_SHAPE_REVIEW"}
        name = m.get("name")
        if not isinstance(name, str) or name in seen:
            return {**result, "status": "GA_READ_SHAPE_REVIEW"}
        seen.add(name)
        encoded = m.get("content_base64")
        if not isinstance(encoded, str) or len(encoded) > 40_000_000:
            return {**result, "status": "GA_READ_SHAPE_REVIEW"}
        try:
            raw = base64.b64decode(encoded, validate=True)
            if not raw or base64.b64encode(raw).decode("ascii") != encoded:
                return {**result, "status": "GA_READ_SHAPE_REVIEW"}
            if name == "research-entry.js" and m.get("content_type") == "application/javascript+module":
                result["main_module_shape_matches"] = b"CorridorResearchWorkflow" in raw
            elif name == "research-entry.js.map" and m.get("content_type") == "application/source-map":
                sm = json.loads(raw)
                result["source_map_shape_matches"] = (
                    isinstance(sm, dict)
                    and sm.get("version") == 3
                    and isinstance(sm.get("sources"), list)
                    and bool(sm.get("sources"))
                    and isinstance(sm.get("mappings"), str)
                    and bool(sm.get("mappings"))
                )
            else:
                return {**result, "status": "GA_READ_SHAPE_REVIEW"}
        except (ValueError, UnicodeError, TypeError, RecursionError):
            return {**result, "status": "GA_READ_SHAPE_REVIEW"}
    required = (
        "compatibility_date_matches",
        "compatibility_flags_match",
        "binding_name_types_match",
        "secret_fields_redacted",
        "main_module_shape_matches",
        "source_map_shape_matches",
    )
    result["status"] = "GA_READ_SHAPE_PASS" if all(result[k] for k in required) else "GA_READ_SHAPE_REVIEW"
    return result


def run(token, account_id, opener=None):
    # Retain the narrow single-GET fixture entry point for prior contract tests.
    url = endpoint(account_id)
    if url is None:
        return blocked("account_scope")
    if not isinstance(token, str) or not re.fullmatch(r"cfat_[A-Za-z0-9_-]{30,150}", token):
        return blocked("token_format")
    op = new_opener() if opener is None else opener
    body, error = fetch_json(url, token, op, MAX_RESPONSE)
    return error if error else inspect_result(body)


def read_historical_config():
    # The workflow checks the exact historical checkout SHA and clean tree.
    # Only the trusted TOML data is read; no historical code is executed.
    import tomllib

    path = pathlib.Path(".agenda-history/deploy/cloudflare-worker/wrangler.toml")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != HISTORICAL_CONFIG_SHA:
        raise ValueError("historical config mismatch")
    return tomllib.loads(raw.decode("utf8"))


def binding_assertions(bindings, config):
    if not isinstance(bindings, list) or any(not isinstance(b, dict) for b in bindings):
        return False, False
    if len(bindings) != 19 or len({b.get("name") for b in bindings}) != 19:
        return False, False
    expected = {}
    for key, value in config["vars"].items():
        expected[key] = {"name": key, "type": "plain_text", "text": str(value)}
    for v in config["kv_namespaces"]:
        expected[v["binding"]] = {"name": v["binding"], "type": "kv_namespace", "namespace_id": v["id"]}
    for v in config["d1_databases"]:
        expected[v["binding"]] = {"name": v["binding"], "type": "d1", "id": v["database_id"]}
    for v in config["services"]:
        expected[v["binding"]] = {
            "name": v["binding"],
            "type": "service",
            "service": v["service"],
            "environment": "production",
        }
    for v in config["workflows"]:
        expected[v["binding"]] = {
            "name": v["binding"],
            "type": "workflow",
            "workflow_name": v["name"],
            "class_name": v["class_name"],
        }
    for label, typ in (("ai", "ai"), ("version_metadata", "version_metadata")):
        name = config[label]["binding"]
        expected[name] = {"name": name, "type": typ}
    for name in ("AGENT_CARD_SIGNING_KEY", "STATS_TOKEN"):
        expected[name] = {"name": name, "type": "secret_text"}
    if {k: v["type"] for k, v in expected.items()} != BINDING_TYPES:
        return False, False
    payload_match = True
    fields_complete = True
    for b in bindings:
        spec = expected.get(b.get("name"))
        if spec is None or any(b.get(k) != value for k, value in spec.items()):
            payload_match = False
            fields_complete = False
            continue
        extra = set(b) - set(spec)
        # Some provider workflow responses explicitly identify the bound
        # current script; only the exact known root is accepted as equivalent.
        if spec["type"] == "workflow" and b.get("script_name") == WORKER:
            extra.discard("script_name")
        if extra:
            fields_complete = False
    return payload_match, fields_complete


def inspect_historical(body, config):
    base = inspect_result(body)
    base.update(
        {
            "historical_code_exact": False,
            "historical_map_semantic_match": False,
            "binding_payloads_match": False,
            "binding_fields_complete": False,
            "unsupported_version_configuration_absent": False,
        }
    )
    if base["status"] != "GA_READ_SHAPE_PASS":
        return base
    try:
        v = body["result"]
        base["binding_payloads_match"], base["binding_fields_complete"] = binding_assertions(v["bindings"], config)
        base["unsupported_version_configuration_absent"] = all(
            v.get(k) in (None, {}, [])
            for k in (
                "exports",
                "exports_reconciliation",
                "containers",
                "assets",
                "migrations",
                "migration_tag",
                "limits",
                "cache_options",
                "placement",
                "package_dependencies",
            )
        )
        for module in v["modules"]:
            raw = base64.b64decode(module["content_base64"], validate=True)
            if module["name"] == "research-entry.js":
                base["historical_code_exact"] = (
                    len(raw) == HISTORICAL_CODE_BYTES and hashlib.sha256(raw).hexdigest() == HISTORICAL_CODE_SHA
                )
            elif module["name"] == "research-entry.js.map":
                base["historical_map_semantic_match"] = map_projection(raw) == HISTORICAL_MAP
        base["source_map_semantics_verified"] = base["historical_map_semantic_match"]
    except (ValueError, TypeError, KeyError, UnicodeError, RecursionError):
        pass
    return base


def inspect_worker(body):
    out = {
        "worker_identity_matches": False,
        "domains_match": False,
        "workers_dev_enabled": False,
        "previews_enabled": False,
        "observability_matches_reviewed": False,
        "worker_extra_settings_empty": False,
    }
    if not isinstance(body, dict) or body.get("name") != WORKER:
        return out
    out["worker_identity_matches"] = True
    refs = body.get("references") or {}
    domains = refs.get("domains") if isinstance(refs, dict) else None
    out["domains_match"] = (
        isinstance(domains, list)
        and len(domains) == 1
        and isinstance(domains[0], dict)
        and domains[0].get("hostname") == "agendamcp.dpdns.org"
    )
    sub = body.get("subdomain") or {}
    if isinstance(sub, dict):
        out["workers_dev_enabled"] = sub.get("enabled") is True
        out["previews_enabled"] = sub.get("previews_enabled") is True
    obs = body.get("observability") or {}
    if isinstance(obs, dict):
        logs, traces, issues = (obs.get(k) or {} for k in ("logs", "traces", "issues"))
        if all(isinstance(v, dict) for v in (logs, traces, issues)):
            out["observability_matches_reviewed"] = (
                obs.get("enabled") is True
                and obs.get("head_sampling_rate") == 1
                and obs.get("redact_query_string") is False
                and logs.get("enabled") is True
                and logs.get("head_sampling_rate") == 1
                and logs.get("invocation_logs") is True
                and logs.get("persist") is True
                and logs.get("destinations") == []
                and traces.get("enabled") is False
                and traces.get("head_sampling_rate") == 1
                and traces.get("persist") is True
                and traces.get("destinations") == []
                and issues.get("enabled") is False
            )
    out["worker_extra_settings_empty"] = (
        body.get("logpush") is False
        and body.get("tail_consumers") == []
        and body.get("tags") == []
        and body.get("previews_base_config") in (None, {})
    )
    return out


def inspect_deployment(body):
    if not isinstance(body, dict) or not isinstance(body.get("deployments"), list) or not body["deployments"]:
        return False
    latest = body["deployments"][0]
    return (
        isinstance(latest, dict)
        and latest.get("id") == ACTIVE_DEPLOYMENT
        and latest.get("strategy") == "percentage"
        and latest.get("versions") == [{"version_id": VERSION, "percentage": 100}]
    )


def inspect_schedule(body):
    if not isinstance(body, dict) or not isinstance(body.get("schedules"), list) or len(body["schedules"]) != 1:
        return False
    return isinstance(body["schedules"][0], dict) and body["schedules"][0].get("cron") == "17 * * * *"


def inspect_workflow(body):
    out = {
        "workflow_identity_matches": False,
        "workflow_schedules_empty": False,
        "workflow_retention_matches": False,
        "workflow_step_limit_matches": False,
    }
    if not isinstance(body, dict):
        return out
    out["workflow_identity_matches"] = (
        body.get("name") == "agenda-corridor-research"
        and body.get("class_name") == "CorridorResearchWorkflow"
        and body.get("script_name") == WORKER
        and body.get("script_deleted") is False
    )
    out["workflow_schedules_empty"] = body.get("schedules") == []
    retention = body.get("default_retention")
    if isinstance(retention, dict):
        out["workflow_retention_matches"] = all(
            retention.get(k) in (86400000, "1 day", "24 hours") for k in ("success_retention", "error_retention")
        )
    limits = body.get("limits")
    out["workflow_step_limit_matches"] = isinstance(limits, dict) and limits.get("steps") == 1024
    return out


def fetch_json(url, token, op, limit):
    try:
        req = urllib.request.Request(
            url,
            method="GET",
            headers={
                "Authorization": "Bearer " + token,
                "Accept": "application/json",
                "Accept-Encoding": "identity",
                "User-Agent": "Agenda-GA-readonly-owner/1.1",
            },
        )
        with op.open(req, timeout=25) as response:
            if response.status != 200 or response.geturl() != url:
                return None, blocked("response_status_or_redirect", response.status)
            if response.headers.get_content_type() != "application/json":
                return None, blocked("response_type", 200)
            raw = response.read(limit + 1)
            if len(raw) > limit:
                return None, blocked("response_size", 200)
            return json.loads(raw), None
    except urllib.error.HTTPError as exc:
        try:
            return None, blocked("http_error", exc.code)
        finally:
            exc.close()
    except (TimeoutError, urllib.error.URLError, OSError, ValueError, TypeError, RecursionError):
        return None, blocked("network_or_parse_error")
    except Exception:
        return None, blocked("unexpected_error")


def run_historical(token, account_id, config, opener=None):
    url = endpoint(account_id)
    if url is None:
        return blocked("account_scope")
    if not isinstance(token, str) or not re.fullmatch(r"cfat_[A-Za-z0-9_-]{30,150}", token):
        return blocked("token_format")
    op = new_opener() if opener is None else opener
    first, error = fetch_json(url, token, op, MAX_RESPONSE)
    if error:
        return error
    out = inspect_historical(first, config)
    if out["status"] == "BLOCKED":
        return out
    # Exactly these four additional reads for the same worker and its bound
    # workflow. No enumeration of other resources, fallback credentials or retries.
    base = "https://api.cloudflare.com/client/v4/accounts/" + account_id
    endpoints = (
        ("deployment", base + "/workers/scripts/" + WORKER + "/deployments?per_page=1&page=1"),
        ("worker", base + "/workers/workers/" + WORKER),
        ("schedules", base + "/workers/scripts/" + WORKER + "/schedules"),
        ("workflow", base + "/workflows/agenda-corridor-research"),
    )
    for kind, target in endpoints:
        response, error = fetch_json(target, token, op, 2 * 1024 * 1024)
        ok = (
            not error
            and isinstance(response, dict)
            and response.get("success") is True
            and response.get("errors") == []
            and isinstance(response.get("result"), dict)
        )
        out[kind + "_read_ok"] = bool(ok)
        if error and "http" in error:
            out[kind + "_http"] = error["http"]
        body = response["result"] if ok else None
        if kind == "deployment":
            out["active_deployment_matches"] = inspect_deployment(body)
        elif kind == "worker":
            out.update(inspect_worker(body))
        elif kind == "schedules":
            out["cron_matches"] = inspect_schedule(body)
        else:
            out.update(inspect_workflow(body))
    required = (
        "historical_code_exact",
        "historical_map_semantic_match",
        "binding_payloads_match",
        "binding_fields_complete",
        "active_deployment_matches",
        "worker_identity_matches",
        "domains_match",
        "workers_dev_enabled",
        "previews_enabled",
        "observability_matches_reviewed",
        "worker_extra_settings_empty",
        "cron_matches",
        "workflow_identity_matches",
        "workflow_schedules_empty",
        "workflow_retention_matches",
        "workflow_step_limit_matches",
        "unsupported_version_configuration_absent",
    )
    out["visible_configuration_assertions_pass"] = all(out.get(k) is True for k in required)
    out["full_configuration_verified"] = False  # Resource-wide proof and unknown fields are not assumed.
    out["deployment_ready"] = False
    out["status"] = "GA_HISTORICAL_MATCH" if out["visible_configuration_assertions_pass"] else "GA_HISTORICAL_REVIEW"
    return out


def authorized_context():
    # The workflow separately checks exact owner-reviewed SHA, a clean checkout,
    # script digest, main-only environment protection and owner approval.
    sha = os.environ.get("GITHUB_SHA", "")
    return (
        len(sys.argv) == 1
        and os.environ.get("GITHUB_ACTIONS") == "true"
        and os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        and os.environ.get("GITHUB_REF") == "refs/heads/main"
        and os.environ.get("GITHUB_REPOSITORY") == "vassiliylakhonin/agenda-intelligence-md"
        and bool(re.fullmatch(r"[a-f0-9]{40}", sha))
        and os.environ.get("REVIEWED_SHA") == sha
    )


def main():
    try:
        if not authorized_context():
            print(json.dumps(blocked("protected_main_dispatch_required"), sort_keys=True))
            return 2
        # Credentials only exist in this isolated process step. Never print,
        # write, pass to subprocesses, or use the production deployment token.
        token = os.environ.pop("CLOUDFLARE_AGENDA_READ_TOKEN", "")
        account_id = os.environ.pop("CLOUDFLARE_AGENDA_ACCOUNT_ID", "")
        try:
            result = run_historical(token, account_id, read_historical_config())
        finally:
            token = account_id = None
        print(json.dumps(result, sort_keys=True))
        return 0 if result["status"] == "GA_HISTORICAL_MATCH" else 2
    except (KeyboardInterrupt, Exception):
        print(json.dumps(blocked("unexpected_error"), sort_keys=True))
        return 2


if __name__ == "__main__":
    sys.exit(main())
