import { COPPER_CASE_PATH } from './copper-evidence-case.js';
import { RESEARCH_PORTFOLIO_PATH } from './research-portfolio.js';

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
  const title = 'AI Evidence, Agent Governance & Middle Corridor Projects | Agenda Intelligence';
  const description = 'Browse public projects by Vassiliy Lakhonin: AI citation review, agent authorization, Central Asia and Middle Corridor evidence, and local document workspaces.';
  const groups = PUBLIC_PROJECT_GROUPS.map(([label, items]) => `
<section><h2>${escapeHtml(label)}</h2><ul>${items.map(([name, href, note]) =>
  `<li><a href="${escapeHtml(href)}">${escapeHtml(name)}</a><p>${escapeHtml(note)}</p></li>`).join('')}</ul></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${webPageHead({title,description,url,escapeHtml})}
<link rel="ai-catalog" href="/.well-known/ai-catalog.json">
<style>body{margin:0;background:#f3f5f9;color:#17202b;font:1rem/1.6 system-ui,sans-serif}header,main,footer{max-width:72rem;margin:auto;padding:1rem clamp(1rem,4vw,2rem)}a{color:#165584;text-underline-offset:.15em}a:focus-visible{outline:3px solid #165584;outline-offset:3px}h1,h2{line-height:1.2}h1{font-size:clamp(1.9rem,5vw,3.3rem);max-width:24ch}section{background:white;border:1px solid #dfe6ee;border-radius:.7rem;padding:1rem 1.2rem;margin:1rem 0}ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.9rem 1.75rem;padding-inline-start:1.25rem}li a{font-weight:650}li p{margin:.22rem 0}p{max-width:75ch}</style>
</head><body><header><nav aria-label="Site"><a href="/">Agenda Intelligence</a> · <a href="${RESEARCH_PORTFOLIO_PATH}">About Vassiliy and project inquiries</a></nav></header>
<main><h1>AI evidence, agent governance and Middle Corridor projects</h1>
<p>Browse public tools and cases from Agenda Intelligence. Open a project to see the evidence it needs, what it returns and where human judgment is required. Browsing this directory does not submit evidence, run a check or spend a trial attempt.</p>
${groups}
<h2>Research and implementation inquiries</h2><p><a href="${RESEARCH_PORTFOLIO_PATH}#contact">Discuss an AI governance pilot, a Central Asia research assignment or a document review project with Vassiliy Lakhonin.</a></p>
</main><footer><a href="/trust">Scope and limitations</a> · <a href="/privacy">Privacy</a> · <a href="/llms.txt">Machine-readable guide</a></footer></body></html>`;
}
