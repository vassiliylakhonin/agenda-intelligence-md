"""Protected, no-write metadata observation for exactly two existing Workers.

Not a deploy gate. Never emit remote metadata, identifiers, secrets, or raw
errors. An observation does not authorize rollout, even if all checks match.
"""

import hashlib
import http.client
import json
import os
import pathlib
import re
import ssl
import sys
import tomllib

REPOSITORY = "vassiliylakhonin/agenda-intelligence-md"
WORKFLOW = ".github/workflows/middle-cis-readonly.yml"
REF = "refs/heads/main"
ACCOUNT_SHA256 = "69e9a7bb977ce35498bf9c5ac2ab501f56131d4a952246b88ddaae48dfebe845"
ROOT = pathlib.Path(__file__).resolve().parents[1]
CONFIG = ROOT / "deploy/cloudflare-worker/wrangler.toml"
ZONE = "agendamcp.dpdns.org"
TOP_LEVEL_NAME = "agenda-intelligence-a2a"
TARGETS = {
    "middle-corridor": {
        "environment": "middle-corridor-deal-risk-gate",
        "worker": "middle-corridor-deal-risk-gate-a2a",
        "domains": ("middle-corridor-deal-risk-gate." + ZONE,),
        "profile": "kazakhstan",
        "entry": "src/middle-corridor-entry.js",
        "assets": False,
    },
    "cis-secondary": {
        "environment": "cis-secondary-sanctions",
        "worker": "cis-secondary-sanctions-a2a",
        "domains": ("cis-secondary-sanctions." + ZONE,),
        "profile": "cis_secondary_sanctions",
        "entry": "src/cis-entry.js",
        "assets": True,
    },
}
# Only descriptor names already reviewed in the owner's dashboard. The read
# never requests a secret value or emits a remote descriptor name.
CORE_SECRETS = {"AGENT_CARD_SIGNING_KEY", "STATS_TOKEN"}
CIS_REVIEWED_SECRETS = {"CIS_REVIEW_EMAIL_WEBHOOK_SECRET", "CIS_REVIEW_EMAIL_WEBHOOK_URL", "GLEIF_ENABLED"}
CIS_SNAPSHOT_ROUTE = "sanctions-index." + ZONE + "/sanctions-name-index-compact.json"
UUID = re.compile(r"[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}")
MAX_BYTES = 1024 * 1024


class UnsafeResponse(Exception):
    pass


READ_STAGES = {
    "deployments",
    "versions",
    "settings",
    "version",
    "worker",
    "service",
    "schedules",
    "domains",
    "routes",
    "subdomain",
}
FAILURE_STAGES = READ_STAGES | {"configuration", "credential_input", "observation"}
FAILURE_CATEGORIES = {
    "credential_input_invalid",
    "authorization_denied",
    "not_found",
    "rate_limited",
    "server_error",
    "redirect_refused",
    "other_http_status",
    "malformed_http_response",
    "malformed_json",
    "malformed_envelope",
    "malformed_schema",
    "transport_error",
    "unexpected_failure",
}


ENVELOPE_FLAGS = {
    "object",
    "success_true",
    "errors_present",
    "errors_array",
    "errors_empty",
    "errors_null",
    "messages_present",
    "messages_array",
    "messages_empty",
    "messages_null",
    "messages_well_formed",
    "result_present",
    "result_object",
    "result_array",
    "single_version_uuid",
    "endpoint_result_shape",
}


class ObservationFailure(UnsafeResponse):
    def __init__(self, stage, category, envelope=None):
        self.stage = stage if stage in FAILURE_STAGES else "observation"
        self.category = category if category in FAILURE_CATEGORIES else "unexpected_failure"
        self.envelope = (
            {key: envelope[key] for key in ENVELOPE_FLAGS if type(envelope.get(key)) is bool}
            if isinstance(envelope, dict)
            else {}
        )
        super().__init__()


