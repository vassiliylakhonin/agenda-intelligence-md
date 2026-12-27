"""Offline-only, no production identifiers/credentials in fixtures."""

import contextlib
import email.message
import hashlib
import importlib.util
import io
import json
import os
import pathlib
import sys
import unittest
from unittest.mock import Mock, patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("middle_cis_readonly", ROOT / "scripts/middle_cis_readonly.py")
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)
SHA = "b" * 40
ACTIVE = "11111111-1111-4111-8111-111111111111"
DEPLOY = "22222222-2222-4222-8222-222222222222"
OTHER = "33333333-3333-4333-8333-333333333333"
MARK = "PRIVATE_FIXTURE_NEVER_EMIT"
ACCOUNT = "a" * 32
ENV = {
    "GITHUB_ACTIONS": "true",
    "GITHUB_EVENT_NAME": "workflow_dispatch",
    "GITHUB_REPOSITORY": probe.REPOSITORY,
    "GITHUB_REF": probe.REF,
    "GITHUB_WORKFLOW_REF": f"{probe.REPOSITORY}/{probe.WORKFLOW}@{probe.REF}",
    "GITHUB_RUN_ATTEMPT": "1",
    "GITHUB_SHA": SHA,
    "GITHUB_WORKFLOW_SHA": SHA,
    "REVIEWED_SHA": SHA,
    "READ_TARGET": "cis-secondary",
    "CLOUDFLARE_ACCOUNT_ID": ACCOUNT,
    "CLOUDFLARE_API_TOKEN": MARK,
}


def fixture(name):
    target = probe.TARGETS[name]
    expected = probe.configuration(probe.CONFIG.read_bytes(), name)
    secrets = probe.CORE_SECRETS | (probe.CIS_REVIEWED_SECRETS if target["assets"] else set())
    bindings = list(expected.values()) + [{"name": s, "type": "secret_text"} for s in secrets]
    routes = (
        [{"zone_name": probe.ZONE, "pattern": probe.CIS_SNAPSHOT_ROUTE, "script": target["worker"]}]
        if target["assets"]
        else []
    )
    worker = {
        "name": target["worker"],
        "logpush": False,
        "tail_consumers": [],
        "observability": {
            "enabled": True,
            "head_sampling_rate": 1,
            "redact_query_string": False,
            "logs": {"enabled": True, "invocation_logs": True, "persist": True, "head_sampling_rate": 1},
            "traces": {"enabled": target["assets"], "persist": True, "head_sampling_rate": 0.1},
        },
    }
    version = {
        "id": ACTIVE,
        "resources": {
            "bindings": json.loads(json.dumps(bindings)),
            "script": {"named_handlers": [{"name": "CisSnapshotLookup"}] if target["assets"] else []},
            "script_runtime": {"compatibility_date": "2026-05-22"},
        },
    }
    values = {
        "deployments": {
            "deployments": [
                {"strategy": "percentage", "id": DEPLOY, "versions": [{"version_id": ACTIVE, "percentage": 100}]}
            ]
        },
        "versions": {"items": [{"id": ACTIVE}]},
        "settings": {"bindings": bindings, "compatibility_date": "2026-05-22", "compatibility_flags": []},
        "worker": worker,
        "service": {
            "default_environment": {
                "environment": "production",
                "script": {
                    "tags": [MARK, "cf:service=" + probe.TOP_LEVEL_NAME, "cf:environment=" + target["environment"]]
                },
            }
        },
        "version": version,
        "subdomain": {"enabled": True, "previews_enabled": True},
        "schedules": {"schedules": [{"cron": "17 * * * *"}]},
        "domains": [
            {"hostname": d, "zone_name": probe.ZONE, "enabled": True, "previews_enabled": False}
            for d in target["domains"]
        ],
        "routes": routes,
    }
    return expected, values


