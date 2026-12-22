#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import shlex
import shutil
import subprocess
import sys
from importlib import resources
from pathlib import Path

# Resource handling – works both in editable mode and from an installed package.
# All runtime assets are stored under ``agenda_intelligence/data``.
# ``importlib.resources`` (Python 3.9+) provides a unified API.


PACKAGE_NAME = __package__ or "agenda_intelligence"
ROOT = Path(__file__).resolve().parents[2]  # fallback for editable installs
SRC_ROOT = Path(__file__).resolve().parents[1]
if str(SRC_ROOT) not in sys.path:
    sys.path.insert(0, str(SRC_ROOT))

from agenda_intelligence import __version__, mcp_stdio  # noqa: E402
from agenda_intelligence.analysis_bank import (  # noqa: E402
    format_applicability_bench_text,
    format_lint_text,
    format_retrieval_bench_text,
    lint_analysis_bank,
    run_memory_applicability_bench,
    run_memory_retrieval_bench,
    search_memory_cards,
)


def load_manifest():
    path = resources.files(PACKAGE_NAME) / "data" / "agent-manifest.json"
    return json.loads(path.read_text())


def read_path(rel: str) -> str:
    p = resources.files(PACKAGE_NAME) / "data" / rel
    if not p.is_file():
        raise SystemExit(f"Not found: {rel}")
    return p.read_text()


def cmd_manifest(args):
    print(json.dumps(load_manifest(), indent=2))


def cmd_list_lenses(args):
    manifest = load_manifest()
    lenses = manifest["lenses"]
    if args.type:
        lenses = {args.type: lenses.get(args.type, {})}
    print(json.dumps(lenses, indent=2))


def cmd_get_lens(args):
    manifest = load_manifest()
    try:
        rel = manifest["lenses"][args.type][args.id]
    except KeyError:
        raise SystemExit(f"Unknown lens: {args.type}/{args.id}")
    print(read_path(rel))


def cmd_get_protocol(args):
    manifest = load_manifest()
    if args.name == "entrypoint":
        print(read_path(manifest["entrypoint"]))
        return
    matches = [p for p in manifest["protocols"] if Path(p).stem == args.name or Path(p).name == args.name]
    if not matches:
        raise SystemExit(f"Unknown protocol: {args.name}")
    print(read_path(matches[0]))


# JSON Schema validation using jsonschema
from jsonschema import ValidationError, validate  # noqa: E402


def cmd_validate_brief(args):
    validate_json_file(args.path, "agenda-brief.schema.json", "agenda brief")


def cmd_validate_evidence(args):
    validate_json_file(args.path, "evidence-pack.schema.json", "evidence pack")


def cmd_check(args):
    """Preflight an evidence packet while preserving the legacy brief alias.

    Evidence packets are discriminated by their ``claims`` or ``sources``
    fields, neither of which belongs to the agenda-brief contract. Other JSON
    input keeps the historical ``check`` behavior and is validated as a brief.
    """
    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        input_text = path.read_text(encoding="utf-8")
        data = json.loads(input_text)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON: {exc}")

    is_evidence_packet = isinstance(data, dict) and ("claims" in data or "sources" in data)
    if not is_evidence_packet:
        validate_json_file(args.path, "agenda-brief.schema.json", "agenda brief")
        return

    from agenda_intelligence import services

    result = services.check_evidence_packet(data)
    if not result.get("valid"):
        for error in result.get("errors", []):
            print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)

    response = result["response"]
    if args.format == "json":
        rendered = json.dumps(response, indent=2, ensure_ascii=False) + "\n"
    elif args.format == "sarif":
        from agenda_intelligence.sarif import render_evidence_packet_sarif

        rendered = (
            json.dumps(render_evidence_packet_sarif(response, args.path, input_text), indent=2, ensure_ascii=False)
            + "\n"
        )
    else:
        rendered = None
        print(
            f"packet_status={response['packet_status']} "
            f"claims={response['claim_count']} sources={response['source_count']} "
            f"factuality={response['factuality_status']}"
        )
        for claim in response["claims"]:
            print(
                f"  {claim['claim_id']}: {claim['packet_status']} "
                f"(lexical_support={claim['lexical_support']['status']}, "
                f"coverage={claim['lexical_support']['coverage']})"
            )
        for action in response["owner_actions"]:
            print(f"ACTION: {action}", file=sys.stderr)
    if rendered is not None:
        if args.out:
            Path(args.out).write_text(rendered, encoding="utf-8")
            print(f"Wrote {args.out}")
        else:
            print(rendered, end="")
    if args.strict and response["packet_status"] != "packet_complete":
        raise SystemExit(1)


def cmd_check_source_freshness(args):
    """Re-fetch packet sources by URL and report which ones changed (opt-in, network)."""
    from agenda_intelligence.source_freshness import check_source_freshness

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        packet = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON: {exc}")
    if not isinstance(packet, dict) or not isinstance(packet.get("sources"), list):
        raise SystemExit("Expected an evidence-packet JSON object with a sources list")
    report = check_source_freshness(packet, whole_text=args.whole_text)
    if args.format == "json":
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        for item in report["sources"]:
            print(f"{item['source_id']}: {item['status']} ({item.get('note', 'supplied text still present')})")
            for change in item.get("changes", []):
                print(f"  was: {change['supplied']}")
                print(f"  now: {change.get('page_now') or '(no similar sentence found)'}")
    if args.strict and not report["all_sources_unchanged"]:
        raise SystemExit(1)


def cmd_review(args):
    """Review claims against caller-selected local source files."""

    from agenda_intelligence import services
    from agenda_intelligence.evidence_review import (
        EvidenceReviewError,
        load_review_manifest,
        render_review_html,
        render_review_markdown,
    )

    try:
        packet = load_review_manifest(Path(args.path))
    except EvidenceReviewError as exc:
        raise SystemExit(str(exc))

    result = services.check_evidence_packet(packet)
    if not result.get("valid"):
        for error in result.get("errors", []):
            print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)

    response = result["response"]
    if args.format == "json":
        rendered = json.dumps(response, indent=2, ensure_ascii=False) + "\n"
    elif args.format == "html":
        rendered = render_review_html(packet, response)
    else:
        rendered = render_review_markdown(packet, response)

    if args.out:
        Path(args.out).write_text(rendered, encoding="utf-8")
        print(f"Wrote {args.out}")
    else:
        print(rendered, end="" if rendered.endswith("\n") else "\n")

    if args.strict and response["packet_status"] != "packet_complete":
        raise SystemExit(1)


def cmd_review_answer(args):
    """Assemble and review a cited RAG answer without remote calls."""
    from agenda_intelligence.rag_review import (
        RagReviewError,
        render_rag_review_markdown,
        review_rag_answer,
    )

    try:
        path = Path(args.path)
        if path.stat().st_size > 16 * 1024 * 1024:
            raise RagReviewError("Input JSON exceeds 16 MiB")
        request = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(request, dict) or set(request) != {"answer", "sources"}:
            raise RagReviewError("Input must contain exactly answer and sources")
        result = review_rag_answer(request["answer"], request["sources"])
        rendered = (
            json.dumps(result, indent=2, ensure_ascii=False) + "\n"
            if args.format == "json"
            else render_rag_review_markdown(result)
        )
        if args.out:
            Path(args.out).write_text(rendered, encoding="utf-8")
            print(f"Wrote {args.out}")
        else:
            print(rendered, end="")
    except (OSError, UnicodeError, ValueError) as exc:
        raise SystemExit(f"RAG review failed: {exc}") from exc
    if args.strict and result["route"] != "human_review":
        raise SystemExit(1)


def cmd_review_revision(args):
    """Compare two caller-authored packets locally and prepare a human handoff."""
    from agenda_intelligence.report_review import (
        render_report_revision_markdown,
        review_report_revision,
    )

    try:
        inputs = []
        for name in (args.original, args.revised):
            path = Path(name)
            if path.stat().st_size > 16 * 1024 * 1024:
                raise ValueError("Input JSON exceeds 16 MiB")
            inputs.append(json.loads(path.read_text(encoding="utf-8")))
        result = review_report_revision(*inputs)
        rendered = (
            json.dumps(result, indent=2, ensure_ascii=False) + "\n"
            if args.format == "json"
            else render_report_revision_markdown(result)
        )
        if args.out:
            output = Path(args.out)
            input_paths = [Path(name) for name in (args.original, args.revised)]
            if output.resolve() in {path.resolve() for path in input_paths} or (
                output.exists() and any(output.samefile(path) for path in input_paths)
            ):
                raise ValueError("Output must not overwrite an original or revised input")
            output.write_text(rendered, encoding="utf-8")
            print(f"Wrote {args.out}")
        else:
            print(rendered, end="")
    except (OSError, UnicodeError, ValueError) as exc:
        raise SystemExit(f"Report revision failed: {exc}") from exc
    if args.strict and result["handoff"] != "human_review_required":
        raise SystemExit(1)


