import contextlib
import email.message
import hashlib
import importlib.util
import io
import json
import os
import pathlib
import unittest
import urllib.error
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "agenda_ga_readonly", pathlib.Path(__file__).resolve().parents[1] / "scripts" / "agenda_ga_readonly.py"
)
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)
ACCOUNT = "a" * 32
FIXTURE_URL = (
    "https://api.cloudflare.com/client/v4/accounts/"
    + ACCOUNT
    + "/workers/workers/agenda-intelligence-a2a/versions/9a686f47-8e08-479a-9c6f-31cf409f4e43"
    + "?include=modules%2Csourcemaps"
)

FAKE = "cfat_" + "x" * 45
PRIVATE = "PRIVATE-FIXTURE-SENTINEL"


class Response:
    def __init__(self, raw, status=200, url=FIXTURE_URL, content_type="application/json"):
        self.raw = raw
        self.status = status
        self.url = url
        self.headers = email.message.Message()
        self.headers["Content-Type"] = content_type

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return None

    def read(self, n):
        return self.raw[:n]

    def geturl(self):
        return self.url


class Mock:
    def __init__(self, response=None, error=None):
        self.calls = []
        self.response = response
        self.error = error

    def open(self, req, timeout):
        self.calls.append((req, timeout))
        if self.error:
            raise self.error
        return self.response


def version():
    return {
        "success": True,
        "errors": [],
        "result": {
            "id": probe.VERSION,
            "compatibility_date": "2026-05-22",
            "compatibility_flags": [],
            "main_module": "research-entry.js",
            "bindings": [
                {"name": k, "type": v, **({"text": PRIVATE} if v == "plain_text" else {})}
                for k, v in probe.BINDING_TYPES.items()
            ],
            "author_email": PRIVATE,
            "modules": [
                {
                    "name": "research-entry.js",
                    "content_type": "application/javascript+module",
                    "content_base64": probe.base64.b64encode(b"CorridorResearchWorkflow " + PRIVATE.encode()).decode(),
                },
                {
                    "name": "research-entry.js.map",
                    "content_type": "application/source-map",
                    "content_base64": probe.base64.b64encode(
                        json.dumps({"version": 3, "sources": [PRIVATE], "mappings": "AAAA"}).encode()
                    ).decode(),
                },
            ],
        },
    }


def make(v=None):
    return Response(json.dumps(version() if v is None else v).encode())