class ProbeTests(unittest.TestCase):
    def test_only_exact_protected_dispatch(self):
        self.assertTrue(probe.authorized(ENV))
        for key, value in {
            "GITHUB_REF": "refs/heads/other",
            "GITHUB_RUN_ATTEMPT": "2",
            "GITHUB_WORKFLOW_SHA": "c" * 40,
            "REVIEWED_SHA": "c" * 40,
            "GITHUB_EVENT_NAME": "pull_request",
            "READ_TARGET": "all",
            "GITHUB_REPOSITORY": "other/repo",
        }.items():
            self.assertFalse(probe.authorized({**ENV, key: value}), key)

    def test_fixed_paths_and_constrained_version(self):
        for name, target in probe.TARGETS.items():
            for kind in (
                "settings",
                "schedules",
                "domains",
                "routes",
                "subdomain",
                "deployments",
                "versions",
                "worker",
                "service",
            ):
                path = probe.path_for(name, kind)
                self.assertIn(target["worker"], path)
                self.assertNotIn("\n", path)
        with self.assertRaises(probe.UnsafeResponse):
            probe.path_for("cis-secondary", "version", "../other/worker")
        with self.assertRaises(KeyError):
            probe.path_for("all", "settings")
        with self.assertRaises(probe.UnsafeResponse):
            probe.path_for("middle-corridor", "worker", ACTIVE)

    def test_actual_config_keeps_route_profile_and_hold(self):
        raw = probe.CONFIG.read_bytes()
        for bad in [
            raw.replace(b'SNAPSHOT_EU_PACKAGE_22_HOLD = "1"', b'SNAPSHOT_EU_PACKAGE_22_HOLD = "0"'),
            raw.replace(b"run_worker_first = true", b"run_worker_first = false"),
            raw.replace(b'html_handling = "none"', b'html_handling = "auto-trailing-slash"'),
        ]:
            with self.assertRaises(probe.UnsafeResponse):
                probe.configuration(bad, "cis-secondary")
        with self.assertRaises(probe.UnsafeResponse):
            probe.configuration(
                raw.replace(b'entrypoint = "CisSnapshotLookup"', b'entrypoint = "Other"'), "middle-corridor"
            )

    def test_fixture_observations_not_deploy_authorization(self):
        for name in probe.TARGETS:
            expected, values = fixture(name)
            seen = []

            def query(kind, version=None):
                seen.append((kind, version))
                return values[kind]

            report = probe.observe(name, expected, query)
            self.assertEqual(report["status"], "observed_not_authorized")
            self.assertTrue(report["active_latest_same"])
            self.assertTrue(report["deployment_stable"])
            self.assertEqual(report["schedule_class"], "hourly_17")
            self.assertTrue(report["custom_domains_match"])
            self.assertTrue(report["observability"]["traces_expected_state_matches"])
            self.assertTrue(report["service_tags"]["reconciliation_no_write"])
            self.assertNotIn(MARK, json.dumps(report))
            self.assertTrue(report["live_bindings"]["descriptors_match"])
            self.assertTrue(report["active_version_bindings"]["reviewed_secret_descriptors_match"])
            self.assertEqual(seen[3], ("version", ACTIVE))
            self.assertEqual(seen[-2:], [("deployments", None), ("versions", None)])
            if name == "cis-secondary":
                self.assertTrue(report["named_snapshot_export_present"])
                self.assertTrue(report["live_bindings"]["snapshot_asset_descriptor_matches"])
                self.assertFalse(report["asset_content_and_routing_verified"])
                self.assertEqual(report["worker_route_class"], "snapshot_route_host_path")
            else:
                self.assertTrue(report["live_bindings"]["named_lookup_binding_matches"])
                self.assertEqual(report["worker_route_class"], "none")
            serialized = json.dumps(report)
            for forbidden in (
                ACTIVE,
                DEPLOY,
                "AGENT_CARD_SIGNING_KEY",
                "CIS_REVIEW_EMAIL_WEBHOOK_URL",
                "SNAPSHOT_EU_PACKAGE_22_HOLD",
            ):
                self.assertNotIn(forbidden, serialized)

    def test_unreviewed_route_and_schedule_detected(self):
        expected, values = fixture("cis-secondary")
        values["routes"].append({"pattern": MARK})
        values["schedules"] = {"schedules": [{"cron": MARK}]}
        report = probe.observe("cis-secondary", expected, lambda k, v=None: values[k])
        self.assertEqual(report["worker_route_class"], "other_unreviewed")
        self.assertEqual(report["schedule_class"], "other_unreviewed")
        self.assertNotIn(MARK, json.dumps(report))

    def test_wrong_or_absent_bindings_and_unknown_secret_not_printed(self):
        for name in probe.TARGETS:
            expected, values = fixture(name)
            values["settings"]["bindings"].append({"name": MARK, "type": "secret_text"})
            values["settings"]["bindings"] = [x for x in values["settings"]["bindings"] if x["name"] != "VIZIER"]
            report = probe.observe(name, expected, lambda k, v=None: values[k])
            self.assertFalse(report["live_bindings"]["descriptors_match"])
            self.assertFalse(report["live_bindings"]["reviewed_secret_descriptors_match"])
            self.assertNotIn(MARK, json.dumps(report))

    def test_any_value_bearing_secret_descriptor_stops_before_next_read(self):
        expected, values = fixture("cis-secondary")
        values["settings"]["bindings"].append({"name": MARK, "type": "secret_text", "unexpected": MARK})
        seen = []

        def query(kind, version=None):
            seen.append(kind)
            return values[kind]

        with self.assertRaises(probe.UnsafeResponse):
            probe.observe("cis-secondary", expected, query)
        self.assertEqual(seen, ["deployments", "versions", "settings"])

    def test_grouping_tag_reconciliation_exact_and_redacted(self):
        for name, target in probe.TARGETS.items():
            expected, values = fixture(name)
            script = values["service"]["default_environment"]["script"]
            script["tags"].reverse()  # same tags, but Wrangler would reconcile order
            report = probe.observe(name, expected, lambda k, v=None: values[k])
            self.assertFalse(report["service_tags"]["reconciliation_no_write"])
            self.assertNotIn(MARK, json.dumps(report))
            script.pop("tags")
            report = probe.observe(name, expected, lambda k, v=None: values[k])
            self.assertEqual(report["service_tags"]["tag_shape"], "absent")
            self.assertFalse(report["service_tags"]["reconciliation_no_write"])
            script["tags"] = [False, MARK]
            report = probe.observe(name, expected, lambda k, v=None: values[k])
            self.assertEqual(report["service_tags"]["tag_shape"], "malformed")
            self.assertFalse(report["service_tags"]["reconciliation_no_write"])
            self.assertNotIn(MARK, json.dumps(report))

    def test_active_latest_drift_and_version_race_are_not_hidden(self):
        expected, values = fixture("middle-corridor")
        values["versions"] = {"items": [{"id": OTHER}]}
        count = 0

        def query(kind, version=None):
            nonlocal count
            if kind == "deployments":
                count += 1
                if count == 2:
                    return {
                        "deployments": [
                            {
                                "strategy": "percentage",
                                "id": OTHER,
                                "versions": [{"version_id": OTHER, "percentage": 100}],
                            }
                        ]
                    }
            return values[kind]

        report = probe.observe("middle-corridor", expected, query)
        self.assertFalse(report["active_latest_same"])
        self.assertFalse(report["deployment_stable"])

    def test_read_only_http_and_no_redirect(self):
        response = Mock(status=200)
        response.headers = email.message.Message()
        response.headers["Content-Type"] = "application/json"
        response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
        _, values = fixture("cis-secondary")
        response.read.return_value = json.dumps(
            {"success": True, "errors": [], "messages": [], "result": values["settings"]}
        ).encode()
        conn = Mock()
        conn.getresponse.return_value = response
        with (
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn) as factory,
        ):
            self.assertEqual(probe.read("cis-secondary", "settings", ACCOUNT, MARK), values["settings"])
            self.assertEqual(factory.call_args.args[0], "api.cloudflare.com")
            args = conn.request.call_args.args
            self.assertEqual(args[0], "GET")
            self.assertEqual(
                args[1], "/client/v4/accounts/" + ACCOUNT + "/workers/scripts/cis-secondary-sanctions-a2a/settings"
            )
            response.status = 302
            with self.assertRaises(probe.UnsafeResponse):
                probe.read("middle-corridor", "settings", ACCOUNT, MARK)
            self.assertEqual(conn.request.call_count, 2)

    def test_workflow_manual_only_and_immutable_digests(self):
        workflow = (ROOT / probe.WORKFLOW).read_text()
        self.assertEqual(workflow.count("workflow_dispatch:"), 1)
        self.assertNotIn("\n  push:", workflow)
        self.assertNotIn("\n  pull_request:", workflow)
        self.assertNotIn("\n  schedule:", workflow)
        self.assertNotIn("wrangler", workflow.replace("deploy/cloudflare-worker/wrangler.toml", "config"))
        self.assertNotIn("id-token:", workflow)
        self.assertEqual(workflow.count("secrets.CLOUDFLARE_"), 2)
        self.assertEqual(workflow.count("persist-credentials: false"), 2)
        self.assertEqual(workflow.count("github.run_attempt == '1'"), 2)
        for path in (ROOT / "scripts/middle_cis_readonly.py", probe.CONFIG):
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            self.assertEqual(workflow.count(digest), 2)
        self.assertEqual(workflow.count("run: python3 -I -B -S scripts/middle_cis_readonly.py"), 1)

    def test_main_never_prints_exception_or_environment(self):
        with (
            patch.dict(os.environ, ENV, clear=True),
            patch.object(sys, "argv", ["probe"]),
            patch.object(probe, "read", side_effect=RuntimeError(MARK)),
        ):
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                self.assertEqual(probe.main(), 1)
            self.assertEqual(
                json.loads(stream.getvalue()),
                {
                    "status": "observation_incomplete",
                    "target": "cis-secondary",
                    "stage": "deployments",
                    "category": "unexpected_failure",
                },
            )
            self.assertNotIn(MARK, stream.getvalue())
            self.assertNotIn("CLOUDFLARE_API_TOKEN", os.environ)

    def test_main_fixed_http_and_schema_failure_categories(self):
        for category in probe.FAILURE_CATEGORIES:
            with (
                patch.dict(os.environ, ENV, clear=True),
                patch.object(sys, "argv", ["probe"]),
                patch.object(probe, "read", side_effect=probe.ObservationFailure("deployments", category)),
            ):
                stream = io.StringIO()
                with contextlib.redirect_stdout(stream):
                    self.assertEqual(probe.main(), 1)
                self.assertEqual(
                    json.loads(stream.getvalue()),
                    {
                        "status": "observation_incomplete",
                        "target": "cis-secondary",
                        "stage": "deployments",
                        "category": category,
                    },
                )
        with (
            patch.dict(os.environ, ENV, clear=True),
            patch.object(sys, "argv", ["probe"]),
            patch.object(probe, "read", return_value={MARK: MARK}) as request,
        ):
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                self.assertEqual(probe.main(), 1)
            self.assertEqual(json.loads(stream.getvalue())["stage"], "deployments")
            self.assertEqual(json.loads(stream.getvalue())["category"], "malformed_schema")
            self.assertEqual(request.call_count, 2)
            self.assertNotIn(MARK, stream.getvalue())

    def test_http_status_classes_do_not_read_error_body(self):
        response = Mock()
        conn = Mock()
        conn.getresponse.return_value = response
        with (
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn),
        ):
            for status, category in (
                (401, "authorization_denied"),
                (403, "authorization_denied"),
                (404, "not_found"),
                (429, "rate_limited"),
                (503, "server_error"),
                (302, "redirect_refused"),
                (400, "other_http_status"),
            ):
                response.status = status
                with self.assertRaises(probe.ObservationFailure) as caught:
                    probe.read("cis-secondary", "settings", ACCOUNT, MARK)
                self.assertEqual(caught.exception.stage, "settings")
                self.assertEqual(caught.exception.category, category)
            response.read.assert_not_called()
            self.assertEqual(conn.request.call_count, 7)
        # Never print an attacker-specified stage or category.
        self.assertEqual(probe.ObservationFailure(MARK, MARK).stage, "observation")
        self.assertEqual(probe.ObservationFailure(MARK, MARK).category, "unexpected_failure")

    def test_versions_accept_documented_notices_only_with_exact_result(self):
        response = Mock(status=200)
        response.headers = email.message.Message()
        response.headers["Content-Type"] = "application/json"
        response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
        conn = Mock()
        conn.getresponse.return_value = response
        notice = {"code": 1000, "message": MARK, "documentation_url": MARK, "source": {"pointer": MARK}}
        valid = {"success": True, "errors": [], "messages": [notice], "result": {"items": [{"id": ACTIVE}]}}
        claims = []
        with (
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn),
        ):
            response.read.return_value = json.dumps(valid).encode()
            self.assertEqual(
                probe.read("cis-secondary", "versions", ACCOUNT, MARK, version_envelopes=claims), valid["result"]
            )
            self.assertEqual(len(claims), 1)
            self.assertTrue(claims[0]["messages_well_formed"])
            self.assertFalse(claims[0]["messages_empty"])
            self.assertTrue(claims[0]["single_version_uuid"])
            self.assertNotIn(MARK, json.dumps(claims))
            self.assertNotIn(ACTIVE, json.dumps(claims))
            with self.assertRaises(probe.ObservationFailure):
                probe.read("cis-secondary", "settings", ACCOUNT, MARK)
            for field, value, category in (
                ("success", False, "malformed_envelope"),
                ("errors", [notice], "malformed_envelope"),
                ("errors", None, "malformed_envelope"),
                ("messages", None, "malformed_envelope"),
                ("messages", [notice, notice], "malformed_envelope"),
                ("messages", [{"code": True, "message": MARK}], "malformed_envelope"),
                ("messages", [{**notice, "unknown": MARK}], "malformed_envelope"),
                ("messages", [{**notice, "source": MARK}], "malformed_envelope"),
                ("result", {"items": [{"id": MARK}]}, "malformed_schema"),
                ("result", {"items": [{"id": ACTIVE}, {"id": OTHER}]}, "malformed_schema"),
                ("result", [{"id": ACTIVE}], "malformed_schema"),
            ):
                response.read.return_value = json.dumps({**valid, field: value}).encode()
                with self.assertRaises(probe.ObservationFailure) as caught:
                    probe.read("cis-secondary", "versions", ACCOUNT, MARK, version_envelopes=claims)
                self.assertEqual(caught.exception.category, category)
                self.assertTrue(all(type(flag) is bool for flag in caught.exception.envelope.values()))
                self.assertNotIn(MARK, json.dumps(caught.exception.envelope))
                self.assertNotIn(ACTIVE, json.dumps(caught.exception.envelope))
            absent = {key: value for key, value in valid.items() if key != "messages"}
            response.read.return_value = json.dumps(absent).encode()
            with self.assertRaises(probe.ObservationFailure) as caught:
                probe.read("cis-secondary", "versions", ACCOUNT, MARK)
            self.assertFalse(caught.exception.envelope["messages_present"])
            self.assertEqual(len(claims), 1)

    def test_main_envelope_flags_are_boolean_and_fixed(self):
        failure = probe.ObservationFailure(
            "versions", "malformed_envelope", {"messages_present": False, "result_object": MARK, MARK: True}
        )
        with (
            patch.dict(os.environ, ENV, clear=True),
            patch.object(sys, "argv", ["probe"]),
            patch.object(probe, "read", side_effect=failure),
        ):
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                self.assertEqual(probe.main(), 1)
            report = json.loads(stream.getvalue())
            self.assertEqual(report["envelope"], {"messages_present": False})
            self.assertNotIn(MARK, stream.getvalue())

    def test_legacy_version_list_explicit_null_pair_only(self):
        response = Mock(status=200)
        response.headers = email.message.Message()
        response.headers["Content-Type"] = "application/json"
        response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
        conn = Mock()
        conn.getresponse.return_value = response
        valid = {"success": True, "errors": None, "messages": None, "result": {"items": [{"id": ACTIVE}]}}
        flags = []
        with (
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn),
        ):
            response.read.return_value = json.dumps(valid).encode()
            self.assertEqual(
                probe.read("middle-corridor", "versions", ACCOUNT, MARK, version_envelopes=flags), valid["result"]
            )
            self.assertTrue(flags[0]["errors_null"])
            self.assertTrue(flags[0]["messages_null"])
            self.assertTrue(flags[0]["single_version_uuid"])
            self.assertNotIn(ACTIVE, json.dumps(flags))
            for kind in probe.READ_STAGES - {"versions"}:
                with self.assertRaises(probe.ObservationFailure) as caught:
                    probe.read("middle-corridor", kind, ACCOUNT, MARK, ACTIVE if kind == "version" else None)
                self.assertEqual(caught.exception.category, "malformed_schema")
            for field in ("errors", "messages"):
                for invalid in (False, True, 0, {}, [], "", MARK, [{"code": 1000, "message": MARK}]):
                    response.read.return_value = json.dumps({**valid, field: invalid}).encode()
                    with self.assertRaises(probe.ObservationFailure) as caught:
                        probe.read("middle-corridor", "versions", ACCOUNT, MARK)
                    self.assertEqual(caught.exception.category, "malformed_envelope")
                    self.assertFalse(caught.exception.envelope[field + "_null"])
                    self.assertNotIn(MARK, json.dumps(caught.exception.envelope))
                response.read.return_value = json.dumps({k: v for k, v in valid.items() if k != field}).encode()
                with self.assertRaises(probe.ObservationFailure) as caught:
                    probe.read("middle-corridor", "versions", ACCOUNT, MARK)
                self.assertFalse(caught.exception.envelope[field + "_null"])
                self.assertFalse(caught.exception.envelope[field + "_present"])
            for update in (
                {"success": False},
                {"success": 1},
                {"result": None},
                {"result": {"items": []}},
                {"result": {"items": [{"id": MARK}]}},
            ):
                response.read.return_value = json.dumps({**valid, **update}).encode()
                with self.assertRaises(probe.ObservationFailure):
                    probe.read("middle-corridor", "versions", ACCOUNT, MARK)
            self.assertEqual(len(flags), 1)

    def test_all_fixed_metadata_null_pair_contracts_and_wrong_types(self):
        response = Mock(status=200)
        response.headers = email.message.Message()
        response.headers["Content-Type"] = "application/json"
        response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
        conn = Mock()
        conn.getresponse.return_value = response
        with (
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn),
        ):
            for name in probe.TARGETS:
                _, values = fixture(name)
                wrong = {
                    "deployments": {
                        "deployments": [
                            {
                                "id": ACTIVE,
                                "strategy": "percentage",
                                "versions": [{"version_id": ACTIVE, "percentage": 99}],
                            }
                        ]
                    },
                    "versions": {"items": [{"id": MARK}]},
                    "settings": {
                        "bindings": [{"name": MARK, "type": "secret_text", "text": MARK}],
                        "compatibility_date": "2026-05-22",
                    },
                    "version": {**values["version"], "id": OTHER},
                    "worker": {**values["worker"], "name": MARK},
                    "service": {
                        "default_environment": {"environment": "production", "script": {"tags": [False, MARK]}}
                    },
                    "schedules": {"schedules": [{"cron": 17}]},
                    "domains": [{"hostname": MARK, "zone_name": [], "enabled": True}],
                    "routes": [{"pattern": MARK, "zone_name": True}],
                    "subdomain": {"enabled": True, "previews_enabled": "true"},
                }
                self.assertEqual(set(values), probe.READ_STAGES)
                self.assertEqual(set(wrong), probe.READ_STAGES)
                for kind, valid in values.items():
                    v = ACTIVE if kind == "version" else None
                    envelope = {"success": True, "errors": None, "messages": None, "result": valid}
                    response.read.return_value = json.dumps(envelope).encode()
                    metadata, versions = [], []
                    self.assertEqual(
                        probe.read(
                            name, kind, ACCOUNT, MARK, v, version_envelopes=versions, metadata_envelopes=metadata
                        ),
                        valid,
                    )
                    flag = (versions or metadata)[0]
                    self.assertTrue(flag["endpoint_result_shape"])
                    self.assertTrue(flag["errors_null"] and flag["messages_null"])
                    self.assertNotIn(MARK, json.dumps(flag))
                    self.assertNotIn(ACTIVE, json.dumps(flag))
                    for malformed in (wrong[kind], {} if isinstance(valid, list) else []):
                        response.read.return_value = json.dumps({**envelope, "result": malformed}).encode()
                        with self.assertRaises(probe.ObservationFailure) as caught:
                            probe.read(name, kind, ACCOUNT, MARK, v)
                        self.assertEqual(caught.exception.category, "malformed_schema", kind)
                        self.assertFalse(caught.exception.envelope["endpoint_result_shape"])
                    for invalid in (
                        {"errors": []},
                        {"messages": False},
                        {"errors": {"message": MARK}},
                        {"success": False},
                    ):
                        response.read.return_value = json.dumps({**envelope, **invalid}).encode()
                        with self.assertRaises(probe.ObservationFailure) as caught:
                            probe.read(name, kind, ACCOUNT, MARK, v)
                        self.assertEqual(caught.exception.category, "malformed_envelope", kind)

    def test_full_null_pair_observation_uses_fixed_gets_and_keeps_semantic_assertions(self):
        for name in probe.TARGETS:
            expected, values = fixture(name)
            response = Mock(status=200)
            response.headers = email.message.Message()
            response.headers["Content-Type"] = "application/json"
            response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
            conn = Mock()
            conn.getresponse.return_value = response
            metadata, version_envelopes, seen = [], [], []
            # Valid shape but unreviewed contents must not be treated as a match.
            values["domains"][0]["hostname"] = MARK
            values["service"]["default_environment"]["script"]["tags"].reverse()
            values["schedules"]["schedules"][0]["cron"] = MARK

            def query(kind, v=None):
                seen.append((kind, v))
                response.read.return_value = json.dumps(
                    {"success": True, "errors": None, "messages": None, "result": values[kind]}
                ).encode()
                return probe.read(
                    name, kind, ACCOUNT, MARK, v, version_envelopes=version_envelopes, metadata_envelopes=metadata
                )

            with (
                patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
                patch.object(probe.http.client, "HTTPSConnection", return_value=conn),
            ):
                report = probe.observe(name, expected, query)
            self.assertEqual(report["status"], "observed_not_authorized")
            self.assertTrue(report["deployment_stable"])
            self.assertFalse(report["custom_domains_match"])
            self.assertFalse(report["service_tags"]["reconciliation_no_write"])
            self.assertEqual(report["schedule_class"], "other_unreviewed")
            self.assertEqual(len(seen), 12)
            self.assertEqual(conn.request.call_count, 12)
            self.assertEqual(len(version_envelopes), 2)
            self.assertEqual(len(metadata), 10)
            self.assertTrue(all(call.args[0] == "GET" for call in conn.request.call_args_list))
            self.assertNotIn(MARK, json.dumps([report, metadata, version_envelopes]))


if __name__ == "__main__":
    unittest.main()