def cmd_repair_prompt(args):
    """Generate self-correction instructions for an LLM agent from an evidence packet."""
    from agenda_intelligence import services

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"File not found: {args.path}")
    try:
        packet = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON in {args.path}: {exc}")

    prompt = services.build_repair_prompt(packet)
    if args.out:
        Path(args.out).write_text(prompt + "\n", encoding="utf-8")
        print(f"Wrote {args.out}")
    else:
        print(prompt)


def cmd_validate_manifest(args):
    # Validate agent-manifest.json against its schema.
    from jsonschema import ValidationError, validate

    manifest = load_manifest()
    schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / "agent-manifest.schema.json"
    if not schema_path.is_file():
        raise SystemExit("Manifest schema not found in package data")
    schema = json.loads(schema_path.read_text())
    try:
        validate(manifest, schema)
    except ValidationError as e:
        print(f"ERROR: {e.message}", file=sys.stderr)
        raise SystemExit(1)
    print("OK: manifest validates")


def cmd_source_types(args):
    # source-taxonomy is packaged under data
    p = resources.files(PACKAGE_NAME) / "data" / "source-taxonomy.json"
    print(json.dumps(json.loads(p.read_text()), indent=2))


def cmd_list_source_packs(args):
    manifest = load_manifest()
    print(json.dumps(manifest.get("source_acquisition", {}).get("requirements", {}), indent=2))


def cmd_source_categories(args):
    from agenda_intelligence.mcp_server import list_source_categories

    result = list_source_categories()
    if result.get("error"):
        print(f"ERROR: {result['error']}", file=sys.stderr)
        raise SystemExit(1)
    if args.format == "json":
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        for item in result["categories"]:
            print(
                f"{item['category']}: must_check={item['must_check_count']} "
                f"supporting={item['supporting_sources_count']} watch={item['watch_indicators_count']}"
            )


def cmd_source_plan(args):
    manifest = load_manifest()
    requirements = manifest.get("source_acquisition", {}).get("requirements", {})
    if args.category not in requirements:
        raise SystemExit(f"Unknown source category: {args.category}")
    # The file path in the manifest points to a relative location inside data.
    rel_path = requirements[args.category]
    p = resources.files(PACKAGE_NAME) / "data" / rel_path
    if not p.is_file():
        raise SystemExit(f"Source requirements file not bundled: {rel_path}")
    print(json.dumps(json.loads(p.read_text()), indent=2))


def cmd_source_coverage(args):
    """Diagnose source-plan coverage for an evidence pack and category."""
    from agenda_intelligence.mcp_server import source_coverage

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        evidence_json = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")
    if not isinstance(evidence_json, dict):
        raise SystemExit("Source coverage expects a JSON object")

    result = source_coverage(evidence_json, args.category)
    if result.get("error"):
        print(f"ERROR: {result['error']}", file=sys.stderr)
        raise SystemExit(1)

    if args.format == "json":
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print(f"source-plan coverage: {result['category']}")
        print(f"  required sources: {len(result['required_sources'])}")
        print(f"  covered required sources: {len(result['covered_required_sources'])}")
        print(f"  missing required sources: {len(result['missing_required_sources'])}")
        if result["covered_required_sources"]:
            print("  covered:")
            for source in result["covered_required_sources"]:
                print(f"    - {source}")
                detail = next(item for item in result["required_source_details"] if item["required_source"] == source)
                matches = [
                    match.get("name") or match.get("evidence_id") or f"source_index={match['source_index']}"
                    for match in detail["matched_sources"]
                ]
                if matches:
                    print(f"      matched by: {', '.join(str(match) for match in matches)}")
        if result["missing_required_sources"]:
            print("  missing:")
            for source in result["missing_required_sources"]:
                print(f"    - {source}")
        print(f"note: {result['note']}")

    if args.strict and result["missing_required_sources"]:
        raise SystemExit(1)


def cmd_start(args):
    """Guided start for a new agenda analysis.
    Shows a trimmed source plan (top 3 must_check) and a brief JSON template.
    """
    manifest = load_manifest()
    requirements = manifest.get("source_acquisition", {}).get("requirements", {})
    if args.category not in requirements:
        raise SystemExit(f"Unknown source category: {args.category}")
    rel_path = requirements[args.category]
    p = resources.files(PACKAGE_NAME) / "data" / rel_path
    if not p.is_file():
        raise SystemExit(f"Source requirements file not bundled: {rel_path}")
    data = json.loads(p.read_text())
    # Trim must_check to first 3 entries (now enforced in JSON, but keep safe)
    must_check = data.get("must_check", [])[:3]
    watch = data.get("watch_indicators", [])
    print("=== Trimmed source plan ===")
    print(json.dumps({"must_check": must_check, "watch_indicators": watch}, indent=2, ensure_ascii=False))
    # Brief template
    template = {
        "bottom_line": "<summary>",
        "signal_classification": "<noise|weak_signal|signal|structural_shift|trigger_event>",
        "signal_markers": ["<optional: compliance_relevant_development|enforcement_marker|escalation_marker>"],
        "what_changed": "<what changed>",
        "data_integrity_notes": [
            {
                "risk_type": (
                    "<optional: prompt_injection|source_anomaly|" "stale_or_conflicting_source|retrieval_limit|other>"
                ),
                "note": "<optional data-integrity concern surfaced by analyst or agent>",
            }
        ],
        "main_uncertainty": "<main uncertainty>",
        "watch_next": ["<indicator 1>", "<indicator 2>"],
    }
    print("\n=== Brief template (fill in) ===")
    print(json.dumps(template, indent=2, ensure_ascii=False))


def validate_json_file(path, schema_name, label):
    # Load schema from packaged data.
    schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / schema_name
    if not schema_path.is_file():
        raise SystemExit(f"Schema not found in package data: {schema_name}")
    schema = json.loads(schema_path.read_text())
    data = json.loads(Path(path).read_text())
    try:
        validate(data, schema)
    except ValidationError as e:
        print(f"ERROR: {e.message}", file=sys.stderr)
        raise SystemExit(1)
    print(f"OK: {label} validates")


def cmd_score(args):
    import subprocess

    if args.path:
        path = Path(args.path)
        if path.suffix == ".json":
            from agenda_intelligence.eval import format_score, score_brief

            data = json.loads(path.read_text())
            if not isinstance(data, dict):
                raise SystemExit("Brief score expects a JSON object")
            evidence_pack = None
            if args.evidence:
                evidence_pack = json.loads(Path(args.evidence).read_text())
                if not isinstance(evidence_pack, dict):
                    raise SystemExit("Evidence score expects a JSON object")
            result = score_brief(data, evidence_pack=evidence_pack)
            if getattr(args, "format", "text") == "json":
                print(json.dumps(result, indent=2, ensure_ascii=False))
            else:
                print(format_score(result))
            min_score = getattr(args, "min_score", None)
            if min_score is not None and result["score"] < min_score:
                print(
                    f"FAIL: score {result['score']}/{result['max_score']} below threshold {min_score}",
                    file=sys.stderr,
                )
                raise SystemExit(2)
            return
        if args.evidence:
            raise SystemExit("--evidence can only be used when scoring a JSON brief")
        text = path.read_text()
        required = ["## Before: generic agent output", "## After: with Agenda-Intelligence.md"]
        missing = [r for r in required if r not in text]
        if missing:
            raise SystemExit(f"Not a before/after example: missing {missing}")
    # ``eval_before_after.py`` lives in the source tree; when the package is installed
    # we try to locate it relative to this file (editable install) via ``ROOT``.
    script_path = ROOT / "scripts" / "eval_before_after.py"
    if not script_path.is_file():
        # In a wheel install the helper script is not bundled; skip the eval.
        raise SystemExit("eval_before_after script not available in installed package")
    subprocess.run([sys.executable, str(script_path)], check=True)