def valid_messages(value):
    # Cloudflare's documented legacy versions envelope: array of unique
    # message objects, code >= 1000 and text; optional documentation/source.
    # Treat undocumented extra properties as unreviewed, not as safe notices.
    if not isinstance(value, list):
        return False
    seen = set()
    for item in value:
        if (
            not isinstance(item, dict)
            or set(item) - {"code", "message", "documentation_url", "source"}
            or type(item.get("code")) is not int
            or item["code"] < 1000
            or not isinstance(item.get("message"), str)
            or ("documentation_url" in item and not isinstance(item["documentation_url"], str))
        ):
            return False
        if "source" in item:
            source = item["source"]
            if (
                not isinstance(source, dict)
                or set(source) - {"pointer"}
                or ("pointer" in source and not isinstance(source["pointer"], str))
            ):
                return False
        normalized = json.dumps(item, sort_keys=True)
        if normalized in seen:
            return False
        seen.add(normalized)
    return True


def envelope_shape(data):
    value = data if isinstance(data, dict) else {}
    result = value.get("result")
    items = result.get("items") if isinstance(result, dict) else None
    single_version = (
        isinstance(items, list)
        and len(items) == 1
        and isinstance(items[0], dict)
        and isinstance(items[0].get("id"), str)
        and bool(UUID.fullmatch(items[0]["id"]))
    )
    return {
        "object": isinstance(data, dict),
        "success_true": value.get("success") is True,
        "errors_present": "errors" in value,
        "errors_array": isinstance(value.get("errors"), list),
        "errors_empty": value.get("errors") == [],
        "errors_null": "errors" in value and value["errors"] is None,
        "messages_present": "messages" in value,
        "messages_array": isinstance(value.get("messages"), list),
        "messages_empty": value.get("messages") == [],
        "messages_null": "messages" in value and value["messages"] is None,
        "messages_well_formed": valid_messages(value.get("messages")),
        "result_present": "result" in value,
        "result_object": isinstance(result, dict),
        "result_array": isinstance(result, list),
        "single_version_uuid": single_version,
    }


def http_failure(status):
    if status in (401, 403):
        return "authorization_denied"
    if status == 404:
        return "not_found"
    if status == 429:
        return "rate_limited"
    if 500 <= status <= 599:
        return "server_error"
    if 300 <= status <= 399:
        return "redirect_refused"
    return "other_http_status"


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise UnsafeResponse
    return obj


def reject_number(_):
    raise UnsafeResponse


def authorized(env):
    sha = env.get("GITHUB_SHA", "")
    return (
        env.get("GITHUB_ACTIONS") == "true"
        and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
        and env.get("GITHUB_REPOSITORY") == REPOSITORY
        and env.get("GITHUB_REF") == REF
        and env.get("GITHUB_WORKFLOW_REF") == f"{REPOSITORY}/{WORKFLOW}@{REF}"
        and env.get("GITHUB_RUN_ATTEMPT") == "1"
        and re.fullmatch(r"[a-f0-9]{40}", sha)
        and sha == env.get("REVIEWED_SHA") == env.get("GITHUB_WORKFLOW_SHA")
        and env.get("READ_TARGET") in TARGETS
    )


def path_for(target_name, kind, version=None):
    target = TARGETS[target_name]
    worker = target["worker"]
    script = "/scripts/" + worker
    paths = {
        "deployments": script + "/deployments?per_page=1&page=1",
        "versions": script + "/versions?per_page=1&page=1",
        "worker": "/workers/" + worker,
        "service": "/services/" + worker,
        "schedules": script + "/schedules",
        "domains": "/domains/records?page=0&per_page=5&service=" + worker + "&environment=production",
        "routes": script + "/routes?show_zonename=true",
        "subdomain": script + "/subdomain",
        "settings": script + "/settings",
    }
    if kind == "version":
        if not isinstance(version, str) or not UUID.fullmatch(version):
            raise UnsafeResponse
        return script + "/versions/" + version
    if version is not None:
        raise UnsafeResponse
    return paths[kind]


