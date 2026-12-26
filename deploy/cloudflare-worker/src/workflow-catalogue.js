// Read-only editorial catalogue. Purchase and fulfilment remain on the external marketplace.
import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';

export const WORKFLOW_CATALOGUE_PATH = '/workflow-catalogue';
const SELLER_URL = 'https://automationworkflows.io/seller/vassiliy-lakhonin';
const MARKETPLACE_PREFIX = 'https://automationworkflows.io/product/';

const groups = [
  {
    id: 'ai-payments', title: 'AI agent payments and billing reconciliation',
    intro: 'Reconcile independently prepared records before accepting a paid API result, releasing an action or reviewing an AI bill.',
    products: [
      {
        id: 'payment-core', slug: 'agent-payment-evidence-assurance-kit-core', price: 49,
        name: 'Agent Payment Evidence Assurance Kit — Core',
        question: 'Did the paid x402 request return the result you expected?',
        input: 'Original authorization and request digests, supplied Base USDC audit records, delivery sequence and separately reviewed redacted action and source evidence.',
        output: 'An evidence-consistency or hold decision, with a recovery trail for human review. It does not sign, pay, retry or dispatch anything.',
        example: 'Six fictional cases: one consistency outcome and five holds. 18 deterministic test groups passed; all six cases executed locally in n8n 2.50.20.',
        boundary: 'Does not verify real settlement, signatures or the truth of source documents.',
      },
      {
        id: 'payment-team', slug: 'agent-payment-evidence-assurance-kit-team', price: 149,
        name: 'Agent Payment Evidence Assurance Kit — Team',
        question: 'Do the payment and delivery records agree across a batch?',
        input: 'A portfolio of 1–100 cases and an independently frozen expected-case manifest. Includes the Core files.',
        output: 'Reports repeated transaction, authorization, operation or case identifiers, missing or unexpected cases, and decision drift. Exports JSON and separate report and issue CSVs.',
        example: '25 deterministic groups passed. Native n8n runs covered an eight-case baseline and a seven-case drift fixture, including a reused transaction, a changed disposition and a missing case.',
        boundary: 'Offline portfolio reconciliation only; a matching record is not proof of settlement or a payment approval.',
      },
      {
        id: 'llm-billing', slug: 'llm-bill-leak-finder-offline-n8n-cost-reconciliation', price: 79,
        name: 'LLM Bill Leak Finder',
        question: 'Can you explain the difference between provider billing lines and trace estimates?',
        input: 'Supplied provider bill lines and independently collected estimates; align the UTC period, provider, organisation, project, model, currency and pricing dimensions.',
        output: 'Flags repeated identifiers, missing periods, mixed scopes, stale pricing and invalid signs; separates non-token charges, discounts and refunds. Includes JSON/CSV input and a strict CSV adapter.',
        example: '33 deterministic checks passed; 12 local n8n scenarios: one consistent, three review and eight hold outcomes.',
        boundary: 'No live provider connection or credentials in the example. Differences are review leads, not proof of overcharging, billed retries or entitlement to refunds.',
      },
    ],
  },
  {
    id: 'agent-review', title: 'Agent actions and email draft review',
    intro: 'Review proposed and observed effects separately. Keep approval and dispatch with a responsible person.',
    products: [
      {
        id: 'agent-effect', slug: 'agent-effect-guard-n8n-ledger-reconciliation', price: 19,
        name: 'Agent Effect Guard',
        question: 'Was an agent action omitted, changed or recorded more than once?',
        input: 'Independent expected-action records and a separate export from the destination system.',
        output: 'A reconciliation of mismatched, duplicated, absent and incomplete evidence for priority human review.',
        example: 'Ten fictional cases include a lost acknowledgement and two matching destination records. 19 JavaScript regression tests and two local n8n branch executions passed.',
        boundary: 'No dispatch, retry, approval or independent verification of actual effects.',
      },
      {
        id: 'email-evidence', slug: 'ai-email-reply-evidence-guard-n8n-draft-preflight', price: 15,
        name: 'AI Email Reply Evidence Guard',
        question: 'Is the reply draft supported by the evidence you supplied?',
        input: 'A proposed email reply and redacted evidence for a manual preflight.',
        output: 'A review result for the human deciding whether the draft is ready; it does not send email.',
        example: 'Five synthetic scenarios executed successfully in local n8n.',
        boundary: 'No automatic dispatch. Check every factual claim, recipient and attachment yourself before sending.',
      },
    ],
  },
  {
    id: 'trade-procurement', title: 'Freight quote comparison and tender evidence',
    intro: 'Find discrepancies in documented commercial scope and bid requirements before a human decision.',
    products: [
      {
        id: 'freight-quote', slug: 'freight-quote-truth-check-n8n-quote-audit', price: 29,
        name: 'Freight Quote Truth Check',
        question: 'Are these freight quotes comparable before prepayment?',
        input: 'Two or more supplied quotations, their delivery points, currencies, validity, scope and excluded charges.',
        output: 'A scope and cost comparison that refuses to rank non-comparable offers.',
        example: 'A fictional $2,800 warehouse quote and a $2,400 different-warehouse quote cannot be ranked. After aligning scope, it compares $2,800.00 with $2,800.01. 15 regression tests and one native n8n execution passed.',
        boundary: 'No booking, customs brokerage, payment or final cost guarantee.',
      },
      {
        id: 'tender-evidence', slug: 'tender-evidence-gate-n8n-bid-document-audit', price: 39,
        name: 'Tender Evidence Gate',
        question: 'Do the supplied bid documents cover the extracted requirements?',
        input: 'An extracted tender requirement register and a separately prepared, redacted bid-document inventory.',
        output: 'Mandatory and optional evidence gaps for a reviewer to compare against the official tender.',
        example: 'A fictional unsigned mandatory declaration and expired certificate create two mandatory gaps. After supplied corrections, one optional gap remains and human review is still required. 16 regression tests and two native n8n runs passed.',
        boundary: 'No legal advice, signature verification, eligibility determination or bid submission.',
      },
    ],
  },
];

