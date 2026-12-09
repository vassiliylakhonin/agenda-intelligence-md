import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { COPPER_CASE_PATH } from './copper-evidence-case.js';
import { RESEARCH_PORTFOLIO_PATH } from './research-portfolio.js';
import { PUBLIC_RESEARCH_CASES, publishedCaseListHtml } from './public-research-cases.js';

export const AGENDA_PUBLIC_ORIGIN = 'https://agendamcp.dpdns.org';
export const PROJECT_DIRECTORY_PATH = '/project-directory';

export const PUBLIC_PROJECT_GROUPS = [
  ['AI evidence and agent governance', [
    ['AI citation and quote checker', 'https://output-verification.agendamcp.dpdns.org/', 'Compare citations, quotes and figures in an AI answer or report against supplied sources.'],
    ['AI agent permissions and delegation', 'https://interaction-trust.agendamcp.dpdns.org/', 'Check whether a proposed agent action has the identity, delegated scope and evidence a human reviewer needs.'],
    ['Vizier: review a proposed agent action', 'https://vizier.agendamcp.dpdns.org/', 'Review one proposed action before execution. The caller must enforce the decision.'],
    ['Wallet transaction evidence review', 'https://agent-financial-guard.agendamcp.dpdns.org/', 'Prepare a proposed transfer or token approval for human review, without signing it.'],
    ['Escrow delivery evidence review', 'https://m2m-escrow-arbiter.agendamcp.dpdns.org/', 'Compare a delivered artifact to an agreed hash or schema and collect items for a reviewer.']
  ]],
  ['Central Asia, transport and trade evidence', [
    ['Middle Corridor shipment documents', 'https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/', 'Review which documents are missing from a shipment file, including the Aktau–Baku route.'],
    ['eCMR D25A handoff replay', '/research/ecmr-d25a-handoff', 'See a reproducible comparison of 20 synthetic sender and receiver XML pairs against UN/CEFACT D25A.'],
    ['Copper shipment evidence', COPPER_CASE_PATH, 'Open a synthetic case about comparing loading and departure times; no purchase or shipment is authorized.'],
    ['Kazakhstan–China border crossing times', '/research/kazakhstan-china-border-crossing-times', 'Reproduce CAREC crossing-time changes for Nur Zholy, Horgos and Altynkol from published sources.'],
    ['Aktau Port financing: EBRD loan and grant reconciliation', '/research/aktau-port-financing', 'Compare public financing ceilings with disclosed project cost and see which signed records are still needed.'],
    ['Corridor financing scenario demo', '/corridor-bankability-screener', 'Run a free comparison using supplied financing assumptions and example thresholds. Not a bankability assessment.'],
    ['Middle Corridor infrastructure and investment evidence', 'https://corridor.agendamcp.dpdns.org/start', 'Read a bankability example and see how individual claims are linked to their sources.'],
    ['Middle Corridor and Caspian research examples', '/research', 'See source-checked examples about route coordination, the Aktau hub and cargo versus container figures.'],
    ['Kazakhstan market-entry evidence', 'https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org/', 'Prepare a project file with your decision question, partner details and dated documents.'],
    ['CIS counterparty and ownership evidence', 'https://cis-secondary-sanctions.agendamcp.dpdns.org/', 'Organize dated screening sources and ownership records for compliance review.'],
    ['Gulf shipping and voyage documents', 'https://gulf-maritime-exposure.agendamcp.dpdns.org/', 'Prepare vessel, route and insurance evidence for a human shipping reviewer.'],
    ['Critical minerals and supplier evidence', 'https://critical-minerals-due-diligence.agendamcp.dpdns.org/', 'Collect procurement or offtake documents and track missing evidence.'],
    ['Export-control evidence preparation', 'https://dual-use-technology-export.agendamcp.dpdns.org/', 'Gather documents and identify unanswered questions for an export-control reviewer.'],
    ['Trade evidence routing', 'https://corridor-sanctions-assistant.agendamcp.dpdns.org/', 'Find the evidence review that matches a regional trade question.']
  ]],
  ['Procurement and document workspaces', [
    ['Supplier Evidence Desk', '/supplier-desk', 'Use a browser-local checklist to prepare a supplier document pack and compare versions.'],
    ['Supplier review sample and quote', '/supplier-review', 'Inspect a synthetic deliverable and learn what a scoped document review includes.'],
    ['Local document archive workspace', '/document-archive', 'Organize files, compare versions and prepare a handover in the browser.'],
    ['Document archive handover sample', '/archive-review', 'Inspect an example handover with duplicates, missing items and source references.']
  ]]
];

