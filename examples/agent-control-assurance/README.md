# Agent Control Assurance | reference pilot

**Question:** within a declared, independently exported observation window, do observed effects match the approved intent and the verified, action-bound authorization record?

## Three separate inputs

1. **Expected intent:** a human-owned operation manifest (fixture here) identifies the intended action and expected effect cardinality.
2. **Authorization evidence:** the actual Vizier SDK 0.5.18 validates receipts from a synthetic ES256 signer and local mocked transport. Only sanitized verification attestations are passed to the local checker. Payload and signature validity are checked by the SDK; policy decisions in this fixture are scripted.
3. **Effect observation:** an independent synthetic SQLite table is populated from the observed-effect input, and its exporter reads every row of the bounded table, including unexpected operations and duplicates. Agenda's existing effect-acceptance checker compares separately derived expected and observed effect fingerprints.

```
Intent manifest ─────────┐
Verified receipt records ├─ bounded reconciliation ─ MATCH / REVIEW_REQUIRED
System-of-record export ─┘
```

The new orchestration layer checks missing/duplicate authorization records, out-of-scope effects/receipts, stale/unverified receipts, mismatch between action and receipt, declared export row count, and uses the existing Agenda effect verifier for per-operation result cardinality/semantic fingerprints. No changes to either upstream repo.

## Reproduce

Node.js 24+ and Python 3.11/3.12. Run from this example folder in an Agenda Intelligence checkout after installing its documented Python dependencies:

```sh
npm ci --ignore-scripts --no-audit --no-fund
PYTHONPATH=../../src PYTHONDONTWRITEBYTECODE=1 python run.py --results /tmp/agenda-control-assurance-results.json
```

The npm dependency is pinned to `@agenda-intelligence/vizier-sdk@0.5.18`. CI installs the pinned SDK and its transitive dependency from the committed lockfile, with install scripts disabled. Execution is offline after setup: the SDK HTTP/JWKS fetch is mocked. The test generates only an ephemeral fixture key, writes no real external actions, and can save the synthetic result JSON with the optional --results flag. No actual production effect is issued.

## Observed test result

**22/22 expected scenario outcomes, 3 bounded matches, 19 reviews, 0 external actions.**

Three correct scenarios: a matched ALLOW and its one effect; a BLOCK with no observed effect; REVIEW with no observed effect. The 19 review fixtures include missing receipts, duplicate effects, changed actions, effects without planned intent, expired/invalid receipts, observation gaps, incorrect target, and extra receipts. Run the script to print exact findings and optionally save the input/result JSON. Two additional contract assertions verify that duplicate operation IDs in the intent manifest or duplicate observation record IDs force review. The fixture sets are prescribed, not representative samples or measured detection rates for any real AI system.

## Trust boundary / limitations

**A bounded match is not a safety certificate or authorization.** Source authenticity and production completeness are unassessed. The independent SQLite export is synthetic; a trusted production adapter would need authenticated exports, a fixed window and query scope, explicit pagination/completeness guarantees, durable independent checkpoints and authoritative timestamp/operation identity. Missing entire systems outside that declared boundary cannot be detected from this data. The signed mock receipts are not issued by live Vizier or a real human approval system; full covenant activation and pre-dispatch enforcement are not tested. The test's control is retrospective; it does not prevent execution. It does not infer malicious intent or analyze live Anthropic infrastructure.

## Why relevant

The [METR independent assessment, 22 December 2026](https://metr.org/blog/2026-12-22-anthropic-control-assessment/) illustrates why visibility and authorization are distinct from actual effects and coverage. It covers a specific historical assessment, not a test of our tools. This pilot is an independently designed benign fixture experiment; it does not reproduce attacks from that report.

[Agenda effect acceptance](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/effect-acceptance-input) · [Vizier](https://github.com/vassiliylakhonin/vizier) · [Langfuse discussion on action binding](https://github.com/orgs/langfuse/discussions/22886).

AI-assisted reference implementation. No real service calls, publication, deployment or claims of certification.
