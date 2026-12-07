"""Tests for the opt-in source-changed check (no real network)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from agenda_intelligence.source_freshness import (
    check_source_freshness,
    diff_snippets,
    fetch_url_text,
    loose_normalize,
    text_sha256,
)

ROOT = Path(__file__).resolve().parents[1]
ENV = {**os.environ, "PYTHONPATH": str(ROOT / "src")}


def packet(text="Kazakhstan population is 20 million.", url="https://example.test/a"):
    return {"sources": [{"source_id": "S1", "url": url, "text": text}], "claims": []}


def test_unchanged_when_excerpt_still_present_despite_layout_changes():
    page = "Intro.  Kazakhstan\npopulation IS 20 million. Outro."
    report = check_source_freshness(packet(), fetcher=lambda url: (page, "text/plain"))
    assert report["sources"][0]["status"] == "unchanged"
    assert report["all_sources_unchanged"] is True


def test_changed_source_is_reported_not_silently_passed():
    report = check_source_freshness(packet(), fetcher=lambda url: ("Kazakhstan population is 20.6 million.", ""))
    entry = report["sources"][0]
    assert entry["status"] == "source_changed"
    assert entry["note"] == "source changed, claim not rechecked"
    assert entry["supplied_text_sha256"] != entry["fetched_text_sha256"]
    assert report["all_sources_unchanged"] is False


def test_fetch_failure_means_unknown_not_unchanged():
    def boom(url):
        raise OSError("down")

    report = check_source_freshness(packet(), fetcher=boom)
    assert report["sources"][0]["status"] == "fetch_failed"
    assert report["all_sources_unchanged"] is False


def test_source_without_url_is_not_checked():
    report = check_source_freshness(packet(url=""), fetcher=lambda url: ("x", ""))
    assert report["sources"][0]["status"] == "no_url"
    assert report["all_sources_unchanged"] is False


def test_empty_sources_is_not_all_unchanged():
    assert check_source_freshness({"sources": []})["all_sources_unchanged"] is False


def test_hash_normalizes_whitespace_and_case():
    assert text_sha256("A  b\n c") == text_sha256("a b c")


def test_non_http_scheme_refused():
    try:
        fetch_url_text("file:///etc/passwd")
    except ValueError:
        return
    raise AssertionError("file URL must be refused")


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        body = b"<html><head><style>x{}</style></head><body><p>Kazakhstan population is 20 million.</p></body></html>"
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def test_cli_end_to_end_with_local_server(tmp_path):
    server = HTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = f"http://127.0.0.1:{server.server_port}/"
        same = tmp_path / "same.json"
        same.write_text(json.dumps(packet(url=url)))
        changed = tmp_path / "changed.json"
        changed.write_text(json.dumps(packet(text="Kazakhstan population is 19 million.", url=url)))
        cmd = [sys.executable, "-m", "agenda_intelligence.cli", "check-source-freshness", "--strict"]
        ok = subprocess.run(cmd + [str(same)], capture_output=True, text=True, cwd=ROOT, env=ENV)
        assert ok.returncode == 0, ok.stderr
        assert "S1: unchanged" in ok.stdout
        bad = subprocess.run(cmd + [str(changed)], capture_output=True, text=True, cwd=ROOT, env=ENV)
        assert bad.returncode == 1
        assert "source changed, claim not rechecked" in bad.stdout
    finally:
        server.shutdown()


def test_citation_markers_do_not_count_as_change():
    page = "Intro. Kazakhstan population is 20 million.[12] Outro [citation needed] [ edit | edit source ]"
    old = "Kazakhstan population is 20 million.[11]"
    report = check_source_freshness(packet(text=old), fetcher=lambda url: (page, ""))
    entry = report["sources"][0]
    assert entry["status"] == "unchanged"
    assert "markers" in entry["note"]
    assert "changes" not in entry


def test_number_change_still_flagged_with_diff_snippet():
    page = "Intro. Kazakhstan population is 20.6 million.[12] Outro."
    old = "Kazakhstan population is 20 million.[11]"
    report = check_source_freshness(packet(text=old), fetcher=lambda url: (page, ""))
    entry = report["sources"][0]
    assert entry["status"] == "source_changed"
    change = entry["changes"][0]
    assert change["words_removed"] == ["20"]
    assert change["words_added"] == ["20.6"]
    assert "20.6" in change["page_now"]


def test_snippet_when_sentence_removed_has_no_page_match():
    changes = diff_snippets("Zebra quartz vortex alpha.", "Totally different content here about nothing.")
    assert changes[0]["page_now"] is None


def test_non_marker_brackets_kept():
    assert "sic" in loose_normalize("a [sic] b")
    assert "12" not in loose_normalize("a[12] b")
    assert loose_normalize("20.6 million") != loose_normalize("206 million")
    assert loose_normalize("1,350 people") == loose_normalize("1350 people")


def test_numbers_differ_hint():
    changed = check_source_freshness(
        packet(text="Population is 20 million."), fetcher=lambda url: ("Population is 20.6 million.", "")
    )["sources"][0]
    assert changed["numbers_differ"] is True
    assert changed["changes"][0]["numbers_added"] == ["20.6"]
    wording = check_source_freshness(
        packet(text="Population is 20 million today."), fetcher=lambda url: ("Population is 20 million now.", "")
    )["sources"][0]
    assert wording["status"] == "source_changed"
    assert wording["numbers_differ"] is False
