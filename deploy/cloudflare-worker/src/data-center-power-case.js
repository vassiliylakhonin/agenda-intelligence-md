import { agendaNavCss, agendaNavHtml } from './site-nav.js';

export const DATA_CENTER_POWER_PATH = '/research/data-center-power-readiness-kazakhstan-memphis';
export const DATA_CENTER_POWER_TITLE = 'Data center power readiness: Kazakhstan and Memphis';
export const DATA_CENTER_POWER_DESCRIPTION = 'Eight evidence checks distinguish announced power, dated utility delivery and independent readiness evidence. Compare Kazakhstan JMOT04 and Memphis Colossus I.';

const EXAMPLE = 'https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/57dcb986c1fbb895241080be0ccd415ecb0339e6/examples/data-center-power-readiness';
const sources = {
  kaz: 'https://www.gov.kz/org/maidd/press/news/details/1214392?lang=en',
  kegoc: 'https://ar2025.kegoc.kz/en/industry-structure.html',
  kegocOverview: 'https://www.kegoc.kz/en/electric-power/elektroenergetika-kazakhstana/',
  gas: 'https://adilet.zan.kz/eng/docs/Z1200000532',
  environment: 'https://adilet.zan.kz/rus/docs/K2100000400',
  tva: 'https://tva-azr-eastus-cdn-ep-tvawcm-prd.azureedge.net/cdn-tvawcma/docs/default-source/about-tva/board-of-directors/november--7-2024/resolutions/reading-room-11072024g-grtr-100mw-ctc-xai-reso-memo.pdf',
  tvaList: 'https://www.tva.com/about-tva/our-leadership/board-of-directors/approved-resolutions',
  mlgw: 'https://www.mlgw.com/images/content/files/pdf/new/5-5-25%20xAI%20Update.pdf',
  gasFacts: 'https://www.mlgw.com/images/content/files/pdf/2024_MLGW_xAI%20and%20MLGW%20Quick%20Facts%202.pdf',
  schd: 'https://www.shelbytnhealth.com/DocumentCenter/View/7175#page=4',
  nvidia: 'https://nvidianews.nvidia.com/news/spectrum-x-ethernet-networking-xai-colossus/',
  wrongSite: 'https://www.mlgw.com/images/content/files/pdf/XAIJuly2025Statement.pdf',
};

const comparisonRows = [
  [
    "Firm net power",
    "Announced 50–200 MW data center, planned plant up to 250 MW; national KEGOC figures not an allocation",
    "TVA's 150 MW initial agreement subject to demand response; MLGW reported 150 MW delivery in May 2025",
    "Net firm capacity versus peak facility load, scope/derating/curtailment, independent engineering review"
  ],
  [
    "Energization",
    "No site-specific commissioned/energized acceptance in reviewed May announcement",
    "New substation and 150 MW utility delivery reported, NVIDIA supplier profile reported 100,000-GPU training already in October 2024",
    "Signed site commissioning and energization acceptance at defined critical-load boundary; current changes"
  ],
  [
    "Gas",
    "Preference for sites near gas infrastructure, not a supply agreement",
    "2024 utility reported gas service and firm pipeline transmission agreements; May 2025 gas connection and use",
    "Allocation terms: volume, pressure, winter curtailment, maximum load, independent review"
  ],
  [
    "Reserve",
    "No documented site test",
    "TVA considered demand response and regional reserve risk; utility curtailment agreement, two substations",
    "Site-level failure tests and reserve capacity covering common-mode gas/power/cooling/UPS failures"
  ],
  [
    "Approvals",
    "General gas/environment laws, no project-specific approvals in reviewed set",
    "SCHD technical file records construction permit issue on July 2, 2025; named site and requirements",
    "Current applicable operating approvals, site-wide permit register, evidence of conditions and independent review"
  ],
  [
    "Delivered cost",
    "Indicative capital estimates only",
    "MLGW reported prevailing industrial electricity and commercial gas rates, customer-funded upgrades",
    "Comparable committed rate, load/heat rate, backup/financing/operating costs and independent review"
  ],
  [
    "Emissions",
    "No site-specific emissions measurement or auditable fuel/efficiency boundary",
    "SCHD evaluated proposed gas turbines, emission controls, performance-test methods and reporting",
    "Fuel and net efficiency, facility boundaries, actual data and independent documented estimates (including GHG scope)"
  ],
  [
    "Availability",
    "Genesis FT screenshot supplied design objective of 99.999%; no verified link to Kazakhstan project",
    "NVIDIA described training/network metrics; these are not critical-load availability",
    "Declared critical-load target, measurement interval, exclusions, logs and independent review"
  ]
];

