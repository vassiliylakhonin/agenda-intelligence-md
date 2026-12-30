# From announced megawatts to accepted power: PORTS-Pike, Ohio

Research addendum, 30 December 2026. Vassiliy Lakhonin. Extends the [archived Kazakhstan–Memphis report (v1.0)](https://doi.org/10.5281/zenodo.25662601); the historical archive and original packets remain unchanged. Public documentary review, not peer-review, engineering inspection, investment advice, or certification.

## Decision question

Can a reader rely on a capacity or investment announcement as proof that a particular AI data center has firm, accepted, economically viable power? The answer depends on evidence scope, date, contractual conditions, and the distinction between a design quantity and metered operation.

| Case and evidence date | What the cited record establishes | What is not demonstrated |
|---|---|---|
| JMOT04, Kazakhstan, May 5 2026 | MoU; 50–200 MW planned data center; gas plant up to 250 MW; indicative plant capex USD 200–400m | Site allocation, net firm power, contracted gas, commissioned delivery |
| Memphis Colossus I, May–July 2025 | Utility reported 150 MW delivery at Paul R. Lowry Road; curtailment agreement; construction air-permit decision | Second requested 150 MW delivered; live availability, complete current permits or measured emissions |
| PORTS-Pike, Ohio, Aug–Nov 2026 | Planned ~8 GW IT, ~10 GW gross load, 20-year lease; initial 0.8 GW load utility arrangement subject to upgrades; phased development | 8 GW accepted energized IT load, finalized retail supply as of filing, complete site permits, measured availability and costs |

The first two cases are historical snapshots carried from the December 22 baseline, not refreshed operational assessments. See the [original source ledger](data-center-power-readiness-case-draft.md).

## Ohio contractual and measurement boundaries

The [OpenAI August 17 announcement](https://openai.com/index/openai-joins-ports-pike-project/) describes the campus and expected first capacity in 2028, with buildout through 2032. [SB Energy's November 19 2026 S-1/A, pp. 81–82, 192–193, 210–211](https://www.sec.gov/Archives/edgar/data/2133037/000162828026075026/sbenergy-sx1a3.htm) gives approximately 17 buildings of 472 MW IT each, approximately 10 GW gross load, and 9.2 GW planned neighboring gas generation. The first 0.8 GW of load had a utility service agreement and letter subject to necessary transmission upgrades; remaining transmission agreements were in varying states. Separate retail power and capacity supply agreements had not been finalized/executed as of that filing. Construction/site grading reported by the [developer](https://portscampus.com/updates/ports-pike-phase-1-site-clearing-grading/) is not commissioning.

- 17 × 472 MW = 8,024 MW IT (approximately 8 GW); 10/8 = 1.25 is only a nominal planning ratio, not measured power usage effectiveness (PUE). The initial 0.8 GW is 8% of the planned 10 GW gross load, not necessarily of IT capacity.
- Planned 9.2 GW generation cannot be added to gross load to compute deliverable power. Site-level firm net capacity and accepted delivery require separate evidence.
- [The August SEC exhibit](https://www.sec.gov/Archives/edgar/data/1045810/000104581026000069/sbeoainvidia-portsrelease.htm) announced at least USD 4.2bn regional grid investment; the November S-1/A estimates ~USD 5.1bn AEP infrastructure capital costs passed through under lease terms. The numerical difference USD 0.9bn is between an earlier minimum and a later estimate, not a measured overrun, expenditure or tariff.
- The filing describes a residual-value guaranty capped at USD 105bn for specified triggers associated with initial ~4.25 GW IT, with an option for ~3.78 GW IT further capacity. A guaranty cap is not capex, cash deployed, or a guarantee of all project costs. The filing also discusses outstanding permits/contracts; SB Energy itself had no binding or nonbinding government funding agreement as of the filing.
- [DOE fact sheet](https://www.energy.gov/articles/fact-sheet-department-energy-ensuring-affordable-energy-access-ohio-while-powering-future) and [Batch 1 environmental assessment](https://www.energy.gov/nepa/articles/cx-270956-environmental-site-assessment-esa-batch-1-leased-property-portsmouth) describe public process and defined property. [OPSB's hearing notice](https://opsb.ohio.gov/news/OPSB-plans-public-hearing-for-proposed-power-plant-in-Pike-County) concerns a proposed **2 GW generation unit** (case 26-0746-EL-BGN), with an evidentiary hearing scheduled January 6, 2027. It is not a final generation approval or a permit for the full data center campus.
- [Semafor, December 30](https://www.semafor.com/article/12/30/2026/openais-chip-guru-considers-going-full-vertical) associates Jalapeño with Ohio in reporting on Richard Ho's interview. OpenAI's August announcement identifies the campus as exclusively NVIDIA compute. The current allocation requires authoritative clarification; the interview does not establish a decision to build an OpenAI-owned fab. [Jalapeño announcement](https://openai.com/index/openai-broadcom-jalapeno-inference-chip/) and [initial results](https://openai.com/index/jalapeno-first-results/) are not evidence of campus energy performance.

## Readiness screen: unchanged eight criteria

| Criterion | Outstanding evidence for PORTS-Pike in reviewed records |
|---|---|
| Firm net power | Firm service schedule and delivered net capacity at campus boundary versus peak load; separate conditional service |
| Energization | Signed actual energization and commissioning acceptance, phased delivery dates and delays |
| Gas | Site-specific firm volume, pressure, winter/curtailment conditions; planned generation is insufficient |
| Reserve | Critical-load redundancy, reserve/failure tests and tested curtailment capability |
| Approvals | Applicable final site-wide permit register and independent review, including unit/campus scope |
| Delivered cost | Comparable all-in delivered terms/bills and load assumptions; lease capex/pass-through are not tariff |
| Emissions | Declared fuel, efficiency, facility and environmental boundary, measured data or documented estimates and independent review |
| Availability | Measurement interval, target and exclusions, actual critical-load availability records and independent review |

OpenAI's August design describes recirculating cooling and water calculations after design finalization; no operational water data is inferred. Ohio's packet has **0/8** complete evidence criteria, seven separately classified dated statements, one future prediction, and two unresolved ordinary claims concerning actual delivery and expenditure. All three packets return `review_required`; these are evidence-screen results, not rankings of engineering readiness or findings of non-operation. The profile's original rules are unchanged. The support classifications are supplied manually; the verifier does not discover sources, extract numbers, authenticate documents, certify engineering or verify real-world truth beyond those classifications.

## Separate Kazakhstan claim: Data Center Valley in Ekibastuz

The [Ministry's October 19 release](https://www.gov.kz/org/maidd/press/news/details/1312985?lang=ru) reports approximately USD 10bn in one passage and approximately USD 5bn in another. The difference is USD 5bn (factor two). Without a reconciled definition, neither figure establishes a single committed project total. Do not infer fraud or classify an actual cost overrun. The release's 215 MW reserved, 300 MW next-year target, eventual 1 GW and electricity from USD 0.025/kWh are not evidence of commissioned IT load or a contracted all-in tariff. [December 10 government discussion](https://www.gov.kz/org/mps/press/news/details/1346868?lang=en) covers infrastructure topics, not final approval. [December 14 official embassy release](https://www.gov.kz/org/mfa-bucharest/press/news/details/1349262?lang=en) reports an invitation to OpenAI, not a signed investment or partnership. Ekibastuz and JMOT04 remain separate subjects.

The distinct ordinary claim packet verifies the two attributed statements individually, leaves the unique committed total unresolved, and fails the independent-source threshold when two passages from the same publisher are counted. The exact-site check excludes the unrelated JMOT04 plant estimate. These are assertions on explicit source classifications, not automatic numeric extraction.

## Related research: implications for what to ask investors and operators

- Tselentis et al. (EPFL/MIT), [Delay-aware data center investments under flexible interconnections](https://arxiv.org/abs/2612.07601), December 2026. In a modeled 500 MW system, delivery timing and reliability assumptions affect investment economics. Request conditional/firm capacity by phase, contractual deadlines and delay scenarios; do not treat this modeled result as an Ohio cost estimate.
- Ardestani et al. (Meta), [Provisioning to Runtime Optimization of a 100 MW-Scale AI Cluster](https://arxiv.org/abs/2605.24461v3), October 2026. Authors report operational power measurements at a 150 MW facility. Request telemetry at a declared boundary instead of treating accelerator nameplate or benchmark performance as accepted facility power.
- Wilkins et al. (Stanford/Microsoft), [From Servers to Sites](https://www.alphaxiv.org/abs/2603.18383v1), March 2026. Workload-dependent power profiles differ from static nameplate assumptions. Ask for IT versus facility demand and temporal load traces; their method is not a measurement of PORTS-Pike.
- Xie et al., [Large-Scale Data Center Integration in Power Systems](https://arxiv.org/abs/2610.14264), October 2026; [IEEE journal DOI](https://doi.org/10.1109/JPROC.2026.3743832). Distinguishes uncertainty in load realization from operational variability across time scales. Request documented reserve, peak/ramp assumptions and actual critical-load records.
- Guidi et al., [Assessing the Carbon Emissions and Energy Consumption of U.S. Hyperscale Data Centers](https://arxiv.org/abs/2606.05420), June 2026; [Nature Sustainability DOI](https://doi.org/10.1038/s41893-026-01985-7). Facility-level environmental estimates depend on load scenarios and attributed electricity sources. Record emissions boundary, method, scenario/measurement status and any uncertainty; do not treat modeled values as site metering.

This related-work sample is focused, not systematic. These studies analyze planning, power control, or environmental accounting; our narrow contribution is the evidence boundary on specific project claims. The studies guide evidence requests; they are not criterion-specific independent reviews of Ohio, Memphis, or Kazakhstan, and are not placed in readiness fixtures as verification evidence.

## Reproduce offline

From the repository root with the Python package available:

```sh
python examples/data-center-power-readiness/compare.py
agenda-intelligence verify-claims examples/data-center-power-readiness/ekibastuz-investment-scope-public.request.json --format json
PYTHONPATH=src python -m unittest discover -s tests -p test_data_center_power_readiness.py
PYTHONPATH=src python -m unittest discover -s tests -p test_data_center_power_addendum.py
```

No paid calls, new worker, runtime changes, separate publication, or live data center telemetry. Record the retrieval date separately from the issue date and validity interval. Monitor the Ohio regulatory decision separately rather than inferring approval from the hearing calendar.
