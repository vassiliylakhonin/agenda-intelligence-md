"""Manual, protected Interaction Trust metadata diagnostic. No release decision."""

import datetime
import hashlib
import http.client
import json
import os
import pathlib
import re
import ssl
import sys

REPOSITORY = "vassiliylakhonin/agenda-intelligence-md"
REF = "refs/heads/main"
WORKER = "agentic-interaction-trust-a2a"
DOMAIN = "interaction-trust.agendamcp.dpdns.org"
CONFIG = pathlib.Path(__file__).resolve().parents[1] / "deploy/cloudflare-worker/wrangler.toml"
CONFIG_SHA256 = "ef466bef6b872479dc598f9e187f470eec6050912876920823cff66d695bfe87"
ACCOUNT_SHA256 = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845"
MAX_BYTES = 512 * 1024
SCRIPT = "/scripts/" + WORKER
# Relative to the single verified account's /workers. No caller-provided paths.
READS = {
    "active": SCRIPT + "/deployments?per_page=1&page=1",
    "worker": "/workers/" + WORKER,
    "cron": SCRIPT + "/schedules",
    "settings": SCRIPT + "/settings",
    "domain": "/domains?service=" + WORKER + "&environment=production",
}


class Denied(Exception):
    pass


def authorized():
    env = os.environ
    sha = env.get("GITHUB_SHA", "")
    return (
        len(sys.argv) == 1
        and env.get("GITHUB_ACTIONS") == "true"
        and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        and env.get("GITHUB_REPOSITORY") == REPOSITORY
        and env.get("GITHUB_REF") == REF
        and env.get("GITHUB_WORKFLOW_REF") == f"{REPOSITORY}/.github/workflows/trust-readonly.yml@{REF}"
        and env.get("GITHUB_RUN_ATTEMPT") == "1"
        and re.fullmatch("[a-f0-9]{40}", sha)
        and sha == env.get("REVIEWED_SHA") == env.get("GITHUB_WORKFLOW_SHA")
    )


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


def invalid(_):
    raise ValueError


