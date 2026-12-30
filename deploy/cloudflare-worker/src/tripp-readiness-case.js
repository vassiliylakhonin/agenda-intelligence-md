import { agendaNavCss, agendaNavHtml } from './site-nav.js';

export const TRIPP_PATH = '/research/tripp-commercial-readiness';
export const TRIPP_DATA_PATH = TRIPP_PATH + '.json';
export const TRIPP_REPORT_DOI = 'https://doi.org/10.5281/zenodo.25785970';
export const TRIPP_REPORT_TITLE = "TRIPP and the Middle Corridor: Kazakhstan's railway investment opportunity and the 2027–2029 connectivity gap";
export const TRIPP_TITLE = 'TRIPP commercial readiness: Kazakhstan freight evidence';
export const TRIPP_DESCRIPTION = 'Seven evidence checks before committing freight to TRIPP: distinguish political targets, corridor throughput, available capacity, comparable tariffs and freight-data rules.';
const AS_OF = '2026-12-29';
const CONNECTIVITY_AS_OF = '2026-12-30';
const ROOT = 'https://agendamcp.dpdns.org';
const MIDDLE = 'https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org';

const sources = {
  declaration: {title:'TRIPP Accords Declaration, 15 December 2026',url:'https://www.whitehouse.gov/presidential-actions/2026/12/the-trump-route-for-international-peace-and-prosperity-accords-declaration/'},
  remarks: {title:'Multilateral meeting transcript, 15 December 2026',url:'https://www.democrats.senate.gov/newsroom/trump-transcripts/transcript-president-trump-attends-a-multilateral-meeting-at-the-g20-in-miami_-121526'},
  investment: {title:'White House G20 announcement, 15 December 2026',url:'https://www.whitehouse.gov/releases/2026/12/blockbuster-g20-summit-delivers-historic-trade-and-security-wins-for-america/'},
  kazakhstan: {title:'Kazakhstan President at the declaration signing, 15 December',url:'https://www.akorda.kz/ru/prezident-kazahstana-prinyal-uchastie-v-ceremonii-podpisaniya-deklaracii-o-razvitii-marshruta-trampa-15112953'},
  uzbekistan: {title:'Uzbekistan President at the declaration signing, 15 December',url:'https://president.uz/en/lists/view/9963'},
  framework: {title:'Armenia–US Framework Agreement, articles 3 and 6',url:'https://www.mfa.am/en/press-releases/2026/05/26/TRIPP_Framework/13971'},
  signed: {title:'Framework Agreement signing, 4 June 2026',url:'https://www.mfa.am/en/press-releases/2026/06/04/TRIPP_Framework/13981'},
  governance: {title:'Armenian Cabinet approval of shareholder agreement, 26 November',url:'https://www.primeminister.am/en/press-release/item/2026/11/26/Cabinet-meeting/'},
  feasibility: {title:'AECOM preliminary feasibility study, 19 November',url:'https://gov.am/en/articles/%D5%AC%D6%80%D5%A1%D5%B0%D5%B8%D5%BD/preliminary-results-of-the-tripp-project-feasibility-study-presented-to-deputy-prime-minister-mher-grigoryan'},
  site: {title:'Meghri preparatory clearing, 17 December',url:'https://www.primeminister.am/en/press-release/item/2026/12/17/Cabinet-meeting/'},
  traffic: {title:'Kazakhstan MFA, TITR reported freight volumes',url:'https://www.gov.kz/org/mfa-baku/press/news/details/1352758?lang=ru'},
  capacity: {title:'Kazakhstan transport ministry, planned TITR capacity by 2027',url:'https://www.gov.kz/memleket/entities/transport/press/news/details/713568?lang=ru'},
  tarifs: {title:'TITR published tariff index',url:'https://middlecorridor.com/en/for-clients/tariffs'},
  container: {title:'2026 feeder container table, p. 1 row 7 and p. 2 notes',url:'https://middlecorridor.com/images/tariffs/2026/3-en.pdf'},
  wagon: {title:'2026 wagon table, p. 1 rows 2 and 5 and notes',url:'https://middlecorridor.com/images/tariffs/2026/6-en-fix.pdf'},
  data: {title:'Armenia–US January implementation framework, border/customs and data',url:'https://www.mfa.am/en/press-releases/2026/01/14/TRIPP/13721'},
  traceca: {title:'TRACECA eCIM/SMGS memorandum consultations, 27 November',url:'https://traceca-org.org/ru/novosti/single-news/n/traceca_online_consultations_work_on_the_new_memorandum_for_the_electronic_cimsmgs_consignment_not/'},
  kz_mou: {title:'Kazakhstan Transport Ministry, memorandum signed 15 December 2026; announcement 16 December',url:'https://www.gov.kz/org/transport/press/news/details/1350575?lang=ru'},
  btk: {title:'President of Azerbaijan, transport overview: BTK opening and 2024 reconstruction',url:'https://president.az/en/pages/view/azerbaijan/silkroad'},
  nakhchivan: {title:'President of Azerbaijan, railway reconstruction briefing, 11 August 2026',url:'https://president.az/en/articles/view/73251/print'},
  armenia_design: {title:'Armenian Prime Minister, 8 December 2026',url:'https://www.primeminister.am/en/press-release/item/2026/12/08/Nikol-Pashinyan-Conference/'},
  armenia_2027: {title:'Armenian Prime Minister, budget speech, 10 December 2026 (Russian)',url:'https://www.primeminister.am/ru/statements-and-messages/item/2026/12/10/Nikol-Pashinyan-Speech/'},
  turkiye_design: {title:'Türkiye Transport Ministry, Kars–Iğdır–Aralık–Dilucu project specifications and completion target (Turkish)',url:'https://www.uab.gov.tr/haberler/110-milyar-liralik-dev-yatirimin-temeli-yarin-atilacak/'},
  operator_august: {title:'Armenian Prime Minister, railway concession and competitiveness, 24 August 2026',url:'https://www.primeminister.am/en/press-release/item/2026/08/24/Nikol-Pashinyan-Speech'},
  operator_october: {title:'Armenian Prime Minister, Russian Railways meeting, 14 October 2026',url:'https://www.primeminister.am/en/press-release/item/2026/10/14/Nikol-Pashinyan-meeting/'},
  gyumri_kars: {title:'Armenian MFA, Gyumri–Kars rehabilitation working group, 28 April 2026',url:'https://www.mfa.am/en/press-releases/2026/04/28/Armenia-Turkiye/13909'},
  method_tripp: {title:'TRIPP seven-condition checklist, pinned source (29 December snapshot)',url:'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/4ced6518d5e9e91f592f807b2bab12edcde1a325/deploy/cloudflare-worker/src/tripp-readiness-case.js'},
  method_quote: {title:'Central Asia–Caspian corridor quote comparison, pinned example',url:'https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/113f5a032b602f80a82a7a5d4d758ddf433c8e0f/examples/corridor-quote-check-01/README.md'},
  method_handoff: {title:'Central Asia–Caspian CIM/SMGS handoff QA, pinned example',url:'https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/113f5a032b602f80a82a7a5d4d758ddf433c8e0f/examples/cim-smgs-handoff/README.md'}
};