def cmd_memory_search(args):
    """Search in AnalysisBank memory cards."""
    bank_path = _packaged_analysis_bank_path()
    if bank_path is None:
        raise SystemExit("AnalysisBank directory not found in package data")
    results = search_memory_cards(bank_path, args.query, include_inactive=args.include_inactive)
    if results:
        print(json.dumps(results, indent=2, ensure_ascii=False))
    else:
        print(f"No results for query: {args.query}")


def cmd_memory_lint(args):
    """Validate AnalysisBank lifecycle metadata and index sync."""
    bank_path = Path(args.path) if args.path else _default_analysis_bank_path()
    schema_path = ROOT / "schemas" / "v1" / "memory-card.schema.json"
    if not schema_path.is_file():
        schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / "memory-card.schema.json"
        schema_path = Path(str(schema_path))
    result = lint_analysis_bank(bank_path, schema_path=schema_path)
    if args.format == "json":
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
    else:
        print(format_lint_text(result))
    if not result.ok:
        raise SystemExit(1)


def cmd_memory_search_bench(args):
    """Evaluate AnalysisBank retrieval quality against a fixture manifest."""
    bank_path = Path(args.bank) if args.bank else _default_analysis_bank_path()
    manifest_path = Path(args.manifest)
    result = run_memory_retrieval_bench(bank_path, manifest_path)
    if args.format == "json":
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
    else:
        print(format_retrieval_bench_text(result))
    if not result.ok:
        raise SystemExit(1)