export function webPageHead({title, description, url, escapeHtml}) {
  const e = escapeHtml;
  return `<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(url)}">`;
}

export function projectDirectoryHtml({origin, escapeHtml}) {
  const url = origin + PROJECT_DIRECTORY_PATH;
  const title = 'Central Asian Trade and Transport: Cases & Tools | Agenda Intelligence';
  const description = 'Published research by Vassiliy Lakhonin on Central Asian rail, ports, border crossings and freight documents, plus tools for evidence review.';
  const featuredPaths = new Set(PUBLIC_RESEARCH_CASES.map(item => item.path));
  const groups = PUBLIC_PROJECT_GROUPS.map(([label, items]) => `
<section><h2>${escapeHtml(label)}</h2><ul>${items.filter(([, href]) => !featuredPaths.has(href)).map(([name, href, note]) =>
  `<li><a href="${escapeHtml(href)}">${escapeHtml(name)}</a><p>${escapeHtml(note)}</p></li>`).join('')}</ul></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${webPageHead({title,description,url,escapeHtml})}
<link rel="ai-catalog" href="/.well-known/ai-catalog.json">
<style>
footer{box-sizing:border-box;max-width:var(--agenda-width);margin:auto;padding:1.25rem var(--agenda-gutter);border-top:1px solid var(--agenda-line)}
nav{display:flex;gap:.5rem 1.5rem;flex-wrap:wrap}a{color:#205a4c;text-underline-offset:.2em}a:focus-visible{outline:3px solid #205a4c;outline-offset:3px}
h1,h2,h3{line-height:1.15}h2{font-family:var(--agenda-serif)}h2{font-size:clamp(1.55rem,4vw,2.4rem)}
h3{font-size:1.18rem;margin:0}p{max-width:68ch}section{border-top:1px solid #d8d9cf;padding:1.4rem 0}
ul{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1.1rem 2rem;padding:0}li{border-left:2px solid #d8d9cf;padding-left:.85rem}li a{font-weight:650}li p{margin:.45rem 0}.lead{font-size:1.12rem}
@media (min-width:39rem){[aria-labelledby="featured-cases"] ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
${agendaEditorialCss}
${agendaNavCss}</style>
</head><body class="agenda-editorial">${agendaNavHtml('projects')}
<main><p class="agenda-kicker">Research and tools by Vassiliy Lakhonin</p><h1>Evidence for Central Asian trade and transport</h1>
<p class="lead">Start with a published case, then choose a tool if you need to check your own materials. Reading the cases does not run an evaluation or require an account.</p>
<section aria-labelledby="featured-cases"><h2 id="featured-cases">Published research cases</h2><ul>${publishedCaseListHtml(escapeHtml)}</ul></section>
${groups}
<h2>Hire for a scoped review</h2><p><a href="${RESEARCH_PORTFOLIO_PATH}#freight-handoff-review">Discuss an eCMR exchange acceptance review</a> · <a href="${RESEARCH_PORTFOLIO_PATH}#central-asia-research">Discuss a Central Asia research assignment</a> · <a href="${RESEARCH_PORTFOLIO_PATH}#contact">General inquiries</a>. The examples and tools above are not client engagements.</p>
</main><footer><a href="/trust">Scope and limitations</a> · <a href="/privacy">Privacy</a> · <a href="/llms.txt">Machine-readable guide</a></footer></body></html>`;
}
