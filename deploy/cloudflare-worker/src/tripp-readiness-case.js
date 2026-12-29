import { agendaNavCss, agendaNavHtml } from './site-nav.js';

export const TRIPP_PATH = '/research/tripp-commercial-readiness';
export const TRIPP_DATA_PATH = TRIPP_PATH + '.json';
export const TRIPP_TITLE = 'TRIPP commercial readiness: Kazakhstan freight evidence';
export const TRIPP_DESCRIPTION = 'Seven evidence checks before committing freight to TRIPP: distinguish political targets, corridor throughput, available capacity, comparable tariffs and freight-data rules.';
const AS_OF = '2026-12-29';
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
  traceca: {title:'TRACECA eCIM/SMGS memorandum consultations, 27 November',url:'https://traceca-org.org/ru/novosti/single-news/n/traceca_online_consultations_work_on_the_new_memorandum_for_the_electronic_cimsmgs_consignment_not/'}
};

// A dated public evidence packet, not an executable shipment evaluation or new tool.
export function trippReadinessEvidence() {
  return {
    schema_version:'1.0', as_of:AS_OF, mode:'dated_public_case_not_live_evaluation',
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
    sources:structuredClone(sources),
    next_step:{label:'Prepare one actual shipment dossier for the existing Middle Corridor deal-risk gate',url:MIDDLE+'/',method:'user_prepares_input',required:['route','cargo','counterparties','dated_sources','risk_question','decision_stage'],limits:'Separate shipment-level review; this packet neither submits a request nor substitutes for required evidence.'}
  };
}

export function trippReadinessHtml({origin=ROOT,escapeHtml:e}) {
  const d=trippReadinessEvidence();
  const rows=d.throughput.map(x=>`<tr><th scope="row">${e(x.label)}</th><td>${e(String(x.value.toFixed(1)))}</td><td>${e(x.unit)}; ${e(x.kind.replaceAll('_',' '))}</td><td><a href="${e(sources[x.source].url)}">Source</a></td></tr>`).join('');
  const rates=d.tariffs.map(x=>`<tr><th scope="row">${e(x.route)}</th><td>${e(x.cargo)}</td><td>$${e(x.usd.toFixed(2))} (${e(x.unit)})</td><td>${x.published_days} days; <a href="${e(sources[x.source].url)}">row ${x.row}</a></td></tr>`).join('');
  const checks=d.gates.map(x=>`<article class="gate"><h3>${e(x.label)} <span class="status">${e(x.status)}</span></h3><p>${e(x.observed)}</p><p><strong>Request:</strong> ${e(x.request)}</p><p>${x.sources.map(k=>`<a href="${e(sources[k].url)}">${e(sources[k].title)}</a>`).join(' · ')}</p></article>`).join('');
  const url=origin+TRIPP_PATH;
  const article={'@context':'https://schema.org','@type':'Article',headline:TRIPP_TITLE,description:TRIPP_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',datePublished:AS_OF,dateModified:AS_OF,author:{'@type':'Organization',name:'Agenda Intelligence'}};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(TRIPP_TITLE)} | Agenda Intelligence</title><meta name="description" content="${e(TRIPP_DESCRIPTION)}"><link rel="canonical" href="${e(url)}"><script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script><style>${agendaNavCss}
  :root{font:100%/1.6 system-ui,sans-serif;color:#172a28;background:#faf9f5}*{box-sizing:border-box}body{margin:0}main,footer{max-width:68rem;margin:auto;padding:1.5rem 1rem}h1{font:500 clamp(2rem,5vw,3.1rem)/1.15 Georgia,serif}h2{font:600 1.6rem/1.3 Georgia,serif;margin-top:2rem}a{color:#15564a;overflow-wrap:anywhere}p,li{max-width:82ch}.hold,.gate{border:1px solid #b6c7be;background:#fff;padding:1rem;margin:.65rem 0;border-radius:.5rem}.hold{border-left:5px solid #9d721d;background:#fff7e8}.status{font-size:.8rem;border:1px solid #b9c8c0;padding:.15rem .45rem;border-radius:.3rem}.table-scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:.5rem;border-bottom:1px solid #cbd6ce;vertical-align:top}footer{border-top:1px solid #cbd6ce}</style></head><body>${agendaNavHtml('projects',true)}<main id="main-content"><p>Transport evidence review · as of ${AS_OF}</p><h1>${e(TRIPP_TITLE)}</h1><p>${e(TRIPP_DESCRIPTION)}</p><div class="hold"><strong>HOLD FOR EVIDENCE.</strong> Project preparation is documented; a commercially usable through service and shipment acceptance are not established. Not an authorization to sign or ship.</div><p><a href="${TRIPP_DATA_PATH}">Read the full evidence packet (JSON)</a> · <a href="${MIDDLE}/">Prepare a separate Middle Corridor shipment dossier</a>. No evaluation, payment or trial is started by opening this page.</p>
  <h2>What the numbers measure</h2><p>The December declaration contains neither the announced USD 350 million-plus investment nor a freight allocation. These are political announcements, not proof of signed shipper commitments.</p><div class="table-scroll"><table><caption>Reported volume, arithmetic and announced targets</caption><thead><tr><th>Measure</th><th>Value</th><th>Unit and status</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table></div><p>The conditional arithmetic 11 minus 5 or 1 gives 6–10 million, only if exactly 11 million in the same unit, period and geography with no other origins or overlap. Not a Kazakhstan obligation or forecast. Even the annualized 5.4 million is arithmetic, not a prediction or an operational-capacity figure.</p>
  <h2>Existing corridor tariff references, not TRIPP quotes</h2><p>${e(d.tariff_status)}</p><div class="table-scroll"><table><caption>Published 2026 references</caption><thead><tr><th>Route</th><th>Cargo and scope</th><th>Published rate</th><th>Published time</th></tr></thead><tbody>${rates}</tbody></table></div><ul>${d.tariff_limits.map(x=>`<li>${e(x)}</li>`).join('')}</ul>
  <h2>Seven conditions before a commercial commitment</h2>${checks}<h2>Use this with an actual shipment</h2><p>Complete the existing <a href="${MIDDLE}/">Middle Corridor deal-risk review</a> using the real route, cargo, counterparties, dated records, decision stage and risk question. Keep unknown evidence explicit. The existing gate performs documentary triage; neither the public case nor its JSON is a callable tool or live rate service. Human review required.</p><p><a href="/research/central-asia-corridor-exposure-2027">Central Asia corridor exposure</a> · <a href="/research/shipment-decision-card">Compare two freight quotes on the same scope</a> · <a href="/work-with-vassiliy#contact">Request a specific documentary review</a></p></main><footer><a href="/project-directory#featured-cases">All research cases</a></footer></body></html>`;
}
