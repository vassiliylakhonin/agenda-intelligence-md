# Local evidence review

`agenda-intelligence review` loads caller-selected local source files, converts
them to the stable evidence-packet request, runs `check_evidence_packet`, and
renders a reviewer-facing Markdown or JSON result.

It removes source-text copying from the command-line workflow. It does not
extract claims from free prose, retrieve sources, assess source authority, or
verify factual truth.

## Input contract

The manifest follows
[`evidence-review-request.schema.json`](../schemas/v1/evidence-review-request.schema.json).
Claims remain explicit. Each source uses a path relative to the manifest:

```json
{
  "packet_id": "board-review",
  "topic": "Board decision review",
  "claims": [
    {
      "claim_id": "c1",
      "text": "The board approved the project.",
      "source_ids": ["decision"]
    }
  ],
  "sources": [
    {
      "source_id": "decision",
      "title": "Board minutes",
      "path": "sources/board-minutes.docx"
    }
  ]
}
```

An agent can build this manifest after applying the packaged `source-ingest`
skill to the supplied report and sources. Claim extraction is a natural-language
task, so this adapter does not replace it with regular expressions or paragraph
splitting.

## Run

From the manifest directory or any other working directory:

```bash
agenda-intelligence review /path/to/manifest.json --out review.md --strict
agenda-intelligence review /path/to/manifest.json --format json
```

`--strict` exits non-zero unless every claim is `packet_complete`. Markdown
output contains the claim matrix, reviewer actions, source inventory, and
limitations. JSON output uses the existing evidence-packet response contract.
Neither Markdown nor JSON repeats the source text. HTML is a standalone
reviewer view that includes source excerpts; keep it private by default.

## Deliver a report and audit record together

Generate a readable report for the reviewer and retain the machine-readable
response as an audit sidecar. Use the same manifest and unchanged local sources
for both commands:

```bash
agenda-intelligence review examples/evidence-review/manifest.json --format markdown --out review.md
agenda-intelligence review examples/evidence-review/manifest.json --format json --out audit.json
```

The Markdown groups claims, source inventory, and reviewer actions. In the JSON,
use the claim ID to locate a finding, then consult its supplied source IDs,
issue codes, and matching source offsets when available. Offsets refer to the
extracted text, not PDF pages or file byte positions. Coverage refers only to
the evidence supplied to this run; missing sources are not retrieved. A
`source_review_required` result means a reviewer should resolve the flagged
claims before using them, not that the claims are necessarily false.

The audit is a separate deliverable, not an approval or a snapshot of the
underlying documents. Do not edit the inputs between commands. Review both
files before sharing: claims and source metadata may be sensitive even
without source excerpts. Use HTML only when recipients are allowed to see
embedded passages, including those hidden until a claim is opened. For CI, add `--strict` to the final command to
write the audit record before returning a nonzero status for review findings.

## Supported local files

| Format | Support | Notes |
|---|---|---|
| UTF-8 text, Markdown, RST, CSV, JSON | Built in | Read as text |
| DOCX | Built in | Extracts paragraph and table text from `word/document.xml` |
| PDF | Optional | Install `agenda-intelligence-md[documents]`; extraction quality depends on the PDF text layer |

Source paths must stay inside the manifest directory. Each source is limited to
20 MiB, extracted text to 2,000,000 characters, and PDF input to 500 pages.
These bounds limit accidental resource exhaustion; they are not a malware scan.

## Data handling

The adapter reads local files and calls the local deterministic service. It does
not send source content to a model, API, or network service. The service remains
stateless and does not store the manifest, source text, or result. `--out` writes
only the requested result file.

## Review boundary

- Unicode tokenization covers whitespace-delimited scripts, including Cyrillic
  and Arabic regression cases.
- Common negation cues are checked in English, Russian, and Arabic.
- Morphology, translation, paraphrase entailment, reversed semantic roles,
  source authority, and factual truth remain outside the deterministic check.
- Human review is required for every result, including `packet_complete`.
