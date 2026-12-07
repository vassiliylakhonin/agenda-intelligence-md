"""Opt-in "source changed" check for evidence-packet sources.

The evidence-packet checker compares a claim with whatever text it is handed.
It cannot tell that the live source has since changed. This module re-fetches
each source that has a ``url`` and compares it with the supplied text. It never
re-checks the claim: a changed source is reported as ``source_changed`` so a
human reviews it instead of reading a silent pass.

Network access happens only when this check is called explicitly.
"""

from __future__ import annotations

import difflib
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


_MARKER_RE = re.compile(
    r"\[\s*(?:\d{1,3}|[a-z]\s?\d{0,3}|note\s*\d{1,3}|nb\s*\d{1,3}"
    r"|citation needed|when\?|who\?|which\?|clarification needed|edit(?:\s*\|\s*edit source)?)\s*\]",
    re.I,
)


def strip_markers(text: str) -> str:
    """Drop footnote numbers, [citation needed] and [edit] links, which change without the fact changing."""
    return _MARKER_RE.sub(" ", text)


def loose_normalize(text: str) -> str:
    """normalize_text without citation or edit markers, and with punctuation reduced to spaces.

    Digit grouping commas and decimal points inside numbers are kept in meaning: "1,350" equals "1350", but
    "20.6" never equals "206". "%" and "$" are kept.
    """
    cleaned = normalize_text(strip_markers(html.unescape(text)))
    cleaned = re.sub(r"(?<=\d),(?=\d{3}\b)", "", cleaned)
    cleaned = re.sub(r"(?<!\d)\.|\.(?!\d)", " ", cleaned)
    cleaned = re.sub(r"[^\w.%$]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")
MAX_SNIPPET_CHARS = 240
MAX_CHANGES = 3


def _sentences(text: str) -> list[str]:
    parts = _SENTENCE_RE.split(re.sub(r"\s+", " ", strip_markers(html.unescape(text))).strip())
    return [x for x in (loose_normalize(part) for part in parts) if x]


def _clip(text: str) -> str:
    return text if len(text) <= MAX_SNIPPET_CHARS else text[: MAX_SNIPPET_CHARS - 3] + "..."


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:\.\d+)?", text))


def diff_snippets(supplied: str, fetched: str) -> list[dict]:
    """For each supplied sentence missing from the page, show the closest page sentence and the word changes."""
    page_sentences = _sentences(fetched)
    page_loose = " ".join(page_sentences)
    changes: list[dict] = []
    for sentence in _sentences(supplied):
        if sentence in page_loose:
            continue
        scored = sorted(
            page_sentences,
            key=lambda c: difflib.SequenceMatcher(None, sentence, c, autojunk=False).quick_ratio(),
            reverse=True,
        )[:5]
        best, best_ratio = "", 0.0
        for candidate in scored:
            ratio = difflib.SequenceMatcher(None, sentence, candidate, autojunk=False).ratio()
            if ratio > best_ratio:
                best, best_ratio = candidate, ratio
        entry: dict = {"supplied": _clip(sentence)}
        if best and best_ratio >= 0.5:
            a, b = sentence.split(), best.split()
            removed: list[str] = []
            added: list[str] = []
            for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
                if op != "equal":
                    removed.append(" ".join(a[i1:i2]))
                    added.append(" ".join(b[j1:j2]))
            entry["page_now"] = _clip(best)
            old_nums, new_nums = _numbers(sentence), _numbers(best)
            entry["numbers_removed"] = sorted(old_nums - new_nums)
            entry["numbers_added"] = sorted(new_nums - old_nums)
            entry["words_removed"] = [x for x in removed if x][:10]
            entry["words_added"] = [x for x in added if x][:10]
        else:
            entry["page_now"] = None
            entry["note"] = "no similar sentence found in the fetched page"
        changes.append(entry)
        if len(changes) >= MAX_CHANGES:
            break
    return changes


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


def quotes_by_source(packet: dict) -> dict[str, list[str]]:
    """Quoted passages each source is cited for, from ``claims[].quotes[]`` (deduplicated, in order)."""
    found: dict[str, list[str]] = {}
    for claim in packet.get("claims", []) or []:
        if not isinstance(claim, dict):
            continue
        for quote in claim.get("quotes", []) or []:
            if not isinstance(quote, dict):
                continue
            source_id, text = quote.get("source_id"), quote.get("text")
            if isinstance(source_id, str) and isinstance(text, str) and text.strip():
                bucket = found.setdefault(source_id, [])
                if text not in bucket:
                    bucket.append(text)
    return found