export function workflowCatalogueHtml({ origin, escapeHtml }) {
  const e = escapeHtml;
  const url = origin + WORKFLOW_CATALOGUE_PATH;
  const title = 'n8n audit workflows for payments, LLM bills, freight and tenders | Agenda Intelligence';
  const description = 'Compare seven offline n8n audit templates: x402 payment evidence, LLM billing reconciliation, agent actions, email drafts, freight quotations and tender documents.';
  const products = groups.flatMap(group => group.products);
  const collection = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url,
    mainEntity: { '@type': 'ItemList', itemListElement: products.map((p, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'Product', name: p.name, url: url + '#' + p.id, description: p.output,
        offers: { '@type': 'Offer', priceCurrency: 'USD', price: p.price, url: MARKETPLACE_PREFIX + p.slug } },
    })) },
  };
  const productHtml = p => `<article id="${e(p.id)}" aria-labelledby="${e(p.id)}-title">
<div class="product-heading"><h3 id="${e(p.id)}-title">${e(p.name)}</h3><p class="price">$${p.price} <span>USD</span></p></div>
<p class="question">${e(p.question)}</p>
<dl><div><dt>Bring</dt><dd>${e(p.input)}</dd></div><div><dt>Get</dt><dd>${e(p.output)}</dd></div>
<div><dt>Synthetic example</dt><dd>${e(p.example)}</dd></div><div><dt>Limit</dt><dd>${e(p.boundary)}</dd></div></dl>
<p class="buy-row"><a class="buy" href="${e(MARKETPLACE_PREFIX + p.slug)}" aria-label="View ${e(p.name)} for $${p.price} on Automation Workflows">View product · $${p.price}</a><small>Automation Workflows ↗</small></p></article>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="description" content="${e(description)}"><link rel="canonical" href="${e(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(url)}">
<script type="application/ld+json">${JSON.stringify(collection).replace(/</g, '\\u003c')}</script>
<style>${agendaEditorialCss}${agendaNavCss}
.agenda-editorial a{color:var(--agenda-link);text-underline-offset:.2em}
.lead{font-size:1.12rem;max-width:68ch}.page-note{max-width:70ch;color:var(--agenda-muted)}
.jump-links{display:flex;flex-wrap:wrap;gap:.5rem 1.3rem;margin:1.2rem 0 2rem}
.jump-links a{display:inline-flex;align-items:center;min-height:2.75rem}
.category{border-top:1px solid var(--agenda-line);margin:1.8rem 0;padding-top:.7rem;scroll-margin-top:1rem}
.category h2{font:700 clamp(1.5rem,4vw,2.3rem)/1.2 var(--agenda-serif);margin:.75rem 0}
.category>p{max-width:68ch}
.product-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
article{box-sizing:border-box;min-width:0;background:var(--agenda-surface);border:1px solid var(--agenda-line);border-radius:6px;padding:clamp(1rem,3vw,1.35rem);display:flex;flex-direction:column;scroll-margin-top:1rem;overflow-wrap:anywhere}
.product-heading{display:flex;align-items:baseline;gap:.65rem;justify-content:space-between}
.product-heading h3{margin:0;font-size:1.15rem;line-height:1.35}
.price{flex-shrink:0;margin:0;font-weight:700;font-size:1.35rem;color:var(--agenda-link)}
.price span{font-size:.7rem;font-weight:500}
.question{font:700 1.1rem/1.4 var(--agenda-serif);margin:.8rem 0}
dl{margin:.2rem 0 1rem}dl div{border-top:1px solid var(--agenda-line);padding:.65rem 0}
dt{font-weight:700;font-size:.86rem;color:var(--agenda-muted)}dd{margin:.25rem 0 0;font-size:.95rem}
.buy-row{display:flex;align-items:center;flex-wrap:wrap;gap:.6rem;margin:auto 0 0}
.buy{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:2.75rem;padding:.55rem .85rem;background:var(--agenda-link);border:1px solid var(--agenda-link);border-radius:5px;color:#fff!important;text-decoration:none;font-weight:650}
.buy:hover{background:var(--agenda-link-hover);text-decoration:underline}
.buy:focus-visible{outline:3px solid var(--agenda-link);outline-offset:3px}
small{color:var(--agenda-muted)}
.skip{position:absolute;z-index:5;left:1rem;top:1rem;background:#fff;padding:.5rem 1rem;transform:translateY(-200%)}.skip:focus{transform:none}
footer{box-sizing:border-box;max-width:var(--agenda-width);margin:auto;padding:1.25rem var(--agenda-gutter);border-top:1px solid var(--agenda-line)}
@media(max-width:44rem){.product-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:24rem){.product-heading{flex-direction:column;gap:.2rem}}
</style></head><body class="agenda-editorial"><a class="skip" href="#main-content">Skip to content</a>${agendaNavHtml(null, false)}
<main id="main-content"><p class="agenda-kicker">Self-service workflow templates by Vassiliy Lakhonin</p>
<h1>Audit what your automation actually did</h1>
<p class="lead">Seven downloadable n8n workflows for reconciling agent payments, LLM bills, actions, email replies and commercial documents. Start with the review problem you have; no new paid API or credentials are required to run the supplied offline synthetic examples.</p>
<p class="page-note">Each listed price is in USD before any applicable marketplace or payment-provider fees and taxes. Prices and availability checked 26 December 2026; confirm the current terms and files on Automation Workflows. Purchase and fulfilment happen there, not in Agenda Intelligence. <a href="${SELLER_URL}">See the seller's public listings</a>.</p>
<nav class="jump-links" aria-label="Workflow categories">${groups.map(g => `<a href="#${e(g.id)}">${e(g.title)}</a>`).join('')}</nav>
${groups.map(g => `<section class="category" id="${e(g.id)}" aria-labelledby="${e(g.id)}-title"><h2 id="${e(g.id)}-title">${e(g.title)}</h2><p>${e(g.intro)}</p><div class="product-grid">${g.products.map(productHtml).join('')}</div></section>`).join('')}
<section class="category" aria-labelledby="before-purchase"><h2 id="before-purchase">Before purchasing or importing</h2>
<p>Choose one defined task, check the listing's setup instructions, import the workflow initially inactive and run its fictional example manually. The reported test results are local synthetic checks, not customer results, a certification or a guarantee of savings. Prepare independent, authenticated and redacted data for real reviews. These tools do not authorize actions or replace human judgment.</p>
<p><a href="/project-directory">Read free research and evidence examples</a> · <a href="/research/shipment-decision-card">See a free freight quote comparison</a> · <a href="/research/agent-effect-acceptance">See synthetic agent effect verification</a>.</p></section></main>
<footer><a href="/overview">Agenda Intelligence</a> · <a href="/trust">Scope and limitations</a> · <a href="/privacy">Privacy</a></footer></body></html>`;
}
