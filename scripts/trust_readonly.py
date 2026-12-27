"""Manual, protected Interaction Trust metadata diagnostic. No release decision."""

import datetime
import hashlib
import http.client
import json
import math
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
}


class Denied(Exception):
    pass


class UnsafeSecretDescriptor(Exception):
    """Stop before any further read. Do not include any response data."""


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


def finite_number(value):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError
    return number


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
        data = json.loads(
            body.decode("utf-8"), object_pairs_hook=unique, parse_constant=invalid, parse_float=finite_number
        )
        if data["success"] is not True or data["errors"] != [] or data.get("messages") != []:
            raise ValueError
        if not isinstance(data["result"], dict):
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


# Only fixed results leave these comparisons. A missing or malformed field
# must never silently inherit a documented default or suppress sibling checks.
def compare(obj, path, expected):
    for key in path.split("."):
        if not isinstance(obj, dict):
            return "malformed"
        if key not in obj:
            return "absent"
        obj = obj[key]
        if obj is None:
            return "null"
    if type(expected) is int:  # sampling rates are JSON numbers, never booleans
        if type(obj) not in (int, float) or not 0 <= obj <= 1:
            return "malformed"
    elif type(obj) is not type(expected):
        return "malformed"
    elif isinstance(obj, list):
        if path == "tail_consumers":
            if not all(isinstance(item, dict) and isinstance(item.get("name"), str) for item in obj):
                return "malformed"
        elif not all(isinstance(item, str) for item in obj):
            return "malformed"
    return obj == expected


def combine(results):
    results = list(results)
    for result in results:
        if type(result) is not bool:
            return result
    return all(results) if results else "absent"


def single_check(data, key, expected):
    if not isinstance(data, dict):
        return "malformed"
    if key not in data:
        return "absent"
    rows = data[key]
    if rows is None:
        return "null"
    if not isinstance(rows, list):
        return "malformed"
    if len(rows) != 1:
        return "ambiguous" if rows else "absent"
    return combine(compare(rows[0], k, v) for k, v in expected.items())


def worker_checks(data):
    # Identity is mandatory. Nothing else in the response controls egress.
    if data["name"] != WORKER:
        raise ValueError
    checks = {
        "workers_dev_matches": ("subdomain.enabled", True),
        "worker_previews_match": ("subdomain.previews_enabled", True),
        "observability_matches": ("observability.enabled", True),
        "sampling_matches": ("observability.head_sampling_rate", 1),
        "redaction_matches": ("observability.redact_query_string", False),
        "issues_match": ("observability.issues.enabled", False),
        "logs_match": ("observability.logs.enabled", True),
        "invocation_logs_match": ("observability.logs.invocation_logs", True),
        "log_persistence_matches": ("observability.logs.persist", True),
        "log_sampling_matches": ("observability.logs.head_sampling_rate", 1),
        "log_destinations_match": ("observability.logs.destinations", []),
        "traces_match": ("observability.traces.enabled", False),
        "trace_destinations_match": ("observability.traces.destinations", []),
        "logpush_matches": ("logpush", False),
        "tail_consumers_match": ("tail_consumers", []),
    }
    out = {label: compare(data, path, expected) for label, (path, expected) in checks.items()}
    out["domain_reference_matches"] = single_check(
        data.get("references", {}), "domains", {"hostname": DOMAIN, "zone_name": "agendamcp.dpdns.org"}
    )
    return out


def binding_match(indexed, name, kind, **fields):
    if name not in indexed:
        return "absent"
    item = indexed[name]
    if item["type"] != kind:
        return False
    if kind == "d1":
        # Cloudflare also documents the deprecated id alias. If both are
        # present, both must agree with the reviewed database.
        if "id" in item:
            fields["id"] = fields["database_id"]
            if "database_id" not in item:
                del fields["database_id"]
    if set(item) - {"name", "type"} - fields.keys():
        return False
    if not fields:
        return True
    return combine(compare(item, key, value) for key, value in fields.items())