def quoted_sentences(supplied: str, quote: str) -> list[str]:
    """The supplied-text sentence(s) a quote sits in; the quote itself when it is not in the supplied text.

    A claim usually quotes a fragment, and the fact can sit in the words around it, so the unit compared is the
    whole sentence.
    """
    needle = loose_normalize(quote)
    found = [sentence for sentence in _sentences(supplied) if needle and needle in sentence]
    return found or [needle or normalize_text(quote)]


def _present(needle: str, haystack: str) -> bool:
    return normalize_text(needle) in normalize_text(haystack) or loose_normalize(needle) in loose_normalize(haystack)


def check_source_freshness(packet: dict, *, fetcher: Fetcher | None = None, whole_text: bool = False) -> dict:
    """Re-fetch each packet source that has a URL and compare it with its supplied text.

    ``unchanged``: the supplied text is still present in the fetched page (or equals it).
    ``source_changed``: the page was fetched and the supplied text is no longer there.
    ``fetch_failed``: the page could not be fetched; nothing is known about change.
    ``no_url``: the source has no URL, so nothing was checked.

    When a claim quotes a source (``claims[].quotes[]``), only the supplied-text sentences holding
    those quotes are compared with the page (``scope: quoted_sentences``). Edits elsewhere in the
    supplied text no longer count as change; they are reported as ``rest_of_text_changed`` for
    information. A source nobody quotes, or ``whole_text=True``, compares the whole supplied text
    (``scope: supplied_text``).
    """
    fetch = fetcher or fetch_url_text
    results = []
    quotes = {} if whole_text else quotes_by_source(packet)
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
                quoted = quotes.get(source_id, [])
                if quoted:
                    entry["scope"] = "quoted_sentences"
                    units = []
                    for quote in quoted:
                        for unit in quoted_sentences(supplied, quote):
                            if unit not in units:
                                units.append(unit)
                    missing = [u for u in units if not _present(u, fetched)]
                    entry["quotes_checked"] = len(quoted)
                    entry["sentences_checked"] = len(units)
                    entry["quotes_missing"] = len(missing)
                    if not missing:
                        entry["status"] = UNCHANGED
                        entry["rest_of_text_changed"] = not _present(supplied, fetched)
                        entry["note"] = "quoted sentences still present, rest of the supplied text not compared"
                    else:
                        entry["status"] = SOURCE_CHANGED
                        entry["changes"] = diff_snippets("\n".join(missing), fetched)
                        entry["numbers_differ"] = any(
                            c.get("numbers_removed") or c.get("numbers_added") for c in entry["changes"]
                        )
                else:
                    entry["scope"] = "supplied_text"
                    if normalize_text(supplied) in normalize_text(fetched):
                        entry["status"] = UNCHANGED
                    elif loose_normalize(supplied) in loose_normalize(fetched):
                        entry["status"] = UNCHANGED
                        entry["note"] = (
                            "differs only in citation or edit markers or punctuation, wording and numbers unchanged"
                        )
                    else:
                        entry["status"] = SOURCE_CHANGED
                        entry["changes"] = diff_snippets(supplied, fetched)
                        entry["numbers_differ"] = any(
                            c.get("numbers_removed") or c.get("numbers_added") for c in entry["changes"]
                        )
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
            "Citation numbers, [citation needed], [edit] markers and punctuation are ignored; other edits, "
            "including date and number formatting, still count as change. "
            "The snippets show the nearest page sentence, not proof of cause.",
            "numbers_differ is a triage hint only: false means the closest sentences share the same numbers, "
            "not that the fact is unchanged (a changed name or attribution has no numbers).",
            "When a claim quotes a source, only the sentences holding the quotes are compared; an edit to other "
            "sentences of that source is not flagged (see rest_of_text_changed).",
            "Claims are not rechecked against changed sources; a human must review them.",
            "Pages that render text with JavaScript, need a login, or block automated fetches report fetch_failed "
            "or source_changed and need manual review.",
        ],
    }