def read(target_name, kind, account, token, version=None, *, version_envelopes=None, metadata_envelopes=None):
    if (
        not re.fullmatch(r"[a-f0-9]{32}", account)
        or hashlib.sha256(account.encode("ascii")).hexdigest() != ACCOUNT_SHA256
        or not re.fullmatch(r"[A-Za-z0-9_-]{20,200}", token)
    ):
        raise ObservationFailure("credential_input", "credential_input_invalid")
    path = "/client/v4/accounts/" + account + "/workers" + path_for(target_name, kind, version)
    # No proxies, redirects, retries, body logging, arbitrary hosts or writes.
    conn = http.client.HTTPSConnection("api.cloudflare.com", timeout=15, context=ssl.create_default_context())
    try:
        conn.request("GET", path, headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise ObservationFailure(kind, http_failure(response.status))
        if (
            response.getheader("Location") is not None
            or response.getheader("Content-Encoding", "identity") != "identity"
            or response.headers.get_content_type() != "application/json"
        ):
            raise ObservationFailure(kind, "malformed_http_response")
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ObservationFailure(kind, "malformed_http_response")
        try:
            data = json.loads(body.decode("utf-8"), object_pairs_hook=unique, parse_constant=reject_number)
        except (ValueError, UnsafeResponse):
            raise ObservationFailure(kind, "malformed_json") from None
        shape = envelope_shape(data)
        # Scoped to the fixed metadata GET list on these two Workers. Actual
        # versions and domains observations both returned explicit null pairs.
        # This is an observational compatibility exception, not authorization.
        null_pair = kind in READ_STAGES and shape["errors_null"] and shape["messages_null"]
        documented_arrays = (
            shape["errors_empty"] and shape["messages_well_formed"] and (kind == "versions" or shape["messages_empty"])
        )
        if (
            not shape["object"]
            or not shape["success_true"]
            or not (shape["result_object"] or shape["result_array"])
            or not (documented_arrays or null_pair)
        ):
            raise ObservationFailure(kind, "malformed_envelope", shape)
        shape["endpoint_result_shape"] = result_shape(target_name, kind, data["result"], version)
        if not shape["endpoint_result_shape"]:
            raise ObservationFailure(kind, "malformed_schema", shape)
        if kind == "versions" and version_envelopes is not None:
            version_envelopes.append(shape)
        elif metadata_envelopes is not None:
            metadata_envelopes.append({"stage": kind, **shape})
        return data["result"]
    except (OSError, http.client.HTTPException):
        raise ObservationFailure(kind, "transport_error") from None
    finally:
        conn.close()


def configuration(raw, target_name):
    config = tomllib.loads(raw.decode("utf-8"))
    target = TARGETS[target_name]
    row = config["env"][target["environment"]]
    if (
        config["name"] != TOP_LEVEL_NAME
        or row["name"] != target["worker"]
        or row["main"] != target["entry"]
        or row["workers_dev"] is not True
        or config["compatibility_date"] != "2026-05-22"
        or config.get("compatibility_flags", []) != []
        or row["vars"]["AGENT_PROFILE"] != target["profile"]
        or any(
            row["vars"].get(k) != v
            for k, v in {"BILLING_MODE": "pay_per_call", "X402_STANDARD": "1", "TASK_SCOPE_AUTH_REQUIRED": "1"}.items()
        )
        or row["triggers"]["crons"] != []
    ):
        raise UnsafeResponse
    if target["assets"]:
        if row["vars"]["SNAPSHOT_EU_PACKAGE_22_HOLD"] != "1" or row["assets"] != {
            "directory": "../snapshot-worker-assets",
            "binding": "SNAPSHOT_ASSETS",
            "run_worker_first": True,
            "html_handling": "none",
            "not_found_handling": "none",
        }:
            raise UnsafeResponse
    elif (
        "assets" in row
        or {
            "binding": "CORRIDOR_SANCTIONS_LOOKUP",
            "service": "cis-secondary-sanctions-a2a",
            "entrypoint": "CisSnapshotLookup",
        }
        not in row["services"]
    ):
        raise UnsafeResponse
    if {"binding": "VIZIER", "service": "vizier"} not in row["services"]:
        raise UnsafeResponse
    # Limit resource descriptor expectations to committed config; unknown shapes
    # produce a mismatch, rather than an inferred default or new access grant.
    expected = {}
    for name, value in row["vars"].items():
        expected[name] = {"name": name, "type": "plain_text", "text": value}
    for kind, field, key, foreign in (
        ("d1", "d1_databases", "database_id", "database_id"),
        ("kv_namespace", "kv_namespaces", "id", "namespace_id"),
    ):
        for item in row[field]:
            name = item["binding"]
            expected[name] = {"name": name, "type": kind, foreign: item[key]}
    name = row["version_metadata"]["binding"]
    expected[name] = {"name": name, "type": "version_metadata"}
    for item in row["services"]:
        if set(item) - {"binding", "service", "entrypoint"}:
            raise UnsafeResponse
        name = item["binding"]
        expected[name] = {"name": name, "type": "service", "service": item["service"], "environment": "production"}
        if "entrypoint" in item:
            expected[name]["entrypoint"] = item["entrypoint"]
    if target["assets"]:
        expected["SNAPSHOT_ASSETS"] = {"name": "SNAPSHOT_ASSETS", "type": "assets"}
    return expected


def single(items):
    if not isinstance(items, list) or len(items) != 1 or not isinstance(items[0], dict):
        raise UnsafeResponse
    return items[0]


def deployment_identity(deployments):
    deployment = single(deployments["deployments"])
    version = single(deployment["versions"])
    if (
        deployment["strategy"] != "percentage"
        or type(version["percentage"]) not in (int, float)
        or version["percentage"] != 100
    ):
        raise UnsafeResponse
    ids = (deployment["id"], version["version_id"])
    if not all(isinstance(value, str) and UUID.fullmatch(value) for value in ids):
        raise UnsafeResponse
    return ids


def version_identity(versions):
    latest = single(versions["items"])["id"]
    if not isinstance(latest, str) or not UUID.fullmatch(latest):
        raise UnsafeResponse
    return latest


def state(deployments, versions):
    try:
        ids = deployment_identity(deployments)
    except (UnsafeResponse, KeyError, TypeError, AttributeError, IndexError):
        raise ObservationFailure("deployments", "malformed_schema") from None
    try:
        latest = version_identity(versions)
    except (UnsafeResponse, KeyError, TypeError, AttributeError, IndexError):
        raise ObservationFailure("versions", "malformed_schema") from None
    return (*ids, latest)


def text_field(value):
    return isinstance(value, str) and bool(value)


def bool_field(value):
    return type(value) is bool


def optional_fields(value, fields):
    return isinstance(value, dict) and all(key not in value or validate(value[key]) for key, validate in fields.items())


def string_array(value):
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def dict_array(value):
    return isinstance(value, list) and all(isinstance(item, dict) for item in value)


def bindings_shape(body):
    if not isinstance(body, dict) or not dict_array(body.get("bindings")):
        return False
    items = body["bindings"]
    if not all(text_field(item.get("name")) and text_field(item.get("type")) for item in items):
        return False
    if len({item["name"] for item in items}) != len(items):
        return False
    return all(item["type"] != "secret_text" or set(item) == {"name", "type"} for item in items)


def compatibility_shape(body):
    return (
        isinstance(body, dict)
        and text_field(body.get("compatibility_date"))
        and optional_fields(body, {"compatibility_flags": string_array})
    )


def sample_rate(value):
    return type(value) in (int, float) and 0 <= value <= 1


def observability_shape(value):
    sink_fields = {
        "enabled": bool_field,
        "persist": bool_field,
        "head_sampling_rate": sample_rate,
        "destinations": lambda x: isinstance(x, list),
    }
    return optional_fields(
        value,
        {
            "enabled": bool_field,
            "head_sampling_rate": sample_rate,
            "redact_query_string": bool_field,
            "logs": lambda row: optional_fields(row, {**sink_fields, "invocation_logs": bool_field}),
            "traces": lambda row: optional_fields(row, sink_fields),
            "issues": lambda row: optional_fields(row, {"enabled": bool_field}),
        },
    )


def result_shape(target_name, kind, result, version=None):
    # Type/identity checks are separate from observed equality. A legitimate
    # configuration mismatch remains a reported false assertion, never a
    # default or authorization. Unknown response structures stop the probe.
    target = TARGETS[target_name]
    try:
        if kind == "deployments":
            deployment_identity(result)
            return True
        if kind == "versions":
            version_identity(result)
            return True
        if kind == "settings":
            return bindings_shape(result) and compatibility_shape(result)
        if kind == "version":
            resources = result["resources"]
            return (
                result["id"] == version
                and isinstance(version, str)
                and bool(UUID.fullmatch(version))
                and bindings_shape(resources)
                and compatibility_shape(resources.get("script_runtime"))
                and optional_fields(
                    resources,
                    {
                        "script": lambda item: optional_fields(
                            item,
                            {
                                "named_handlers": lambda rows: dict_array(rows)
                                and all(text_field(row.get("name")) for row in rows),
                            },
                        )
                    },
                )
            )
        if kind == "worker":
            return result["name"] == target["worker"] and optional_fields(
                result,
                {
                    "observability": observability_shape,
                    "logpush": bool_field,
                    "tail_consumers": dict_array,
                },
            )
        if kind == "service":
            env = result["default_environment"]
            return text_field(env["environment"]) and optional_fields(
                env["script"], {"tags": lambda x: x is None or string_array(x)}
            )
        if kind == "schedules":
            rows = result["schedules"]
            return dict_array(rows) and all(text_field(row.get("cron")) for row in rows)
        if kind == "domains":
            return dict_array(result) and all(
                text_field(row.get("hostname"))
                and text_field(row.get("zone_name"))
                and optional_fields(row, {"enabled": bool_field, "previews_enabled": bool_field})
                for row in result
            )
        if kind == "routes":
            return dict_array(result) and all(
                text_field(row.get("pattern"))
                and text_field(row.get("zone_name"))
                and optional_fields(row, {"script": lambda value: value is None or text_field(value)})
                for row in result
            )
        if kind == "subdomain":
            return (
                isinstance(result, dict)
                and bool_field(result.get("enabled"))
                and bool_field(result.get("previews_enabled"))
            )
    except (UnsafeResponse, KeyError, TypeError, AttributeError, IndexError):
        return False
    return False


def classify_schedules(body):
    rows = body["schedules"]
    if rows == []:
        return "none"
    if len(rows) == 1 and isinstance(rows[0], dict) and rows[0].get("cron") == "17 * * * *":
        return "hourly_17"
    return "other_unreviewed"


def domain_matches(body, target):
    if not isinstance(body, list):
        return False
    if len(body) != len(target["domains"]):
        return False
    return all(
        isinstance(item, dict)
        and item.get("zone_name") == ZONE
        and item.get("enabled") is True
        and item.get("previews_enabled") is False
        and isinstance(item.get("hostname"), str)
        for item in body
    ) and sorted(item["hostname"] for item in body) == sorted(target["domains"])


def binding_checks(body, expected, target, *, version=False):
    items = body.get("bindings") if isinstance(body, dict) else None
    if not isinstance(items, list):
        return {"descriptors_match": False, "secret_shapes_safe": False}
    if any(isinstance(x, dict) and x.get("type") == "secret_text" and set(x) != {"name", "type"} for x in items):
        # Includes any extra field, not merely a known secret-value field.
        raise UnsafeResponse
    if not all(
        isinstance(x, dict) and isinstance(x.get("name"), str) and isinstance(x.get("type"), str) for x in items
    ):
        return {"descriptors_match": False, "secret_shapes_safe": False}
    indexed = {x["name"]: x for x in items}
    if len(indexed) != len(items):
        return {"descriptors_match": False, "secret_shapes_safe": True}
    secrets = {name for name, binding in indexed.items() if binding["type"] == "secret_text"}
    reviewed = CORE_SECRETS | (CIS_REVIEWED_SECRETS if target["assets"] else set())

    def matches(binding):
        actual = indexed.get(binding["name"])
        if actual is None:
            return False
        actual = dict(actual)
        # Documented aliases are accepted only if they do not disagree.
        if binding["type"] == "d1" and "id" in actual:
            value = actual.pop("id")
            if actual.get("database_id", value) != value:
                return False
            actual["database_id"] = value
        if version and binding["type"] == "service" and "environment" not in actual:
            actual["environment"] = "production"
        return actual == binding

    nonsecret = {name for name in indexed if name not in secrets}
    result = {
        "descriptors_match": nonsecret == set(expected) and all(matches(item) for item in expected.values()),
        "secret_shapes_safe": True,
        "reviewed_secret_descriptors_match": secrets == reviewed,
        "secret_descriptor_runtime_rpc_present": "BASE_RPC_URL" in secrets,
    }
    if target["assets"]:
        result["snapshot_asset_descriptor_matches"] = matches(expected["SNAPSHOT_ASSETS"])
        result["eu_package_hold_matches"] = matches(expected["SNAPSHOT_EU_PACKAGE_22_HOLD"])
    else:
        result["named_lookup_binding_matches"] = matches(expected["CORRIDOR_SANCTIONS_LOOKUP"])
    return result


def route_classification(body, target):
    if not isinstance(body, list):
        return "other_unreviewed"
    if not target["assets"]:
        return "none" if body == [] else "other_unreviewed"
    if len(body) != 1 or not isinstance(body[0], dict):
        return "other_unreviewed"
    row = body[0]
    if row.get("zone_name") != ZONE:
        return "other_unreviewed"
    if "script" not in row:
        return (
            "snapshot_route_worker_field_absent"
            if row.get("pattern") in (CIS_SNAPSHOT_ROUTE, "https://" + CIS_SNAPSHOT_ROUTE)
            else "other_unreviewed"
        )
    if row["script"] != target["worker"]:
        return "other_unreviewed"
    if row.get("pattern") == CIS_SNAPSHOT_ROUTE:
        return "snapshot_route_host_path"
    if row.get("pattern") == "https://" + CIS_SNAPSHOT_ROUTE:
        return "snapshot_route_https_path"
    return "other_unreviewed"


def service_tag_observation(body, target):
    # Wrangler 4.176.0 uses /services/<worker> and can PATCH non-versioned
    # grouping tags during versions upload. Predict exactly that tag update
    # without disclosing other tag values or treating absent evidence as equal.
    if not isinstance(body, dict) or not isinstance(body.get("default_environment"), dict):
        return {"metadata_environment_matches": False, "tag_shape": "malformed", "reconciliation_no_write": False}
    environment = body["default_environment"]
    script = environment.get("script")
    production = environment.get("environment") == "production"
    if not isinstance(script, dict):
        return {"metadata_environment_matches": production, "tag_shape": "malformed", "reconciliation_no_write": False}
    tags = script.get("tags")
    if tags is None:
        return {"metadata_environment_matches": production, "tag_shape": "absent", "reconciliation_no_write": False}
    if not isinstance(tags, list) or not all(isinstance(tag, str) for tag in tags):
        return {"metadata_environment_matches": production, "tag_shape": "malformed", "reconciliation_no_write": False}
    next_tags = [tag for tag in tags if not tag.startswith(("cf:service=", "cf:environment="))]
    next_tags += ["cf:service=" + TOP_LEVEL_NAME, "cf:environment=" + target["environment"]]
    return {
        "metadata_environment_matches": production,
        "tag_shape": "observed",
        "reconciliation_no_write": production and tags == next_tags,
    }


def observe(target_name, expected, query):
    target = TARGETS[target_name]

    def deployment_state():
        deployments = query("deployments")
        versions = query("versions")
        return state(deployments, versions)

    first = deployment_state()
    settings = query("settings")
    if not isinstance(settings, dict):
        raise ObservationFailure("settings", "malformed_schema")
    live = binding_checks(settings, expected, target)
    version_doc = query("version", first[1])
    if version_doc.get("id") != first[1]:
        raise UnsafeResponse
    resources = version_doc["resources"]
    saved = binding_checks(resources, expected, target, version=True)
    runtime = resources["script_runtime"]
    if not isinstance(runtime, dict) or (target["assets"] and not isinstance(resources.get("script", {}), dict)):
        raise ObservationFailure("version", "malformed_schema")
    worker = query("worker")
    if worker.get("name") != target["worker"]:
        raise UnsafeResponse
    # Missing optional metadata stays unknown instead of inheriting a value.
    ob = worker.get("observability")
    ob = ob if isinstance(ob, dict) else {}
    logs = ob.get("logs") if isinstance(ob.get("logs"), dict) else {}
    traces = ob.get("traces") if isinstance(ob.get("traces"), dict) else {}
    obs = {
        "enabled": ob.get("enabled") is True,
        "sampled_all": type(ob.get("head_sampling_rate")) in (int, float) and ob.get("head_sampling_rate") == 1,
        "redaction_off": ob.get("redact_query_string") is False,
        "logs_enabled": logs.get("enabled") is True
        and logs.get("invocation_logs") is True
        and logs.get("persist") is True,
        "logs_sampled_all": type(logs.get("head_sampling_rate")) in (int, float)
        and logs.get("head_sampling_rate") == 1,
        "traces_expected_state_matches": traces.get("enabled") is target["assets"],
        "cis_trace_persistence_matches": traces.get("persist") is True if target["assets"] else None,
        "cis_trace_sample_matches": (
            type(traces.get("head_sampling_rate")) in (int, float) and traces.get("head_sampling_rate") == 0.1
            if target["assets"]
            else None
        ),
        "issues_state": (
            "absent"
            if "issues" not in ob
            else (
                "disabled"
                if isinstance(ob["issues"], dict) and ob["issues"].get("enabled") is False
                else "other_unreviewed"
            )
        ),
        "log_destination_state": (
            "absent" if "destinations" not in logs else "empty" if logs["destinations"] == [] else "other_unreviewed"
        ),
        "trace_destination_state": (
            "absent"
            if "destinations" not in traces
            else "empty" if traces["destinations"] == [] else "other_unreviewed"
        ),
        "logpush_off": worker.get("logpush") is False,
        "no_tail_consumers": worker.get("tail_consumers") == [],
    }
    service = service_tag_observation(query("service"), target)
    schedule = classify_schedules(query("schedules"))
    domains = domain_matches(query("domains"), target)
    routes = route_classification(query("routes"), target)
    subdomain = query("subdomain")
    if not isinstance(subdomain, dict):
        raise ObservationFailure("subdomain", "malformed_schema")
    second = deployment_state()
    out = {
        "status": "observed_not_authorized",
        "target": target_name,
        "active_latest_same": first[1] == first[2],
        "deployment_stable": first == second,
        "schedule_class": schedule,
        "custom_domains_match": domains,
        "worker_route_class": routes,
        "worker_subdomain_enabled": subdomain.get("enabled") is True,
        "worker_previews_enabled": subdomain.get("previews_enabled") is True,
        "compatibility_matches": settings.get("compatibility_date") == "2026-05-22"
        and settings.get("compatibility_flags") == [],
        "active_version_compatibility_matches": runtime.get("compatibility_date") == "2026-05-22"
        and runtime.get("compatibility_flags", []) == [],
        "live_bindings": live,
        "active_version_bindings": saved,
        "observability": obs,
        "service_tags": service,
    }
    if target["assets"]:
        named = resources.get("script", {}).get("named_handlers")
        out["named_snapshot_export_present"] = isinstance(named, list) and any(
            isinstance(item, dict) and item.get("name") == "CisSnapshotLookup" for item in named
        )
        # The API's version detail does not assert the actual asset bytes.
        # Any missing metadata cannot be treated as a matching asset contract.
        out["asset_content_and_routing_verified"] = False
    return out


def main():
    # Authorization here supplements the workflow's protected environment.
    if len(sys.argv) != 1 or not authorized(os.environ):
        print('{"status":"protected_dispatch_required"}')
        return 2
    target = os.environ["READ_TARGET"]
    account = os.environ.pop("CLOUDFLARE_ACCOUNT_ID", "")
    token = os.environ.pop("CLOUDFLARE_API_TOKEN", "")
    stage = "configuration"
    version_envelopes = []
    metadata_envelopes = []

    def query(kind, version=None):
        nonlocal stage
        stage = kind if kind in READ_STAGES else "observation"
        return read(
            target,
            kind,
            account,
            token,
            version,
            version_envelopes=version_envelopes,
            metadata_envelopes=metadata_envelopes,
        )

    try:
        expected = configuration(CONFIG.read_bytes(), target)
        result = observe(target, expected, query)
    except Exception as exc:
        # Never include response data, exception strings, secrets or IDs.
        if isinstance(exc, ObservationFailure):
            stage, category = exc.stage, exc.category
        elif isinstance(exc, (UnsafeResponse, KeyError, TypeError, AttributeError, IndexError, ValueError)):
            category = "malformed_schema"
        else:
            category = "unexpected_failure"
        report = {"status": "observation_incomplete", "target": target, "stage": stage, "category": category}
        if isinstance(exc, ObservationFailure) and exc.envelope:
            report["envelope"] = exc.envelope
        if version_envelopes:
            report["version_envelopes"] = version_envelopes
        if metadata_envelopes:
            report["metadata_envelopes"] = metadata_envelopes
        print(json.dumps(report, sort_keys=True))
        return 1
    if version_envelopes:
        result["version_envelopes"] = version_envelopes
    if metadata_envelopes:
        result["metadata_envelopes"] = metadata_envelopes
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
