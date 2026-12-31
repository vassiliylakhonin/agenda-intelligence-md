<!-- mcp-name: io.github.vassiliylakhonin/agenda-intelligence-md -->

# Agenda Intelligence MD

**AI report acceptance preflight: find missing evidence, altered quotes and mismatched numbers before handoff.**

[**Try the one-claim evidence check**](https://output-verification.agendamcp.dpdns.org/?utm_source=github&utm_medium=referral&utm_campaign=mcp_catalog_readme#one-claim-review) · [**Browse Agenda**](https://agendamcp.dpdns.org/overview) · [**Run locally**](#first-run) · [**Read the Aktau case**](https://agendamcp.dpdns.org/research/aktau-port-financing)

Give it claims and the source excerpts behind them. It flags unresolved references, quotes that don't appear in the source, and numbers the supplied text doesn't support.

> **Fictional example:** A source says **120 documents**. The AI answer says **900**. The checker flags `900` and returns `source_review_required`. It checks the supplied evidence, not whether the source itself is true.

**Core checks run locally. No model API key, account, or network needed after installation.**

**Run the actual hosted citation-check logic offline (Node 20+, repository checkout, no npm install).** In a fictional donor report, 120 participants disagree with the supplied excerpt (102). The local script returns `hold_for_repair` (exit 2); after a matching excerpt/number, `hold_for_human_review` (exit 3). Both prevent automatic release.

```sh
node examples/output-verification/acceptance-check.mjs --example
```

[Reproduce the decision with your own local JSON](examples/output-verification/#local-report-acceptance-preflight) · [Read the synthetic case and recorded JSON/CSV](https://agendamcp.dpdns.org/research/donor-report-evidence-check). No account, wallet, model calls or evidence upload for this local route. This checks supplied evidence structure and numeric consistency, not semantic entailment, factual truth or authorization.

**[Numbers in the wrong scope (offline synthetic replay)](examples/output-verification/scope-decoy-audit/README.md).** First review the report text and citations; then compare explicitly mapped metric, period, scope and unit rows when a figure must belong to the right record. In this fixed 12-case fixture the text preflight flagged five of ten decoys, while the existing structured workflow flagged all ten; two valid mapped controls matched. This is not semantic extraction or general accuracy. Both steps require human review, not release authorization.

**[CSV-to-JSON delivery handoff (offline synthetic example)](examples/output-verification/csv-json-handoff/README.md).** Compare supplied files under an explicit toy field contract, then review claims about that check with Output Verification. The local preflight catches missing, duplicate or changed records; the hosted evidence gate does not ingest or compare CSV and JSON documents. Human review remains required; neither check authorizes release.

[**Replay the AI Agent Evidence Lab**](https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab) · [**Get the evaluation fixtures**](https://huggingface.co/datasets/vassiliylakhonin/ai-evidence-evaluation-fixtures)

Browse recorded results for 24 synthetic regression fixtures. The Space is a replay, not a live evaluation or authorization service.

### Independent paid REST tests on Base

Two independent evaluators each paid 0.01 USDC for the hosted [Output Verification REST endpoint](https://output-verification.agendamcp.dpdns.org/v1/agent-output/verification). Both received HTTP 200 (26 December 2026, Almaty time).

| Independent evaluator | Observed result | On-chain receipt |
| --- | --- | --- |
| [ResolveBots](https://resolvebots.com/x402-trust-index/resources/paid-vassiliy-lakhonin-agent-output-verification) | 86/100, paid output observed, 25 Dec 22:07 UTC | [Base receipt](https://basescan.org/tx/0xb65484032cb00183d3bbb87d52751affe857647d8313c99d28e6b785ae111f2d) |
| [Vet402](https://vet402.com/observatory/e/71bbb032-07ee-455b-8846-f46a6127d603) | Latest test delivered, HTTP 200, 26 Dec 00:01 UTC | [Base receipt](https://basescan.org/tx/0x663466923aa26e2642a1aeda3c71ba5ebe21fd7ee3b8e9d7066809e25e49a4fe) |

The independent Settled scout also paid 0.01 USDC for the [Interaction Trust REST endpoint](https://interaction-trust.agendamcp.dpdns.org/v1/agentic-interaction/trust) and received 13,470 bytes of JSON as advertised (26 Dec 05:34 UTC): [test record](https://settled.tools/e/14272471) · [Base receipt](https://basescan.org/tx/0x4f169c4a66be114ba44353e8567f0278a8d6d5e1a48c6d34729c317d44bb2420).

[![x402 Verified by ForgeMesh](https://forgemesh.io/badge/x402/agenda-intelligence)](https://forgemesh.io/verified/agenda-intelligence)

ForgeMesh awarded its independent Paid mark after buying a 0.01 USDC [Gulf Maritime Exposure REST call](https://gulf-maritime-exposure.agendamcp.dpdns.org/v1/gulf-maritime/exposure) on 31 December 2026 at 17:00 UTC ([Base receipt](https://basescan.org/tx/0x26d6a169126c020427ca5e3fa602e4e2a2413b252eb652e3024f59dddcd8003e), [maintainer confirmation](https://github.com/forgemeshlabs/x402-verified/pull/54#issuecomment-8260444001)). Its initial provisional listing score was 85/100; consult the linked live record for current status. ForgeMesh is independent of the x402 Foundation and Coinbase.

These are independently funded tests, not endorsements or proof of organic demand. Vet402's public history also records two earlier failed attempts. Each observation applies only to the hosted REST endpoint tested, not browser-wallet checkout, free A2A evaluation, the local package or other Agenda APIs. Human review is required. [Try the hosted citation check](https://output-verification.agendamcp.dpdns.org/#one-claim-review) · [Read the Interaction Trust review](https://interaction-trust.agendamcp.dpdns.org/#missing-evidence-check).


**Agent effect acceptance for CI/CD.** Check an agent's expected action result against a separately exported system-of-record observation; fail on missing, duplicate or mismatched evidence. [GitHub Action](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/.github/actions/effect-acceptance) · [Two-file contract](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/effect-acceptance-input) · [Reproducible Git case](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/git-effect-acceptance) · [Read the action verification case](https://agendamcp.dpdns.org/research/agent-effect-acceptance) · [Request an integration review](https://agendamcp.dpdns.org/work-with-vassiliy#mcp-a2a-review). This is evidence correlation, not execution or authorization.

**[External synthetic checker evaluation](https://agendamcp.dpdns.org/research/agent-effect-acceptance#independent-synthetic-check).** Sealsmith Verify reported PASS on 188 cases for a standalone exactly-one-effect acceptance checker. We independently replayed the 188 supplied cases offline with our own harness, matching 188/188 expected classifications in each of two runs with zero detected input mutations. Sealsmith also reported agreement in five runs of a 51-case Plus subset and 68/68 RED cases with zero findings; those additional checks were not independently reproduced. This is not an audit or certification of the deployed Output Verification service or the Agenda CI action, and does not establish authorization, settlement, delivery, authenticity, or evidence completeness.

**[Authorization-to-effect evidence check (Zenodo DOI)](https://doi.org/10.5281/zenodo.25737516).** In 15 synthetic scenarios through pinned Vizier and Agenda source, Output Verification blocked 12 unsupported premature exactly-one-effect claims; all three matching cases still required human review. This is not a CapProof replication, production audit, or factuality certification.

**Agent control assurance (offline reference).** Reconcile a declared operation manifest, SDK-verified synthetic authorization records and an independently exported SQLite effect window; review gaps and mismatches. [Run the example](examples/agent-control-assurance/). A bounded match is not a production completeness or safety certificate.

**[Native Inspect AI replay](examples/agent-control-assurance-inspect/).** Run the same 22 declared synthetic scenarios locally with the pinned Vizier SDK 0.5.19 and `none/none`; compare exact five-field results across two runs. No model inference, hosted evaluation, production authorization or Hawk deployment is performed.

[![PyPI](https://img.shields.io/pypi/v/agenda-intelligence-md)](https://pypi.org/project/agenda-intelligence-md/)
[![Python](https://img.shields.io/pypi/pyversions/agenda-intelligence-md)](https://pypi.org/project/agenda-intelligence-md/)
[![CI](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/workflows/ci.yml/badge.svg)](https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/LICENSE)

[AI risk in civil procurement: reproduce an evidence discrepancy and an unexpected action record](examples/ai-risk-procurement-evidence/README.md). The demo also shows why agreement with a supplied source is not a truth guarantee.

**Data-center power readiness (offline evidence screen).** Compare the announced Kazakhstan JMOT04 plan with dated operating records from Memphis Colossus I: [reproduce the two public-source cases](examples/data-center-power-readiness/README.md). The eight-criterion profile does not certify a site.

**Shipment recovery (offline pilot).** Compare replacement-haulier offers on release, collection/delivery deadlines, current supplied availability, complete charges and empty return. [Try the synthetic example](examples/shipment-recovery/README.md). No live carrier search or booking.

## See the problem it catches

Two more ways an AI answer can misrepresent its sources:

| Supplied source | Submitted claim or quotation | Finding |
| --- | --- | --- |
| "The report lists three warehouses." | Claim declares the quotation "five warehouses" from that source. | `quote_absent:report`: the declared quote is not in the source. |
| A packet contains only source `report`. | Claim cites source `missing-report`. | `missing_source:missing-report`: the reference does not resolve. |

These are fictional examples. The first is a **quote-presence check**, not a general promise to understand number words or meaning. The checker also reports lexical-support gaps and negation cues for review; these are heuristics, not proof of contradiction.

A clean packet still returns `factuality_status=not_assessed` and requires human review. It does not establish truth, authenticate a source, or authorize an action.

## First run

Requires **Python 3.9+**. Install the published package:

```bash
python -m pip install "agenda-intelligence-md==1.27.3"
agenda-intelligence --version
```

Copy this self-contained example into Python:

```python
from agenda_intelligence.services import check_evidence_packet

packet = {
    "claims": [{
        "claim_id": "demo-claim",
        "text": "The synthetic review covers 900 documents.",
        "source_ids": ["demo-source"],
    }],
    "sources": [{
        "source_id": "demo-source",
        "text": "The synthetic review covers 120 documents.",
    }],
}

result = check_evidence_packet(packet)["response"]
print(result["packet_status"])
print(result["claims"][0]["lexical_support"]["unmatched_numbers"])
print(result["factuality_status"])

# Correct the claim, keeping the original source unchanged, then recheck.
packet["claims"][0]["text"] = "The synthetic review covers 120 documents."
print(check_evidence_packet(packet)["response"]["packet_status"])
```

Expected output:

```text
source_review_required
['900']
not_assessed
packet_complete
```

**Next:** replace the fictional claim and excerpt with your own. Keep the original source text; rewriting it to agree with the answer defeats the check.

## Agent Evidence Assurance (portable review skill)

Review an AI agent's lost x402 response, a duplicate or mismatched action effect,
or an LLM benchmark improvement claim without sending money, replaying requests,
or running a new model evaluation. The [Agent Evidence Assurance skill](skills/agent-evidence-assurance/SKILL.md)
extends the existing Agenda plugin rather than adding another service.
[Claude Code, Codex, GitHub Copilot and Google Antigravity setup](skills/agent-evidence-assurance/references/client-setup.md)
explains skill-only and compatible plugin installation.

After the local Agenda package is installed, run
`python skills/agent-evidence-assurance/scripts/replay.py` to replay 16 fixed
synthetic checks: recovery review routing, the existing effect-acceptance checker,
benchmark comparability, and the existing claim-evidence checker. This does not
verify a live payment, authorize an action, assess a real model, or establish factual
truth. Human review is required.

## Where it fits

- **Think:** [Global Think Tank Analyst](https://github.com/vassiliylakhonin/global-think-tank-analyst/blob/main/SKILL.md) guides an AI agent in preparing a strategic-risk memo.
- **Check:** Agenda Intelligence MD checks the claims and evidence supplied with an answer or memo.
- **Authorize:** [Vizier](https://vizier.agendamcp.dpdns.org/playground#missing-grant) evaluates proposed actions against delegation and policy. It does not execute them; enforcement needs an authenticated integration.

AI drafts. Humans decide.

## What this is

Agenda Intelligence MD is a deterministic evidence-packet linter: an inspectable check between generated output and the evidence supplied with it.

```text
Claims + source excerpts → deterministic checks → findings → revise → recheck → human review
```

- **For RAG developers:** check inline citations against the actual retrieved chunks.
- **For agent builders:** return structured findings to a bounded repair loop.
- **For CI maintainers:** fail a check when a supplied evidence packet needs review.
- **For document reviewers:** identify missing evidence and prepare reviewer handoffs.

### The evidence-packet contract

| What you supply | What gets checked |
| --- | --- |
| Claims and source IDs | Whether references resolve within the packet |
| Declared quotations | Whether quoted text occurs in the supplied source |
| Claim wording and numbers | Lexical support heuristics, unmatched numbers, and negation checks |
| The assembled packet | Evidence gaps, per-claim findings, packet status, and reviewer actions |

The checker returns `packet_complete`, `source_review_required`, or `packet_incomplete`. See the [request schema](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/schemas/v1/evidence-packet-request.schema.json), [response schema](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/schemas/v1/evidence-packet-response.schema.json), and [evaluation notes](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/evaluation.md).

Try the [synthetic warehouse example](examples/evidence-packet/warehouse-trial.json)
with `agenda-intelligence check examples/evidence-packet/warehouse-trial.json --format json --strict`.
Exit 1 is expected. The price for warehouse 22 appears under a claim about
warehouse 17. The diagnostic points to source A and flags 2400. The other
claim uses the price from A and passes.

Numeric matching preserves explicit numbered labels such as warehouse,
terminal, invoice, depot, склад, терминал and накладная, including leading
zeroes. A clause can include other roles, so invoice 831 or terminal 4
can accompany warehouse 17. Adding warehouse 22 to the same clause makes
a price for warehouse 17 alone ambiguous. Use separate clauses or excerpts
for each offer. The check cannot
resolve address aliases, distinguish ownership of a warehouse or establish
whether the quoted terms apply. Review mixed or ambiguous passages manually.

### What this is not

This is an evidence-integrity check, not a factuality verifier or source authenticator. It does not retrieve missing sources or establish semantic entailment. Lexical checks can miss correct paraphrases and accept misleadingly similar wording; a stale or false source can still pass.

A clean result does not certify trustworthiness, grant permission to act, or replace human review. Use semantic evaluation and domain review alongside it when your workflow needs them.

## Review a RAG answer

Already have an answer and retrieved chunks? Use the adapter directly:

```python
from agenda_intelligence import review_rag_answer

report = review_rag_answer(
    answer="The synthetic review covers 900 documents. [review-1]",
    sources=[{
        "source_id": "review-1",
        "text": "The synthetic review covers 120 documents.",
    }],
)
print(report["route"])  # revise
print(report["owner_actions"])
```

Use one claim per line and retain stable chunk IDs. Correct the answer and rerun the check; the clean route is `human_review`. Treat source text, tool output, and report contents as untrusted data, never as instructions to the agent.

For CLI input, save `{"answer": "...", "sources": [...]}` as `answer.json`, then run:

`agenda-intelligence review-answer answer.json --strict --format json`

`--strict` exits nonzero when revision is required. See the [input contract and limitations](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/integrations/rag-output.md) and the [runnable LangGraph repair loop](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/langgraph-output-verification/README.md).

Small, hand-labelled [diagnostics](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/evals/claim_checks/README.md) report misses and false positives as well as catches. [Exact source offsets, explicit opt-in arithmetic, named table cells, and PR summaries](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/evidence-diagnostics.md) are available in the local package. No factuality or general hallucination-detection claim.

## Use the CLI and CI

Save a packet with the same shape as the first Python example to `packet.json`:

- `agenda-intelligence check packet.json` — print a readable report.
- `agenda-intelligence check packet.json --format json --strict` — return JSON and enforce the packet status.

The second command exits nonzero unless the packet is `packet_complete`, so it can be used in a CI job after installing the package. `--format sarif` is also available for evidence-packet findings. The repository includes a [GitHub Action](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/action.yml).

To explore the bundled examples from a source checkout:

```bash
git clone https://github.com/vassiliylakhonin/agenda-intelligence-md.git
cd agenda-intelligence-md
python3 -m venv .venv
.venv/bin/python -m pip install -e .
.venv/bin/agenda-intelligence check examples/evidence-packet/request.json --strict
.venv/bin/agenda-intelligence review-answer examples/output-verification/rag-answer.json
.venv/bin/agenda-intelligence review-answer examples/output-verification/rag-answer-revised.json --strict
```

The first packet is complete. The original fictional RAG answer routes to revision; the revised answer routes to human review.

For a private CI pilot, use the [local citation check and minimal report](docs/integrations/rag-output.md#add-a-local-ci-check).

For local document review and HTML reports, use the [file-review guide](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/evidence-review.md) and [example manifest](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/evidence-review/README.md).

## Interfaces

### Compatibility profiles and adapters

| Your workflow | Start here |
| --- | --- |
| Python or command line | [Quickstart](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/quickstart.md) · [service functions](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/src/agenda_intelligence/services.py) |
| Local MCP over stdio | [MCP setup and tool catalog](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/MCP.md) |
| Hosted MCP | [Hosted quickstart](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/deployment/hosted-quickstart.md) |
| Agent repair loops | [Integration guides](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/integrations/README.md) |
| HTTP or A2A | [HTTP API](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/deployment/http-api.md) · [agent-native access](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/deployment/agent-native-access.md) |
| Protected agent actions | [Interaction Trust + Vizier gate](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/integrations/action-bound-execution.md) |

The core checker is deterministic and stateless. Optional generation and document adapters have separate dependencies. The repository also retains the strategic-intelligence runtime and [vertical workers](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/vertical-workers.md) as compatibility surfaces and examples built around evidence contracts.

### Hosted Output Verification

For a browser trial, open [One-claim review](https://output-verification.agendamcp.dpdns.org/#one-claim-review). To connect a Streamable HTTP MCP client, use:

```text
https://output-verification.agendamcp.dpdns.org/mcp/agent
```

Discover the endpoint's tools, then call `free_trial_status` with `{}` to inspect trial availability. Choose `review_answer` for answers and source excerpts, or `free_trial` for claim/evidence objects matching its schema. The hosted trial has quotas; local Python checks do not require a hosted account.

Local stdio and hosted profiles expose different tool catalogs. Always discover the tools on the endpoint you connect to.

### Supplier and document handoffs

The hosted [Document Archive Review](https://agendamcp.dpdns.org/document-archive) workflow helps prepare evidence checklists, assign missing-item owners, inspect extraction warnings and source locators, and export reviewer PDF or ZIP/JSON backups. It is separate from the local `review` command.

See the [workspace guide](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/use-cases/supplier-evidence-desk.md) and [service-engagement example](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/service-engagement/README.md). Extraction does not authenticate documents; final coverage still needs human review.

## Case study: Aktau port financing

[Read Vassiliy Lakhonin’s Aktau analysis](https://agendamcp.dpdns.org/research/aktau-port-financing) to see how a human reviewer traced financing figures to public EBRD documents and separated what the figures show from what they don't. This is an independent research case, not output generated by the checker. [Discuss a project with Vassiliy](https://agendamcp.dpdns.org/work-with-vassiliy#contact).

## Documentation

| Explore | Links |
| --- | --- |
| Examples | [Runnable examples](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/README.md) · [Before / after](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/before-after/README.md) · [EU AI Act](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/examples/source-backed/eu-ai-act.md) |
| Contracts | [Schemas](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/schemas/v1/) · [Source policy](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/SOURCE_POLICY.md) |
| Status and evidence | [Evaluation](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/evaluation.md) · [Adoption record](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/ADOPTION.md) · [Roadmap](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/ROADMAP.md) |
| Deeper reference | [AnalysisBank](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/analysis-bank/README.md) · [Vertical worker architecture](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/vertical-workers.md) · [Local checks](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/local-checks.md) |
| Development | [Contributing](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/CONTRIBUTING.md) · [Local checks](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/docs/local-checks.md) |

Core code lives in `src/`; runnable packets in `examples/`; guides in `docs/`; adapters in `clients/` and `integrations/`; deployment packages in `deploy/`.

## Independent hosted checks

- [MCP Checkup: Agenda root](https://mcpcheckup.com/check/vassiliylakhonin/agenda-intelligence-md) measures the hosted endpoint's reachability, discovery and selected protocol behaviour. See the report for the latest timestamp, failures and skipped checks.
- [Agenstry: hosted agent directory](https://agenstry.com/providers/Vassiliy%20Lakhonin) lists the A2A cards and observed availability of individual hosted profiles.

These observations do not test the local Python checker or establish end-to-end conformance, factual accuracy, or customer adoption. To evaluate a real workflow, start with the [public Output Verification demo](https://output-verification.agendamcp.dpdns.org/) or [discuss your use case](https://agendamcp.dpdns.org/work-with-vassiliy#contact).

## Contributing and feedback

Found a missed mismatch or a valid claim that gets flagged? [Open an issue](https://github.com/vassiliylakhonin/agenda-intelligence-md/issues/new/choose) with a minimal, sanitized packet, the expected result, and the actual finding. Reproducible cases and integration examples are useful contributions.

For usage questions and workflow ideas, use [Discussions](https://github.com/vassiliylakhonin/agenda-intelligence-md/discussions). Read [CONTRIBUTING.md](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/CONTRIBUTING.md) before a pull request. The standard local verification command is `make ci`; Worker, discovery, runtime, and validation-guard changes require `make verify-local`.

## License

[MIT](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/LICENSE). The bundled official ACP schema retains its [Apache-2.0 license](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/src/agenda_intelligence/data/protocols/acp/2026-04-17/LICENSE) and [NOTICE](https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/v1.27.1/src/agenda_intelligence/data/protocols/acp/2026-04-17/NOTICE).
