# Data center power readiness – evidence screen
Opt-in profile within existing `verify_claims`, CLI `verify-claims`. No new worker.
Run from repository root:
```
agenda-intelligence verify-claims examples/data-center-power-readiness/kazakhstan-public.request.json
```
Expected: eight criteria unresolved, one historical announcement verified, one future design target not verifiable; readiness screen review_required.

The public case is not a claim about commissioned infrastructure: [MAIDD 5 May 2026](https://www.gov.kz/org/maidd/press/news/details/1214392?lang=en) announced JMOT04 memorandum (50–200 MW planned data center; up to 250 MW planned gas power plant; site then being selected; preliminary estimated plant CAPEX USD 200–400m). No subsequent commissioning or gas allocation was verified in the reviewed records. [KEGOC annual report](https://ar2025.kegoc.kz/en/industry-structure.html) and [KEGOC industry overview](https://www.kegoc.kz/en/electric-power/elektroenergetika-kazakhstana/) show different national available capacities for 1 Jan 2026 (20,081 and 22,844.2 MW), not site allocations; scope/methodology requires reconciliation. [Gas law](https://adilet.zan.kz/eng/docs/Z1200000532) and [Environmental Code](https://adilet.zan.kz/rus/docs/K2100000400) provide context, not site approvals. A user-provided Genesis FT founder post advertised a design objective of 99.999%; it is a vendor statement, not proof of any project or connection to JMOT04. No independent operating logs or certification were supplied.

## Contract
Set readiness_profile to data_center_power_v1. Use the eight canonical claim IDs and exact texts in the example, one shared site identifier and jurisdiction, world_fact, at least two independent source groups and no more than 30 days retrieval freshness. Additional ordinary claims are permitted. Each criterion requires a caller-classified source record with readiness_document {criterion, kind} of the named primary-document type below plus an independent_review from a distinct group. Evidence stance must be explicitly supports; conflicts are still considered. Claim/source identity and currency use existing verifier checks. Context and announcements cannot satisfy criteria even when mistakenly coded supports.

| Criterion | Required document kind (plus independent_review) |
|---|---|
| power | firm_power_record: net firm MW at facility delivery point, IT/facility distinction |
| energization | energization_acceptance: site-specific schedule and signed commissioning/energization |
| gas | gas_allocation: firm volume/pressure, winter curtailment and supply contract |
| reserve | reserve_test: critical-load reserve/failure testing including common-mode and backup |
| approvals | permit_register: applicable approvals, conditions and legal/engineering review |
| cost | cost_schedule: delivered cost, capex and gas/transport/O&M/heat-rate assumptions |
| emissions | emissions_record: fuel, efficiency, boundary, applicable emissions and water conditions |
| availability | availability_record: measured uptime at defined boundary, period, exclusions and declared target |

Malformed or weakened profiles fail validation. Missing or unsuitable evidence produces review_required. Even a fully populated profile emits evidence_threshold_met_human_review_required, never approval or certification. The response verifies supplied caller classification, not source authenticity, provenance beyond supplied records, physical power, engineering feasibility, legal or safety compliance; no source discovery is performed. Retrieval date is not document issue date or guarantee that the underlying evidence remains valid. Verify source type, independence, scope, document validity and assumptions manually.

Synthetic demonstrations in tests are fictional, not independent operating data. No separate worker or new public endpoint.


## Second public case: Memphis Colossus I (not Colossus II)

The [Memphis packet](memphis-colossus-public.request.json) uses the same eight canonical claims, 30-day retrieval window and two independent evidence groups including criterion-specific document and independent review. As-of the research retrieval date 22 December 2026, **all eight criteria still require review** in both packets. Unlike Kazakhstan's initial memorandum, the Memphis case has dated public documentary evidence from the power authority, utility and regulator. Nine *separate historical, attributed statements* satisfy the ordinary one-source threshold; this is not nine verified readiness dimensions or independent operating certification. The NVIDIA statement is attributed vendor reporting only.

Run the comparison with the installed package (three cases after the Ohio addendum below):

```bash
python examples/data-center-power-readiness/compare.py
```

Expected comparison: Kazakhstan 0/8 and Memphis 0/8 fully verified; both `review_required`. The former has one verified historical announcement and one non-verifiable prediction; the latter has nine verified attributed historical statements. Counts describe the supplied selections, not comparable site scores. See [draft research case](../../docs/research/data-center-power-readiness-case-draft.md) for the eight evidence gaps and primary source links.

The second case is 3231 Paul R. Lowry Road, former Electrolux site, not the separate Tulane Road Colossus II (utility [separate-site statement](https://www.mlgw.com/images/content/files/pdf/XAIJuly2025Statement.pdf), 22 July 2025). This cross-site evidence is deliberately included as context on the power criterion and must be excluded by the exact subject check. Historical sources are re-retrieved, but their reporting dates and limits remain stated; no current December 2026 operating status, permit completeness, 300 MW energization, measured availability or actual emissions is inferred. The SCHD source was retrieved as indexed page-specific extracts from the official county PDF; full PDF opening was unavailable in the research tool. This limits the scope of the permit review. Both profiles use the unchanged existing implementation.

## Archived research report and citation

The [Data Center Power Readiness reproducibility report (v1.0)](https://doi.org/10.5281/zenodo.25662601) includes the original source ledger, public-only request packets, expected result and replay instructions pinned to [`8c5f46d`](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/8c5f46d1561304642e8c1f84759c0c79eec36c5f). It is a historical, site-specific evidence review, not a peer-reviewed publication, a current operating-state survey or a certification. Cite this independent archive using [CITATION.cff](CITATION.cff); it is not a DOI for the whole Agenda Intelligence repository.

## Third public packet: PORTS-Pike (Ohio), and a separate investment-scope check

The [Ohio addendum](../../docs/research/data-center-power-readiness-ohio-addendum.md) reviews public documents and five related scientific works. The [PORTS-Pike packet](ports-pike-ohio-public.request.json) preserves the exact eight-criterion profile and pins retrieval to December 30 2026. Its expected result is 0/8 complete criteria and `review_required`: seven attributed dated statements verify, a future delivery target is not verifiable, and the actual 8 GW delivery and overrun assertions remain unresolved. The 2 GW proposed generation unit has a different subject identity from the campus; it cannot clear the campus permit criterion. Run the same comparison script (now three cases); the archived original two-case report remains at its pinned commit.

The [Ekibastuz investment-scope packet](ekibastuz-investment-scope-public.request.json) is an **ordinary claim check**, not a fourth readiness score. Two passages of the same Ministry release report USD 10bn and USD 5bn. Each dated attribution verifies, the unambiguous committed total is unresolved, and the same-source independence check is only partially supported. The unrelated JMOT04 estimate is excluded by exact subject. Run:

```bash
agenda-intelligence verify-claims examples/data-center-power-readiness/ekibastuz-investment-scope-public.request.json --format json
```

Source classifications are supplied explicitly. The verifier does not automatically extract monetary amounts or determine the meaning of a contract. The evidence gaps are not proof of site failure or fraud. No runtime or deployment change.
