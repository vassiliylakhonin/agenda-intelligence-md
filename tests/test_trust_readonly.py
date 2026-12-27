"""No real credentials, connections or production binding IDs in fixtures."""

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
SCRIPT = ROOT / "scripts/trust_readonly.py"
WORKFLOW = ROOT / ".github/workflows/trust-readonly.yml"
SPEC = importlib.util.spec_from_file_location("trust_readonly", SCRIPT)
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)

ACCOUNT = "a" * 32
MARK = "FIXTURE_NEVER_EMIT"
TOKEN = "cfat_" + MARK * 2
SHA = "b" * 40
WORKER = "agentic-interaction-trust-a2a"
BASE = "/client/v4/accounts/" + ACCOUNT + "/workers"
PREFIX = BASE + "/scripts/" + WORKER
ACTIVE = PREFIX + "/deployments?per_page=1&page=1"
EXPECTED = [
    ACTIVE,
    BASE + "/workers/" + WORKER,
    PREFIX + "/schedules",
    PREFIX + "/settings",
    ACTIVE,
]
ENV = {
    "GITHUB_ACTIONS": "true",
    "GITHUB_EVENT_NAME": "workflow_dispatch",
    "GITHUB_REPOSITORY": "vassiliylakhonin/agenda-intelligence-md",
    "GITHUB_REF": "refs/heads/main",
    "GITHUB_WORKFLOW_REF": (
        "vassiliylakhonin/agenda-intelligence-md/" ".github/workflows/trust-readonly.yml@refs/heads/main"
    ),
    "GITHUB_RUN_ATTEMPT": "1",
    "GITHUB_SHA": SHA,
    "GITHUB_WORKFLOW_SHA": SHA,
    "REVIEWED_SHA": SHA,
    "CLOUDFLARE_AGENDA_ACCOUNT_ID": ACCOUNT,
    "CLOUDFLARE_TRUST_READ_TOKEN": TOKEN,
    "HTTPS_PROXY": "https://invalid.example",
}
CONFIG = b"""
compatibility_date = "2026-05-22"
[env.agentic-interaction-trust]
name = "agentic-interaction-trust-a2a"
vars = { EXAMPLE = "FIXTURE_NEVER_EMIT" }
services = [{ binding = "VIZIER", service = "vizier" }]
version_metadata = { binding = "CF_VERSION_METADATA" }
kv_namespaces = [{ binding = "AGENDA_USAGE", id = "test-kv" }]
d1_databases = [{ binding = "PAYMENT_LEDGER", database_id = "test-db" }]
"""


def fixture():
    domain = {
        "id": "c" * 32,
        "zone_id": "d" * 32,
        "zone_name": "agendamcp.dpdns.org",
        "hostname": "interaction-trust.agendamcp.dpdns.org",
    }
    worker = {
        "name": WORKER,
        "references": {"domains": [domain]},
        "subdomain": {"enabled": True, "previews_enabled": True},
        "observability": {
            "enabled": True,
            "head_sampling_rate": 1,
            "redact_query_string": False,
            "issues": {"enabled": False},
            "logs": {
                "enabled": True,
                "head_sampling_rate": 1,
                "invocation_logs": True,
                "persist": True,
                "destinations": [],
            },
            "traces": {"enabled": False, "destinations": []},
        },
        "logpush": False,
        "tail_consumers": [],
    }
    settings = {
        "bindings": [
            {"type": "d1", "name": "PAYMENT_LEDGER", "database_id": "test-db"},
            {"type": "kv_namespace", "name": "AGENDA_USAGE", "namespace_id": "test-kv"},
            {"type": "version_metadata", "name": "CF_VERSION_METADATA"},
            {"type": "service", "name": "VIZIER", "service": "vizier", "environment": "production"},
            {"type": "plain_text", "name": "EXAMPLE", "text": MARK},
        ],
        "compatibility_date": "2026-05-22",
        "compatibility_flags": [],
    }
    deployment = {
        "strategy": "percentage",
        "id": "00000000-0000-4000-8000-000000000001",
        "created_on": "2026-12-25T16:55:33.123Z",
        "versions": [{"version_id": "00000000-0000-4000-8000-000000000002", "percentage": 100}],
    }
    results = [
        {"deployments": [deployment]},
        worker,
        {"schedules": [{"cron": "17 * * * *"}]},
        settings,
        {"deployments": [json.loads(json.dumps(deployment))]},
    ]
    return [{"success": True, "messages": [], "errors": [], "result": value} for value in results]


