import { agendaNavCss, agendaNavHtml } from './site-nav.js';

import { PORTFOLIO_SCRIPT } from './portfolio-analytics.js';

export const MOINTY_CASE_PATH = '/research/mointy-kyzylzhar-railway';
export const MOINTY_CASE_TITLE = 'Mointy–Kyzylzhar: why 322.3 km and 366 km both appear';
export const MOINTY_CASE_DESCRIPTION = 'Trace two published lengths for the Mointy–Kyzylzhar railway to different route options, and distinguish funding approval and track joining from freight availability.';

const sources = {
  routeOptions: 'https://hearings.ndbecology.gov.kz/Public/PubHearings/LoadFile/248712#page=155',
  aiibProject: 'https://www.aiib.org/en/projects/details/2025/approved/kazakhstan-transforming-rail-connectivity-in-kazakhstan-middle-corridor-development.html',
  aiibAppraisal: 'https://www.aiib.org/en/projects/details/2026/_download/Kazakhstan/Combined-Version-APD_P001038-Transforming-Rail-Connectivity-in-Kazakhstan-Middle-Corridor-Development-Phase-I-RMF-updated.pdf',
  worldBank: 'https://www.worldbank.org/en/news/press-release/2026/02/19/world-bank-support-to-enhance-rail-connectivity-and-logistics-in-kazakhstan',
  ktz: 'https://railways.kz/ru/news2026/zavershena-stykovka-glavnogo-puti-novoj-linii-kyzylzhar-mojynty/',
  government: 'https://primeminister.kz/en/news/olzhas-bektenov-introduces-new-chairman-of-the-management-board-to-the-staff-of-nc-kazakhstan-temir-zholy-jsc-32157',
  region: 'https://www.gov.kz/org/karaganda/press/news/details/1341622?lang=ru',
};

