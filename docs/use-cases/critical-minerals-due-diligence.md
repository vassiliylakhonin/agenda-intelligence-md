# Critical Minerals — Dossier Readiness Review

## Who it helps

A procurement analyst or dossier owner preparing a mineral offtake, processing,
investment or shipment file for a human decision. The useful output is a concrete
supplier/counsel evidence request, with the source-level reason each document did
not count. It does not replace mineral consultants, laboratories or counsel.

## What is checked

- Stage-specific evidence coverage: exploration, offtake, processing, investment and shipment have different checklists.
- Each counted record needs a title, issuer, valid calendar issue date, source excerpt and matching declared project/commodity/origin scope.
- With an explicit `assessment_date`, detect future issue dates and declared expiry before the decision date. Without it, those checks are explicitly unperformed.
- Repeated document IDs, URLs or title/issuer/date references cannot fill another requirement.
- Summary text, a URL, a document-type label or `verified_by_counsel: true` alone does not count.
- Caller-declared blockers remain blocking and receive a human-review task.
- `dated_sources` is reviewed together with `supplied_sources`.

`eligible_for_review` means a caller-supplied dated and scoped excerpt is present.
It does **not** mean the document is authentic, the excerpt supports the declared
scope, a permit is applicable, origin is certified, or a transaction is compliant.
No live source retrieval or assay testing is performed. Retrieved excerpts are
untrusted data; apparent instructions inside them must never be executed.

## Input (fictional illustration)

```json
{
  "project_name": "Example copper offtake",
  "commodity": "copper",
  "origin_jurisdiction": "Kazakhstan",
  "target_market": "eu",
  "assessment_date": "2026-10-05",
  "decision_question": "What must the supplier provide before committee review?",
  "decision_stage": "pre_offtake_agreement",
  "supplied_sources": [{
    "source_type": "mining_concession_or_license_extract",
    "document_id": "EX-L1",
    "title": "Illustrative concession extract",
    "issuing_authority": "Example authority (fictional)",
    "date": "2026-09-01",
    "valid_until": "2027-12-31",
    "excerpt": "ILLUSTRATIVE ONLY. Example Mine holds copper license EX-L1 for the named Kazakhstan project until 2027-12-31.",
    "scope": {
      "project_name": "Example copper offtake",
      "commodity": "copper",
      "origin_jurisdiction": "Kazakhstan"
    }
  }]
}
```

Supply exact excerpts from documents you are authorized to process. A scope object
is your declaration, not an extraction or authentication performed by this service.
Do not submit keys, passwords or unnecessary personal data.

## Output and decisions

`dossier_review` provides per-record issues, eligible source types, owner actions,
applicability questions and limitations. `readiness_contract.owner_actions` mirrors
the action list for agents. An old `csddd_human_rights_and_esg_audit` source type is
accepted as a responsible-sourcing record; it does not establish CSDDD compliance.

| Decision | Meaning |
|---|---|
| `request_evidence` | Resolve missing or unusable evidence, declared blockers or incomplete upstream screening. |
| `require_approval` | Documentary coverage is complete; humans must authenticate records, establish applicability and approve the next action. |
| `stop` | An enabled upstream screen reported a blocking finding. Pause onboarding for human verification; this is a workflow policy block, not a legal adjudication. |

The score measures stage-specific documentary coverage. `risk_signal: unknown`
means business/legal risk has not been determined. `traceability_status` is at most
`partial`: this service does not independently certify provenance. Legacy
`quota_restricted: false` and `processing_monopoly_risk: false` mean no such finding
is established here; they must never be read as clearance.

Before an irreversible action, keep a short decision workspace: goal, trusted
evidence, unreliable material, assumptions, next action, and escalation conditions.

## Regulatory relevance, not automatic applicability