// A dated public evidence packet, not an executable shipment evaluation or new tool.
export function trippReadinessEvidence() {
  return {
    schema_version:'1.0', as_of:AS_OF, last_updated:CONNECTIVITY_AS_OF, mode:'dated_public_case_not_live_evaluation',
    decision:'HOLD_FOR_EVIDENCE', human_review_required:true, authorizes_action:false,
    scope:'Prospective TRIPP via Armenia compared with the existing TITR via Georgia. No shipment, tariff, engineering, financial, customs or legal clearance.',
    throughput:[
      {label:'TITR total, full-year 2025',value:4.1,unit:'million metric tonnes',kind:'reported_observed_volume',source:'traffic'},
      {label:'TITR January–October 2025',value:3.4,unit:'million metric tonnes',kind:'reported_observed_volume',source:'traffic'},
      {label:'TITR January–October 2026',value:4.5,unit:'million metric tonnes',kind:'reported_observed_volume',source:'traffic'},
      {label:'TITR 2026 annualized illustrative run rate',value:4.5 * 12 / 10,unit:'million metric tonnes/year',kind:'arithmetic_not_forecast',source:'traffic'},
      {label:'TITR 2027 capacity target',value:10,unit:'million metric tonnes/year',kind:'planned_capacity_not_accepted_capacity',source:'capacity'},
      {label:'Kazakhstan and Uzbekistan TRIPP joint announcement',value:11,unit:'million tons/year (as stated; ton definition unconfirmed)',kind:'announced_minimum_not_contract',source:'remarks'},
      {label:'Uzbekistan stated potential, initial',value:1,unit:'million tonnes/year',kind:'stated_potential',source:'uzbekistan'},
      {label:'Uzbekistan stated potential, later',value:5,unit:'million tonnes/year',kind:'stated_potential',source:'uzbekistan'}
    ],
    scenario:{conditional_kazakhstan_residual_million: [11-5,11-1], assumed_joint_total:11, status:'hypothetical_not_commitment_or_capacity', assumptions:['Exactly 11 million, not at least 11 million','Same unit, same period and geography','No other origins and no double-counting','Not necessarily freight passing through the existing TITR']},
    tariff_status:'Published 2026 reference tables expire 31 December 2026; ASCO component notes specify 31 March 2026, extension unverified. Not a current quote or TRIPP rate.',
    tariffs:[
      {route:'Altynkol–Aktau–Baku (Alat)–Georgia–Kars–Istanbul',cargo:'loaded 20 ft general-purpose container',usd:2563,unit:'USD/container',published_days:10,source:'container',row:7},
      {route:'Altynkol–Aktau–Baku (Alat)–Georgia–Kars–Istanbul',cargo:'loaded 40 ft general-purpose container',usd:3861,unit:'USD/container',published_days:10,source:'container',row:7},
      {route:'Kostanay–Batumi/Poti',cargo:'grain, oilseed and legumes, loaded plus empty wagon',usd:67,unit:'USD/tonne',published_days:13,source:'wagon',row:5},
      {route:'Zhana-Karagandy–Kars–Erzurum',cargo:'coal, loaded plus empty wagon',usd:77.64,unit:'USD/tonne',published_days:9,source:'wagon',row:2}
    ],
    tariff_limits:['No direct Altynkol–Kars TRIPP through-rate established. Different route endpoints and cargo categories are not price alternatives.','Container notes exclude several Turkish customs, border and transshipment costs; loading and commodity restrictions apply.','Wagon notes exclude rolling stock, Batumi/Poti handling, forwarding and separate fees; transshipment at Akhalkalaki–Kars also excluded.','Delivery times in the tables are indicative and weather-dependent.'],
    gates:[
      {id:'political_framework',label:'Political framework',status:'documented',observed:'Six-country declaration; joint investment and freight announcements are not written volume commitments. Bilateral structure intends 74% US / 26% Armenia; initial 49-year rights conditional on incorporation and defined areas.',sources:['declaration','remarks','investment','kazakhstan','framework','signed','governance'],request:'Obtain operative concession and shareholder documents, applicable access terms and named decision owner.'},
      {id:'segment_capacity',label:'Available segment capacity',status:'partial',observed:'Preliminary feasibility study and preparatory clearing; existing TITR reported volumes and a capacity target do not establish TRIPP slots.',sources:['feasibility','site','traffic','capacity'],request:'Obtain commissioned capacity, service dates, reserved and available slots per rail, port and ferry leg.'},
      {id:'freight_commitment',label:'Committed cargo and tonnage',status:'missing',observed:'Kazakhstan has not specified tonnage in the reviewed statement. Uzbekistan describes potential. No binding cargo volumes or same-unit allocation established.',sources:['remarks','kazakhstan','uzbekistan'],request:'Obtain shipper contracts or signed LOIs, cargo and origin split, time period, unit and overlap rules.'},
      {id:'through_rate',label:'Comparable through-rate',status:'missing',observed:'Existing TITR references only. No matched TRIPP quote, full inclusions or live price established.',sources:['tarifs','container','wagon'],request:'Request both routes with identical origin, destination, cargo, mode, validity, currency, fee scope and service terms.'},
      {id:'non_discriminatory_access',label:'Access and refusal rules',status:'partial',observed:'Declaration supports sovereign and lawful access in principle; specific origin-based eligibility and refusal rules not established.',sources:['declaration','framework'],request:'Obtain written cargo-access criteria, exceptions, appeals and operator commitments; no claim of actual discrimination.'},
      {id:'data_handoff',label:'Freight documents and data governance',status:'partial',observed:'Front/back office design retains Armenian public authority; cross-border data sharing needs a legal framework. TRACECA digital pilots are not evidence of TRIPP deployment.',sources:['data','traceca'],request:'Require field mapping, allowed data recipients, legal basis, schema version and acceptance evidence for document and effect handoff.'},
      {id:'sla_liability',label:'Service levels and liability',status:'missing',observed:'No shipment-specific service agreement, allocation, insurer terms or exception responsibility established.',sources:['framework','site'],request:'Obtain service levels, delay and storage charges, liability allocation, insurance and the named human acceptance owner.'}
    ],
    connectivity_update:{
      as_of:CONNECTIVITY_AS_OF,
      status:'qualitative_connectivity_review_not_operating_forecast',
      relates_to_gate:'segment_capacity',
      decision_unchanged:'HOLD_FOR_EVIDENCE',
      procurement:{
        signed_on:'2026-12-15', reported_on:'2026-12-16',
        finding:'Kazakhstan and Azerbaijan signed a memorandum opening the possibility of Kazakh companies participating in Azerbaijani railway construction and modernization, including Nakhchivan. Potential areas include investment, engineering, rails, rolling stock, equipment and technical services.',
        limits:'Framework cooperation, not an awarded public contract, allocated supplier financing or demonstrated through-freight service. Track named procuring entities, tenders, eligibility, specifications, budgets and awards separately.',
        sources:['kz_mou']
      },
      timeline:{
        finding:'Armenian design and site preparation are documented; major construction is expected to start in 2027. Türkiye targets completion of Kars–Dilucu near the end of 2029.',
        limits:'These are distinct construction milestones, neither an opening date nor a measured two-year operational delay. Physical completion, commissioning and a bookable lawful service are separate conditions.',
        sources:['armenia_design','armenia_2027','site','turkiye_design']
      },
      segment_evidence:[
        {label:'Existing Baku–Tbilisi–Kars (BTK)',evidence:'Opened in 2017; Azerbaijan reports 5 million tons/year capacity after 2024 reconstruction.',kind:'reported_segment_capacity_not_available_slots',missing:'Current allocated and available slots and an end-to-end contractual quote.',sources:['btk']},
        {label:'Mainland Azerbaijan and Nakhchivan',evidence:'On 11 August 2026 Azerbaijan reported 30 km of mainland railway in temporary operation, with 43,000 tons carried by that date; Nakhchivan reconstruction was ongoing.',kind:'dated_reported_partial_operation',missing:'Cross-border acceptance and commissioning of a through service.',sources:['nakhchivan']},
        {label:'Southern Armenian TRIPP section',evidence:'Design commissioned and site clearing reported; a 2027 construction-start expectation.',kind:'preparation_and_construction_target',missing:'Final design, operational acceptance and freight-opening date.',sources:['armenia_design','armenia_2027','site']},
        {label:'Türkiye Kars–Dilucu',evidence:'Türkiye Transport Ministry describes a new railway with intended capacity of 15 million tons/year and an end-2029 completion target.',kind:'design_capacity_and_target_not_observed_traffic',missing:'Completed and accepted infrastructure, connection to Nakhchivan and bookable service.',sources:['turkiye_design']},
        {label:'Yeraskh–Akhurik / Gyumri–Kars',evidence:'Rehabilitation discussions and an Armenian government priority; the October rail concession meeting agreed to establish a joint working group.',kind:'official_discussions_not_operating_authority',missing:'Restored rail interfaces, open borders, concession arrangements, service terms and operating authorization.',sources:['gyumri_kars','operator_october','site']}
      ],
      route_scenarios:[
        {id:'georgia_btk',label:'A. Existing route through Georgia (reference case)',status:'existing_connection_shipment_terms_unverified',finding:'BTK provides the established comparison. Published segment capacity is not unallocated space for a specific shipment.',required:'Match the shipment specification, port handling, dated slot and contractual rate before commercial review.',sources:['btk','tarifs']},
        {id:'armenia_interim',label:'B. Conditional interim connection via Armenia',status:'conditional_not_confirmed_service',finding:'A possible connection via Nakhchivan, Yeraskh, Yerevan and Gyumri to Türkiye depends on restoration of every rail and border interface and enforceable operator arrangements. In August, Armenia’s Prime Minister identified Russian railway management as a competitiveness concern; the October discussions established a working group to examine options.',required:'No verified interim timetable, tariff, concession outcome or operating permission. Obtain the actual operator agreements and applicable independent legal and compliance review; operator identity alone establishes no legal conclusion for a shipment.',sources:['operator_august','operator_october','gyumri_kars','site']},
        {id:'direct_southern',label:'C. Conditional direct southern connection',status:'conditional_not_confirmed_service',finding:'If all links are built, connected and commissioned, the route could provide an additional passage from Azerbaijan to Türkiye. Türkiye’s 15 million and BTK’s reported 5 million tons/year figures describe distinct segment capacities, not actual through traffic, combined usable capacity or utilization. The direct link would not automatically replace BTK or remove Caspian bottlenecks.',required:'Commission every cross-border link and establish capacity, service terms, document acceptance, border permissions and insurance.',sources:['nakhchivan','armenia_2027','turkiye_design','btk','declaration']}
      ],
      commercial_review:{
        procurement:'Track tender notices and awards, named procuring entities, credible funding, scope and contractual milestones before any supplier or investor commitment.',
        freight:'Require evidence of commissioning for every link, operator terms, available capacity or confirmed slot, comparable through-rate, border and document acceptance, insurance and independent legal/compliance review where relevant.',
        cost:'Compare identical cargo, endpoints, validity dates and currency. Include evidenced line haul, port and terminal charges, border/document fees, intermediate handling, last-mile delivery and applicable risk-related costs. Unknown items remain unknown, not zero; no direct TRIPP tariff is established.',
        decision_rule:'If any indispensable condition is unverified, the case remains HOLD FOR EVIDENCE. Seven verified conditions would permit human commercial review, not automatically authorize a shipment.',
        monitoring:'Watch for actual tenders and awards, final design and commissioning, concession decisions, cross-border protocols, a published through-tariff and a documented pilot movement with independently recorded delivery.',
        sources:['kz_mou','declaration','tarifs','container','wagon','operator_october']
      },
      method_checks:[
        {source:'method_tripp',summary:'Original seven-condition checklist and dated evidence packet. This connectivity review adds context without changing HOLD or the original observations.'},
        {source:'method_quote',summary:'Illustrative freight quote comparison: a lower base quote with a different destination and unknown extras cannot be ranked. Compare identical scope and confirmed charges; no estimated TRIPP price follows.'},
        {source:'method_handoff',summary:'Documented historical UN XML inspection and 27 synthetic before/after comparisons. Stable identifiers and the actual operator specification are needed for a prospective rail handoff; synthetic test labels are not operator performance.'}
      ],
      limitations:'Public desk research as of the stated cutoff. Pinned examples are documented methods, not new executions or evidence of actual route, price or operator performance. No engineering inspection, primary survey, independently sampled rates, legal opinion, investment recommendation, procurement award, clearance or shipping recommendation. Unverified preliminary distance estimates are excluded. AI-assisted source cross-checking and drafting; not peer reviewed.'
    },
    archived_report:{
      title:TRIPP_REPORT_TITLE,doi:'10.5281/zenodo.25785970',url:TRIPP_REPORT_DOI,
      creator:'Vassiliy Lakhonin',orcid:'https://orcid.org/0000-0002-7967-8150',
      resource_type:'Report',version:'1.0',publication_year:2026,license:'CC BY 4.0',
      license_url:'https://creativecommons.org/licenses/by/4.0/',peer_reviewed:false,
      limits:'Archived independent report; the DOI registers the report, not a verified operating freight service, investment recommendation or authorization.'
    },
    sources:structuredClone(sources),
    next_step:{label:'Prepare one actual shipment dossier for the existing Middle Corridor deal-risk gate',url:MIDDLE+'/',method:'user_prepares_input',required:['route','cargo','counterparties','dated_sources','risk_question','decision_stage'],limits:'Separate shipment-level review; this packet neither submits a request nor substitutes for required evidence.'}
  };
}