export function dataCenterPowerCaseHtml({origin, escapeHtml}) {
  const url = origin + DATA_CENTER_POWER_PATH;
  const title = DATA_CENTER_POWER_TITLE + ' | Vassiliy Lakhonin';
  const article = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: DATA_CENTER_POWER_TITLE, description: DATA_CENTER_POWER_DESCRIPTION,
    mainEntityOfPage: url, dateModified: '2026-12-22', citation: 'https://doi.org/10.5281/zenodo.25662601',
    author: {'@type':'Person', name:'Vassiliy Lakhonin', url:origin+'/work-with-vassiliy'},
  };
  const link = (key, label) => `<a href="${escapeHtml(sources[key])}">${escapeHtml(label)}</a>`;
  const comparisons = comparisonRows.map(([criterion, kazakhstan, memphis, gap], i) =>
    `<li class="criterion"><h3>${i+1}. ${escapeHtml(criterion)}</h3><dl class="comparison">
    <div><dt>Kazakhstan JMOT04</dt><dd>${escapeHtml(kazakhstan)}</dd></div>
    <div><dt>Memphis Colossus I</dt><dd>${escapeHtml(memphis)}</dd></div>
    <div class="gap"><dt>Still needed</dt><dd>${escapeHtml(gap)}</dd></div>
    </dl></li>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(DATA_CENTER_POWER_DESCRIPTION)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:url" content="${escapeHtml(url)}"><meta property="og:description" content="${escapeHtml(DATA_CENTER_POWER_DESCRIPTION)}">
<script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script>
<style>
:root{color-scheme:light;color:#192722;background:#faf9f5;font:100%/1.65 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}main,footer{width:min(100% - 2rem,68rem);margin-inline:auto}
main{padding-block:clamp(1.75rem,5vw,4rem) 2.5rem}footer{border-top:1px solid #cbd6ce;padding-block:1.25rem}
a{color:#185743;text-underline-offset:.2em;overflow-wrap:anywhere}a:focus-visible{outline:2px solid #17543f;outline-offset:3px}
.skip{position:absolute;left:1rem;top:1rem;background:white;padding:.45rem .75rem;transform:translateY(-200%);z-index:5}.skip:focus{transform:none}
h1,h2{font:500 clamp(2rem,5.3vw,3.8rem)/1.13 Georgia,serif;letter-spacing:-.02em}
h1{max-width:24ch;margin:.2em 0 .55em}h2{font-size:clamp(1.5rem,3.5vw,2.3rem);margin:1.5em 0 .55em}
h3{font-size:1.12rem;margin:0 0 .65rem}p{max-width:76ch}
.kicker,.label{font-size:.78rem;font-weight:700;letter-spacing:.075em;text-transform:uppercase;color:#36594e}
.byline{color:#43534a;font-size:.94rem}.lead{font-size:clamp(1.08rem,2.4vw,1.25rem);max-width:65ch}
.callout{background:#fff9ed;border-left:4px solid #8c5b1c;padding:.45rem 1rem;margin:1.35rem 0}.callout p{margin:.45rem 0}
.numbers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem;margin:1.75rem 0}
.numbers article{border:1px solid #cbd6ce;background:#fffefa;padding:1rem;min-width:0}
.numbers h3{font:500 clamp(1.6rem,3.2vw,2.5rem)/1.2 Georgia,serif;margin:.35rem 0}.numbers p{margin:.35rem 0}
.criteria{list-style:none;padding:0;margin:0}.criterion{padding:1.2rem 0;border-top:1px solid #cbd6ce}
.comparison{display:grid;grid-template-columns:1fr 1fr 1.08fr;gap:.75rem;margin:0}.comparison div{padding:.8rem;background:#fffefa;border:1px solid #d6ded6;min-width:0}
.comparison dt{font-weight:700;font-size:.9rem;color:#36594e;margin-bottom:.35rem}.comparison dd{margin:0}.comparison .gap{background:#eef3ee}
.source-list li{margin-bottom:.65rem}code{overflow-wrap:anywhere}.reading{color:#43534a;font-size:.94rem}
@media(max-width:44rem){.numbers,.comparison{grid-template-columns:1fr}.numbers{gap:.5rem}.comparison{gap:.35rem}}
${agendaNavCss}</style></head>
<body><a class="skip" href="#main-content">Skip to content</a>${agendaNavHtml('projects',true)}
<main id="main-content"><article>
<p class="kicker">Infrastructure evidence · Central Asia &amp; USA · Independent research</p>
<h1>${escapeHtml(DATA_CENTER_POWER_TITLE)}</h1>
<p class="byline">Vassiliy Lakhonin · Evidence retrieved <time datetime="2026-12-22">22 December 2026</time></p>
<p class="lead">A planned gas plant of up to 250 MW, a utility reporting 150 MW delivered, and a construction permit for turbines are different evidence. None alone verifies a data center’s firm power or five-nines availability.</p>
<div class="callout"><p><strong>Decision: REVIEW REQUIRED for both evidence packets.</strong> Neither clears any of the eight complete evidence criteria (0 of 8 in each). Memphis has more documented historical statements in the reviewed selection. This is a document gap, not a readiness score, engineering failure, or comparison of national performance.</p></div>
<nav aria-label="On this page"><a href="#criteria">Compare eight criteria</a> · <a href="#reproduce">Reproduce the screen</a> · <a href="#sources">Source ledger</a></nav>
<section aria-labelledby="numbers"><h2 id="numbers">Three numbers, three meanings</h2>
<div class="numbers">
<article><p class="label">Kazakhstan · planned</p><h3>50–200 MW</h3><p>Data center, with a planned gas plant up to 250 MW. A site was still being selected as of ${link('kaz','5 May 2026, MAIDD')}. Not firm site output.</p></article>
<article><p class="label">Memphis · dated delivery</p><h3>150 MW</h3><p>${link('tva','TVA conditional approval')}; ${link('mlgw','MLGW, 5 May 2025')} reported 8 MW + 142 MW at two substations and a curtailment agreement. Not confirmation of 300 MW today.</p></article>
<article><p class="label">Memphis · permit nameplates</p><h3>247.2 MW</h3><p>15 × 16.48 MW in the ${link('schd','July 2025 public permit evaluation')}. An arithmetic sum, not installed or verified net operating output. Do not add it to 150 MW.</p></article>
</div>
<p>Memphis refers to Colossus I at Paul R. Lowry Road, not Colossus II at Tulane Road. The ${link('wrongSite','separate Tulane Road utility statement, 22 July 2025')} describes a different site and must not be combined.</p>
</section>
<section aria-labelledby="criteria"><h2 id="criteria">Eight evidence criteria</h2><p>Same requirements for both sites. The following public records explain why each criterion remains unresolved.</p><ol class="criteria">${comparisons}</ol></section>
<section aria-labelledby="reproduce"><h2 id="reproduce">Reproduce the evidence screen</h2>
<p>Run both public-source packets with the installed Agenda package:</p><p><code>python examples/data-center-power-readiness/compare.py</code></p>
<p><a href="${EXAMPLE}">Open the pinned GitHub fixtures, instructions and comparison script</a> (free, offline; no paid agent call).</p>
<p><strong>Archived report:</strong> Vassiliy Lakhonin (<a href="https://orcid.org/0000-0002-7967-8150">ORCID</a>), <a href="https://doi.org/10.5281/zenodo.25662601">Data Center Power Readiness: A Reproducible Public-Evidence Comparison of Kazakhstan JMOT04 and Memphis Colossus I, v1.0 (Zenodo DOI)</a>. The AI-assisted report includes 11 source-ledger records and 18 regression tests, comparing Kazakhstan JMOT04 with Memphis Colossus I.</p>
<p>Both return <code>review_required</code>. Memphis supports nine narrowly dated, attributed historical statements in the ordinary verifier; Kazakhstan supports one historical memorandum statement (and a non-verifiable design prediction). These counts are not readiness or maturity scores. The profile requires exact site identity, jurisdiction, two independent evidence groups, criterion-specific documents and independent review, plus a 30-day retrieval horizon. Retrieval date is not document validity or issue date. Caller-supplied evidence classifications are screened, not independently authenticated.</p>
</section>
<section aria-labelledby="sources"><h2 id="sources">Primary-source ledger</h2><ul class="source-list">
<li>${link('kaz','Kazakhstan MAIDD, 5 May 2026')} — memorandum, planned capacities, estimated capital costs and site selection as then described.</li>
<li>${link('kegoc','KEGOC 2025 annual report')} and ${link('kegocOverview','industry overview')} — national capacity figures, not site-specific allocation. ${link('gas','Gas Law')} and ${link('environment','Environmental Code')} — general legal context only.</li>
<li>${link('tvaList','TVA approved board resolutions, 7 November 2024')} and ${link('tva','resolution and memo, pp. 1–3')} — conditional initial power arrangement, demand response and reserve risk.</li>
<li>${link('mlgw','MLGW public update, 5 May 2025, pp. 1–3')} — reported delivery, curtailment, connection and rates; second increment pending as then described.</li>
<li>${link('gasFacts','MLGW 2024 Quick Facts, p. 1')} — gas service and firm transmission agreements reported; detailed contractual terms undisclosed.</li>
<li>${link('schd','Shelby County Health Department July 2025 technical permit evaluation, 01156-01PC')} — historical construction permit issue and reviewed configuration, pp. 3–5, 8–9, 13, 15, 17–19. Only indexed page-specific text from the official PDF was accessible during review; full PDF opening was unavailable. Not current operating clearance.</li>
<li>${link('nvidia','NVIDIA, 28 October 2024')} — partner-reported training cluster, not independent electrical uptime certification.</li>
<li>${link('wrongSite','MLGW, 22 July 2025')} — separate Tulane Road site, explicitly excluded.</li>
</ul>
<p class="reading"><strong>Limits:</strong> no contemporary operating permit, uptime certification or measured current emissions report was verified in the reviewed Memphis material. No current operating state is inferred. A missing record here does not prove it does not exist. This is not engineering, legal, financial, permitting, environmental or safety certification.</p>
</section></article></main>
<footer><p><a href="/project-directory#featured-cases">See other public research cases</a> · <a href="/work-with-vassiliy#contact">Discuss an infrastructure evidence question with Vassiliy</a></p></footer></body></html>`;
}
