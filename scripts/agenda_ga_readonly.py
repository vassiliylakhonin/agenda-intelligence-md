#!/usr/bin/env python3
"""One protected, read-only Agenda capability request. No deployment."""

import base64
import hashlib
import json
import os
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
    url = endpoint(account_id)
    if url is None:
        return blocked("account_scope")
    if not isinstance(token, str) or not re.fullmatch(r"cfat_[A-Za-z0-9_-]{30,150}", token):
        return blocked("token_format")
    try:
        # No redirects, proxy, TLS exceptions, dynamic URL, request body, retry or write.
        op = new_opener() if opener is None else opener
        req = urllib.request.Request(
            url,
            method="GET",
            headers={
                "Authorization": "Bearer " + token,
                "Accept": "application/json",
                "Accept-Encoding": "identity",
                "User-Agent": "Agenda-GA-readonly-owner/1.0",
            },
        )
        with op.open(req, timeout=25) as response:
            if response.status != 200 or response.geturl() != url:
                return blocked("response_status_or_redirect", response.status)
            if response.headers.get_content_type() != "application/json":
                return blocked("response_type", 200)
            raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                return blocked("response_size", 200)
            return inspect_result(json.loads(raw))
    except urllib.error.HTTPError as exc:
        # No response body/error message, request URL or bearer text is emitted.
        try:
            return blocked("http_error", exc.code)
        finally:
            exc.close()
    except (TimeoutError, urllib.error.URLError, OSError, ValueError, TypeError, RecursionError):
        return blocked("network_or_parse_error")
    except Exception:
        return blocked("unexpected_error")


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
            result = run(token, account_id)
        finally:
            token = account_id = None
        print(json.dumps(result, sort_keys=True))
        return 0 if result["status"] == "GA_READ_SHAPE_PASS" else 2
    except (KeyboardInterrupt, Exception):
        print(json.dumps(blocked("unexpected_error"), sort_keys=True))
        return 2


if __name__ == "__main__":
    sys.exit(main())