class Response:
    def __init__(self, page):
        self.status = 200
        self.headers = email.message.Message()
        self.headers["Content-Type"] = "application/json"
        self.getheader = self.headers.get
        self.body = json.dumps(page).encode()

    def read(self, n):
        return self.body[:n]


CHECKS = set("""single_active_version dashboard_time_matches active_version_stable domain_reference_matches
    workers_dev_matches worker_previews_match observability_matches sampling_matches redaction_matches
    issues_match logs_match invocation_logs_match log_persistence_matches log_sampling_matches
    log_destinations_match traces_match trace_destinations_match logpush_matches tail_consumers_match
    schedule_matches binding_shapes_match plain_bindings_match database_matches namespace_matches
    expected_nonsecret_match no_extra_plain_descriptors no_extra_resource_descriptors
    binding_types_reviewed no_unreviewed_secret_names secret_descriptor_shapes_valid
    metadata_matches service_matches compatibility_date_matches compatibility_flags_match""".split())


class TrustTest(unittest.TestCase):
    def invoke(self, pages=None, env=None, argv=None, digest=None):
        pages = fixture() if pages is None else pages
        replies = [Response(p) if isinstance(p, dict) else p for p in pages]
        connections = [Mock() for _ in replies]
        for conn, response in zip(connections, replies):
            conn.getresponse.side_effect = [response]
        output = io.StringIO()
        with contextlib.ExitStack() as stack:
            enter = stack.enter_context
            enter(patch.dict(os.environ, {**ENV, **(env or {})}, clear=True))
            enter(patch.object(sys, "argv", argv or ["probe"]))
            enter(patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()))
            enter(patch.object(probe, "CONFIG", Mock(read_bytes=Mock(return_value=CONFIG))))
            enter(patch.object(probe, "CONFIG_SHA256", digest or hashlib.sha256(CONFIG).hexdigest()))
            tls = enter(patch.object(probe.http.client, "HTTPSConnection", side_effect=connections))
            enter(contextlib.redirect_stdout(output))
            enter(contextlib.redirect_stderr(output))
            self.assertEqual(probe.main(), 2)
        self.count = tls.call_count
        self.assertLessEqual(self.count, len(EXPECTED))
        for i, call in enumerate(tls.call_args_list):
            self.assertEqual(call.args, ("api.cloudflare.com",))
            self.assertTrue(call.kwargs["context"].check_hostname)
            self.assertLessEqual(call.kwargs["timeout"], 15)
            connections[i].request.assert_called_once_with(
                "GET", EXPECTED[i], headers={"Authorization": "Bearer " + TOKEN, "Accept": "application/json"}
            )
            connections[i].close.assert_called_once_with()
        for sentinel in (
            ACCOUNT,
            MARK,
            "test-db",
            "test-kv",
            WORKER,
            "00000000-",
            "17 *",
            "agendamcp",
            "Traceback",
            "::",
        ):
            self.assertNotIn(sentinel, output.getvalue())
        out = json.loads(output.getvalue())
        self.assertEqual(output.getvalue(), json.dumps(out, sort_keys=True) + "\n")
        for flag in ("domain_routing_verified", "domain_previews_verified", "zone_routes_verified", "deployment_ready"):
            self.assertIs(out.pop(flag), False)
        self.assertLessEqual(set(out), CHECKS | {"status", "check", "scope_for_separate_review"})
        for key in CHECKS.intersection(out):
            if type(out[key]) is not bool:
                self.assertIn(out[key], ("absent", "null", "malformed", "ambiguous"))
        if "check" in out:
            self.assertIn(out["check"], ("active", "worker", "cron", "settings"))
        return out

    def test_exact_egress_and_bounded_claim(self):
        out = self.invoke()
        self.assertEqual(self.count, 5)
        self.assertEqual(set(probe.READS), {"active", "worker", "cron", "settings"})
        self.assertEqual({BASE + path for path in probe.READS.values()}, set(EXPECTED))
        self.assertEqual(out.pop("status"), "zone_routes_unverified")
        self.assertTrue(out["active_version_stable"])
        self.assertTrue(out["domain_reference_matches"])
        self.assertNotIn("custom_domain_matches", out)
        self.assertNotIn("domain_previews_match", out)
        self.assertEqual(out, dict.fromkeys(CHECKS, True))

    def test_context_and_no_fallback(self):
        for key in ENV.keys() - {"HTTPS_PROXY"}:
            with self.subTest(key=key):
                self.invoke(env={key: "", "CLOUDFLARE_API_TOKEN": TOKEN})
                self.assertEqual(self.count, 0)
        for overrides in (
            {"GITHUB_RUN_ATTEMPT": "2"},
            {"GITHUB_REF": "refs/tags/main"},
            {"GITHUB_EVENT_NAME": "pull_request"},
            {"GITHUB_WORKFLOW_SHA": "0" * 40},
            {"CLOUDFLARE_AGENDA_ACCOUNT_ID": "1" * 32},
            {"CLOUDFLARE_TRUST_READ_TOKEN": TOKEN + "\n"},
        ):
            self.invoke(env=overrides)
            self.assertEqual(self.count, 0)
        self.invoke(argv=["probe", "--extra"])
        self.assertEqual(self.count, 0)
        self.invoke(digest="0" * 64)
        self.assertEqual(self.count, 0)

    def test_trust_token_only(self):
        legacy = {"CLOUDFLARE_AGENDA_READ_TOKEN": TOKEN + "legacy", "CLOUDFLARE_API_TOKEN": TOKEN + "other"}
        missing = self.invoke(env={**legacy, "CLOUDFLARE_TRUST_READ_TOKEN": ""})
        self.assertEqual(missing, {"status": "missing_environment_credentials"})
        self.assertEqual(self.count, 0)
        self.invoke(env={**legacy, "CLOUDFLARE_TRUST_READ_TOKEN": "invalid"})
        self.assertEqual(self.count, 0)
        self.invoke(env=legacy)
        self.assertEqual(self.count, 5)

    def test_domain_reference_is_not_routing_evidence(self):
        pages = fixture()
        pages[1]["result"]["references"]["domains"][0].update(enabled=True, previews_enabled=False)
        self.assertEqual(self.invoke(pages)["status"], "zone_routes_unverified")
        self.assertEqual(self.count, 5)

    def test_no_arbitrary_path(self):
        with (
            patch.object(probe.http.client, "HTTPSConnection") as tls,
            patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
        ):
            for kind in (
                "../settings",
                "https://invalid.example",
                "domain",
                "/domains",
                "domain?service=other",
                "routes",
            ):
                with self.assertRaises(KeyError):
                    probe.read(kind, ACCOUNT, TOKEN)
            tls.assert_not_called()

    def test_denials_stop_without_fallback(self):
        for i in range(len(EXPECTED)):
            pages = fixture()
            if i > 1:
                pages[1]["result"].pop("observability")
            pages[i] = Response({"message": MARK})
            pages[i].status = 403 if i % 2 == 0 else 401
            scope = "trust_individual_workers_metadata_read_only"
            out = self.invoke(pages, env={"CLOUDFLARE_AGENDA_READ_TOKEN": TOKEN + "legacy"})
            self.assertEqual(out, {"status": "access_denied", "scope_for_separate_review": scope})
            self.assertEqual(self.count, i + 1)

    def test_transport_and_envelopes(self):
        for status in (301, 302, 307, 308, 404, 429, 500):
            bad = Response({})
            bad.status = status
            bad.headers["Location"] = "https://invalid.example/" + MARK
            self.assertEqual(self.invoke([bad])["status"], "unverified")
            self.assertEqual(self.count, 1)
        bad = Response({})
        bad.headers.replace_header("Content-Type", "text/html")
        for error in (bad, TimeoutError(MARK), OSError("::error::" + MARK), {"success": True, "errors": [MARK]}):
            self.assertEqual(self.invoke([error])["status"], "unverified")
            self.assertEqual(self.count, 1)
        for raw in (b'{"success":true,"success":true}', b'{"result": NaN}', b"\xff", b" " * (probe.MAX_BYTES + 1)):
            bad = Response({})
            bad.body = raw
            self.assertEqual(self.invoke([bad])["status"], "unverified")

    def test_conflicting_bindings_and_semantics(self):
        for mutate, key in (
            (lambda p: p[3]["result"]["bindings"][0].update(id="other"), "database_matches"),
            (lambda p: p[3]["result"]["bindings"][1].update(namespace_id="other"), "namespace_matches"),
            (lambda p: p[3]["result"]["bindings"][2].update(type="other"), "metadata_matches"),
            (lambda p: p[3]["result"]["bindings"][3].update(environment="other"), "service_matches"),
            (lambda p: p[3]["result"]["bindings"][4].update(text="other"), "plain_bindings_match"),
            (lambda p: p[3]["result"]["bindings"].append({"type": "unknown", "name": MARK}), "binding_shapes_match"),
            (lambda p: p[2]["result"]["schedules"][0].update(cron="0 * * * *"), "schedule_matches"),
            (lambda p: p[1]["result"]["references"]["domains"][0].update(hostname=MARK), "domain_reference_matches"),
            (lambda p: p[1]["result"]["references"]["domains"][0].update(zone_name=MARK), "domain_reference_matches"),
            (lambda p: p[1]["result"]["subdomain"].update(previews_enabled=False), "worker_previews_match"),
            (lambda p: p[1]["result"]["observability"].update(redact_query_string=True), "redaction_matches"),
            (lambda p: p[1]["result"]["observability"].update(head_sampling_rate=0.5), "sampling_matches"),
            (lambda p: p[1]["result"].update(tail_consumers=[{"name": MARK}]), "tail_consumers_match"),
            (lambda p: p[1]["result"].update(logpush=True), "logpush_matches"),
            (
                lambda p: p[4]["result"]["deployments"][0]["versions"][0].update(
                    version_id="00000000-0000-4000-8000-000000000003"
                ),
                "active_version_stable",
            ),
        ):
            with self.subTest(check=key):
                pages = fixture()
                mutate(pages)
                out = self.invoke(pages)
                self.assertFalse(out[key])
                self.assertEqual(out["status"], "mismatch")

    def test_worker_fields_are_independent(self):
        for mutate, field, reason in (
            (lambda w: w.pop("observability"), "logs_match", "absent"),
            (lambda w: w.update(observability=None), "sampling_matches", "null"),
            (lambda w: w.update(observability=[MARK]), "traces_match", "malformed"),
            (lambda w: w["observability"].update(issues=None), "issues_match", "null"),
            (lambda w: w["observability"].update(head_sampling_rate=True), "sampling_matches", "malformed"),
            (lambda w: w["observability"]["logs"].update(head_sampling_rate=2), "log_sampling_matches", "malformed"),
            (lambda w: w["observability"]["logs"].pop("destinations"), "log_destinations_match", "absent"),
            (lambda w: w["observability"]["logs"].update(enabled=1), "logs_match", "malformed"),
            (lambda w: w["observability"]["traces"].update(destinations=[{}]), "trace_destinations_match", "malformed"),
            (lambda w: w.pop("logpush"), "logpush_matches", "absent"),
            (lambda w: w.update(tail_consumers=[MARK]), "tail_consumers_match", "malformed"),
            (lambda w: w.pop("subdomain"), "workers_dev_matches", "absent"),
        ):
            with self.subTest(field=field, reason=reason):
                pages = fixture()
                mutate(pages[1]["result"])
                out = self.invoke(pages)
                self.assertEqual(self.count, 5)
                self.assertEqual(set(out), CHECKS | {"status"})
                self.assertEqual(out["status"], "unverified")
                self.assertEqual(out[field], reason)
                for key in ("schedule_matches", "database_matches", "service_matches", "active_version_stable"):
                    self.assertIs(out[key], True)

    def test_unknown_and_mismatch_do_not_mask_each_other(self):
        pages = fixture()
        pages[1]["result"]["observability"].update(issues=None)
        pages[1]["result"]["observability"]["logs"]["enabled"] = False
        pages[2]["result"]["schedules"][0]["cron"] = MARK
        pages[3]["result"]["bindings"][0].pop("database_id")
        pages[3]["result"]["bindings"][3].pop("environment")
        pages[3]["result"].pop("compatibility_flags")
        pages[4]["result"]["deployments"][0]["id"] = "00000000-0000-4000-8000-000000000009"
        expected = dict.fromkeys(CHECKS, True)
        expected.update(
            status="unverified",
            issues_match="null",
            logs_match=False,
            schedule_matches=False,
            binding_shapes_match="absent",
            expected_nonsecret_match="absent",
            database_matches="absent",
            service_matches="absent",
            compatibility_flags_match="absent",
            active_version_stable=False,
        )
        self.assertEqual(self.invoke(pages), expected)
        self.assertEqual(self.count, 5)

    def test_missing_settings_do_not_prevent_last_deployment_read(self):
        for missing, reason in (({}, "absent"), ({"bindings": None}, "null"), ({"bindings": [MARK]}, "malformed")):
            pages = fixture()
            pages[2]["result"] = {}
            pages[3]["result"] = missing
            out = self.invoke(pages)
            self.assertEqual(out["schedule_matches"], "absent")
            self.assertEqual(out["binding_shapes_match"], reason)
            self.assertEqual(out["compatibility_date_matches"], "absent")
            self.assertIs(out["active_version_stable"], True)
            self.assertEqual(out["status"], "unverified")
            self.assertEqual(self.count, 5)

    def test_unsafe_response_stops_even_after_partial_metadata(self):
        for index in range(1, 5):
            for mutate in (
                lambda p: p.update(success=False),
                lambda p: p.update(errors=[MARK]),
                lambda p: p.update(result=[]),
                lambda p: p.update(messages=[MARK]),
            ):
                pages = fixture()
                pages[1]["result"].pop("observability")
                mutate(pages[index])
                out = self.invoke(pages)
                self.assertEqual(self.count, index + 1)
                self.assertEqual(out["status"], "unverified")
                self.assertEqual(out["check"], ("active", "worker", "cron", "settings", "active")[index])
        for mutate in (lambda w: w.pop("name"), lambda w: w.update(name=MARK)):
            pages = fixture()
            mutate(pages[1]["result"])
            self.assertEqual(self.invoke(pages)["check"], "worker")
            self.assertEqual(self.count, 2)
        pages = fixture()
        pages[3]["result"]["bindings"].append({"name": "STATS_TOKEN", "type": "secret_text", "text": MARK})
        out = self.invoke(pages)
        self.assertEqual(out["check"], "settings")
        self.assertIs(out["secret_descriptor_shapes_valid"], False)
        self.assertNotIn("no_unreviewed_secret_names", out)
        self.assertNotIn("active_version_stable", out)
        self.assertEqual(self.count, 4)

        # The same reviewed fixture with only the two permitted descriptor keys.
        pages[3]["result"]["bindings"][-1].pop("text")
        expected = dict.fromkeys(CHECKS, True)
        expected["status"] = "zone_routes_unverified"
        self.assertEqual(self.invoke(pages), expected)
        self.assertEqual(self.count, 5)

    def test_missing_and_duplicate_bindings_cannot_pass(self):
        pages = fixture()
        entries = pages[3]["result"]["bindings"]
        entries.append(dict(entries[0]))
        result = self.invoke(pages)
        self.assertEqual(result["binding_shapes_match"], "ambiguous")
        self.assertNotIn("no_unreviewed_secret_names", result)
        self.assertNotIn("expected_nonsecret_match", result)
        entries.pop()
        entries.pop(0)
        result = self.invoke(pages)
        self.assertEqual(result["binding_shapes_match"], "absent")
        self.assertEqual(result["expected_nonsecret_match"], "absent")
        self.assertEqual(result["status"], "unverified")
        self.assertIs(result["active_version_stable"], True)

    def test_extra_descriptors_are_distinct_and_redacted(self):
        for kind, extra, failed in (
            ("plain_text", {"text": MARK}, {"no_extra_plain_descriptors"}),
            ("secret_text", {}, {"no_unreviewed_secret_names"}),
            ("kv_namespace", {"namespace_id": MARK}, {"no_extra_resource_descriptors"}),
            ("version_metadata", {}, {"no_extra_resource_descriptors"}),
            ("service", {"service": MARK}, {"no_extra_resource_descriptors"}),
            ("unrecognized", {MARK: MARK}, {"no_extra_resource_descriptors", "binding_types_reviewed"}),
        ):
            with self.subTest(kind=kind):
                pages = fixture()
                pages[3]["result"]["bindings"].append({"type": kind, "name": MARK, **extra})
                expected = dict.fromkeys(CHECKS, True)
                expected.update(dict.fromkeys(failed, False))
                expected.update(status="mismatch", binding_shapes_match=False)
                self.assertEqual(self.invoke(pages), expected)
                self.assertEqual(self.count, 5)

    def test_mixed_extras_and_unknown_observability(self):
        pages = fixture()
        obs = pages[1]["result"]["observability"]
        obs.pop("issues")
        for group in ("logs", "traces"):
            obs[group].pop("destinations")
        pages[3]["result"]["bindings"].extend(
            [
                {"type": "secret_text", "name": MARK},
                {"type": "plain_text", "name": MARK + "2", "text": MARK},
                {"type": "unrecognized", "name": MARK + "3"},
            ]
        )
        expected = dict.fromkeys(CHECKS, True)
        expected.update(
            status="unverified",
            issues_match="absent",
            log_destinations_match="absent",
            trace_destinations_match="absent",
            binding_shapes_match=False,
            no_extra_plain_descriptors=False,
            no_extra_resource_descriptors=False,
            no_unreviewed_secret_names=False,
            binding_types_reviewed=False,
        )
        self.assertEqual(self.invoke(pages), expected)
        self.assertEqual(self.count, 5)
        denied = Response({"message": MARK})
        denied.status = 403
        pages[-1] = denied
        self.assertEqual(
            self.invoke(pages),
            {"status": "access_denied", "scope_for_separate_review": "trust_individual_workers_metadata_read_only"},
        )

    def test_unexpected_fields_are_not_extra_descriptors(self):
        for index, key in enumerate(
            ("database_matches", "namespace_matches", "metadata_matches", "service_matches", "plain_bindings_match")
        ):
            pages = fixture()
            pages[3]["result"]["bindings"][index][MARK] = MARK
            expected = dict.fromkeys(CHECKS, True)
            expected.update(status="mismatch", expected_nonsecret_match=False, binding_shapes_match=False)
            expected[key] = False
            self.assertEqual(self.invoke(pages), expected)

    def test_unknown_type_replacing_expected_binding(self):
        pages = fixture()
        pages[3]["result"]["bindings"][0]["type"] = MARK
        out = self.invoke(pages)
        self.assertIs(out["binding_types_reviewed"], False)
        self.assertIs(out["no_extra_resource_descriptors"], True)
        self.assertIs(out["expected_nonsecret_match"], False)
        self.assertIs(out["binding_shapes_match"], False)

    def test_d1_alias_requires_evidence(self):
        for ids, expected in (
            ({"id": "test-db"}, True),
            ({"id": "test-db", "database_id": "test-db"}, True),
            ({"id": "test-db", "database_id": "other"}, False),
            ({"database_id": None}, "null"),
            ({"database_id": []}, "malformed"),
            ({}, "absent"),
        ):
            pages = fixture()
            pages[3]["result"]["bindings"][0] = {"name": "PAYMENT_LEDGER", "type": "d1", **ids}
            out = self.invoke(pages)
            self.assertEqual(out["database_matches"], expected)
            self.assertIs(out["namespace_matches"], True)
            self.assertIs(out["active_version_stable"], True)

    def test_nonfinite_json_stops_before_optional_checks(self):
        pages = fixture()
        pages[1] = Response(pages[1])
        pages[1].body = pages[1].body.replace(b'"head_sampling_rate": 1', b'"head_sampling_rate": 1e9999')
        self.assertEqual(self.invoke(pages)["check"], "worker")
        self.assertEqual(self.count, 2)

    def test_missing_split_ambiguous(self):
        for mutate in (
            lambda p: p[0]["result"]["deployments"][0]["versions"][0].update(percentage=50),
            lambda p: p[1]["result"]["references"].update(domains=[]),
            lambda p: p[1]["result"].update(name=MARK),
            lambda p: p[2]["result"].update(schedules=[]),
            lambda p: p[2]["result"]["schedules"].append({"cron": MARK}),
            lambda p: p[3]["result"]["bindings"].pop(0),
            lambda p: p[3]["result"]["bindings"].append(p[3]["result"]["bindings"][0]),
            lambda p: p[1]["result"]["references"]["domains"].append({}),
            lambda p: p[4]["result"].update(deployments=[]),
        ):
            pages = fixture()
            mutate(pages)
            self.assertEqual(self.invoke(pages)["status"], "unverified")

    def test_pinned_dispatch_only(self):
        text = WORKFLOW.read_text()
        self.assertEqual(text.split("on:\n", 1)[1].split("permissions:", 1)[0].count("  workflow_dispatch:"), 1)
        for pattern in (
            "pull_request",
            "workflow_call",
            "push:",
            "permissions: write",
            "continue-on-error",
            "upload-artifact",
        ):
            self.assertNotIn(pattern, text)
        self.assertIn("permissions:\n  contents: read\n", text)
        self.assertEqual(text.count("uses:"), 2)
        self.assertEqual(text.count("actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"), 2)
        self.assertEqual(text.count("persist-credentials: false"), 2)
        self.assertEqual(text.count("ref: ${{ github.sha }}"), 2)
        self.assertEqual(text.count('test "$REVIEWED_SHA" = "$GITHUB_SHA"'), 2)
        self.assertEqual(text.count("github.ref == 'refs/heads/main'"), 2)
        self.assertEqual(text.count(hashlib.sha256(SCRIPT.read_bytes()).hexdigest()), 2)
        self.assertEqual(text.count(probe.CONFIG_SHA256), 2)
        before, last = text.split("      - name: Redacted assertions only")
        self.assertNotIn("secrets.", before)
        self.assertIn("needs: verify", before)
        self.assertIn("environment:\n      name: agenda-ga-readonly", before)
        self.assertEqual(last.count("secrets."), 2)
        self.assertIn("CLOUDFLARE_TRUST_READ_TOKEN: ${{ secrets.CLOUDFLARE_TRUST_READ_TOKEN }}", last)
        self.assertIn("CLOUDFLARE_AGENDA_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_AGENDA_ACCOUNT_ID }}", last)
        self.assertNotIn("CLOUDFLARE_AGENDA_READ_TOKEN", text + SCRIPT.read_text())
        self.assertTrue(last.endswith("run: python3 -I -B -S scripts/trust_readonly.py\n"))


if __name__ == "__main__":
    unittest.main()
