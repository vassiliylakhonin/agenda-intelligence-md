import { RESEARCH_PORTFOLIO_PATH } from './research-portfolio.js';
import { PROJECT_DIRECTORY_PATH, webPageHead } from './web-discovery.js';

export const AKTAU_FINANCING_CASE_PATH = '/research/aktau-port-financing';
const PROJECT = 'https://www.ebrd.com/home/work-with-us/projects/psd/53786.html';
const MINUTES = 'https://www.ebrd.com/content/dam/ebrd_dxp/assets/pdfs/strategies-and-policies/ebrd-board-activity/2025/BDSM2516w.pdf#page=7';
const EU_FORUM = 'https://www.eeas.europa.eu/delegations/uzbekistan/global-gateway-trans-caspian-transport-corridor-and-connectivity-investors-forum-key-deliverables_en';
const TITLE = 'Aktau Port Modernisation: what the EBRD financing figures show';
const DESCRIPTION = 'Vassiliy Lakhonin reconciles the EBRD loan, EU grant and disclosed project cost for Aktau Port in Kazakhstan, with primary sources, calculations and open due-diligence questions.';

export function aktauFinancingCaseHtml({origin, escapeHtml, contactEmail}) {
  const url = origin + AKTAU_FINANCING_CASE_PATH;
  const schema = {
    '@context': 'https://schema.org', '@type': 'Article',
    headline: TITLE, description: DESCRIPTION, inLanguage: 'en',
    mainEntityOfPage: url,
    author: {'@type':'Person', name:'Vassiliy Lakhonin', url:origin+RESEARCH_PORTFOLIO_PATH},
    about: ['Aktau Port Modernisation', 'Middle Corridor infrastructure', 'Project financing'],
    citation: [PROJECT, MINUTES, EU_FORUM]
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${webPageHead({title: TITLE + ' | Vassiliy Lakhonin',description:DESCRIPTION,url,escapeHtml}).replace('content="website"', 'content="article"')}
<script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
<style>
:root{color-scheme:light;font:100%/1.65 system-ui,sans-serif;color:#172534;background:#f4f7fa}*{box-sizing:border-box}
body{margin:0}header,main,footer{max-width:56rem;margin:auto;padding:1rem clamp(1rem,4vw,2.5rem)}
header{border-bottom:1px solid #dce5ee}main{padding-bottom:2rem}a{color:#155680;text-underline-offset:.18em}
a:focus-visible{outline:3px solid #155680;outline-offset:3px}h1,h2{line-height:1.15}h1{font-size:clamp(2rem,6vw,3.2rem);max-width:24ch;margin:.35em 0}h2{font-size:clamp(1.35rem,4vw,1.75rem);margin-top:1.5em}p{max-width:72ch}
.kicker{color:#40596b;font-weight:600}.intro{font-size:1.16rem}.finding{border-inline-start:.3rem solid #2b7990;background:#e8f2f7;padding:.7rem 1rem}
.table-wrap{overflow-x:auto;border:1px solid #d4e0ea;border-radius:.55rem;background:white}table{width:100%;min-width:30rem;border-collapse:collapse}
caption{text-align:left;font-weight:700;padding:.72rem}th,td{vertical-align:top;text-align:left;padding:.65rem .72rem;border-top:1px solid #d4e0ea}thead th{background:#edf4f8}
td:nth-child(2){font-variant-numeric:tabular-nums;min-width:8rem}.case-contact{padding:1rem 1.2rem;background:white;border:1px solid #d4e0ea;border-radius:.55rem;margin-top:1.5rem}
.case-contact h2{margin-top:0}.button{display:inline-block;background:#164864;color:white;border-radius:.4rem;padding:.5rem .8rem}.quiet{color:#40596b}
</style></head><body>
<header><nav aria-label="Site"><a href="/">Agenda Intelligence</a> · <a href="${PROJECT_DIRECTORY_PATH}">Projects</a> · <a href="${RESEARCH_PORTFOLIO_PATH}">Vassiliy Lakhonin</a></nav></header>
<main><article>
<p class="kicker">Middle Corridor infrastructure · Public-source research case</p>
<h1>${TITLE}</h1>
<p class="intro">The public disclosures put the cost of modernising Aktau Port in Kazakhstan at €55 million. Which parts of that figure are covered by the published loan and grant ceilings, and which would need confirmation in the signed financing documents?</p>
<p>By <a rel="author" href="${RESEARCH_PORTFOLIO_PATH}">Vassiliy Lakhonin</a> · Based on the research draft dated <time datetime="2026-11-19">19 November 2026</time>.</p>
<p class="finding"><strong>Finding:</strong> the EBRD record alone implies €55m − €35m − €10m = <strong>€10m outside those two published ceilings</strong>. That is a conditional residual, not proof of a funding shortfall. An EU forum summary separately cites a €10.4m contribution. The two sources describe the financing differently; they do not establish that the amounts are comparable or what has been disbursed.</p>
<h2>What the records show</h2>
<div class="table-wrap" tabindex="0" role="region" aria-label="Public financing disclosures"><table><caption>Public records: amounts and what they represent</caption>
<thead><tr><th scope="col">Item</th><th scope="col">Published amount</th><th scope="col">How to read it</th></tr></thead>
<tbody>
<tr><th scope="row">Total project cost</th><td>€55 million</td><td>The disclosed cost of the project. <a href="${PROJECT}">EBRD project summary</a>.</td></tr>
<tr><th scope="row">Revised EBRD loan</th><td>Up to €35 million</td><td>A ten-year multicurrency loan ceiling, not a statement of disbursement. <a href="${PROJECT}">EBRD project summary</a>.</td></tr>
<tr><th scope="row">EU APIF capital grant</th><td>Up to €10 million</td><td>The published grant ceiling is not evidence of the legally committed or drawn amount. <a href="${PROJECT}">EBRD project summary</a>.</td></tr>
<tr><th scope="row">EU forum contribution</th><td>€10.4 million</td><td>The forum describes the contribution in connection with the €35 million loan. Do not substitute it for the EBRD grant ceiling or count it as additional funding without the signed financing schedule. <a href="${EU_FORUM}">EU Delegation forum summary</a>.</td></tr>
<tr><th scope="row">Earlier EBRD approval</th><td>US$20 million</td><td>The board raised the earlier approval to €35 million, rather than authorising an additional US$20 million on top. <a href="${MINUTES}">EBRD Board minutes, item 23</a>.</td></tr>
</tbody></table></div>
<h2>What a reviewer still needs</h2>
<ol>
<li><strong>Signed sources-and-uses schedule:</strong> which sources fund the disclosed cost and on what terms?</li>
<li><strong>Executed grant and loan records:</strong> how much is legally committed, and how was the earlier approval treated in the final agreements?</li>
<li><strong>Comparable downside cash flow and debt service:</strong> what can the same borrower service over the same periods if throughput or receipts are below plan?</li>
</ol>
<h2>Reproduce the comparison</h2>
<p>Use the public disclosures linked above to check the figures and reproduce the EBRD-only calculation. The detailed bankability screen, claim ledger and review record are private working papers, not public sources.</p>
<p class="quiet">Independent worked analysis from public sources, not a client deliverable, an investment recommendation, or an assessment of the current funding position. The underlying draft has no recorded external human sign-off.</p>
<section class="case-contact" id="contact" aria-labelledby="contact-title"><h2 id="contact-title">Need a review of another infrastructure project?</h2>
<p>Send the project, the decision it will inform and the public disclosures you already have. I can scope a review of what the records support, which figures are comparable and what your team still needs to confirm.</p>
<p><a class="button" href="mailto:${escapeHtml(contactEmail)}?subject=Infrastructure%20research%20inquiry%20%7C%20Aktau%20case">Discuss a project with Vassiliy</a> · <a href="${RESEARCH_PORTFOLIO_PATH}">See other research and tools</a></p>
</section></article></main><footer><a href="/trust">Scope and limitations</a> · <a href="/privacy">Privacy</a></footer></body></html>`;
}