def cmd_memory_applicability_bench(args):
    """Evaluate whether AnalysisBank lessons apply to positive/negative contexts."""
    bank_path = Path(args.bank) if args.bank else _default_analysis_bank_path()
    manifest_path = Path(args.manifest)
    result = run_memory_applicability_bench(bank_path, manifest_path)
    if args.format == "json":
        print(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
    else:
        print(format_applicability_bench_text(result))
    if not result.ok:
        raise SystemExit(1)


def _packaged_analysis_bank_path() -> Path | None:
    bank_path = resources.files(PACKAGE_NAME) / "data" / "analysis-bank"
    path = Path(str(bank_path))
    return path if path.is_dir() else None


def _default_analysis_bank_path() -> Path:
    repo_path = ROOT / "analysis-bank"
    if repo_path.is_dir():
        return repo_path
    packaged_path = _packaged_analysis_bank_path()
    if packaged_path is not None:
        return packaged_path
    return repo_path


def _fetch_url_text(url: str, timeout: int = 10) -> str:
    """Fetch URL and return plain text (HTML stripped, stdlib only)."""
    import html.parser
    import urllib.request

    class _StripHTML(html.parser.HTMLParser):
        def __init__(self):
            super().__init__()
            self._buf: list[str] = []
            self._skip = False

        def handle_starttag(self, tag, attrs):
            if tag in ("script", "style"):
                self._skip = True

        def handle_endtag(self, tag):
            if tag in ("script", "style"):
                self._skip = False

        def handle_data(self, data):
            if not self._skip:
                self._buf.append(data)

        def get_text(self) -> str:
            return " ".join(self._buf)

    req = urllib.request.Request(
        url,
        headers={"User-Agent": "agenda-intelligence/1 (+https://github.com/vassiliylakhonin/agenda-intelligence-md)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read(1_000_000)
        charset = resp.headers.get_content_charset() or "utf-8"
    text = raw.decode(charset, errors="replace")
    if "<html" in text.lower()[:1000] or "<!doctype" in text.lower()[:100]:
        parser = _StripHTML()
        parser.feed(text)
        text = parser.get_text()
    return text


def cmd_verify_quotes(args):
    """Verify that quoted fragments cited in a pack are present in source texts.

    Accepts both shapes: evidence-pack ``sources`` / ``evidence`` items that carry
    a ``quote``, and span-level ``supporting_quotes`` harvested from the ``claims``
    of an evidence-audit-shaped doc (results carry the originating ``claim_id``).

    Scope: answers only "is the cited quote present in the source text?" — not
    "is the claim true?" and not "is the source reputable?".

    Source text lookup order (local mode):
    - --texts-dir <dir>/<evidence_id>.txt (preferred)
    - --texts-dir <dir>/<source name slugified>.txt

    With --fetch: sources that have a `url` and no local text file are fetched
    over HTTP. Fetched text is not cached.
    """
    import re
    import unicodedata

    from agenda_intelligence import services

    pack_path = Path(args.path)
    if not pack_path.is_file():
        raise SystemExit(f"Not found: {pack_path}")
    pack = json.loads(pack_path.read_text())
    sources = pack.get("sources") or pack.get("evidence") or []
    claims = pack.get("claims") or []
    if not sources and not claims:
        raise SystemExit("No 'sources', 'evidence', or 'claims' array found in pack")

    texts_dir = Path(args.texts_dir) if args.texts_dir else pack_path.parent / "evidence_text"
    do_fetch = getattr(args, "fetch", False)

    def _slugify(name: str) -> str:
        s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
        return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

    # Unified list of quote checks: source/evidence-level quotes plus span-level
    # supporting_quotes harvested from an evidence-audit-shaped doc.
    checks: list[dict] = []
    for source in sources:
        quote = source.get("quote") or source.get("quote_or_excerpt")
        if not quote:
            continue
        ident = source.get("evidence_id") or _slugify(source.get("name", "source"))
        checks.append({"id": ident, "quote": quote, "name": source.get("name"), "url": source.get("url")})

    evidence_by_id = {e.get("evidence_id"): e for e in (pack.get("evidence") or []) if e.get("evidence_id")}
    for claim in claims:
        claim_id = claim.get("claim_id")
        for sq in claim.get("supporting_quotes", []) or []:
            quote = sq.get("quote")
            eid = sq.get("evidence_id")
            if not quote or not eid:
                continue
            ev = evidence_by_id.get(eid, {})
            checks.append(
                {"id": eid, "quote": quote, "name": ev.get("name"), "url": ev.get("url"), "claim_id": claim_id}
            )

    results: list[dict] = []
    for check in checks:
        ident = check["id"]
        quote = check["quote"]
        extra = {"claim_id": check["claim_id"]} if check.get("claim_id") else {}
        candidates = [texts_dir / f"{ident}.txt"]
        if check.get("name"):
            candidates.append(texts_dir / f"{_slugify(check['name'])}.txt")
        text_path = next((p for p in candidates if p.is_file()), None)
        if text_path is not None:
            text = text_path.read_text(encoding="utf-8")
            details = services._quote_check(quote, text)
            results.append({"id": ident, **details, "source_text": str(text_path), **extra})
            continue
        if do_fetch and check.get("url"):
            try:
                raw_text = _fetch_url_text(check["url"])
                details = services._quote_check(quote, raw_text)
                results.append({"id": ident, **details, "mode": "fetched", "url": check["url"], **extra})
            except Exception as exc:
                results.append(
                    {"id": ident, "status": "fetch_error", "url": check.get("url"), "error": str(exc), **extra}
                )
            continue
        results.append(
            {"id": ident, "status": "missing_source_text", "looked_in": [str(p) for p in candidates], **extra}
        )

    note = (
        "Verifies presence of cited fragment in source text. Does not discover sources, "
        "score source reputation, gather live news, or verify factual truth."
    )
    if do_fetch:
        note = "Local-text + network fetch mode. " + note
    summary = {
        "total_quotes": len(results),
        "present": sum(1 for r in results if r["status"] == "present"),
        "absent": sum(1 for r in results if r["status"] == "absent"),
        "missing_source_text": sum(1 for r in results if r["status"] == "missing_source_text"),
        "fetch_error": sum(1 for r in results if r["status"] == "fetch_error"),
        "from_supporting_quotes": sum(1 for r in results if r.get("claim_id")),
        "note": note,
    }
    if args.format == "json":
        print(json.dumps({"summary": summary, "results": results}, indent=2, ensure_ascii=False))
    else:
        print(f"quotes checked: {summary['total_quotes']}")
        print(f"  present: {summary['present']}")
        print(f"  absent: {summary['absent']}")
        print(f"  missing source text: {summary['missing_source_text']}")
        for r in results:
            tag = f" (claim {r['claim_id']})" if r.get("claim_id") else ""
            print(f"  - {r['id']}: {r['status']}{tag}")
        print(f"note: {summary['note']}")
    if args.strict and (summary["absent"] or summary["missing_source_text"] or summary["fetch_error"]):
        raise SystemExit(1)


def cmd_bench(args):
    """Run schema validation, evidence audit, and heuristic scoring across
    a directory of cases. Each case is a `<name>.brief.json` with optional
    sibling `<name>.evidence.json` and `<name>.audit.json`.

    Output: Markdown report (default) or JSON with --format json.
    No LLM calls; deterministic given the input files.
    """
    from agenda_intelligence.bench import (
        discover_cases,
        render_markdown,
        run_case,
        summarize,
        to_json,
    )

    root = Path(args.path)
    if not root.is_dir():
        raise SystemExit(f"Not a directory: {root}")
    cases = discover_cases(root)
    if not cases:
        raise SystemExit(f"No *.brief.json files found under {root}")

    results = [run_case(c["brief"], c["evidence"], c["audit"]) for c in cases]
    summary = summarize(results)

    if args.format == "json":
        print(json.dumps(to_json(results, summary), indent=2, ensure_ascii=False))
    else:
        print(render_markdown(results, summary))

    if args.min_score is not None and summary.get("mean_score") is not None:
        if summary["mean_score"] < args.min_score:
            print(
                f"FAIL: mean score {summary['mean_score']} below threshold {args.min_score}",
                file=sys.stderr,
            )
            raise SystemExit(2)
    if args.strict and summary.get("audit_orphan_total"):
        print(
            f"FAIL: {summary['audit_orphan_total']} orphan evidence_id ref(s) in claim-level audits",
            file=sys.stderr,
        )
        raise SystemExit(1)


def cmd_audit_claims(args):
    """Validate a claim-level evidence-audit JSON file against
    schemas/v1/evidence-audit.schema.json and emit a small
    summary: support-level distribution, orphan claim_ids, and
    unsupported_claims count.
    """
    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")

    schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / "evidence-audit.schema.json"
    if not schema_path.is_file():
        raise SystemExit("evidence-audit schema not bundled")
    schema = json.loads(schema_path.read_text())
    try:
        validate(data, schema)
    except ValidationError as e:
        print(f"ERROR: {e.message}", file=sys.stderr)
        raise SystemExit(1)

    claims = data.get("claims", [])
    evidence = data.get("evidence", [])
    evidence_ids = {e["evidence_id"] for e in evidence}
    levels: dict[str, int] = {}
    orphans: list[dict] = []
    for c in claims:
        levels[c["support_level"]] = levels.get(c["support_level"], 0) + 1
        missing = [eid for eid in c.get("evidence_ids", []) if eid not in evidence_ids]
        if missing:
            orphans.append({"claim_id": c["claim_id"], "missing_evidence_ids": missing})

    summary = {
        "valid": True,
        "claim_count": len(claims),
        "evidence_count": len(evidence),
        "support_levels": levels,
        "orphan_evidence_refs": orphans,
        "unsupported_claims_listed": len(data.get("unsupported_claims", [])),
        "note": "Claim-level evidence audit is schema-level only; does not verify factual truth.",
    }
    if args.format == "json":
        print(json.dumps(summary, indent=2, ensure_ascii=False))
    else:
        print(f"OK: evidence audit validates ({len(claims)} claims, {len(evidence)} evidence items)")
        for level, count in sorted(levels.items()):
            print(f"  support_level={level}: {count}")
        if orphans:
            print(f"WARN: {len(orphans)} claim(s) reference missing evidence_ids:", file=sys.stderr)
            for o in orphans:
                print(f"  - {o['claim_id']} -> {o['missing_evidence_ids']}", file=sys.stderr)
        if data.get("unsupported_claims"):
            print(f"  unsupported_claims listed: {len(data['unsupported_claims'])}")
    if args.strict and orphans:
        raise SystemExit(1)


def cmd_grounded_check(args):
    """Check whether a caller-supplied corpus lexically supports each claim.

    Reads a grounded-check request JSON file (claims + corpus texts, per
    schemas/v1/grounded-check-request.schema.json) and prints per-claim
    grounding status. Scope: claim-to-corpus consistency only — not "is the
    claim true?" and not "is the source reputable?".
    """
    from agenda_intelligence import services

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")

    result = services.grounded_check(data)
    if not result.get("valid"):
        for err in result.get("errors", []):
            print(f"ERROR: {err}", file=sys.stderr)
        raise SystemExit(1)

    response = result["response"]
    if args.format == "json":
        print(json.dumps(response, indent=2, ensure_ascii=False))
    else:
        print(
            f"grounding_signal={response['grounding_signal']} "
            f"({response['grounded_claim_count']} grounded, "
            f"{response['weakly_grounded_claim_count']} weak, "
            f"{response['ungrounded_claim_count']} ungrounded of {response['claim_count']} claims)"
        )
        for item in response["results"]:
            print(f"  {item['claim_id']}: {item['grounding_status']} (coverage={item['coverage']})")
        for action in response["owner_actions"]:
            print(f"ACTION: {action}", file=sys.stderr)
    if args.strict and response["ungrounded_claim_count"]:
        raise SystemExit(1)


def cmd_verify_claims(args):
    """Issue bounded factual verdicts from a structured evidence set."""
    from agenda_intelligence import services

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")
    result = services.verify_claims(data)
    if not result.get("valid"):
        for err in result.get("errors", []):
            print(f"ERROR: {err}", file=sys.stderr)
        raise SystemExit(1)
    response = result["response"]
    counts = response["counts"]
    if args.format == "json":
        print(json.dumps(response, indent=2, ensure_ascii=False))
    else:
        print(
            f"claim_verdicts={response['claim_count']} verified={counts['verified']} unresolved={counts['unresolved']}"
        )
        for item in response["results"]:
            print(f"  {item['claim_id']}: {item['verdict']} — {item['reasons'][0]}")
        if "readiness_screen" in response:
            print(f"  readiness_screen: {response['readiness_screen']['status']}")
    if args.strict and counts["verified"] != response["claim_count"]:
        raise SystemExit(1)


def cmd_discover(args):
    """Rank the corpus against every claim before the packet is checked.

    Accepts either an evidence-review manifest, whose sources are paths to local
    files, or an evidence packet with the source text inline. Exhaustive: every
    source is read and scanned for every claim, and no model is called.
    """
    from agenda_intelligence import services
    from agenda_intelligence.discovery import format_discovery_text
    from agenda_intelligence.evidence_review import (
        EvidenceReviewError,
        load_review_manifest,
    )

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"Invalid JSON: {exc}")
    if not isinstance(data, dict):
        raise SystemExit("Input must be a JSON object")

    # A manifest points at files; a packet carries the text. Discriminate on the
    # first source rather than asking the caller which one they brought.
    sources = data.get("sources") or []
    if sources and isinstance(sources[0], dict) and "path" in sources[0]:
        try:
            packet = load_review_manifest(path)
        except EvidenceReviewError as exc:
            raise SystemExit(str(exc))
    else:
        packet = data

    result = services.discover_evidence_sources(packet, limit=args.limit)
    if not result.get("valid"):
        for error in result.get("errors", []):
            print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)

    response = result["response"]
    if args.format == "json":
        print(json.dumps(response, indent=2, ensure_ascii=False))
    else:
        print(format_discovery_text(response, sources=packet.get("sources") or []))

    misfiled = sum(len(claim["declared_without_match"]) for claim in response["claims"])
    if args.strict and misfiled:
        print(f"ERROR: {misfiled} declared source(s) contain none of their claim's patterns", file=sys.stderr)
        raise SystemExit(1)


def cmd_decision_hashes(args):
    """Compute the request and action hashes that bind a readiness receipt.

    ADR 0025 requires an enforcing caller to derive these from its own copy of
    the request instead of echoing what `decision_check` returned; this is the
    command that lets it. Canonicalization is RFC 8785, matching the Worker.

    JCS does not normalize Unicode, so `--normalize nfc` is available for text
    that can reach the caller in more than one normal form. Both parties must
    make the same choice or the Gate answers `binding_mismatch`.
    """
    import unicodedata

    from agenda_intelligence.canonical import canonicalize, decision_request_hashes

    # "-" reads stdin: an enforcing caller usually holds the request in memory
    # and has no reason to put it on disk to hash it.
    if args.path == "-":
        raw = sys.stdin.read()
    else:
        path = Path(args.path)
        if not path.is_file():
            raise SystemExit(f"Not found: {path}")
        raw = path.read_text(encoding="utf-8")
    try:
        request = json.loads(raw)
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")
    if not isinstance(request, dict):
        raise SystemExit("Pre-action request must be a JSON object")

    if args.normalize != "none":
        form = args.normalize.upper()

        def normalized(value):
            if isinstance(value, str):
                return unicodedata.normalize(form, value)
            if isinstance(value, dict):
                return {unicodedata.normalize(form, str(k)): normalized(v) for k, v in value.items()}
            if isinstance(value, list):
                return [normalized(item) for item in value]
            return value

        request = normalized(request)

    hashes = decision_request_hashes(request)
    if args.format == "json":
        print(json.dumps(hashes, indent=2, ensure_ascii=False))
    else:
        print(f"expected_request_hash={hashes['request_hash']}")
        print(f"expected_action_hash={hashes['action_hash']}")
    if args.show_canonical:
        print(canonicalize(request), file=sys.stderr)


def cmd_validate_agent_card(args):
    """Static readiness lint of a published agent-card JSON file.

    Checks the AGENT_READINESS.md delegation-readiness checklist plus the
    statically checkable subset of a public registry conformance methodology.
    No endpoint probing, no cryptographic signature verification, no
    factual-truth verification; not a security audit or compliance advice.
    """
    from agenda_intelligence.agent_readiness import (
        evaluate_agent_card,
        format_report_text,
    )

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        card = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")
    if not isinstance(card, dict):
        raise SystemExit("Agent card lint expects a JSON object")

    report = evaluate_agent_card(card)
    if args.format == "json":
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(format_report_text(report))
    if args.strict and not report["summary"]["strict_ok"]:
        raise SystemExit(1)


def cmd_check_memo_quality(args):
    from agenda_intelligence.mcp_server import check_memo_quality

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        memo_json = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")
    if not isinstance(memo_json, dict):
        raise SystemExit("Memo quality check expects a JSON object")

    result = check_memo_quality(memo_json)
    if args.format == "json":
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        status = "OK" if result["ok"] else "FAIL"
        print(f"{status}: memo quality {'passes' if result['ok'] else 'fails'}")
        print(f"  schema_valid: {result['schema_valid']}")
        if result["passed"]:
            print("  passed:")
            for check in result["passed"]:
                print(f"    - {check}")
        if result["errors"]:
            print("  errors:")
            for error in result["errors"]:
                print(f"    - {error}")
        if result["schema_errors"]:
            print("  schema_errors:")
            for error in result["schema_errors"]:
                print(f"    - {error}")

    if not result["ok"]:
        raise SystemExit(1)


def cmd_memo_quality_bench(args):
    from agenda_intelligence.memo_quality_bench import (
        render_markdown,
        run_memo_quality_bench,
    )

    root = Path(args.path)
    if not root.is_dir():
        raise SystemExit(f"Not a directory: {root}")

    try:
        payload = run_memo_quality_bench(root)
    except ValueError as e:
        raise SystemExit(str(e))
    summary = payload["summary"]
    cases = payload["cases"]

    if args.format == "json":
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(render_markdown(cases, summary))

    if not summary["ok"]:
        raise SystemExit(1)


def cmd_weekly_delta_bench(args):
    from agenda_intelligence.weekly_delta_bench import (
        render_markdown,
        run_weekly_delta_bench,
    )

    root = Path(args.path)
    if not root.is_dir():
        raise SystemExit(f"Not a directory: {root}")

    try:
        payload = run_weekly_delta_bench(root)
    except ValueError as e:
        raise SystemExit(str(e))
    summary = payload["summary"]
    cases = payload["cases"]

    if args.format == "json":
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(render_markdown(cases, summary))

    if not summary["ok"]:
        raise SystemExit(1)


def cmd_deal_report(args):
    """Render a Middle Corridor deal-risk response as an evidence-readiness memo.

    Input is the structured response JSON (the contract emitted by the
    ``middle_corridor_deal_risk`` service / live A2A worker), either the raw
    response object or a ``{"response": {...}}`` service-result wrapper. This
    reformats the structured output; it is not advice, performs no factual-truth
    verification, and requires human review before any commercial action.
    """
    from agenda_intelligence import reporting

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")

    try:
        rendered = reporting.render_report(data, args.format)
    except RuntimeError as e:  # optional pdf extra not installed
        raise SystemExit(str(e))

    if isinstance(rendered, bytes):
        if not args.out:
            raise SystemExit("PDF output requires --out <file.pdf>.")
        Path(args.out).write_bytes(rendered)
        print(f"Wrote {args.out}")
    elif args.out:
        Path(args.out).write_text(rendered)
        print(f"Wrote {args.out}")
    else:
        print(rendered)


def cmd_weekly_delta(args):
    """Render a confidential weekly/status update into a decision-readiness delta.

    This is a deterministic scaffold: no LLM, no source discovery, no factual
    verification, and no legal/compliance/financial advice.
    """
    from agenda_intelligence import services

    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    text = path.read_text(encoding="utf-8")
    result = services.weekly_status_delta(
        text,
        category=args.category,
        project_alias=args.project_alias,
        decision_moment=args.decision_moment,
        source_type=args.source_type,
    )
    if result.get("error"):
        print(f"ERROR: {result['error']}", file=sys.stderr)
        raise SystemExit(1)

    if args.format == "json":
        rendered = json.dumps(result, indent=2, ensure_ascii=False)
    else:
        rendered = result["markdown"]

    if args.out:
        Path(args.out).write_text(rendered, encoding="utf-8")
        print(f"Wrote {args.out}")
    else:
        print(rendered)


def cmd_report(args):
    """Generate a concise Markdown report combining schema check + heuristic
    structure scoring for an agenda brief JSON file.

    The report does not verify factual truth — it summarizes form, evidence
    labeling, and decision-readiness signals, in line with the project's
    eval-layer positioning.
    """
    path = Path(args.path)
    if not path.is_file():
        raise SystemExit(f"Not found: {path}")
    try:
        data = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        raise SystemExit(f"Invalid JSON: {e}")

    schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / "agenda-brief.schema.json"
    schema = json.loads(schema_path.read_text())
    structure_ok = True
    structure_error = ""
    try:
        validate(data, schema)
    except ValidationError as e:
        structure_ok = False
        structure_error = e.message

    required_signals = ["bottom_line", "what_changed", "main_uncertainty", "watch_next"]
    present = [k for k in required_signals if data.get(k)]
    decision_signals = {
        "has_uncertainty": bool(data.get("main_uncertainty")),
        "has_watch_next": bool(data.get("watch_next")),
        "has_scenarios": bool(data.get("scenarios")),
        "has_affected_actors": bool(data.get("affected_actors")),
        "evidence_mode": data.get("evidence_mode") or "unspecified",
    }

    lines = [
        f"# Report: {path.name}",
        "",
        "## Structural validation",
        f"- schema: {'PASS' if structure_ok else 'FAIL'}",
    ]
    if not structure_ok:
        lines.append(f"- error: {structure_error}")
    lines += [
        "",
        "## Decision-readiness signals (heuristic)",
        f"- required fields present: {len(present)}/{len(required_signals)}",
        f"- evidence_mode: {decision_signals['evidence_mode']}",
        f"- has main_uncertainty: {decision_signals['has_uncertainty']}",
        f"- has watch_next: {decision_signals['has_watch_next']}",
        f"- has scenarios: {decision_signals['has_scenarios']}",
        f"- has affected_actors: {decision_signals['has_affected_actors']}",
        "",
        "## Notes",
        "- This report does not verify factual truth.",
        "- It summarizes structure, evidence labeling, and decision-readiness signals only.",
    ]
    print("\n".join(lines))
    if not structure_ok:
        raise SystemExit(1)


def cmd_fetch(args):
    """Legacy source-plan alias; brief evidence fetching is not implemented."""
    import json as _json

    if args.category:
        manifest = load_manifest()
        requirements = manifest.get("source_acquisition", {}).get("requirements", {})
        if args.category not in requirements:
            raise SystemExit(f"Unknown source category: {args.category}")
        rel_path = requirements[args.category]
        p = resources.files(PACKAGE_NAME) / "data" / rel_path
        if not p.is_file():
            raise SystemExit(f"Source requirements file not bundled: {rel_path}")
        data = _json.loads(p.read_text())
        print(_json.dumps(data, indent=2, ensure_ascii=False))
    elif args.brief:
        print("Fetching evidence for brief is not yet implemented.")
    else:
        raise SystemExit("Provide --category or --brief")


def render_mcp_config(client: str) -> str:
    if client == "codex":
        return "\n".join(
            [
                "[mcp_servers.agenda-intelligence]",
                'command = "agenda-intelligence-mcp"',
                "enabled = true",
                "startup_timeout_sec = 10",
                "tool_timeout_sec = 30",
            ]
        )

    server_config: dict[str, object] = {"command": "agenda-intelligence-mcp"}
    if client in {"claude-desktop", "cursor"}:
        server_config = {
            "type": "stdio",
            "command": "agenda-intelligence-mcp",
            "args": [],
            "env": {},
        }
    config = {"mcpServers": {"agenda-intelligence": server_config}}
    return json.dumps(config, indent=2)


def cmd_mcp_config(args):
    print(render_mcp_config(args.client))


def _doctor_check(name, ok, detail):
    return {"name": name, "ok": bool(ok), "detail": detail}


def _doctor_manifest_check():
    try:
        manifest = load_manifest()
        schema_path = resources.files(PACKAGE_NAME) / "data" / "schemas" / "v1" / "agent-manifest.schema.json"
        schema = json.loads(schema_path.read_text())
        validate(manifest, schema)
        return _doctor_check("packaged manifest", True, f"version={manifest.get('version')}")
    except Exception as exc:
        return _doctor_check("packaged manifest", False, str(exc))


def _doctor_mcp_config_checks():
    checks = []
    for client in ["generic", "claude-desktop", "cursor", "codex"]:
        try:
            if client == "codex":
                output = render_mcp_config(client)
                ok = "[mcp_servers.agenda-intelligence]" in output and 'command = "agenda-intelligence-mcp"' in output
            else:
                data = json.loads(render_mcp_config(client))
                ok = data["mcpServers"]["agenda-intelligence"]["command"] == "agenda-intelligence-mcp"
            checks.append(_doctor_check(f"mcp-config {client}", ok, "prints expected config"))
        except Exception as exc:
            checks.append(_doctor_check(f"mcp-config {client}", False, str(exc)))
    return checks


def _doctor_command_check(command):
    parts = shlex.split(command)
    if not parts:
        return _doctor_check("mcp command", False, "empty command")
    executable = parts[0]
    if shutil.which(executable) is None:
        return _doctor_check("mcp command", False, f"{executable} not found on PATH")
    return _doctor_check("mcp command", True, command)


def _doctor_mcp_tools_check(command):
    expected_tools = {
        "validate_brief",
        "validate_evidence",
        "get_protocol",
        "list_lenses",
        "get_lens",
        "list_source_categories",
        "source_plan",
        "source_coverage",
        "audit_claims",
        "score_output",
        "verify_quotes",
        "check_memo_quality",
    }
    # Probes the way a 2026-07-28 client does: discover first, then list, with the
    # protocol version stated per request instead of negotiated in a handshake.
    request_meta = {
        "_meta": {
            "io.modelcontextprotocol/protocolVersion": mcp_stdio.PROTOCOL_VERSION,
            "io.modelcontextprotocol/clientInfo": {"name": "doctor", "version": __version__},
        }
    }
    requests = [
        {"jsonrpc": "2.0", "id": 1, "method": "server/discover", "params": request_meta},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": request_meta},
    ]
    stdin = "\n".join(json.dumps(request) for request in requests) + "\n"
    try:
        result = subprocess.run(
            shlex.split(command),
            input=stdin,
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )
    except Exception as exc:
        return _doctor_check("mcp tools/list", False, str(exc))
    if result.returncode != 0:
        return _doctor_check("mcp tools/list", False, result.stderr.strip() or f"exit={result.returncode}")
    try:
        responses = [json.loads(line) for line in result.stdout.splitlines() if line.strip()]
        tools = {tool["name"] for tool in responses[-1]["result"]["tools"]}
    except Exception as exc:
        return _doctor_check("mcp tools/list", False, f"invalid MCP response: {exc}")
    missing = sorted(expected_tools - tools)
    if missing:
        return _doctor_check("mcp tools/list", False, f"missing tools: {', '.join(missing)}")
    return _doctor_check("mcp tools/list", True, f"{len(tools)} tools available")


def cmd_doctor(args):
    checks = [
        _doctor_check("package version", True, __version__),
        _doctor_manifest_check(),
        *_doctor_mcp_config_checks(),
        _doctor_command_check(args.mcp_command),
        _doctor_mcp_tools_check(args.mcp_command),
    ]
    ok = all(check["ok"] for check in checks)
    payload = {"ok": ok, "version": __version__, "checks": checks}
    if args.json:
        print(json.dumps(payload, indent=2))
    else:
        print(f"Agenda Intelligence doctor: {'OK' if ok else 'ISSUES FOUND'}")
        for check in checks:
            marker = "OK" if check["ok"] else "FAIL"
            print(f"[{marker}] {check['name']}: {check['detail']}")
    if not ok and args.strict:
        raise SystemExit(1)


def cmd_check_tx(args):
    from agenda_intelligence.agent_financial_guard import AgentFinancialGuard

    guard = AgentFinancialGuard()
    prefer_remote = getattr(args, "remote", False)
    verdict = guard.check_transaction(
        recipient_address=args.recipient,
        amount_usd=args.amount,
        network=args.network,
        calldata=args.calldata,
        asset=args.asset,
        intent=args.intent,
        prefer_remote=prefer_remote,
    )
    if args.format == "json":
        print(
            json.dumps(
                {
                    "decision": verdict.decision,
                    "status": verdict.status,
                    "score": verdict.score,
                    "checks": verdict.checks,
                    "violations": verdict.violations,
                    "execution_advisory": verdict.execution_advisory,
                    "raw": verdict.raw,
                },
                indent=2,
            )
        )
    else:
        status_icon = "ALLOW" if verdict.is_allowed else ("REJECT" if verdict.is_rejected else "REVIEW")
        print(f"AgentFinancialGuard [{status_icon}] (Risk Score: {verdict.score}/100)")
        print(f"  Recipient: {args.recipient}")
        print(f"  Amount:    {args.amount} {args.asset} on {args.network}")
        if verdict.violations:
            print("  Violations:")
            for v in verdict.violations:
                print(f"    - {v}")
        if verdict.execution_advisory:
            print(f"  Advisory:  {verdict.execution_advisory}")

    if verdict.is_blocked:
        raise SystemExit(2)
    elif verdict.requires_human_approval:
        raise SystemExit(1)


def cmd_arbitrate(args):
    from agenda_intelligence.m2m_escrow_arbiter import M2MEscrowArbiter

    p = Path(args.path)
    if not p.is_file():
        raise SystemExit(f"File not found: {args.path}")
    payload = json.loads(p.read_text(encoding="utf-8"))

    arbiter = M2MEscrowArbiter()
    prefer_remote = getattr(args, "remote", False)
    ruling = arbiter.evaluate_dispute(payload, prefer_remote=prefer_remote)

    if args.format == "json":
        print(
            json.dumps(
                {
                    "ruling": ruling.ruling,
                    "status": ruling.status,
                    "score": ruling.score,
                    "escrow_id": ruling.escrow_id,
                    "payout_breakdown": {
                        "total_escrow_usd": ruling.payout.total_escrow_usd,
                        "seller_payout_usd": ruling.payout.seller_payout_usd,
                        "buyer_refund_usd": ruling.payout.buyer_refund_usd,
                        "arbiter_fee_usd": ruling.payout.arbiter_fee_usd,
                    },
                    "checks": ruling.checks,
                    "violations": ruling.violations,
                    "execution_advisory": ruling.execution_advisory,
                    "vizier_clearance_receipt": ruling.vizier_clearance_receipt,
                },
                indent=2,
            )
        )
    else:
        print(f"M2M Escrow Ruling: [{ruling.ruling}] (Score: {ruling.score}/100)")
        print(f"  Escrow ID:     {ruling.escrow_id}")
        print(f"  Total Escrow:  ${ruling.payout.total_escrow_usd:.2f}")
        print(f"  Seller Payout: ${ruling.payout.seller_payout_usd:.2f}")
        print(f"  Buyer Refund:  ${ruling.payout.buyer_refund_usd:.2f}")
        print(f"  Arbiter Fee:   ${ruling.payout.arbiter_fee_usd:.2f}")
        if ruling.violations:
            print("  Violations:")
            for v in ruling.violations:
                print(f"    - {v}")
        if ruling.execution_advisory:
            print(f"  Advisory:      {ruling.execution_advisory}")


def main():
    parser = argparse.ArgumentParser(prog="agenda-intelligence", description="Agenda-Intelligence.md helper CLI")
    parser.add_argument("--version", action="version", version=f"%(prog)s {__version__}")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("manifest", help="Print agent-manifest.json").set_defaults(func=cmd_manifest)
    # check: evidence-packet preflight, with legacy agenda-brief auto-detection
    p = sub.add_parser("check", help="Preflight an evidence packet; agenda briefs keep legacy validation behavior")
    p.add_argument("path", help="Evidence-packet or legacy agenda-brief JSON file")
    p.add_argument("--format", choices=["text", "json", "sarif"], default="text")
    p.add_argument("--out", help="Write JSON or SARIF output to this file instead of stdout")
    p.add_argument("--strict", action="store_true", help="Exit 1 unless every packet claim is complete")
    p.set_defaults(func=cmd_check)
    p = sub.add_parser(
        "check-source-freshness",
        help="Re-fetch evidence-packet source URLs and report sources whose supplied text changed (network)",
    )
    p.add_argument("path", help="Evidence-packet JSON file; sources need a url to be checked")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 unless every source is fetched and unchanged")
    p.add_argument(
        "--whole-text",
        action="store_true",
        help="Compare each source's whole supplied text instead of only the passages claims quote",
    )
    p.set_defaults(func=cmd_check_source_freshness)
    # review: local document adapter over the stable evidence-packet contract
    p = sub.add_parser(
        "review",
        help="Review explicit claims against local UTF-8, Markdown, DOCX, or PDF sources",
    )
    p.add_argument("path", help="Evidence review manifest JSON file")
    p.add_argument("--format", choices=["markdown", "json", "html"], default="markdown")
    p.add_argument("--out", help="Write output to this file instead of stdout")
    p.add_argument("--strict", action="store_true", help="Exit 1 unless every packet claim is complete")
    p.set_defaults(func=cmd_review)
    p = sub.add_parser("review-answer", help="Review an inline-cited RAG answer and supplied source texts locally")
    p.add_argument("path", help="JSON with answer and sources; see docs/integrations/rag-output.md")
    p.add_argument("--format", choices=["markdown", "json"], default="markdown")
    p.add_argument("--out", help="Write output to this file instead of stdout")
    p.add_argument(
        "--strict", action="store_true", help="Exit 1 if revision is required; human review remains necessary"
    )
    p.set_defaults(func=cmd_review_answer)
    p = sub.add_parser("review-revision", help="Compare original and revised evidence packets for human review")
    p.add_argument("original", help="Original evidence-audit packet JSON")
    p.add_argument("revised", help="Caller-authored revised evidence-audit packet JSON")
    p.add_argument("--format", choices=["markdown", "json"], default="markdown")
    p.add_argument("--out", help="Write a private reviewer handoff without changing either input")
    p.add_argument("--strict", action="store_true", help="Exit 1 for remaining findings or changed claim/source scope")
    p.set_defaults(func=cmd_review_revision)
    # repair-prompt: generate agent self-correction instructions from an evidence packet
    p = sub.add_parser(
        "repair-prompt",
        help="Generate structured self-correction instructions for an LLM agent from an evidence packet",
    )
    p.add_argument("path", help="Evidence packet request JSON file")
    p.add_argument("--out", help="Write prompt to this file instead of stdout")
    p.set_defaults(func=cmd_repair_prompt)
    # audit (alias of validate-evidence)
    p = sub.add_parser("audit", help="Audit an evidence pack (alias of validate-evidence)")
    p.add_argument("path")
    p.set_defaults(func=cmd_validate_evidence)
    # report
    p = sub.add_parser("report", help="Generate a Markdown report from a brief")
    p.add_argument("path")
    p.set_defaults(func=cmd_report)
    # deal-report — render a vertical-worker deal-risk response as a memo
    p = sub.add_parser("deal-report", help="Render a Middle Corridor deal-risk response as a memo (md/html/pdf)")
    p.add_argument("path", help="Path to the deal-risk response JSON")
    p.add_argument("--format", choices=["md", "html", "pdf"], default="md", help="Output format (default: md)")
    p.add_argument("--out", help="Write to this file instead of stdout (required for pdf)")
    p.set_defaults(func=cmd_deal_report)
    # weekly-delta — render a confidential weekly/status note as a readiness packet
    p = sub.add_parser(
        "weekly-delta",
        help="Render a weekly/status note into a confidential decision-readiness delta",
    )
    p.add_argument("path", help="Markdown/text status note")
    p.add_argument(
        "--category",
        default="ai-infrastructure-bankability",
        help="Source category (default: ai-infrastructure-bankability)",
    )
    p.add_argument("--project-alias", default="ProjectCo", help="Alias to use in output")
    p.add_argument("--decision-moment", default="committee review", help="Decision moment being prepared")
    p.add_argument("--source-type", default="weekly status", help="Input source type label")
    p.add_argument("--format", choices=["md", "json"], default="md")
    p.add_argument("--out", help="Write output to this file instead of stdout")
    p.set_defaults(func=cmd_weekly_delta)
    # eval (alias of score)
    p = sub.add_parser("eval", help="Run the eval/scoring rubric (alias of score)")
    p.add_argument("path", nargs="?")
    p.set_defaults(func=cmd_score)
    # list-lenses
    p = sub.add_parser("list-lenses", help="List available lenses")
    p.add_argument("--type", choices=["regional", "sector"])
    p.set_defaults(func=cmd_list_lenses)
    # get-lens
    p = sub.add_parser("get-lens", help="Print a lens by type/id")
    p.add_argument("type", choices=["regional", "sector"])
    p.add_argument("id")
    p.set_defaults(func=cmd_get_lens)
    # get-protocol
    p = sub.add_parser("get-protocol", help="Print entrypoint or base protocol")
    p.add_argument("name")
    p.set_defaults(func=cmd_get_protocol)
    # validate-brief
    p = sub.add_parser("validate-brief", help="Validate a JSON agenda brief")
    p.add_argument("path")
    p.set_defaults(func=cmd_validate_brief)
    # validate-evidence
    p = sub.add_parser("validate-evidence", help="Validate an evidence pack JSON file")
    p.add_argument("path")
    p.set_defaults(func=cmd_validate_evidence)
    # validate-manifest
    p = sub.add_parser("validate-manifest", help="Validate manifest JSON")
    p.set_defaults(func=cmd_validate_manifest)
    # source-types
    p = sub.add_parser("source-types", help="Print source taxonomy")
    p.set_defaults(func=cmd_source_types)
    # list-source-packs
    p = sub.add_parser("list-source-packs", help="List source requirement packs")
    p.set_defaults(func=cmd_list_source_packs)
    # source-categories
    p = sub.add_parser("source-categories", help="List source requirement categories")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_source_categories)
    # source-plan
    p = sub.add_parser("source-plan", help="Print source requirements for a category")
    p.add_argument("category")
    p.set_defaults(func=cmd_source_plan)
    # source-coverage
    p = sub.add_parser(
        "source-coverage",
        help="Diagnose evidence-pack coverage against category source requirements",
    )
    p.add_argument("path", help="Evidence pack JSON file")
    p.add_argument("--category", help="Source category, e.g. sanctions. Defaults to evidence_json.source_category")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 when required source coverage is missing")
    p.set_defaults(func=cmd_source_coverage)
    # score
    p = sub.add_parser("score", help="Score a JSON brief or run the before/after eval harness")
    p.add_argument("path", nargs="?")
    p.add_argument("--evidence", help="Optional evidence-pack JSON for brief scoring")
    p.add_argument("--format", choices=["text", "json"], default="text", help="Output format for JSON-brief scoring")
    p.add_argument("--min-score", type=int, help="Exit with code 2 if total score is below this threshold")
    p.set_defaults(func=cmd_score)
    # audit-claims: claim-level evidence audit
    p = sub.add_parser(
        "audit-claims",
        help="Validate a claim-level evidence-audit JSON file",
    )
    p.add_argument("path")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 on orphan evidence_id refs")
    p.set_defaults(func=cmd_audit_claims)
    # validate-agent-card: static readiness lint of a published agent card
    p = sub.add_parser(
        "validate-agent-card",
        help="Static readiness lint of an agent-card JSON (no probing, no signature verification)",
    )
    p.add_argument("path", help="Agent card JSON file (e.g. a saved /.well-known/agent-card.json)")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 on any preflight or readiness gap")
    p.set_defaults(func=cmd_validate_agent_card)
    # check-memo-quality: post-hoc quality guard for Agenda memo JSON
    p = sub.add_parser(
        "check-memo-quality",
        help="Check a memo JSON against post-hoc evidence-readiness quality guardrails",
    )
    p.add_argument("path")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_check_memo_quality)
    # memo-quality-bench: batch guard for golden/failure memo-quality fixtures
    p = sub.add_parser(
        "memo-quality-bench",
        help="Run memo-quality golden/failure fixtures as a deterministic quality gate",
    )
    p.add_argument("path", help="Directory containing golden/*.json and failure/*.json memo fixtures")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_memo_quality_bench)
    # weekly-delta-bench: batch guard for confidential weekly/status fixtures
    p = sub.add_parser(
        "weekly-delta-bench",
        help="Run weekly-delta golden/failure fixtures as a deterministic confidential-workflow gate",
    )
    p.add_argument("path", help="Directory containing golden/*.md and failure/*.md weekly/status fixtures")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_weekly_delta_bench)
    # bench
    p = sub.add_parser(
        "bench",
        help="Run validate + audit + score across a directory of *.brief.json cases",
    )
    p.add_argument("path", help="Directory containing <name>.brief.json [+ .evidence.json, .audit.json]")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--min-score", type=int, help="Exit 2 if mean score below this threshold")
    p.add_argument("--strict", action="store_true", help="Exit 1 on any audit orphan ref")
    p.set_defaults(func=cmd_bench)
    # verify-quotes
    p = sub.add_parser(
        "verify-quotes",
        help="Check cited quote presence in local or fetched text; does not verify factual truth",
    )
    p.add_argument("path", help="Evidence pack JSON file with optional 'quote' fields per source")
    p.add_argument(
        "--texts-dir",
        help="Directory with <evidence_id>.txt source texts (default: <pack_dir>/evidence_text)",
    )
    p.add_argument(
        "--fetch",
        action="store_true",
        help="Fetch already-specified source URLs for quotes without local text (outbound HTTP; no source discovery)",
    )
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument(
        "--strict",
        action="store_true",
        help="Exit 1 on any absent, missing source text, or fetch error",
    )
    p.set_defaults(func=cmd_verify_quotes)
    # grounded-check
    p = sub.add_parser(
        "grounded-check",
        help="Check claim-to-corpus lexical grounding for supplied source texts; does not verify factual truth",
    )
    p.add_argument("path", help="Grounded-check request JSON file (claims + corpus texts)")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 if any claim is ungrounded")
    p.set_defaults(func=cmd_grounded_check)
    # verify-claims
    p = sub.add_parser(
        "verify-claims",
        help="Issue bounded factual verdicts from supplied evidence; no source discovery",
    )
    p.add_argument("path", help="Claim verification request JSON file")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--strict", action="store_true", help="Exit 1 unless every claim is verified")
    p.set_defaults(func=cmd_verify_claims)
    # discover – exhaustive candidate discovery before the packet is checked
    p = sub.add_parser(
        "discover",
        help="Rank every source against every claim; reports candidates, never verdicts",
    )
    p.add_argument("path", help="Evidence review manifest or evidence packet JSON file")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument("--limit", type=int, default=5, help="Candidates kept per claim (default: 5)")
    p.add_argument(
        "--strict",
        action="store_true",
        help="Exit 1 if a claim cites a source containing none of its patterns",
    )
    p.set_defaults(func=cmd_discover)
    # decision-hashes – the caller's half of the signed readiness Gate (ADR 0025)
    p = sub.add_parser(
        "decision-hashes",
        help="Compute expected_request_hash / expected_action_hash for decision_verify (RFC 8785)",
    )
    p.add_argument("path", help="Pre-action check request JSON file, or - for stdin")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.add_argument(
        "--normalize",
        choices=["none", "nfc", "nfd"],
        default="none",
        help="Unicode normal form to apply before hashing; JCS does not normalize text (default: none)",
    )
    p.add_argument("--show-canonical", action="store_true", help="Print the canonical JSON to stderr")
    p.set_defaults(func=cmd_decision_hashes)
    # start – guided workflow for new analysis
    p = sub.add_parser("start", help="Guided start for a new agenda analysis")
    p.add_argument("category", help="Source category (e.g., conflict-security)")
    p.set_defaults(func=cmd_start)
    # memory search – fuzzy search in analysis‑bank
    p = sub.add_parser("memory-search", help="Search compact descriptors in analysis‑bank")
    p.add_argument("query", help="Search query string")
    p.add_argument(
        "--include-inactive",
        action="store_true",
        help="Include stale, superseded, rejected, or date-expired lessons in results",
    )
    p.set_defaults(func=cmd_memory_search)
    # memory lint – lifecycle and packaged-memory validation
    p = sub.add_parser("memory-lint", help="Validate AnalysisBank lifecycle metadata and index sync")
    p.add_argument("path", nargs="?", help="AnalysisBank directory; defaults to repo source or packaged mirror")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_memory_lint)
    # memory search bench – deterministic retrieval-quality fixture check
    p = sub.add_parser("memory-search-bench", help="Evaluate AnalysisBank retrieval quality against a fixture manifest")
    p.add_argument("manifest", help="Retrieval fixture manifest JSON")
    p.add_argument("--bank", help="AnalysisBank directory; defaults to repo source or packaged mirror")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_memory_search_bench)
    # memory applicability bench – deterministic apply/do-not-apply fixture check
    p = sub.add_parser(
        "memory-applicability-bench",
        help="Evaluate AnalysisBank lesson applicability against positive and negative contexts",
    )
    p.add_argument("manifest", help="Applicability fixture manifest JSON")
    p.add_argument("--bank", help="AnalysisBank directory; defaults to repo source or packaged mirror")
    p.add_argument("--format", choices=["text", "json"], default="text")
    p.set_defaults(func=cmd_memory_applicability_bench)
    # fetch – legacy alias for source-plan; brief evidence fetching is not implemented.
    p = sub.add_parser("fetch", help="Print source plan for a category; brief evidence fetching is not implemented")
    p.add_argument("--category", help="Source category to print (e.g., technology-ai)")
    p.add_argument("--brief", help="Short brief text to analyze")
    p.set_defaults(func=cmd_fetch)
    # mcp-config – print a copy-pasteable local MCP client config
    p = sub.add_parser("mcp-config", help="Print MCP stdio client configuration")
    p.add_argument(
        "--client",
        choices=["generic", "claude-desktop", "cursor", "codex"],
        default="generic",
        help="Client config format to print",
    )
    p.set_defaults(func=cmd_mcp_config)
    # doctor – local install and MCP self-diagnosis
    p = sub.add_parser("doctor", help="Check local package, MCP config, and MCP tool availability")
    p.add_argument("--json", action="store_true", help="Print machine-readable JSON")
    p.add_argument(
        "--mcp-command",
        default="agenda-intelligence-mcp",
        help="MCP server command to test",
    )
    p.add_argument("--strict", action="store_true", help="Exit non-zero when any check fails")
    p.set_defaults(func=cmd_doctor)
    # check-tx – pre-sign transaction firewall for autonomous agent wallets
    p = sub.add_parser(
        "check-tx",
        help="Pre-sign transaction firewall check against OFAC, drainers, and budget limits",
    )
    p.add_argument("--recipient", required=True, help="Target recipient wallet or contract address")
    p.add_argument("--amount", type=float, required=True, help="Transaction amount in USD")
    p.add_argument("--network", default="base", help="Network/chain identifier (default: base)")
    p.add_argument("--asset", default="USDC", help="Asset token symbol (default: USDC)")
    p.add_argument("--calldata", default="0x", help="Hex calldata if interacting with smart contract (default: 0x)")
    p.add_argument(
        "--intent",
        default="CLI transaction execution",
        help="Natural language intent/prompt for the transaction",
    )
    p.add_argument("--format", choices=["text", "json"], default="text", help="Output format (default: text)")
    p.add_argument(
        "--remote",
        action="store_true",
        help="Query Cloudflare Edge worker directly instead of local rules",
    )
    p.set_defaults(func=cmd_check_tx)
    # arbitrate – autonomous B2B deal dispute resolution and payout allocation
    p = sub.add_parser(
        "arbitrate",
        help="Evaluate an M2M escrow dispute JSON and calculate deterministic payout",
    )
    p.add_argument("path", help="Path to dispute request JSON matching m2m-escrow-arbiter schema")
    p.add_argument("--format", choices=["text", "json"], default="text", help="Output format (default: text)")
    p.add_argument(
        "--remote",
        action="store_true",
        help="Query Cloudflare Edge worker directly instead of local rules",
    )
    p.set_defaults(func=cmd_arbitrate)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
