"""Offline fixture checks for bounded CIS asset routing observation."""

import email.message
import hashlib
import importlib.util
import json
import pathlib
import unittest
from datetime import datetime, timezone
from unittest.mock import Mock, patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("cis_asset", ROOT / "scripts/cis_asset_preflight.py")
probe = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(probe)
ACTIVE = "11111111-1111-4111-8111-111111111111"
DEPLOY = "22222222-2222-4222-8222-222222222222"
OTHER = "33333333-3333-4333-8333-333333333333"
ACCOUNT = "a" * 32
MARK = "PRIVATE_FIXTURE_NEVER_EMIT"
SHA = "b" * 40
ENV = {
    "GITHUB_ACTIONS": "true",
    "GITHUB_EVENT_NAME": "workflow_dispatch",
    "GITHUB_REPOSITORY": probe.base.REPOSITORY,
    "GITHUB_REF": probe.base.REF,
    "GITHUB_WORKFLOW_REF": f"{probe.base.REPOSITORY}/{probe.WORKFLOW}@{probe.base.REF}",
    "GITHUB_RUN_ATTEMPT": "1",
    "GITHUB_SHA": SHA,
    "GITHUB_WORKFLOW_SHA": SHA,
    "REVIEWED_SHA": SHA,
}


def fixture():
    expected = probe.base.configuration(probe.base.CONFIG.read_bytes(), probe.TARGET)
    secret_names = probe.base.CORE_SECRETS | probe.base.CIS_REVIEWED_SECRETS
    bindings = list(expected.values()) + [{"name": name, "type": "secret_text"} for name in secret_names]
    data = {
        "deployments": {
            "deployments": [
                {"id": DEPLOY, "strategy": "percentage", "versions": [{"version_id": ACTIVE, "percentage": 100}]}
            ]
        },
        "versions": {"items": [{"id": ACTIVE}]},
        "routes": [
            {
                "pattern": "https://" + probe.base.CIS_SNAPSHOT_ROUTE,
                "zone_name": probe.base.ZONE,
                "script": probe.WORKER,
            }
        ],
        "domains": [
            {
                "hostname": "cis-secondary-sanctions." + probe.base.ZONE,
                "zone_name": probe.base.ZONE,
                "enabled": True,
                "previews_enabled": False,
            }
        ],
        "version": {
            "id": ACTIVE,
            "resources": {"bindings": bindings, "script": {"named_handlers": [{"name": "CisSnapshotLookup"}]}},
        },
    }
    modern = {
        "id": ACTIVE,
        "assets": {
            "config": {
                "base_path": "/",
                "run_worker_first": True,
                "html_handling": "none",
                "not_found_handling": "none",
            }
        },
        "unreviewed": MARK,
    }
    public = {
        "snapshot_digest_matches": True,
        "snapshot_size_matches": True,
        "snapshot_origin_matches": True,
        "snapshot_eu_hold_header_matches": True,
        "snapshot_freshness_matches": True,
    }
    return expected, data, modern, public


def response_for(body, status=200):
    response = Mock(status=status)
    response.headers = email.message.Message()
    response.headers["Content-Type"] = "application/json"
    response.getheader.side_effect = lambda n, default=None: response.headers.get(n, default)
    response.read.return_value = json.dumps(body).encode()
    return response