def bindings(data, config):
    if "bindings" not in data:
        return {"binding_shapes_match": "absent"}
    items = data["bindings"]
    if items is None:
        return {"binding_shapes_match": "null"}
    if isinstance(items, list) and any(
        isinstance(item, dict) and item.get("type") == "secret_text" and set(item) - {"name", "type"} for item in items
    ):
        raise UnsafeSecretDescriptor
    if not isinstance(items, list) or not all(
        isinstance(item, dict) and all(isinstance(item.get(k), str) and item[k] for k in ("name", "type"))
        for item in items
    ):
        return {"binding_shapes_match": "malformed"}
    indexed = {item["name"]: item for item in items}
    if len(indexed) != len(items):
        return {"binding_shapes_match": "ambiguous"}
    db = single(config["d1_databases"])
    kv = single(config["kv_namespaces"])
    service = single(config["services"])
    resources = {db["binding"], kv["binding"], config["version_metadata"]["binding"], service["binding"]}
    plain = {k for k, item in indexed.items() if item["type"] == "plain_text"}
    secrets = {k for k, item in indexed.items() if item["type"] == "secret_text"}
    secret_names_reviewed = (
        secrets.isdisjoint(resources | set(config["vars"]))
        # Check only returned names. No inference about missing secrets.
        and secrets <= {"AGENT_CARD_SIGNING_KEY", "STATS_TOKEN"}
    )
    reviewed_types = {"plain_text", "secret_text", "d1", "kv_namespace", "version_metadata", "service"}
    required = {
        "plain_bindings_match": combine(
            binding_match(indexed, k, "plain_text", text=value) for k, value in config["vars"].items()
        ),
        "database_matches": binding_match(indexed, db["binding"], "d1", database_id=db["database_id"]),
        "namespace_matches": binding_match(indexed, kv["binding"], "kv_namespace", namespace_id=kv["id"]),
        "metadata_matches": binding_match(indexed, config["version_metadata"]["binding"], "version_metadata"),
        "service_matches": binding_match(
            indexed, service["binding"], "service", service=service["service"], environment="production"
        ),
    }
    # No dynamic output keys, inventories, values or counts. These checks
    # classify only the descriptors returned, never completeness of secrets.
    categories = {
        "expected_nonsecret_match": combine(required.values()),
        "no_extra_plain_descriptors": plain <= set(config["vars"]),
        "no_extra_resource_descriptors": set(indexed) - plain - secrets <= resources,
        "binding_types_reviewed": all(item["type"] in reviewed_types for item in items),
        "no_unreviewed_secret_names": secret_names_reviewed,
        "secret_descriptor_shapes_valid": True,  # unsafe payloads stopped above
    }
    return {**required, **categories, "binding_shapes_match": combine(categories.values())}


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
    token = os.environ.pop("CLOUDFLARE_TRUST_READ_TOKEN", "")
    if not account or not token:
        return {"status": "missing_environment_credentials"}
    first = None
    out = {}
    for kind in ("active", "worker", "cron", "settings", "active"):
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
                out.update(worker_checks(data))
            elif kind == "cron":
                out["schedule_matches"] = single_check(data, "schedules", {"cron": "17 * * * *"})
            elif kind == "settings":
                out.update(bindings(data, target))
                out["compatibility_date_matches"] = compare(data, "compatibility_date", config["compatibility_date"])
                out["compatibility_flags_match"] = compare(data, "compatibility_flags", [])
        except UnsafeSecretDescriptor:
            return {**out, "status": "unverified", "check": "settings", "secret_descriptor_shapes_valid": False}
        except Denied:
            return {
                "status": "access_denied",
                "scope_for_separate_review": "trust_individual_workers_metadata_read_only",
            }
        except Exception:
            return {**out, "status": "unverified", "check": kind}
    if any(type(value) is not bool for value in out.values()):
        return {**out, "status": "unverified"}
    return {**out, "status": "zone_routes_unverified" if all(out.values()) else "mismatch"}


def main():
    try:
        result = diagnose()
    except Exception:
        result = {"status": "blocked"}
    # A domain reference cannot establish routing or custom-domain previews.
    # Keep coverage explicit even on a denied or malformed response.
    result.update(
        domain_routing_verified=False,
        domain_previews_verified=False,
        zone_routes_verified=False,
        deployment_ready=False,
    )
    print(json.dumps(result, sort_keys=True))
    # Never turn incomplete scope into a green release check.
    return 2


if __name__ == "__main__":
    sys.exit(main())