def read(kind, account, token):
    if (
        not re.fullmatch("[a-f0-9]{32}", account)
        or hashlib.sha256(account.encode("ascii")).hexdigest() != ACCOUNT_SHA256
        or not re.fullmatch("cfat_[A-Za-z0-9_-]{30,150}", token)
    ):
        raise ValueError
    path = "/client/v4/accounts/" + account + "/workers" + READS[kind]
    # Direct TLS, no proxy discovery, redirects, URL joins, retries or body logging.
    connection = http.client.HTTPSConnection("api.cloudflare.com", timeout=15, context=ssl.create_default_context())
    try:
        connection.request("GET", path, headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        response = connection.getresponse()
        if response.status in (401, 403):
            raise Denied
        if (
            response.status != 200
            or response.getheader("Location") is not None
            or response.getheader("Content-Encoding", "identity") != "identity"
            or response.headers.get_content_type() != "application/json"
        ):
            raise ValueError
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError
        data = json.loads(body.decode("utf-8"), object_pairs_hook=unique, parse_constant=invalid)
        if data["success"] is not True or data["errors"] != [] or data.get("messages") != []:
            raise ValueError
        if kind == "domain":
            page = data["result_info"]
            if not all(type(page[k]) is int and page[k] == 1 for k in ("count", "page", "total_pages")):
                raise ValueError
        return data["result"]
    finally:
        connection.close()


def single(items):
    if not isinstance(items, list) or len(items) != 1 or not isinstance(items[0], dict):
        raise ValueError
    return items[0]


def active(body):
    deployment = single(body["deployments"])
    version = single(deployment["versions"])
    if deployment["strategy"] != "percentage" or version["percentage"] != 100:
        raise ValueError
    ids = (deployment["id"], version["version_id"])
    if not all(re.fullmatch("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", value) for value in ids):
        raise ValueError
    created = datetime.datetime.fromisoformat(deployment["created_on"])
    if created.tzinfo is None:
        raise ValueError
    return (*ids, created)


def is_one(value):
    return type(value) in (int, float) and value == 1


def logging_matches(obs):
    logs, traces = obs["logs"], obs["traces"]
    return (
        obs["enabled"] is True
        and is_one(obs["head_sampling_rate"])
        and obs["redact_query_string"] is False
        and obs["issues"]["enabled"] is False
        and logs["enabled"] is True
        and logs["invocation_logs"] is True
        and logs["persist"] is True
        and is_one(logs["head_sampling_rate"])
        and logs["destinations"] == []
        and traces["enabled"] is False
        and traces["destinations"] == []
    )


def bindings(items, config):
    if not isinstance(items, list):
        raise ValueError
    indexed = {item["name"]: item for item in items}
    if len(indexed) != len(items):
        raise ValueError
    d1 = indexed["PAYMENT_LEDGER"]
    db = single(config["d1_databases"])
    kv = single(config["kv_namespaces"])
    service = single(config["services"])
    keys = set(d1) & {"id", "database_id"}
    expected = {"PAYMENT_LEDGER", "AGENDA_USAGE", "CF_VERSION_METADATA", "VIZIER"}
    # Only the four reviewed production descriptors and public TOML vars are compared.
    # Secret descriptors are not an inventory proof. Never inspect their values.
    plain = {k for k, item in indexed.items() if item["type"] == "plain_text"}
    secrets = {k for k, item in indexed.items() if item["type"] == "secret_text"}
    return {
        "binding_shapes_match": (
            set(indexed) == expected | plain | secrets
            and plain == set(config["vars"])
            and all(set(indexed[k]) == {"type", "name"} for k in secrets)
            and secrets <= {"AGENT_CARD_SIGNING_KEY", "STATS_TOKEN"}
        ),
        "plain_bindings_match": all(
            indexed[k] == {"name": k, "type": "plain_text", "text": value} for k, value in config["vars"].items()
        ),
        "database_matches": (
            db["binding"] == "PAYMENT_LEDGER"
            and d1["type"] == "d1"
            and bool(keys)
            and set(d1) == keys | {"name", "type"}
            and all(d1[k] == db["database_id"] for k in keys)
        ),
        "namespace_matches": indexed["AGENDA_USAGE"]
        == {"name": kv["binding"], "type": "kv_namespace", "namespace_id": kv["id"]},
        "metadata_matches": indexed["CF_VERSION_METADATA"]
        == {"name": config["version_metadata"]["binding"], "type": "version_metadata"},
        "service_matches": indexed["VIZIER"]
        == {"name": service["binding"], "type": "service", "service": service["service"], "environment": "production"},
    }


def diagnose():
    if not authorized():
        return {"status": "protected_dispatch_required"}
    import tomllib

    raw = CONFIG.read_bytes()
    if hashlib.sha256(raw).hexdigest() != CONFIG_SHA256:
        return {"status": "unreviewed_config"}
    config = tomllib.loads(raw.decode("utf-8"))
    target = config["env"]["agentic-interaction-trust"]
    if target["name"] != WORKER:
        raise ValueError
    account = os.environ.pop("CLOUDFLARE_AGENDA_ACCOUNT_ID", "")
    token = os.environ.pop("CLOUDFLARE_AGENDA_READ_TOKEN", "")
    if not account or not token:
        return {"status": "missing_environment_credentials"}
    first = None
    domain = {}
    out = {"zone_routes_verified": False, "deployment_ready": False}
    for kind in ("active", "worker", "cron", "settings", "domain", "active"):
        try:
            data = read(kind, account, token)
            if kind == "active":
                current = active(data)
                if first is not None:
                    out["active_version_stable"] = current == first
                else:
                    first = current
                    out["single_active_version"] = True
                    out["dashboard_time_matches"] = first[2].replace(microsecond=0) == datetime.datetime.fromisoformat(
                        "2026-12-25T16:55:33+00:00"
                    )
            elif kind == "worker":
                if data["name"] != WORKER:
                    raise ValueError
                domain = single(data["references"]["domains"])
                out["domain_reference_matches"] = (
                    domain["hostname"] == DOMAIN and domain["zone_name"] == "agendamcp.dpdns.org"
                )
                out["workers_dev_matches"] = data["subdomain"]["enabled"] is True
                out["worker_previews_match"] = data["subdomain"]["previews_enabled"] is True
                out["logging_matches"] = logging_matches(data["observability"])
                out["no_log_exports"] = data["logpush"] is False and data["tail_consumers"] == []
            elif kind == "cron":
                out["schedule_matches"] = single(data["schedules"])["cron"] == "17 * * * *"
            elif kind == "settings":
                out.update(bindings(data["bindings"], target))
                out["compatibility_matches"] = (
                    data["compatibility_date"] == config["compatibility_date"] and data["compatibility_flags"] == []
                )
            elif kind == "domain":
                row = single(data)
                out["custom_domain_matches"] = (
                    row["service"] == WORKER
                    and row["environment"] == "production"
                    and row["hostname"] == DOMAIN
                    and row["zone_name"] == "agendamcp.dpdns.org"
                    and row["enabled"] is True
                    and all(row[k] == domain[k] and re.fullmatch("[a-f0-9]{32}", row[k]) for k in ("id", "zone_id"))
                )
                out["domain_previews_match"] = row["previews_enabled"] is False
        except Denied:
            scope = (
                "account_workers_metadata_read_only"
                if kind == "domain"
                else "trust_individual_workers_metadata_read_only"
            )
            return {"status": "access_denied", "scope_for_separate_review": scope}
        except Exception:
            return {**out, "status": "unverified", "check": kind}
    # There is no documented Worker-only GET for ordinary zone routes.
    matches = all(v for k, v in out.items() if k not in ("zone_routes_verified", "deployment_ready"))
    return {**out, "status": "zone_routes_unverified" if matches else "mismatch"}


def main():
    try:
        result = diagnose()
    except Exception:
        result = {"status": "blocked"}
    print(json.dumps(result, sort_keys=True))
    # Never turn incomplete scope into a green release check.
    return 2


if __name__ == "__main__":
    sys.exit(main())