export function mointyRailCaseHtml({origin, escapeHtml}) {
  const url = origin + MOINTY_CASE_PATH;
  const title = MOINTY_CASE_TITLE + ' | Vassiliy Lakhonin';
  const article = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: MOINTY_CASE_TITLE,
    description: MOINTY_CASE_DESCRIPTION,
    mainEntityOfPage: url,
    dateModified: '2026-12-09',
    author: {'@type': 'Person', name: 'Vassiliy Lakhonin', url: origin + '/work-with-vassiliy'},
  };
  const link = (key, label, suffix = '') => `<a href="${escapeHtml(sources[key] + suffix)}">${escapeHtml(label)}</a>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(MOINTY_CASE_DESCRIPTION)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:url" content="${escapeHtml(url)}"><meta property="og:description" content="${escapeHtml(MOINTY_CASE_DESCRIPTION)}">
<script type="application/ld+json">${JSON.stringify(article).replace(/</g, '\\u003c')}</script>
<style>
:root{color-scheme:light;color:#192722;background:#faf9f5;font:100%/1.65 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}main,footer{width:min(100% - 2rem,58rem);margin-inline:auto}
main{padding-block:clamp(2rem,6vw,4.25rem) 2.75rem}footer{border-top:1px solid #d1d8d0;padding-block:1.25rem}
a{color:#185743;text-underline-offset:.2em;overflow-wrap:anywhere}a:focus-visible{outline:2px solid #17543f;outline-offset:3px}
.skip{position:absolute;left:1rem;top:1rem;background:white;padding:.45rem .75rem;transform:translateY(-200%);z-index:5}.skip:focus{transform:none}
h1,h2{font-family:Georgia,serif;font-weight:500;line-height:1.1}h1{font-size:clamp(2.05rem,5.5vw,3.75rem);max-width:21ch;margin:.2em 0 .55em}
h2{font-size:clamp(1.55rem,4vw,2.25rem);margin:1.35em 0 .52em}p{max-width:68ch}
.kicker,.label{font-size:.78rem;font-weight:700;letter-spacing:.085em;text-transform:uppercase;color:#36594e}
.byline{color:#46564d;font-size:.94rem}.lead{font-size:clamp(1.04rem,2.4vw,1.24rem);max-width:58ch}
.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:#ced7cd;border:1px solid #ced7cd;margin-block:1.75rem}
.compare div{background:#fff;padding:clamp(.8rem,3vw,1.35rem)}.compare p{margin:.35em 0}.value{font:500 clamp(1.5rem,4vw,2.7rem)/1.15 Georgia,serif;font-variant-numeric:tabular-nums}
.callout{margin-top:1.45rem;border-left:.25rem solid #356d5a;padding:.2rem 0 .2rem 1rem}.callout p{margin:.3rem 0}
table{width:100%;border-collapse:collapse;text-align:left;font-size:.96rem}caption{text-align:left;color:#46564d;margin-bottom:.6rem}thead{background:#eaf0e9}
th,td{border-bottom:1px solid #ced7cd;padding:.7rem .65rem;vertical-align:top}thead th{font-size:.86rem}
td,th{overflow-wrap:break-word}.reading{font-size:.93rem;color:#46564d}footer p{margin:.25rem 0}
@media(max-width:36rem){.compare{grid-template-columns:1fr}table{font-size:.85rem}th,td{padding:.45rem .34rem}th[scope=row]{width:23%}}
${agendaNavCss}</style></head>
<body data-portfolio-page="mointy"><a class="skip" href="#main-content">Skip to content</a>${agendaNavHtml('projects', true)}
<main id="main-content"><article>
<p class="kicker">Middle Corridor · Kazakhstan rail · Independent research</p>
<h1>${escapeHtml(MOINTY_CASE_TITLE)}</h1>
<p class="byline">Vassiliy Lakhonin · Evidence checked <time datetime="2026-12-09">9 December 2026</time></p>
<p class="lead">The railway appraisal uses 322.3 km. A December regional update says 366 km. The design note puts the two figures in different columns of the same route-options table.</p>

<div class="compare" aria-label="Route lengths in the published records">
<div><p class="label">Project appraisal · Option 4 in design note</p>
<p class="value">322.3 km</p><p>The alignment length in the ${link('aiibAppraisal', 'AIIB appraisal, §4.1', '#page=28')}.</p></div>
<div><p class="label">Regional update · Option 1 in design note</p>
<p class="value">366 km</p><p>The figure repeated in the ${link('region', 'Karaganda region’s December update')}.</p></div>
</div>
<p>The ${link('routeOptions', 'design note’s route-options table')} lists 366 km for option 1 and 322.3 km for option 4. It shows why the two figures are not interchangeable. The newer regional release does not explain why it uses 366 km, and neither figure is an as-built survey.</p>

<section aria-labelledby="decision">
<h2 id="decision">Can a shipper plan around it in Q1 2027?</h2>
<div class="callout"><p><strong>Keep it as a contingency. Do not commit volume.</strong> Ask for confirmation that the section is in service and a dated offer covering your route, weeks and volume.</p></div>
<table><caption>Three pieces of evidence and what they can support</caption>
<thead><tr><th scope="col">Signal</th><th scope="col">What the record shows</th><th scope="col">Still to verify</th></tr></thead>
<tbody>
<tr><th scope="row">Funding</th><td>Up to $846m from IBRD and $564m from AIIB are guarantees supporting the same proposed $1.41bn commercial financing. They are not amounts to add to the loan. ${link('worldBank', 'World Bank approval')} · ${link('aiibProject', 'AIIB approval')}</td><td>Financial close or drawdown is not established by those approvals.</td></tr>
<tr><th scope="row">Construction</th><td>${link('ktz', 'KTZ reported joining the main track')} in September; the ${link('region', '3 December update')} still described construction.</td><td>Entry into service and bookable freight capacity.</td></tr>
<tr><th scope="row">Timing</th><td>The ${link('government', '24 November government statement')} targeted completion by year-end 2026. The earlier ${link('aiibAppraisal', 'AIIB appraisal, §3.8.5', '#page=26')} cited December 2027.</td><td>Different stated targets are not proof of a delay or a date for the first freight service.</td></tr>
</tbody></table>
<p class="reading">This is a public-source comparison, not a timetable, quote, or live capacity check. A missing record here does not prove that no such record exists.</p>
</section>
</article></main><footer><p><a data-portfolio-action="mointy_contact_click" href="/work-with-vassiliy#contact">Discuss a route or infrastructure research question with Vassiliy</a></p></footer><script src="${PORTFOLIO_SCRIPT}" defer></script></body></html>`;
}
