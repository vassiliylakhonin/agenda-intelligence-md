import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { RESEARCH_PORTFOLIO_PATH } from './research-portfolio.js';
import { EFFECT_ACCEPTANCE_CASE_PATH } from './agent-effect-case.js';
import { AGENT_SECURITY_GATEWAY_CASE_PATH } from './agent-security-gateway-case.js';
import { PUBLIC_RESEARCH_CASES, publishedCaseListHtml } from './public-research-cases.js';
import { DONOR_EVIDENCE_PATH, DONOR_EVIDENCE_TITLE } from './donor-report-evidence-case.js';
import { PAYMENT_RECOVERY_CASE_PATH, PAYMENT_RECOVERY_CASE_TITLE } from './payment-recovery-case.js';
import { SELECTED_WORK_PATH } from './selected-work.js';

export const AGENDA_PUBLIC_ORIGIN = 'https://agendamcp.dpdns.org';
export const AGENDA_OVERVIEW_PATH = '/overview';
export const PROJECT_DIRECTORY_PATH = '/project-directory';

export const PUBLIC_PROJECT_GROUPS = [
  ['Freight handoff checks and corridor research', [
    ['Prepare one eCMR exchange for acceptance', RESEARCH_PORTFOLIO_PATH + '#freight-handoff-review', 'Compare one anonymized sender and receiver pair against agreed requirements. Get a list of changed, missing and unmatched fields to check before go-live.'],
    ['Rail handoff example: CIM/SMGS', 'https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/tree/main/examples/cim-smgs-handoff', 'Replay a synthetic rail handoff and see which fields can be traced back to the source consignment note.'],
    ['Central Asia project research', RESEARCH_PORTFOLIO_PATH + '#central-asia-research', 'For one route or project, distinguish published plans from financing and procurement milestones, with links to the underlying records.'],
    ['Kazakhstan market entry research for foreign companies', RESEARCH_PORTFOLIO_PATH + '#kazakhstan-market-entry-due-diligence', 'An independent Almaty-based researcher compares supplied partner or distributor information with dated public records, lists missing evidence, and prepares questions for local specialists. Read the fictional case before requesting a written quote. Not legal, tax or supplier certification.']
  ],
    ['The EU-backed Central Asia programme is developing a regional eCMR pilot.', 'Read the programme update', 'https://www.eeas.europa.eu/delegations/kazakhstan/central-asian-experts-advance-regional-pilot-digital-freight-transport_en']
  ],
  ['AI output and approval checks', [
    [PAYMENT_RECOVERY_CASE_TITLE, PAYMENT_RECOVERY_CASE_PATH, 'Compare synthetic x402 pending/replay tests and a separate public paid delivery record; a receipt is not proof of completing or recovering an action.'],
    ['Reconcile report figures with source records', '/report-evidence-reconciliation', 'Compare supplied report metrics and source ledger CSVs locally, with an exact discrepancy and source reference in each actionable finding. Download CSV or JSON for human review; no upload, wallet or payment.'],
    [DONOR_EVIDENCE_TITLE, DONOR_EVIDENCE_PATH, 'Compare the fictional 120-participant claim with the supplied excerpt of 102, see the recorded result and identify the review needed before a donor report is submitted.'],
    ['Agent Output Verification: check citations and figures before sharing an AI report', 'https://output-verification.agendamcp.dpdns.org/#one-claim-review', 'Browser and MCP evidence checks compare claims, quotations and figures with supplied source excerpts. Read the saved 120-versus-102 participant case without payment or a trial attempt. A matching claim still needs human review; this is not a factual accuracy or source authentication service.'],
    ['AI Agent Evidence Lab (Hugging Face)', 'https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab', 'Replay recorded results for 24 synthetic regression fixtures. No live evaluations or agent actions.'],
    ['AI evidence evaluation fixture dataset', 'https://huggingface.co/datasets/vassiliylakhonin/ai-evidence-evaluation-fixtures', 'Inspect the synthetic fixtures used by the replay. They are regression tests, not evidence of performance on real submissions.'],
    ['AI Agent Security Gateway benchmark', AGENT_SECURITY_GATEWAY_CASE_PATH, 'Explore 20 recorded synthetic comparisons: authorization, repeat use, and independently observed effects. No live actions.'],
    ['Verify what an AI agent actually did', EFFECT_ACCEPTANCE_CASE_PATH, 'Compare duplicate writes and altered receipts with the expected effect before accepting a workflow in CI.'],
    ['Vizier: check AI agent permission before an MCP tool call', 'https://vizier.agendamcp.dpdns.org/playground#missing-grant', 'The open-source authorization project evaluates an exact action against policy and an owner-signed delegation grant. Try the fictional missing-grant BLOCK or inspect the MCP enforcement proxy. Only an integrated gateway can stop a real call; the hosted service does not execute it.']
  ],
    ['The UK Financial Conduct Authority procured independent AI testing. That is evidence for testing a defined workflow, not demand for a generic checker.', 'See the award', 'https://www.sell2wales.gov.wales/search/show/search_view.aspx?ID=SEP542499']
  ],
  ['Supplier documents and evidence handover', [
    ['Supplier document review: see the deliverable', '/supplier-review', 'See how a synthetic review separates conflicting or expired evidence from missing documents and identifies what to request next. Your team decides eligibility and approval.'],
    ['Prepare a supplier evidence pack', '/supplier-desk', 'Use a browser-local workspace to organize files and compare versions before handing the pack to a reviewer.']
  ],
    ['The EBRD publishes different procurement forms for different procedures. Start from the actual requirements, not a generic checklist.', 'See the EBRD forms', 'https://www.ebrd.com/home/work-with-us/project-procurement/library-of-forms-and-alternative-options.html']
  ]
];

