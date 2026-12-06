"""Opt-in "source changed" check for evidence-packet sources.

The evidence-packet checker compares a claim with whatever text it is handed.
It cannot tell that the live source has since changed. This module re-fetches
each source that has a ``url`` and compares it with the supplied text. It never
re-checks the claim: a changed source is reported as ``source_changed`` so a
human reviews it instead of reading a silent pass.

Network access happens only when this check is called explicitly.
"""

from __future__ import annotations

import hashlib
import html
import re
import urllib.parse
import urllib.request
from collections.abc import Callable
from html.parser import HTMLParser
from typing import Any

MAX_BYTES = 2_000_000
TIMEOUT_SECONDS = 15

UNCHANGED = "unchanged"
SOURCE_CHANGED = "source_changed"
FETCH_FAILED = "fetch_failed"
NO_URL = "no_url"

Fetcher = Callable[[str], tuple[str, str]]


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in ("script", "style"):
            self._skip += 1

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style") and self._skip:
            self._skip -= 1

    def handle_data(self, data: str) -> None:
        if not self._skip:
            self.parts.append(data)


def normalize_text(text: str) -> str:
    """Collapse whitespace and case so layout-only edits do not count as change."""
    return re.sub(r"\s+", " ", html.unescape(text)).strip().casefold()


def text_sha256(text: str) -> str:
    return hashlib.sha256(normalize_text(text).encode("utf-8")).hexdigest()


def _visible_text(body: str, content_type: str) -> str:
    if "html" in content_type.lower() or body.lstrip()[:15].lower().startswith(("<!doctype", "<html")):
        parser = _TextExtractor()
        parser.feed(body)
        return " ".join(parser.parts)
    return body


class _NoCrossSchemeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> Any:
        if urllib.parse.urlsplit(newurl).scheme not in ("http", "https"):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_url_text(url: str) -> tuple[str, str]:
    """Fetch an http(s) URL; returns (visible text, content type). Raises on failure."""
    if urllib.parse.urlsplit(url).scheme not in ("http", "https"):
        raise ValueError("only http and https URLs are fetched")
    request = urllib.request.Request(url, headers={"User-Agent": "agenda-source-freshness/1"})
    with urllib.request.build_opener(_NoCrossSchemeRedirect()).open(request, timeout=TIMEOUT_SECONDS) as response:
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise ValueError("response too large")
        content_type = response.headers.get("Content-Type", "")
    charset = "utf-8"
    match = re.search(r"charset=([\w-]+)", content_type, re.I)
    if match:
        charset = match.group(1)
    body = raw.decode(charset, errors="replace")
    return _visible_text(body, content_type), content_type


def check_source_freshness(packet: dict, *, fetcher: Fetcher | None = None) -> dict:
    """Re-fetch each packet source that has a URL and compare it with its supplied text.

    ``unchanged``: the supplied text is still present in the fetched page (or equals it).
    ``source_changed``: the page was fetched and the supplied text is no longer there.
    ``fetch_failed``: the page could not be fetched; nothing is known about change.
    ``no_url``: the source has no URL, so nothing was checked.
    """
    fetch = fetcher or fetch_url_text
    results = []
    for source in packet.get("sources", []) or []:
        source_id = source.get("source_id", "")
        url = source.get("url", "")
        supplied = source.get("text", "")
        entry: dict = {"source_id": source_id, "url": url, "supplied_text_sha256": text_sha256(supplied)}
        if not url:
            entry["status"] = NO_URL
        else:
            try:
                fetched, _ = fetch(url)
            except Exception as exc:
                entry["status"] = FETCH_FAILED
                entry["error"] = type(exc).__name__
            else:
                entry["fetched_text_sha256"] = text_sha256(fetched)
                present = normalize_text(supplied) in normalize_text(fetched)
                entry["status"] = UNCHANGED if present else SOURCE_CHANGED
        if entry["status"] == SOURCE_CHANGED:
            entry["note"] = "source changed, claim not rechecked"
        elif entry["status"] == FETCH_FAILED:
            entry["note"] = "source not re-fetched, change unknown"
        elif entry["status"] == NO_URL:
            entry["note"] = "no url, freshness not checked"
        results.append(entry)

    statuses = (UNCHANGED, SOURCE_CHANGED, FETCH_FAILED, NO_URL)
    counts = {name: sum(1 for r in results if r["status"] == name) for name in statuses}
    return {
        "all_sources_unchanged": bool(results) and counts[UNCHANGED] == len(results),
        "counts": counts,
        "sources": results,
        "limitations": [
            "Unchanged means the supplied text is still present in the fetched page, not that the claim is true.",
            "Claims are not rechecked against changed sources; a human must review them.",
            "Pages that render text with JavaScript, need a login, or block automated fetches report fetch_failed "
            "or source_changed and need manual review.",
        ],
    }
