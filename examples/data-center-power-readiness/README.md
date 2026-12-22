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