class Tests(unittest.TestCase):
    def setUp(self):
        # Public fixture ID only; production account identifier never enters tests.
        self.account_pin = patch.object(probe, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest())
        self.account_pin.start()
        self.addCleanup(self.account_pin.stop)

    def test_exact_read_and_no_leak(self):
        m = Mock(make())
        out = probe.run(FAKE, ACCOUNT, m)
        self.assertEqual(out["status"], "GA_READ_SHAPE_PASS")
        self.assertFalse(out["deployment_ready"])
        self.assertFalse(out["source_map_semantics_verified"])
        self.assertEqual(len(m.calls), 1)
        req, timeout = m.calls[0]
        self.assertEqual(req.get_method(), "GET")
        self.assertEqual(req.full_url, FIXTURE_URL)
        self.assertIsNone(req.data)
        self.assertEqual(timeout, 25)
        self.assertEqual(req.get_header("Authorization"), "Bearer " + FAKE)
        self.assertNotIn(FAKE, json.dumps(out))
        self.assertNotIn(PRIVATE, json.dumps(out))

    def test_invalid_token_no_request(self):
        m = Mock(make())
        self.assertEqual(probe.run("bad", ACCOUNT, m)["reason"], "token_format")
        self.assertFalse(m.calls)

    def test_redirects_and_http_errors(self):
        h = probe.NoRedirect()
        for code in (301, 302, 303, 307, 308):
            self.assertIsNone(h.redirect_request(None, None, code, PRIVATE, {}, "https://example.invalid"))
        r = probe.run(FAKE, ACCOUNT, Mock(Response(b"", url="https://example.invalid")))
        self.assertEqual(r["status"], "BLOCKED")
        for code in (401, 403, 404, 429):
            err = urllib.error.HTTPError(FIXTURE_URL, code, PRIVATE, {}, io.BytesIO(PRIVATE.encode()))
            result = probe.run(FAKE, ACCOUNT, Mock(error=err))
            self.assertEqual(result["http"], code)
            self.assertNotIn(PRIVATE, json.dumps(result))

    def test_timeout_and_tls(self):
        result = probe.run(FAKE, ACCOUNT, Mock(error=TimeoutError(PRIVATE)))
        self.assertEqual(result["status"], "BLOCKED")
        self.assertNotIn(PRIVATE, json.dumps(result))
        op = probe.new_opener()
        self.assertTrue(any(isinstance(x, probe.NoRedirect) for x in op.handlers))
        h = next(x for x in op.handlers if isinstance(x, probe.urllib.request.HTTPSHandler))
        self.assertTrue(h._context.check_hostname)
        self.assertEqual(h._context.verify_mode, probe.ssl.CERT_REQUIRED)
        self.assertGreaterEqual(h._context.minimum_version, probe.ssl.TLSVersion.TLSv1_2)

    def test_malformed_and_size(self):
        self.assertEqual(probe.run(FAKE, ACCOUNT, Mock(Response(PRIVATE.encode())))["status"], "BLOCKED")
        self.assertEqual(
            probe.run(FAKE, ACCOUNT, Mock(Response(b"{}", content_type="text/plain")))["status"], "BLOCKED"
        )
        with patch.object(probe, "MAX_RESPONSE", 8):
            self.assertEqual(probe.run(FAKE, ACCOUNT, Mock(Response(b"x" * 20)))["reason"], "response_size")

    def test_mismatch_fails_closed(self):
        for mutate in (
            lambda v: v["result"].update(id="wrong"),
            lambda v: v["result"]["bindings"].pop(),
            lambda v: v["result"]["bindings"][2].update(text=PRIVATE),
            lambda v: v["result"]["modules"].pop(),
            lambda v: v["result"]["modules"][1].update(content_base64="bad"),
            lambda v: v["result"].update(compatibility_flags=["different"]),
        ):
            sample = version()
            mutate(sample)
            out = probe.run(FAKE, ACCOUNT, Mock(make(sample)))
            self.assertNotEqual(out["status"], "GA_READ_SHAPE_PASS")
            self.assertNotIn(PRIVATE, json.dumps(out))

    def test_account_scope_denied_before_get(self):
        for account in ("b" * 32, "/elsewhere", ""):
            m = Mock(make())
            self.assertEqual(probe.run(FAKE, account, m)["reason"], "account_scope")
            self.assertEqual(m.calls, [])

    def test_protected_context_fail_closed(self):
        env = {
            "GITHUB_ACTIONS": "true",
            "GITHUB_EVENT_NAME": "workflow_dispatch",
            "GITHUB_REF": "refs/heads/main",
            "GITHUB_REPOSITORY": "vassiliylakhonin/agenda-intelligence-md",
            "GITHUB_SHA": "c" * 40,
            "REVIEWED_SHA": "c" * 40,
            "CLOUDFLARE_AGENDA_READ_TOKEN": FAKE,
            "CLOUDFLARE_AGENDA_ACCOUNT_ID": ACCOUNT,
        }
        with patch.object(probe.sys, "argv", ["probe"]), patch.dict(os.environ, env, clear=True):
            self.assertTrue(probe.authorized_context())
            for key, bad in [
                ("GITHUB_EVENT_NAME", "pull_request"),
                ("GITHUB_REF", "refs/heads/test"),
                ("REVIEWED_SHA", "d" * 40),
                ("GITHUB_REPOSITORY", "other/repo"),
            ]:
                with patch.dict(os.environ, {key: bad}), patch.object(probe, "run_historical") as run:
                    with contextlib.redirect_stdout(io.StringIO()) as output:
                        rc = probe.main()
                    self.assertEqual(rc, 2)
                    run.assert_not_called()
                    self.assertIn("protected_main_dispatch_required", output.getvalue())
            with (
                patch.object(
                    probe, "run_historical", return_value={"status": "GA_HISTORICAL_MATCH", "deployment_ready": False}
                ) as run,
                patch.object(probe, "read_historical_config", return_value={"fixture": True}),
            ):
                with contextlib.redirect_stdout(io.StringIO()) as output:
                    rc = probe.main()
                self.assertEqual(rc, 0)
                run.assert_called_once_with(FAKE, ACCOUNT, {"fixture": True})
                self.assertNotIn(FAKE, output.getvalue())
                self.assertNotIn(ACCOUNT, output.getvalue())
                self.assertNotIn("CLOUDFLARE_AGENDA_READ_TOKEN", os.environ)
                self.assertNotIn("CLOUDFLARE_AGENDA_ACCOUNT_ID", os.environ)

    def test_workflow_scope(self):
        root = pathlib.Path(__file__).resolve().parents[1]
        manual = (root / ".github/workflows/agenda-ga-readonly.yml").read_text()
        offline = (root / ".github/workflows/agenda-ga-readonly-review.yml").read_text()
        self.assertIn("on:\n  workflow_dispatch:\n", manual)
        self.assertNotIn("  push:", manual)
        self.assertNotIn("  pull_request:", manual)
        self.assertEqual(manual.count("environment:"), 1)
        self.assertIn("name: agenda-ga-readonly", manual)
        self.assertEqual(manual.count("github.ref == 'refs/heads/main'"), 2)
        self.assertEqual(manual.count("persist-credentials: false"), 3)
        self.assertIn("permissions:\n  contents: read", manual)
        self.assertEqual(manual.count("secrets.CLOUDFLARE_AGENDA_READ_TOKEN"), 1)
        self.assertEqual(manual.count("secrets.CLOUDFLARE_AGENDA_ACCOUNT_ID"), 1)
        self.assertNotIn("secrets.CLOUDFLARE_API_TOKEN", manual)
        self.assertNotIn("secrets.CLOUDFLARE_ACCOUNT_ID", manual)
        self.assertNotIn("secrets.", offline)
        self.assertNotIn("environment:", offline)
        self.assertIn("on:\n  pull_request:\n", offline)
        digest = hashlib.sha256((root / "scripts/agenda_ga_readonly.py").read_bytes()).hexdigest()
        self.assertEqual(manual.count(digest), 3)
        self.assertEqual(offline.count(digest), 1)

    def test_historical_map_prefix_and_mapping_projection(self):
        m = {
            "version": 3,
            "sourceRoot": "/build/a",
            "sources": ["../../checkout/deploy/cloudflare-worker/src/a.js", "../../checkout/schemas/v1/b.json"],
            "names": ["symbol"],
            "sourcesContent": [PRIVATE, PRIVATE],
            "mappings": "AAAAA,CCAA;ADAA",
        }

        def digest(data):
            return probe.map_projection(json.dumps(data).encode())

        original = digest(m)
        different_prefix = {
            **m,
            "sourceRoot": "/build/b",
            "sources": ["/other/repo/deploy/cloudflare-worker/src/a.js", "/other/repo/schemas/v1/b.json"],
        }
        del different_prefix["sourcesContent"]
        self.assertEqual(digest(different_prefix), original)
        for altered in (
            {**m, "mappings": "AAAAA"},
            {**m, "names": ["different"]},
            {**m, "sources": ["/other/repo/deploy/cloudflare-worker/src/changed.js", "/other/repo/schemas/v1/b.json"]},
        ):
            self.assertNotEqual(digest(altered), original)
        for invalid in (
            {**m, "sources": ["/unapproved/a.js", "/unapproved/b.js"]},
            {**m, "sources": ["/repo/deploy/cloudflare-worker/src/../a.js", "/repo/schemas/v1/b.json"]},
            {**m, "mappings": "g"},
            {**m, "sections": []},
        ):
            with self.assertRaises(ValueError):
                digest(invalid)

    def test_five_exact_historical_reads_and_redacted_partial_evidence(self):
        config = {
            "vars": {n: PRIVATE for n, v in probe.BINDING_TYPES.items() if v == "plain_text"},
            "kv_namespaces": [{"binding": "AGENDA_USAGE", "id": "fixture-kv"}],
            "d1_databases": [{"binding": n, "database_id": "fixture-" + n} for n in ("PAYMENT_LEDGER", "RESEARCH_DB")],
            "services": [{"binding": "VIZIER", "service": "vizier"}],
            "workflows": [
                {
                    "binding": "RESEARCH_WORKFLOW",
                    "name": "agenda-corridor-research",
                    "class_name": "CorridorResearchWorkflow",
                }
            ],
            "ai": {"binding": "RESEARCH_AI"},
            "version_metadata": {"binding": "CF_VERSION_METADATA"},
        }
        sample = version()
        for b in sample["result"]["bindings"]:
            n = b["name"]
            if n == "AGENDA_USAGE":
                b["namespace_id"] = "fixture-kv"
            if n in ("PAYMENT_LEDGER", "RESEARCH_DB"):
                b["id"] = "fixture-" + n
            if n == "VIZIER":
                b.update(service="vizier", environment="production")
            if n == "RESEARCH_WORKFLOW":
                b.update(workflow_name="agenda-corridor-research", class_name="CorridorResearchWorkflow")
        modules = sample["result"]["modules"]
        map_bytes = json.dumps(
            {"version": 3, "sources": ["/fixture/deploy/cloudflare-worker/src/a.js"], "names": [], "mappings": "AAAA"}
        ).encode()
        modules[1]["content_base64"] = probe.base64.b64encode(map_bytes).decode()
        code = probe.base64.b64decode(modules[0]["content_base64"])
        base_url = "https://api.cloudflare.com/client/v4/accounts/" + ACCOUNT
        endpoints = [
            FIXTURE_URL,
            base_url + "/workers/scripts/" + probe.WORKER + "/deployments?per_page=1&page=1",
            base_url + "/workers/workers/" + probe.WORKER,
            base_url + "/workers/scripts/" + probe.WORKER + "/schedules",
            base_url + "/workflows/agenda-corridor-research",
        ]

        def env(result):
            return {"success": True, "errors": [], "result": result}

        fixtures = {
            endpoints[0]: sample,
            endpoints[1]: env(
                {
                    "deployments": [
                        {
                            "id": probe.ACTIVE_DEPLOYMENT,
                            "strategy": "percentage",
                            "versions": [{"version_id": probe.VERSION, "percentage": 100}],
                        }
                    ]
                }
            ),
            endpoints[2]: env(
                {
                    "name": probe.WORKER,
                    "references": {"domains": [{"hostname": "agendamcp.dpdns.org"}]},
                    "subdomain": {"enabled": True, "previews_enabled": True},
                    "author_email": PRIVATE,
                }
            ),
            endpoints[3]: env({"schedules": [{"cron": "17 * * * *"}]}),
            endpoints[4]: env(
                {
                    "name": "agenda-corridor-research",
                    "class_name": "CorridorResearchWorkflow",
                    "script_name": probe.WORKER,
                    "script_deleted": False,
                    "schedules": [],
                }
            ),
        }

        class MultiMock:
            def __init__(self):
                self.calls = []

            def open(self, req, timeout):
                self.calls.append((req, timeout))
                return Response(json.dumps(fixtures[req.full_url]).encode(), url=req.full_url)

        with (
            patch.object(probe, "HISTORICAL_CODE_SHA", hashlib.sha256(code).hexdigest()),
            patch.object(probe, "HISTORICAL_CODE_BYTES", len(code)),
            patch.object(probe, "HISTORICAL_MAP", probe.map_projection(map_bytes)),
        ):
            op = MultiMock()
            out = probe.run_historical(FAKE, ACCOUNT, config, op)
            self.assertEqual([q.full_url for q, _ in op.calls], endpoints)
            self.assertTrue(all(q.get_method() == "GET" and q.data is None for q, _ in op.calls))
            self.assertTrue(out["historical_code_exact"])
            self.assertTrue(out["historical_map_semantic_match"])
            self.assertTrue(out["binding_payloads_match"])
            self.assertTrue(out["binding_fields_complete"])
            self.assertTrue(out["active_deployment_matches"])
            self.assertTrue(out["domains_match"])
            self.assertTrue(out["cron_matches"])
            self.assertTrue(out["workflow_identity_matches"])
            self.assertFalse(out["workflow_retention_matches"])
            self.assertEqual(out["status"], "GA_HISTORICAL_REVIEW")
            self.assertFalse(out["deployment_ready"])
            self.assertFalse(out["full_configuration_verified"])
            self.assertNotIn(PRIVATE, json.dumps(out))
            self.assertNotIn(ACCOUNT, json.dumps(out))
            self.assertNotIn(FAKE, json.dumps(out))
        # A blocked version response must not trigger metadata reads.
        denied = Mock(Response(b"{}", status=403))
        self.assertEqual(probe.run_historical(FAKE, ACCOUNT, config, denied)["status"], "BLOCKED")
        self.assertEqual(len(denied.calls), 1)


if __name__ == "__main__":
    unittest.main()