export function webPageHead({title, description, url, escapeHtml}) {
  const e = escapeHtml;
  return `<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(url)}">`;
}

export function projectDirectoryHtml({origin, escapeHtml, researchEnabled = false}) {
  const url = origin + PROJECT_DIRECTORY_PATH;
  const title = 'Kazakhstan logistics & Middle Corridor shipping risk | Agenda Intelligence';
  const description = 'Independent Kazakhstan market entry research, Middle Corridor freight quote review, AI report evidence checks and Vizier agent authorization. Free published examples, scoped written reviews.';
  // The collection describes exactly the visible, read-only research case list.
  // It does not turn those articles into callable tools or promise indexing.
  const collection = {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: title, description, url, mainEntity: {
      '@type': 'ItemList',
      itemListElement: PUBLIC_RESEARCH_CASES.map(({path,title,description}, index) => ({
        '@type': 'ListItem', position: index + 1,
        item: {'@type': 'WebPage', url: origin + path, name: title, description},
      })),
    },
  };
  const groups = PUBLIC_PROJECT_GROUPS.map(([label, items, [context, sourceName, sourceUrl]]) => `
<section><h2>${escapeHtml(label)}</h2><ul>${items.map(([name, href, note]) =>
  `<li><a href="${escapeHtml(href)}">${escapeHtml(name)}</a><p>${escapeHtml(note)}</p></li>`).join('')}</ul>
<p class="market-context">${escapeHtml(context)} <a href="${escapeHtml(sourceUrl)}">${escapeHtml(sourceName)}</a>.</p></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${webPageHead({title,description,url,escapeHtml})}
<link rel="ai-catalog" href="/.well-known/ai-catalog.json">
<script type="application/ld+json">${JSON.stringify(collection).replace(/</g, '\\u003c')}</script>
<style>
footer{box-sizing:border-box;max-width:var(--agenda-width);margin:auto;padding:1.25rem var(--agenda-gutter);border-top:1px solid var(--agenda-line)}
nav{display:flex;gap:.5rem 1.5rem;flex-wrap:wrap}a{color:#205a4c;text-underline-offset:.2em}a:focus-visible{outline:3px solid #205a4c;outline-offset:3px}
h1,h2,h3{line-height:1.15}h2{font-family:var(--agenda-serif)}h2{font-size:clamp(1.55rem,4vw,2.4rem)}
h3{font-size:1.18rem;margin:0}p{max-width:68ch}section{border-top:1px solid #d8d9cf;padding:1.4rem 0}
ul{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1.1rem 2rem;padding:0}li{border-left:2px solid #d8d9cf;padding-left:.85rem}li a{font-weight:650}li p{margin:.45rem 0}.lead{font-size:1.12rem}.market-context{font-size:.925rem;color:var(--agenda-muted)}details{margin:1rem 0}summary{cursor:pointer;font-weight:650}
@media (min-width:39rem){[aria-labelledby="featured-cases"] ul{grid-template-columns:repeat(2,minmax(0,1fr))}}
.skip{position:absolute;z-index:5;left:1rem;top:1rem;background:#fff;padding:.5rem 1rem;transform:translateY(-200%)}.skip:focus{transform:none}
${agendaEditorialCss}
${agendaNavCss}</style>
</head><body class="agenda-editorial"><a class="skip" href="#main-content">Skip to content</a>${agendaNavHtml('projects', false, AGENDA_OVERVIEW_PATH)}
<main id="main-content"><p class="agenda-kicker">Research and tools by Vassiliy Lakhonin</p><h1>Evidence for Kazakhstan market entry, Middle Corridor trade and AI-assisted work</h1>
<p class="lead">Check a Kazakhstan–Central Asia freight document handoff, compare Middle Corridor route and infrastructure evidence, or review a supplier or AI evidence pack. The published examples are free to read.</p>
<nav aria-label="Find the relevant review"><a href="${RESEARCH_PORTFOLIO_PATH}#kazakhstan-market-entry-due-diligence">Research a Kazakhstan distributor or market entry</a><a href="/research/shipment-decision-card">Compare freight forwarder quotes</a><a href="https://output-verification.agendamcp.dpdns.org/#one-claim-review">Check one AI report claim</a><a href="https://vizier.agendamcp.dpdns.org/playground#missing-grant">Check an agent's permission before a tool call</a></nav>
<section aria-labelledby="freight-questions"><h2 id="freight-questions">Questions to resolve before booking or testing a freight exchange</h2>
<ul><li><a href="/research/ecmr-d25a-handoff#kazakhstan-ecmr-status">eCMR in Kazakhstan: treaty status and technical acceptance checks</a><p>Separate legal status, the regional pilot concept and whether the sender and receiver can preserve the agreed data.</p></li>
<li><a href="/research/kazakhstan-china-border-crossing-times">Which Kazakhstan–China border crossing is faster?</a><p>Compare historical CAREC figures for road and rail; they cannot establish today's queue or availability.</p></li>
<li><a href="/research/shipment-decision-card">Compare freight quotes from China to Kazakhstan</a><p><a href="/research/shipment-decision-card?lang=zh-Hans" hreflang="zh-Hans" lang="zh-Hans">中国到阿拉木图：货运报价对比（中文）</a></p><p>See how a terminal-only quote changes after handling and last-mile delivery to the same Almaty warehouse are added. The saved comparison is illustrative, not a live rate; includes a separate China–Europe example and a written review option.</p></li></ul></section>
<section aria-labelledby="middle-corridor-shipping-risk"><h2 id="middle-corridor-shipping-risk">Middle Corridor shipping risk: rail bottlenecks, Caspian ferry delays and infrastructure evidence</h2>
<p>Before choosing a route from China via Kazakhstan and the Caspian Sea, separate historical checkpoint data, a specific shipment's departure record and announced infrastructure capacity. These observations use different time periods and scopes; none on its own is an end-to-end delivery estimate.</p>
<ul>
  <li><h3>Rail border dwell: Dostyk or Altynkol?</h3><p>The 2024 published CAREC figures at the Kazakhstan rail checkpoints were 61.0 hours at Dostyk and 59.9 hours at Altynkol. They are separate historical observations, not live queues, matched shipments or a reason to choose one gateway today. Ask for current rail availability and a comparable door-to-door quote.</p><a href="/research/kazakhstan-china-border-crossing-times#route-brief">See the dated CAREC rail comparison and source links</a></li>
  <li><h3>Caspian ferry departure: Kuryk to Alat</h3><p>The synthetic replay distinguishes a confirmed booked departure, an actual departure and an operator-attributed cause. Missing a confirmed baseline means the delay cannot be measured reliably. Ask for booking and operator records for the same sailing.</p><a href="/research/kuryk-alat-departure-evidence">See three synthetic ferry-delay evidence cases</a></li>
  <li><h3>Rail and port capacity: plans versus operating evidence</h3><p>The Mointy–Kyzylzhar railway appraisal uses 322.3 km; a December regional update uses 366 km. Reconcile the scope before interpreting capacity claims. Aktau port cost and financing disclosures also cover different scopes; neither establishes current available capacity.</p><a href="/research/mointy-kyzylzhar-railway">See the railway alignment evidence</a> · <a href="/research/aktau-port-financing">See the Aktau financing disclosures</a></li>
</ul>
<p><strong>Decision support:</strong> for a particular shipment compare the same cargo, dates, route, booked capacity and delivery scope. <a href="/research/shipment-decision-card">Compare competing freight quotes</a> and <a href="${RESEARCH_PORTFOLIO_PATH}#central-asia-research">scope a written Middle Corridor research review</a>. No live transit-time forecast, carrier booking or clearance is provided.</p></section>
<section aria-labelledby="featured-cases"><h2 id="featured-cases">Published research cases</h2>${researchEnabled ? '<p><a href="/research">Explore the Central Asia Corridor Research Desk and its published case studies</a>.</p>' : ''}<ul>${publishedCaseListHtml(escapeHtml)}</ul></section>
${groups}
<details><summary>Other tools and experiments</summary><ul><li><a href="/corridor-bankability-screener">Corridor financing scenario demo</a><p>Illustrative inputs only. Not a lender assessment.</p></li><li><a href="https://corridor-sanctions-assistant.agendamcp.dpdns.org/">Free trade evidence routing</a><p>Find the specialist review that matches a question.</p></li></ul><p><a href="/.well-known/ai-catalog.json">Full machine-readable service catalog</a></p></details>
<h2>Hire for a scoped review</h2><p><a href="${SELECTED_WORK_PATH}">Selected research and assurance work by Vassiliy Lakhonin</a> · <a href="${RESEARCH_PORTFOLIO_PATH}">Professional background and services</a>.</p><p><a href="${RESEARCH_PORTFOLIO_PATH}#freight-handoff-review">Discuss an eCMR exchange acceptance review</a> · <a href="${RESEARCH_PORTFOLIO_PATH}#central-asia-research">Discuss a Central Asia research assignment</a> · <a href="${RESEARCH_PORTFOLIO_PATH}#contact">General inquiries</a>. The public examples are independent. The organisations linked above are not clients or partners.</p>
</main><footer><a href="/trust">Scope and limitations</a> · <a href="/privacy">Privacy</a> · <a href="/llms.txt">Machine-readable guide</a></footer></body></html>`;
}
