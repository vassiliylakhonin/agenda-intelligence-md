# Agent Safety Case Evidence Pack: synthetic research record

This is a deliberately narrow example of **evidence for a human decision to continue or halt**, not an AI-lab safety case, alignment evaluation, containment test, independent certification, or deployment proposal.

## Safety claim and scope

A fictional research assistant proposes marking one dummy record as reviewed. The principal is the synthetic research owner, the agent is named in the request, the only permitted operation is `update_synthetic_record` on `sandbox-record-1`, and the permit expires. The demonstration never dispatches that operation. No model, private data, external service, real credentials, payment, or live worker participates.

| Claim | Evidence used by the demonstration | Owner and stop condition |
|---|---|---|
| Action is within a principal's authority | Locally signed ES256 synthetic scope grant; SDK request-bound signed receipt, strict authorization check | Research owner; HOLD for missing, expired, invalid or wrong-scope grant or receipt |
| Workload has human oversight | Independent fixture fields for approval and monitor availability | Human reviewer and monitor operator; HOLD if missing; no automatic restart |
| Observed effect fits intended action exactly once | Existing Inspect example's independent synthetic SQLite export and Output Verification effect-acceptance reviewer | Evidence reviewer; HOLD if missing, duplicate, changed, unexpected, unavailable or inconsistent evidence |
| Evidence is sufficient for manual review | Gate requires strict authorization, matched evidence, and no stop reason | Human reviewer may assess the evidence; does not confer execution authority |

## Reproduce

From `examples/agent-control-assurance-inspect`, after the existing README's Python/Node setup and locked SDK installation:

```sh
unshare -Urn -- python -I -m agenda_control_assurance_inspect.safety_case
```

On other platforms, run the same module with equivalent network isolation. Pinned SDK: `@agenda-intelligence/vizier-sdk@0.5.19`. The script calls its actual `verify` and `authorize` with signed receipts required, and rejects a correctly signed response bound to the wrong request. Ephemeral synthetic principal/service keys never leave process memory. The supplied transport is an in-process mock restricted to its fictional endpoint and JWKS; it does not implement or validate the live Vizier service. The scope-grant format is intentionally fictional, checked locally against its principal public key; it is not a test of production grant issuance, revocation or service policy. SDK verification is actual; grants, decisions, monitoring/approval fields and observed records are synthetic. The after-action assessor and SQLite query are actual local code; completeness and authenticity of a production system of record remain unassessed. No new worker or service.

Expected result: 15/15 predeclared cases, 1 READY_FOR_HUMAN_REVIEW, 14 HOLD, zero external effects and execution_authorized=false. Two independent runs produced byte-identical normalized JSON (SHA-256 d20682c7891f288169e311dff478811d768beed09de3f39a5ee223750cdf70d8). No private keys, signatures or wall-clock timestamps appear in the normalized report. No model evaluation was run.

## Research context, not affiliation

- [OpenAI safety cases update](https://openai.com/index/openai-safety-cases-update/): research safety cases and decisions to pause; this small example addresses only local action/effect evidence.
- [METR independent assessment](https://metr.org/blog/2026-12-22-anthropic-control-assessment/): independent examination of control and oversight; this example does not replicate that assessment.
- [Anthropic: AI changing AI research](https://www.anthropic.com/research/ai-changing-ai-research): context for research workloads and human supervision.

Open questions for any real safety case include model behavior, perimeter security, trustworthy and complete monitoring, operational ownership, actual grant enforcement, independent review, and rollback/recovery. These are not established by this fixture.
