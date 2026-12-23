"""Regression tests for the sanctions-index source downloader."""

from __future__ import annotations

import importlib.util
import io
import urllib.error
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "sanctions_name_index.py"
SPEC = importlib.util.spec_from_file_location("sanctions_name_index", SCRIPT)
assert SPEC and SPEC.loader
INDEX = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(INDEX)


class FakeResponse(io.BytesIO):
    status = 200
    headers = {"Content-Type": "application/xml"}

    def __init__(self, url: str, body: bytes):
        super().__init__(body)
        self.url = url

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.close()

    def geturl(self) -> str:
        return self.url


def source() -> dict[str, object]:
    return {
        "id": "eu_test",
        "authority": "European Union",
        "list_name": "EU test list",
        "url": "https://example.test/eu.xml?token=redacted",
        "format": "eu_xml",
        "min_bytes": 0,
    }


def test_download_retries_a_temporary_server_error(monkeypatch):
    attempts = 0

    def flaky_urlopen(request, timeout):
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise urllib.error.HTTPError(request.full_url, 500, "Internal Server Error", {}, None)
        return FakeResponse(request.full_url, b"<root />")

    monkeypatch.setattr(INDEX, "urlopen", flaky_urlopen)
    path, meta = INDEX.download(source(), timeout=1, max_bytes=1024, retries=2, retry_delay_seconds=0)
    try:
        assert attempts == 2
        assert path.read_bytes() == b"<root />"
        assert meta["size_bytes"] == 8
    finally:
        path.unlink(missing_ok=True)


def test_download_reports_source_after_retryable_errors_are_exhausted(monkeypatch):
    attempts = 0

    def unavailable_urlopen(request, timeout):
        nonlocal attempts
        attempts += 1
        raise urllib.error.HTTPError(request.full_url, 500, "Internal Server Error", {}, None)

    monkeypatch.setattr(INDEX, "urlopen", unavailable_urlopen)

    with pytest.raises(INDEX.SourceError, match=r"source eu_test .* after 3 attempts.*HTTP 500"):
        INDEX.download(source(), timeout=1, max_bytes=1024, retries=3, retry_delay_seconds=0)

    assert attempts == 3


@pytest.mark.parametrize(
    "generation, file_id, message",
    [
        ("2026-12-16T17:36:34.526+01:00", "267728", "predates 17 December"),
        ("", "267728", "missing or invalid"),
        ("2026-12-18T11:00:00", "267729", "missing or invalid"),
        ("2026-12-24T00:00:00+00:00", "267729", "later than retrieval"),
        ("2026-12-18T11:00:00+01:00", "", "file ID or digest"),
    ],
)
def test_eu_source_provenance_rejects_old_or_unknown_publication(tmp_path, generation, file_id, message):
    path = tmp_path / "feed.xml"
    path.write_text(f'<export generationDate="{generation}" globalFileId="{file_id}" />')
    with pytest.raises(INDEX.SourceError, match=message):
        INDEX.eu_feed_provenance(path, "2026-12-23T06:00:00+00:00", "a" * 64)


def test_eu_provenance_preserves_exact_source_timestamp_and_id(tmp_path):
    path = tmp_path / "feed.xml"
    generation = "2026-12-18T11:00:00.526+01:00"
    path.write_text(f'<export generationDate="{generation}" globalFileId="267729" />')
    result = INDEX.eu_feed_provenance(path, "2026-12-23T06:00:00+00:00", "a" * 64)
    assert result == {"generation_date": generation, "global_file_id": "267729", "sha256": "a" * 64}
    base = {
        "generated_at_utc": "2026-12-23T06:00:00+00:00",
        "matching_notice": "name matching only",
        "summary": {"source_count": 4, "name_count": 0},
        "entries": [],
        "sources": [{"id": "eu_full_consolidated_xml", "official_feed_provenance": result}],
    }
    compact = INDEX.to_compact(base)
    assert compact["eu_source_provenance"] == result
    assert compact["generated_at_utc"] != result["generation_date"]
    del base["sources"]
    assert "eu_source_provenance" not in INDEX.to_compact(base)


def test_cli_refuses_old_official_source_without_writing_a_new_index(monkeypatch, tmp_path):
    feed = tmp_path / "official-feed.xml"
    feed.write_text('<export generationDate="2026-12-16T17:36:34.526+01:00" globalFileId="267728" />')
    output, compact = tmp_path / "index.json", tmp_path / "compact.json"
    monkeypatch.setattr(INDEX, "SOURCES", [source()])
    monkeypatch.setattr(
        INDEX,
        "download",
        lambda *_args: (
            feed,
            {
                "retrieved_at_utc": "2026-12-23T06:00:00+00:00",
                "sha256": "a" * 64,
                "id": "eu_full_consolidated_xml",
            },
        ),
    )
    monkeypatch.setattr(
        INDEX.sys, "argv", ["sanctions_name_index.py", "--output", str(output), "--compact-output", str(compact)]
    )
    assert INDEX.main() == 1
    assert not output.exists()
    assert not compact.exists()