export function trippReadinessHtml({origin=ROOT,escapeHtml:e}) {
  const d=trippReadinessEvidence();
  const rows=d.throughput.map(x=>`<tr><th scope="row">${e(x.label)}</th><td>${e(String(x.value.toFixed(1)))}</td><td>${e(x.unit)}; ${e(x.kind.replaceAll('_',' '))}</td><td><a href="${e(sources[x.source].url)}">Source</a></td></tr>`).join('');
  const rates=d.tariffs.map(x=>`<tr><th scope="row">${e(x.route)}</th><td>${e(x.cargo)}</td><td>$${e(x.usd.toFixed(2))} (${e(x.unit)})</td><td>${x.published_days} days; <a href="${e(sources[x.source].url)}">row ${x.row}</a></td></tr>`).join('');
  const checks=d.gates.map(x=>`<article class="gate"><h3>${e(x.label)} <span class="status">${e(x.status)}</span></h3><p>${e(x.observed)}</p><p><strong>Request:</strong> ${e(x.request)}</p><p>${x.sources.map(k=>`<a href="${e(sources[k].url)}">${e(sources[k].title)}</a>`).join(' · ')}</p></article>`).join('');
  const c=d.connectivity_update;
  const links=keys=>keys.map(k=>`<a href="${e(sources[k].url)}">${e(sources[k].title)}</a>`).join(' · ');
  const cite=keys=>`<p class="source-links">${links(keys)}</p>`;
  const segmentRows=c.segment_evidence.map(x=>`<tr><th scope="row">${e(x.label)}</th><td>${e(x.evidence)}<br><small>${e(x.kind.replaceAll('_',' '))}</small>${cite(x.sources)}</td><td>${e(x.missing)}</td></tr>`).join('');
  const routeCards=c.route_scenarios.map(x=>`<article class="gate"><h3>${e(x.label)}</h3><p>${e(x.finding)}</p><p><strong>Required:</strong> ${e(x.required)}</p>${cite(x.sources)}</article>`).join('');
  const methodCards=c.method_checks.map(x=>`<li>${links([x.source])}: ${e(x.summary)}</li>`).join('');
  const url=origin+TRIPP_PATH;
  const article={'@context':'https://schema.org','@type':'Article',headline:TRIPP_TITLE,description:TRIPP_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',datePublished:AS_OF,dateModified:CONNECTIVITY_AS_OF,citation:TRIPP_REPORT_DOI,author:{'@type':'Organization',name:'Agenda Intelligence'}};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(TRIPP_TITLE)} | Agenda Intelligence</title><meta name="description" content="${e(TRIPP_DESCRIPTION)}"><link rel="canonical" href="${e(url)}"><script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script><style>${agendaNavCss}
  :root{font:100%/1.6 system-ui,sans-serif;color:#172a28;background:#faf9f5}*{box-sizing:border-box}body{margin:0}main,footer{max-width:68rem;margin:auto;padding:1.5rem 1rem}h1{font:500 clamp(2rem,5vw,3.1rem)/1.15 Georgia,serif}h2{font:600 1.6rem/1.3 Georgia,serif;margin-top:2rem}a{color:#15564a;overflow-wrap:anywhere}p,li{max-width:82ch}.hold,.gate{border:1px solid #b6c7be;background:#fff;padding:1rem;margin:.65rem 0;border-radius:.5rem}.hold{border-left:5px solid #9d721d;background:#fff7e8}.status{font-size:.8rem;border:1px solid #b9c8c0;padding:.15rem .45rem;border-radius:.3rem}.table-scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:.5rem;border-bottom:1px solid #cbd6ce;vertical-align:top}footer{border-top:1px solid #cbd6ce}</style></head><body>${agendaNavHtml('projects',true)}<main id="main-content"><p>Transport evidence review · original snapshot ${AS_OF} · connectivity update ${CONNECTIVITY_AS_OF}</p><h1>${e(TRIPP_TITLE)}</h1><p>${e(TRIPP_DESCRIPTION)}</p><div class="hold"><strong>HOLD FOR EVIDENCE.</strong> Project preparation is documented; a commercially usable through service and shipment acceptance are not established. Not an authorization to sign or ship.</div><p><a href="${TRIPP_DATA_PATH}">Read the full evidence packet (JSON)</a> · <a href="${MIDDLE}/">Prepare a separate Middle Corridor shipment dossier</a>. No evaluation, payment or trial is started by opening this page.</p>
  <p><strong>Archived independent report:</strong> <a href="${e(TRIPP_REPORT_DOI)}">${e(TRIPP_REPORT_TITLE)} (Zenodo DOI, v1.0)</a>, Vassiliy Lakhonin (<a href="${e(d.archived_report.orcid)}">ORCID</a>), 2026, <a href="${e(d.archived_report.license_url)}">CC BY 4.0</a>. Not peer reviewed. The archived report is not evidence that freight is bookable or that a shipment is authorized.</p>
  <section aria-labelledby="connectivity-gap">
    <h2 id="connectivity-gap">30 December update: the connectivity gap</h2>
    <p><strong>Infrastructure participation is an opportunity, not a demonstrated freight service.</strong> ${e(c.procurement.finding)} ${e(c.procurement.limits)}</p>${cite(c.procurement.sources)}
    <p>${e(c.timeline.finding)} ${e(c.timeline.limits)}</p>${cite(c.timeline.sources)}
    <div class="table-scroll"><table><caption>Segment evidence and remaining dependencies (dated institutional statements)</caption><thead><tr><th>Segment</th><th>Evidence and status</th><th>What remains unproven</th></tr></thead><tbody>${segmentRows}</tbody></table></div>
    <h3>Three commercial scenarios</h3>${routeCards}
    <h3>Separate procurement from freight readiness</h3><p><strong>Procurement:</strong> ${e(c.commercial_review.procurement)}</p><p><strong>Freight readiness:</strong> ${e(c.commercial_review.freight)}</p><p><strong>Comparable costs:</strong> ${e(c.commercial_review.cost)}</p><p>${e(c.commercial_review.decision_rule)}</p><p><strong>Monitor:</strong> ${e(c.commercial_review.monitoring)}</p>${cite(c.commercial_review.sources)}
    <h3>Reusable checks from existing public research</h3><ul>${methodCards}</ul><p>${e(c.limitations)}</p>
  </section>
  <h2>What the numbers measure</h2><p>The December declaration contains neither the announced USD 350 million-plus investment nor a freight allocation. These are political announcements, not proof of signed shipper commitments.</p><div class="table-scroll"><table><caption>Reported volume, arithmetic and announced targets</caption><thead><tr><th>Measure</th><th>Value</th><th>Unit and status</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table></div><p>The conditional arithmetic 11 minus 5 or 1 gives 6–10 million, only if exactly 11 million in the same unit, period and geography with no other origins or overlap. Not a Kazakhstan obligation or forecast. Even the annualized 5.4 million is arithmetic, not a prediction or an operational-capacity figure.</p>
  <h2>Existing corridor tariff references, not TRIPP quotes</h2><p>${e(d.tariff_status)}</p><div class="table-scroll"><table><caption>Published 2026 references</caption><thead><tr><th>Route</th><th>Cargo and scope</th><th>Published rate</th><th>Published time</th></tr></thead><tbody>${rates}</tbody></table></div><ul>${d.tariff_limits.map(x=>`<li>${e(x)}</li>`).join('')}</ul>
  <h2>Seven conditions before a commercial commitment</h2>${checks}<h2>Use this with an actual shipment</h2><p>Complete the existing <a href="${MIDDLE}/">Middle Corridor deal-risk review</a> using the real route, cargo, counterparties, dated records, decision stage and risk question. Keep unknown evidence explicit. The existing gate performs documentary triage; neither the public case nor its JSON is a callable tool or live rate service. Human review required.</p><p><a href="/research/central-asia-corridor-exposure-2027">Central Asia corridor exposure</a> · <a href="/research/shipment-decision-card">Compare two freight quotes on the same scope</a> · <a href="/work-with-vassiliy#contact">Request a specific documentary review</a></p></main><footer><a href="/project-directory#featured-cases">All research cases</a></footer></body></html>`;
}
