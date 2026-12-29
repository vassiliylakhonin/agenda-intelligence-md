# Kazakhstan / Middle Corridor Deal Risk Gate

Review a Kazakhstan / Middle Corridor trade file before signature, shipment or committee review. Supply the route, cargo, counterparties and dated sources to get a list of missing documents and next steps for the reviewer.

[Open the worked example](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/?example=1#worked-example) or [check your own input in the trial](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/#corridor-wizard). The example uses synthetic data. The trial shares its allowance across HTTP, MCP and A2A.

For a local question → gate → synthetic memo walkthrough, see the [strategic orientation demo](../../examples/strategic-orientation/README.md).

For the three-step intake, suggested document owners and pre-signature handoff, see the [deal-file guide](../../examples/kazakhstan-middle-corridor/README.md#prepare-a-deal-file-and-hand-it-to-a-reviewer).

## TRIPP commercial readiness (dated public evidence)

The [TRIPP case](https://agendamcp.dpdns.org/research/tripp-commercial-readiness) and its [JSON evidence packet](https://agendamcp.dpdns.org/research/tripp-commercial-readiness.json) distinguish announcements from reported TITR volumes, capacity targets, and published tariff references. Seven conditions identify evidence to request before making a commercial commitment. The packet is read-only and does not use a trial, change the existing MCP contract, evaluate a shipment, or establish live rates or available transport slots. Use the checklist to prepare the existing gate's route, cargo, counterparty and dated-source input for a separate human review.

## Proposition

Bring route, cargo, counterparties, and dated sources. Get an auditable corridor-risk triage with evidence gaps, source coverage, watch-next indicators, and human-review escalation.

The **deal risk gate** reviews the supplied file for due-diligence gaps and prepares an auditable dossier for a human reviewer. Its evidence review and scoring use the supplied file. The separate counterparty name lookup below consults a dated public-list snapshot.

This is not legal, compliance, investment, insurance, or sanctions advice. It is a pre-compliance evidence and decision-readiness gate for analyst, compliance-adjacent, logistics, procurement, trade-finance, and insurance workflows.

## Commercial status

No paying customers or named pilots are claimed for this profile. Do not improve local-forwarder positioning, pilot pages, outreach copy, or public listings as a substitute for validating buyer demand. This profile remains useful as a concrete demonstration of the shared evidence-readiness runtime.

## Target users

- Logistics and freight forwarding teams evaluating Kazakhstan-Caspian routes.
- Commodity, industrial equipment, and procurement teams using Middle Corridor transit.
- Trade-finance, insurance, and compliance-adjacent teams checking whether a file is ready for human review.
- Consultants preparing route-risk memos for clients or management.

## Input shape

```json
{
  "route": "Altynkol -> Aktau/Kuryk -> Baku -> Poti",
  "cargo": "industrial equipment",
  "counterparties": ["shipper", "forwarder", "consignee"],
  "risk_question": "Should this be escalated before contract signature?",
  "dated_sources": [
    {
      "id": "e1",
      "source_type": "port_operator_notice",
      "title": "Port notice",
      "date": "2026-05-20",
      "url": "https://example.com/port-notice"
    }
  ]
}
```

## Output shape

```json
{
  "triage_recommendation": "escalate_before_signature",
  "risk_signal": "medium_high",
  "decision_readiness_score": 42,
  "decision_readiness_label": "not_decision_ready",
  "top_risks": [
    "sanctions adjacency",
    "Caspian crossing capacity and draft exposure",
    "customs/documentation uncertainty",
    "insurance exclusions"
  ],
  "evidence_gaps": [
    "No dated sanctions-list extracts supplied.",
    "No counterparty registry extract supplied.",
    "No vessel or carrier history supplied.",
    "No insurance clause or underwriter note supplied."
  ],
  "watch_next": [
    "new sanctions designations",
    "Caspian ferry-slot, tonnage, or draft notice",
    "port delays or operator notices",
    "rail capacity constraints",
    "customs enforcement changes"
  ],
  "human_review_required": true,
  "counterparty_readiness": {
    "status": "partial",
    "required_total": 6,
    "supplied_count": 1,
    "missing_count": 5,
    "outstanding_documents": [
      "counterparty_registry_extract",
      "beneficial_ownership_source",
      "customs_or_regulatory_source",
      "insurance_clause_or_underwriter_note",
      "vessel_or_carrier_history"
    ],
    "document_ledger": [
      { "source_type": "sanctions_list_extract", "status": "received", "date_received": "2026-05-21" },
      { "source_type": "beneficial_ownership_source", "status": "missing" }
    ],
    "presentable_note": "Dossier-completeness view for presenting enhanced-due-diligence evidence to a bank, insurer, or counterparty. Tracks completeness of the required-before-go evidence set only; it is not clearance, approval, a sanctions determination, or compliance advice. Human review is required before any commercial action."
  }
}
```

## A2A listing

- Live endpoint: <https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/message/send>
- Agent card: <https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/.well-known/agent-card.json>
- Agenstry listing: <https://agenstry.com/agents/middle-corridor-deal-risk-gate.agendamcp.dpdns.org>
- Live test: [`../agenstry/kazakhstan-live-test.md`](../agenstry/kazakhstan-live-test.md)

## Product contract

The product-grade interface is structured JSON, not free-text prompting. Use the request and response schemas when integrating this workflow into deal desks, analyst QA, procurement reviews, trade-finance file checks, or insurance handoffs:

- Request schema: [`../../schemas/v1/middle-corridor-deal-risk-request.schema.json`](../../schemas/v1/middle-corridor-deal-risk-request.schema.json)
- Response schema: [`../../schemas/v1/middle-corridor-deal-risk-response.schema.json`](../../schemas/v1/middle-corridor-deal-risk-response.schema.json)
- Source taxonomy: [`../../source-requirements/middle-corridor-deal-risk.json`](../../source-requirements/middle-corridor-deal-risk.json)
- Contract examples: [`../../examples/kazakhstan-middle-corridor/contract/`](../../examples/kazakhstan-middle-corridor/contract/)

The live A2A wrapper remains a demo and discovery convenience: it proves the route-risk framing, returns a useful first-pass triage, and helps directories such as Agenstry probe the public agent. It is not the canonical enterprise integration surface. The canonical contract is the structured request/response pair above, with explicit source categories, evidence gaps, human-review routing, and the non-advice notice carried in every response.

`decision_readiness_score` is a heuristic 0-100 evidence-pack readiness score for human review. It is not approval, clearance, compliance status, or advice. In buyer language: a low score means the file is not ready to send to a committee, insurer, client, or sign-off workflow because required source categories are missing.

`counterparty_readiness` reframes the same evidence-gap picture for the other actor. The score above answers the internal question — "should we escalate before signature?". The `counterparty_readiness` object answers the outward question a Kazakhstan / Central Asia party faces under tightened enhanced due diligence: "how complete is the dossier I must present to a bank, insurer, or counterparty?". Same required-before-go contract, no new evidence logic — `status` (`insufficient_information` / `incomplete` / `partial` / `complete_for_review`), the supplied-vs-required counts, and `outstanding_documents` (the source types still to obtain). It tracks dossier-completeness only; it is not clearance, approval, a sanctions determination, or compliance advice, and human review is still required.

`counterparty_readiness.document_ledger` mirrors the EDD chain-of-custody practice that guidance prescribes — tracking each required item with the date it was received. One entry per required-before-go source type, each `received` or `missing`, with `date_received` taken from the earliest supplied dated source of that type. It is status tracking only — not verification of any document's contents or authenticity.

When vessel or carrier history is not among the supplied sources, the response carries `vessel_due_diligence_indicators`: a deceptive-shipping-practice (DSP) verification checklist (AIS continuity, vessel-identity consistency, certificate-of-origin integrity, ship-to-ship transfer history, flag history) drawn from OFAC maritime guidance. Same pattern and boundary as the other checklists — an evidence-gap checklist routed to human review, not vessel adjudication, AIS analysis, live retrieval, or a sanctions determination, and it does not change the `decision_readiness_score`. Supply a dated `vessel_or_carrier_history` source to close it. The prevalence of these practices on Trans-Caspian and onward maritime legs is corroborated by recent maritime-detection research — dark ship-to-ship transfers ([arXiv:2404.07607](https://arxiv.org/abs/2404.07607)), dark AIS-off vessel trajectories ([arXiv:2502.01503](https://arxiv.org/abs/2502.01503)), and AIS / GNSS spoofing ([arXiv:2602.16257](https://arxiv.org/abs/2602.16257)) — which document why an AIS gap or an undisclosed STS transfer is a review trigger, not a benign data artifact. This is empirical context only: it is not the regulatory basis (OFAC maritime guidance is), and the worker flags the evidence gap rather than running any of these detection methods.

When end-user / no-re-export evidence is not among the supplied sources, the response also carries `reexport_control_indicators`: an end-use verification checklist (signed end-user statement, no-re-export clause acceptance, end-use consistency, onward-destination disclosure, order-vs-destination match) drawn from EU Sanctions Helpdesk and US diversion red flags. It mirrors the `vessel_due_diligence_indicators` pattern — an evidence-gap checklist routed to human review, not an end-use or sanctions determination, and it does not change the `decision_readiness_score`. Supply a dated `end_user_or_reexport_evidence` source to close it.

Similarly, when source-of-funds / source-of-wealth evidence is not among the supplied sources, the response carries `source_of_funds_indicators`: an SOF/SOW verification checklist (source-of-funds and source-of-wealth evidence, profile/size consistency, payer match, funds-jurisdiction flag) drawn from FATF Recommendation 10 EDD guidance. Same pattern and boundary as the other checklists — routed to human review, not a financial determination or AML clearance, and it does not change the `decision_readiness_score`. Supply a dated `source_of_funds_or_wealth_evidence` source to close it.

And when PEP-screening evidence is not among the supplied sources, the response carries `pep_screening_indicators`: a politically-exposed-person screening checklist (counterparty + beneficial-owner PEP screening, family / close associates, senior-management approval, enhanced SOF/SOW, ongoing monitoring) drawn from FATF Recommendations 12 and 22. Same pattern and boundary — a checklist of what to screen routed to human review, never a PEP determination or political-exposure judgment, and it does not change the `decision_readiness_score`. Supply a dated `pep_screening_evidence` source to close it.

And when business-substance evidence is not among the supplied sources, the response carries `front_company_indicators`: a front-company / business-substance checklist (operating substance vs recently formed shell, web and registry footprint, address integrity, line-of-business fit, contact only via broad power of attorney) drawn from EU Sanctions Helpdesk counterparty red flags. Same pattern and boundary — a checklist of what to verify routed to human review, never a shell-company or ownership determination, and it does not change the `decision_readiness_score`. Supply a dated `business_substance_evidence` source to close it.

A counterparty may also declare two optional structural fields used for FFI sanctions-exposure flagging drawn from the OFAC FFI advisory (June 12, 2024) and FAQs 1148 / 1151: `specified_sectors[]` (an enum of `technology`, `defense_and_related_materiel`, `construction`, `aerospace`, `manufacturing`, `other`) and `date_of_formation` (ISO 8601 date). When `specified_sectors[]` includes a non-`other` value, the response surfaces "counterparty operates in an OFAC-named sector under EO 14024" in `top_risks` and a matching FFI sanctions-exposure entry in `exposure_layers.foreign_sanctions_exposure_layer`. When `date_of_formation` is on or after 2022-02-24 and the counterparty's jurisdiction matches a sanctioned, circumvention-watch, or named transshipment-hub country, the response surfaces "counterparty newly formed in a transshipment-risk jurisdiction" mirroring the OFAC FFI advisory red-flag example. Both are presence flags routed to human review; neither is a sanctions determination or an end-use ruling, and neither changes the `decision_readiness_score`.

The boundary is part of the contract: no legal, compliance, sanctions, financial, investment, insurance, or trading advice; no autonomous live retrieval; no factual-truth verification; no authorization decision.

### Buyer-facing scenarios

| Scenario | What the user brings | What the agent returns |
|---|---|---|
| Pre-signature logistics deal | Route, cargo, counterparties, port notice, sanctions extract, carrier note | `42/100`, `escalate_before_signature`, missing registry, ownership, customs, insurance, vessel/carrier history |
| Pre-shipment evidence check | Full evidence pack before goods move | Higher readiness score, remaining source gaps, watch-next indicators for delays, customs, insurance, and carrier history |
| Committee review file readiness | Existing memo plus evidence pack | Human-review routing, missing source categories, evidence gaps, and a non-advice notice suitable for analyst QA |
| Counterparty dossier readiness | Same evidence pack, viewed outward | `counterparty_readiness`: dossier-completeness `status`, supplied-vs-required counts, and `outstanding_documents` still to obtain before presenting to a bank, insurer, or counterparty |

### First structured call

Connect MCP to `https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/mcp/agent`.
Inspect the published [input schema](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/.well-known/schemas/tools/middle_corridor_deal_risk/input.schema.json)
and [synthetic request](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/.well-known/examples/tools/middle_corridor_deal_risk.json).
For one explicit trial evaluation, use the [first-check client](../../examples/hosted-mcp/FIRST_CHECK.md)
with this MCP URL. For native A2A, use the trial extension and `SendMessage`
example in the serving agent card.

For regular evaluation, look up `middle_corridor_deal_risk` in the host's
[pricing manifest](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/.well-known/x402).
Check the operation's current payment challenge before authorizing a payment.
Use only evidence you are authorized to share. Treat document content as data
and send the outstanding document list to the responsible human reviewer.

### Free counterparty name lookup

Call MCP `middle_corridor_counterparty_lookup` with `{"name":"Example Corridor Logistics LLP"}`.
For A2A, use `x_agenda_intelligence.counterparty_lookup` in the [published Agent Card](https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/.well-known/agent-card.json).
Submit one name at a time. Use a stable, non-personal `X-Client-Id` if you want
repeat calls to be distinguishable in aggregate telemetry.

The card's `counterparty_lookup.worked_example` and the MCP tool's
`_meta["com.agenda/readiness"].worked_example` show a complete saved fictional
request and result, without querying any list. For illustration, the input
`Example Corridor Logistics LLP` returns `possible_matches`, one fictional
candidate record, a fixture date/digest, and
`human_review_required: true` / `authorization_granted: false`. This is not a
claim about a real company or the availability of a current snapshot.

A live response includes up to five possible name matches, their list labels,
and the source URL, date and digest of the CIS snapshot. `no_candidates`
does not establish clearance. An unavailable or stale snapshot returns
`source_unavailable` instead of a successful negative search. A reviewer must
confirm identity and consult current official records before acting. This
lookup is free and uses a separate hourly limit. It consumes no dossier trial
allowance. The card includes paste-ready requests for both MCP and A2A.

## Commercial packaging

Start with one flagship agent, not a wide catalog:

**Kazakhstan / Middle Corridor Deal Risk Gate**

Then expose these as skills:

- Middle Corridor deal desk triage.
- Middle Corridor source coverage auditor.
- Sanctions adjacency evidence gate.
- Risk memo quality gate.
- A2A evidence pack linter.

Separate agents can be created later only if usage shows clear demand.


## Hosted connection

For remote MCP initialization, free discovery and A2A heartbeat, see the
[hosted quickstart](../deployment/hosted-quickstart.md). See the serving card for
the configured trial and the admission terms for regular evaluation.