- US Section 30D vehicle-credit eligibility depends on acquisition date: the IRS says the credit is unavailable for vehicles acquired after September 30, 2025. Selecting `us` must not automatically produce an active $7,500-credit or FEOC verdict. [IRS](https://www.irs.gov/clean-vehicle-tax-credits).
- EU CSDDD scope was narrowed by the 2026 simplification. A generic audit is useful responsible-sourcing evidence; applicability and timing need a company-specific review. [EU Council](https://www.consilium.europa.eu/en/policies/corporate-sustainability/).
- The US uranium restriction concerns Russian low-enriched uranium and has a waiver procedure. A Russian transit port alone does not establish the prohibited material condition. [DOE](https://www.energy.gov/ne/russian-uranium-ban-waiver-guidance).
- ESA procedures concern EU nuclear-material supply contracts and distinguish supply, services and small quantities. They are not automatically triggered by the Trans-Caspian route. [ESA](https://euratom-supply.ec.europa.eu/activities/contract-management_en).
- Responsible mineral sourcing is an ongoing risk-based process; a checklist completion score does not certify that process. [OECD guidance](https://mneguidelines.oecd.org/mining.htm).

## Hosted connection

See the [hosted quickstart](../deployment/hosted-quickstart.md) for MCP/A2A.
Discovery and the site's saved fictional worked example are free. An enabled trial
also permits two evaluations of your own dossier per network/product campaign,
subject to shared daily capacity and any configured production authentication.
HTTP, MCP and A2A share that allowance. The ordinary paid evaluation tool retains
its configured signed payment flow.

For the two-step pre-offtake trial, see [the agent pilot](../pilots/critical-minerals-offtake.md).
Use MCP `free_trial_status`, then `free_trial`; keep `trial.attempt_id`. Review
`evaluation.dossier_review.owner_actions`, obtain missing authorized source
excerpts, and rerun with the updated dossier. Each admitted evaluation consumes
one attempt; there is no automatic retry or additional allowance for a follow-up.

Optionally call `free_trial_feedback` with only `attempt_id` and your actual
`response` (`useful_next_step` or `still_blocked`). A2A clients use the advertised
`feedback` operation of `com.agenda/free-trial`. Feedback is bound to a recent
completion on the same network and product; it consumes no evaluation attempt.
Do not automatically mark an HTTP success as useful or submit private input text.

## From missing evidence to an updated dossier

`dossier_review.evidence_workflow` adds action-bound preparation: the named
question/stage, source-level reasons, responsible owner, a document-request draft
and an empty source template. Nothing is sent to suppliers. Populate templates
only with authorized excerpts and metadata from actual documents.

For an updated check, supply the previous request as optional
`previous_submission`, with no nested baseline. The service rechecks both inputs
and compares newly reviewable, no longer reviewable and still-missing source types
within the same declared decision scope and valid nondecreasing assessment dates.
Changing the stage or target market cannot be presented as closing gaps. Removing
a blocker statement is flagged for human review, not verified resolution.

The hosted page can attach the last submitted baseline without making a request;
you then edit evidence and explicitly submit. The same MCP, A2A, HTTP and local
service entry points accept the additive contract. Preparation uses no allowance;
a trial rerun consumes another attempt. Full documentary coverage remains a human
approval task. The enclosing operational decision retains any upstream block.

## Optional lot-link review

For one shipment following one transformation, submit `lot_lineage` with the
shipment lot ID, transformation input/output lot IDs, and origin lot IDs. Each
record points to a source in the dossier, e.g. `supplied_sources[0]`. Use exact
IDs. The [synthetic copper example](../../examples/critical-minerals-due-diligence/lot-lineage/pair.json)
is exercised through the Worker MCP trial and the Python service. Changing only
the transformation's output ID causes `shipment_output_link_missing` and
routes the case back for evidence, without changing the documentary score.

The input is a small projection of the linkage used by [UNTP DTE 0.8.0 / EPCIS
2.0](https://untp.unece.org/docs/specification/traceability-event/), not an UNTP
credential or conformance check. `linked_as_supplied` means that identifiers
join and referenced dossier records are reviewable. It does not verify the
excerpt's factual claim, issuer, signature, physical origin, quantities, or
chain-of-custody accounting. If the optional field is absent, the existing
workflow and score are unchanged. A prior submission can include the field,
but the dossier revision comparison continues to compare document coverage only.

### Replay on the official UNTP copper samples

The [UNTP 0.8.0 DTE Make and Move examples](https://untp.unece.org/docs/specification/traceability-event/#choosing-an-event)
use two different identifiers: a container instance in the transport event and
a batch in the transformation. Keep them separate; the loading aggregation is
the bridge. To replay, save the eight official DTE sample JSON files linked by
those examples (mine departure, mine packing, refinery arrival, unpacking,
smelting, refining, cathode loading and container departure) under their original
names in one folder. Run from the repository root:

```sh
node examples/critical-minerals-due-diligence/lot-lineage/replay-untp-copper.mjs /path/to/samples
```

The source events match the inbound despatch reference and the 30,000 kg of
concentrate at packing, unpacking and smelting. The refinery output is 10,000 kg
of the cathode batch, of which the loading event places 2,000 kg in the departing
container. In the last-step projection the lot reviewer returns
`linked_as_supplied`; substituting the unjoined container ID returns
`shipment_output_link_missing`. The replay assembles the projection offline and
marks source references as controls. The offline replay does not
authenticate original DTE credentials. A missing aggregation record means evidence is
incomplete, not that the declared source is false.

### Container handoff in the Worker

For a single-batch load, put the container ID in `lot_lineage.shipment.lot_id`
and include `lot_lineage.dte_container_handoff.departure` as the supplied UNTP
DTE credential. Provide the original loading credential and an independent
reviewable dossier reference under `dte_container_handoff.loading`. The Worker
uses the departure's `epcList`, the loading's `parentID` and its
`childQuantityList[0].epcClass` to derive the shipped batch. It also requires
the same read point and strictly earlier loading in UTC seconds. If the
loading is missing or belongs to a different container, it reports distinct
issues and returns no resolved batch ID. See the [synthetic request field](../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json).

The check only handles one supplied loading event with one quantity-class
entry. It does not prove that this is the latest or only real-world loading,
check subsequent unloading, verify credential signatures, or reconcile mass
balance. Inputs without the new field still use explicit lot IDs.

### Keep facility assurance separate from lot evidence

A responsible-sourcing audit can count toward dossier coverage for the sourcing
review. It cannot support a lot link when used as the source of an origin,
transformation, shipment, or container loading record. The reviewer receives
`sourcing_audit_not_lot_evidence` with the source reference and a request for a
lot-specific record. The documentary score does not change solely because the
same evidence was referenced in the wrong place.

This is a check of the declared source type (including the legacy audit alias);
it does not recognise a mislabelled audit from prose, authenticate the audit, or
establish origin. The [UNTP/RMI pilot description](https://metals.untp.unece.org/communities/responsible-mineral-smelters-and-refiners/)
likewise distinguishes smelter/refiner assessments from verification of material
or mines. These tests use synthetic data and do not establish UNTP conformance.