class PreflightTests(unittest.TestCase):
    def test_exact_manual_scope(self):
        self.assertTrue(probe.authorized(ENV))
        for key, value in {
            "GITHUB_RUN_ATTEMPT": "2",
            "GITHUB_EVENT_NAME": "push",
            "GITHUB_WORKFLOW_REF": "other",
            "REVIEWED_SHA": "c" * 40,
            "GITHUB_REPOSITORY": "other",
        }.items():
            self.assertFalse(probe.authorized({**ENV, key: value}))

    def test_new_get_only_exact_active_version_and_no_raw_data(self):
        _, _, modern, _ = fixture()
        response = response_for({"success": True, "errors": None, "messages": None, "result": modern})
        conn = Mock()
        conn.getresponse.return_value = response
        with (
            patch.object(probe.base, "ACCOUNT_SHA256", hashlib.sha256(ACCOUNT.encode()).hexdigest()),
            patch.object(probe.http.client, "HTTPSConnection", return_value=conn) as factory,
        ):
            report = probe.asset_config_assertions(probe.modern_read(ACCOUNT, MARK, ACTIVE), ACTIVE)
            self.assertTrue(report["asset_config_matches"])
            self.assertNotIn(MARK, json.dumps(report))
            self.assertNotIn(ACTIVE, json.dumps(report))
            self.assertEqual(factory.call_args.args[0], "api.cloudflare.com")
            self.assertEqual(
                conn.request.call_args.args,
                ("GET", f"/client/v4/accounts/{ACCOUNT}/workers/workers/{probe.WORKER}/versions/{ACTIVE}"),
            )
            with self.assertRaises(probe.Incomplete):
                probe.modern_read(ACCOUNT, MARK, "latest")
            self.assertEqual(conn.request.call_count, 1)
            response.status = 403
            with self.assertRaises(probe.Incomplete) as caught:
                probe.modern_read(ACCOUNT, MARK, ACTIVE)
            self.assertEqual(caught.exception.category, "authorization_denied")
            self.assertEqual(response.read.call_count, 1)

    def test_config_absence_and_wrong_routing_fail_closed(self):
        _, _, modern, _ = fixture()
        for row in (
            None,
            {},
            {"run_worker_first": False},
            {**modern["assets"]["config"], "base_path": None},
            {**modern["assets"]["config"], "unknown": MARK},
        ):
            mutated = {**modern, "assets": {"config": row}}
            self.assertFalse(probe.asset_config_assertions(mutated, ACTIVE)["asset_config_matches"])
        self.assertFalse(probe.asset_config_assertions(modern, OTHER)["asset_config_matches"])
        self.assertTrue(
            probe.asset_config_assertions(
                {
                    **modern,
                    "assets": {
                        "config": {
                            key: value for key, value in modern["assets"]["config"].items() if key != "base_path"
                        }
                    },
                },
                ACTIVE,
            )["asset_config_matches"]
        )

    def test_success_and_stable_exact_read_sequence_not_deploy_authorization(self):
        expected, data, modern, public = fixture()
        seen = []

        def query(kind, version=None):
            seen.append((kind, version))
            return data[kind]

        report = probe.observe(query, lambda v: modern, lambda: public, expected)
        self.assertEqual(report["status"], "asset_config_observed_not_authorized")
        self.assertTrue(report["asset_config_matches"])
        self.assertTrue(report["deployment_stable"])
        self.assertFalse(report["independent_staged_byte_proof"])
        self.assertEqual(
            seen,
            [
                ("deployments", None),
                ("versions", None),
                ("routes", None),
                ("domains", None),
                ("version", ACTIVE),
                ("deployments", None),
                ("versions", None),
            ],
        )
        self.assertNotIn(MARK, json.dumps(report))
        self.assertNotIn(ACTIVE, json.dumps(report))

    def test_drift_public_mismatch_and_missing_routing_block(self):
        expected, data, modern, public = fixture()
        data["versions"] = {"items": [{"id": OTHER}]}
        report = probe.observe(lambda k, v=None: data[k], lambda v: modern, lambda: public, expected)
        self.assertEqual(report["stage"], "active_state")
        expected, data, modern, public = fixture()
        report = probe.observe(lambda k, v=None: data[k], lambda v: {}, lambda: public, expected)
        self.assertEqual(report["stage"], "modern_asset_config")
        self.assertFalse(report["asset_config_matches"])
        report = probe.observe(
            lambda k, v=None: data[k], lambda v: modern, lambda: {"snapshot_digest_matches": False}, expected
        )
        self.assertEqual(report["stage"], "canonical_snapshot")
        calls = 0

        def drift(kind, version=None):
            nonlocal calls
            if kind == "versions":
                calls += 1
                if calls > 1:
                    return {"items": [{"id": OTHER}]}
            return data[kind]

        report = probe.observe(drift, lambda v: modern, lambda: public, expected)
        self.assertEqual(report["stage"], "final_state")
        self.assertFalse(report["deployment_stable"])

    def test_stale_exact_snapshot_still_observes_routing_but_blocks_rollout(self):
        expected, data, modern, public = fixture()
        public["snapshot_freshness_matches"] = False
        call = Mock(return_value=modern)
        report = probe.observe(lambda k, v=None: data[k], call, lambda: public, expected)
        self.assertEqual(report["status"], "asset_config_observed_snapshot_blocked")
        self.assertTrue(report["asset_config_matches"])
        self.assertFalse(report["snapshot_freshness_matches"])
        self.assertFalse(report["independent_staged_byte_proof"])
        call.assert_called_once_with(ACTIVE)

    def test_public_get_no_credentials_and_exact_bytes(self):
        # Synthetic digest/size for a complete structural fixture, not the real snapshot.
        generated = datetime(2026, 12, 26, tzinfo=timezone.utc)
        entries = [["SBERBANK OF RUSSIA"], ["GAZPROM NEFT"]] + [["fixture"]] * 59_998
        body = {
            "schema_version": "sanctions-name-index-compact.v1",
            "generated_at_utc": generated.isoformat(),
            "summary": {"name_count": len(entries), "source_count": 4},
            "entries": entries,
        }
        raw = json.dumps(body).encode()
        response = response_for(body)
        response.headers["x-agenda-snapshot-origin"] = "worker-static-assets"
        response.headers["x-agenda-snapshot-coverage"] = "eu_package_22_verification_pending"
        conn = Mock()
        conn.getresponse.return_value = response
        with (
            patch.object(probe, "SNAPSHOT_SHA256", hashlib.sha256(raw).hexdigest()),
            patch.object(probe, "SNAPSHOT_BYTES", len(raw)),
        ):
            flags = probe.snapshot_bytes_assertions(raw, now=generated)
            self.assertTrue(all(flags.values()))
            self.assertFalse(probe.snapshot_bytes_assertions(raw + b"x")["snapshot_digest_matches"])
            with patch.object(probe.http.client, "HTTPSConnection", return_value=conn) as factory:
                probe.public_snapshot()
                self.assertEqual(factory.call_args.args[0], probe.HOST)
                self.assertEqual(conn.request.call_args.args, ("GET", probe.PATH))
                self.assertNotIn("Authorization", conn.request.call_args.kwargs["headers"])
                self.assertEqual(response.read.call_args.args, (len(raw) + 1,))

    def test_workflow_manual_fixed_read_and_pinned_sources(self):
        workflow = (ROOT / probe.WORKFLOW).read_text()
        self.assertEqual(workflow.count("workflow_dispatch:"), 1)
        self.assertNotIn("\n  push:", workflow)
        self.assertNotIn("\n  schedule:", workflow)
        self.assertNotIn("\n  pull_request:", workflow)
        self.assertNotIn("wrangler@", workflow)
        self.assertNotIn("mint-deploy-grant", workflow)
        self.assertEqual(workflow.count("persist-credentials: false"), 2)
        self.assertEqual(workflow.count("secrets.CLOUDFLARE_"), 2)
        self.assertEqual(workflow.count("python3 -I -B -S scripts/cis_asset_preflight.py"), 1)
        self.assertIn("existing-worker-fleet-production", workflow)
        for name in (
            "scripts/cis_asset_preflight.py",
            "scripts/middle_cis_readonly.py",
            "deploy/cloudflare-worker/wrangler.toml",
            "scripts/snapshot_worker_assets.py",
            "scripts/verify_sanctions_index.py",
        ):
            self.assertEqual(workflow.count(hashlib.sha256((ROOT / name).read_bytes()).hexdigest()), 2)


if __name__ == "__main__":
    unittest.main()
