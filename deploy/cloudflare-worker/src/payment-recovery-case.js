import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';

export const PAYMENT_RECOVERY_CASE_PATH = '/research/x402-payment-recovery-evidence';
export const PAYMENT_RECOVERY_CASE_TITLE = 'x402 payment recovery evidence: paid result missing, should an agent retry?';
const DESCRIPTION = 'Reproduce offline x402 payment and result recovery controls: exact request, pending settlement, duplicate-safe recovery and mismatched evidence. Independent paid delivery is separate from proof of recovery.';
const REPO = 'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/d60a8fcb0724327e90d08f215b239e9367362937/';
const TEST = REPO + 'deploy/cloudflare-worker/test/x402-v2.test.js';
const DOCS = REPO + 'docs/deployment/payment-execution.md';
const ADR = REPO + 'docs/adr/0039-entry-pricing-and-paid-recovery.md';
const SETTLED = 'https://settled.tools/e/14272471';
const CHAIN = 'https://basescan.org/tx/0x4f169c4a66be114ba44353e8567f0278a8d6d5e1a48c6d34729c317d44bb2420';
const CORE = 'https://automationworkflows.io/product/agent-payment-evidence-assurance-kit-core';
const TEAM = 'https://automationworkflows.io/product/agent-payment-evidence-assurance-kit-team';
const PREPRINT = 'https://www.alphaxiv.org/abs/2612.x402-payment-reconciliation-http-failures';
const ARCHIVE = 'https://doi.org/10.5281/zenodo.25703944';

const scenarios = [
  {id:'completed-exact-request',test:'successful standard payment returns a recoverable result exactly once',http:'200 → 200 replay',evaluations:'1',facilitator_settle_calls:'1',finding:'Original result replayed with X-Payment-Replayed: 1; same synthetic request is evaluated once.'},
  {id:'changed-request',test:'successful standard payment returns a recoverable result exactly once',http:'409',evaluations:'1 total',facilitator_settle_calls:'1 total',finding:'After the original completed test, changed input cannot recover that payment; no additional evaluation or settlement call.'},
  {id:'pending-settlement',test:'pending settlement hides the evaluated output and retries settle only without a recorded tx and never evaluates twice',http:'503 → 503 → 200',evaluations:'1',facilitator_settle_calls:'2',finding:'Output is hidden while confirmation is pending. After simulated confirmation the original result is released. Two mocked settlement requests are not two verified transfers.'},
  {id:'wrong-onchain-nonce',test:'a facilitator success without the correct onchain nonce never releases the result',http:'503',evaluations:'Not asserted',facilitator_settle_calls:'Not asserted',finding:'A mock facilitator success cannot release the result with the wrong on-chain nonce.'}
];
export function paymentRecoveryEvidence() {
  return {
    schema_version:'agenda.x402-payment-recovery-case.v1',
    synthetic:{test_source:TEST,protocol_docs:DOCS,decision_record:ADR,
      scenarios:scenarios.map(s=>({...s})),
      limitations:'Offline test fixtures and simulated chain/facilitator/ledger. No live settlement, actual authorization material or independent recovery claim.'},
    independent_paid_delivery:{date:'2026-12-26',service:'Agentic Interaction Trust',checker:SETTLED,transaction_explorer:CHAIN,
      establishes:'Public independent paid delivery on a separate service; not proof of recovery after an error or duplicate-charge prevention in production.'},
    operator_boundary:'Stop on uncertain payment or delivery; preserve the original authorized request and evidence privately; reconcile receipt and independent outcome before any separately approved action. No automatic retry, signing or new payment.',
    public_proof_of_independent_503_recovery:'not_established',
  };
}

export function paymentRecoveryCaseHtml(origin,escapeHtml) {
  const e=escapeHtml,url=origin+PAYMENT_RECOVERY_CASE_PATH;
  const rows=scenarios.map(s=>'<tr><th scope="row">'+e(s.id)+'</th><td>'+e(s.http)+'</td><td>'+e(s.evaluations)+'</td><td>'+e(s.facilitator_settle_calls)+'</td><td>'+e(s.finding)+'</td></tr>').join('');
  const article={'@context':'https://schema.org','@type':'Article',headline:PAYMENT_RECOVERY_CASE_TITLE,description:DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',datePublished:'2026-12-26',citation:[PREPRINT,ARCHIVE]};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(PAYMENT_RECOVERY_CASE_TITLE)} | Agenda Intelligence</title><meta name="description" content="${e(DESCRIPTION)}"><link rel="canonical" href="${e(url)}"><meta property="og:type" content="article"><meta property="og:title" content="${e(PAYMENT_RECOVERY_CASE_TITLE)}"><meta property="og:description" content="${e(DESCRIPTION)}"><meta property="og:url" content="${e(url)}"><script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script>
<style>${agendaEditorialCss}${agendaNavCss}article{max-width:78ch}section{border-top:1px solid #cbd1c7;padding-top:1.1rem;margin-block:1.4rem}h2{font-family:var(--agenda-serif)}a{color:#185743;text-underline-offset:.2em}.table-wrap{overflow-x:auto}table{border-collapse:collapse;text-align:left;width:100%}th,td{border:1px solid #cbd1c7;padding:.5rem;vertical-align:top}code{overflow-wrap:anywhere}.fine{color:#45544c}</style></head>
<body class="agenda-editorial">${agendaNavHtml('projects')}<main><article><p class="agenda-kicker">Agenda Intelligence · Payment and delivery evidence</p>
<h1>${e(PAYMENT_RECOVERY_CASE_TITLE)}</h1>
<p>A payment may have settled even if an agent receives HTTP 503, a timeout or no saved result. HTTP status, a settlement receipt and delivery of the requested result are different facts. Do not infer that another payment is needed or that an operation completed. First reconcile the exact authorized request, payment evidence and the observed result.</p>
<section id="worked-payment-delivery-review"><h2>Worked sample: payment reference, delivered report, acceptance decision</h2>
<p><strong>Fictional buyer:</strong> a team has one payment reference and a delivered citation for 8 workshops. It cannot infer acceptance from a receipt, a matching digest or a single archive record.</p>
<ol><li><strong>Delivery:</strong> the original source is initially unavailable; the citation result is inconclusive. Restoring the exact pinned source makes it matched, preserving all seven payment, delivery and source bindings. No payment is retried.</li><li><strong>Result:</strong> the number 8 is unchanged, but an alternate hand-mapped draft says all regions rather than north-region. The typed declaration check returns <code>hold</code> with <code>scope_mismatch</code>.</li><li><strong>Recorded effect:</strong> one archive record is visible at fictional tick 5, before the declared bound of tick 10. At tick 10 two records are visible and <code>duplicate_effect</code> is detected. The separate single-record control matches the supplied finality contract.</li></ol>
<p><strong>Decision:</strong> hold for human review, even for matching inputs; no release, retry or payment is approved. These are synthetic variants with a fictional payment correlation label, not a settled transaction, production protocol validation or authenticated customer record. Declarations are hand-mapped; source authenticity, factuality, actual finality and authorization are not assessed.</p>
<p><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/payment-delivery-review">Open the complete offline replay and instructions</a> · <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/examples/payment-delivery-review/results.json">Read the recorded synthetic result (JSON)</a>. From the repository root with Node 20+ and Python 3.10+:</p>
<pre style="white-space:pre-wrap"><code>node examples/payment-delivery-review/replay.mjs</code></pre>
<p>See the pinned <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/f315cd8b7a746559d4a7c4362ceaabab538ecb43/examples/output-verification/typed-claim-contract">typed-claim contract</a> and <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/f315cd8b7a746559d4a7c4362ceaabab538ecb43/examples/agent-effect-finality">bounded finality check</a> for inputs and limits. No network or upload is needed.</p>
<p><a href="/work-with-vassiliy#contact">Discuss an independent review</a> of one non-confidential payment/delivery evidence case and what the team already checks.</p></section>
<section id="research-preprint"><h2>Payment settled but the API returned 503: what should an agent check?</h2>
<p>Treat the missing response as an unresolved outcome, not proof of failed payment. Compare four records for the original logical request: expected price and recipient, HTTP attempts with payment references, the confirmed settlement event, and separately observed delivery. A matching set is evidence for review, not authorization to retry or repay.</p>
<p><strong>Related preprint:</strong> <a href="${PREPRINT}">Paid but Not Delivered: Verifying x402 Agent Payments After HTTP Failures</a>, by Vassiliy Lakhonin, published 27 December 2026 on alphaXiv AI Track; <a href="${ARCHIVE}">archived research artifact (Zenodo DOI)</a>. In 21 constructed synthetic cases, the reconciliation rule matched the four intended positive cases and held all seventeen intended review cases. The simpler HTTP-plus-settlement diagnostic falsely accepted thirteen review cases. These are selected regression cases, not production incident rates, peer review, independently verified settlement or an exactly-once guarantee.</p></section>
<section id="replay"><h2>Offline synthetic test evidence</h2>
<p>The existing x402 test suite exercises the deployed payment/recovery implementation with a simulated chain, facilitator and ledger. These outcomes are tests, not real transactions or a promise of zero duplicate charges.</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Case</th><th scope="col">HTTP sequence</th><th scope="col">Evaluations</th><th scope="col">Mock settlement requests</th><th scope="col">Observed test finding</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>The last two rows represent uncertainty and incorrect confirmation evidence. An unsettled authorization and an already settled transfer are not interchangeable. The number of mock settlement requests does not establish on-chain transfers. Public independent recovery after HTTP 503 is not established.</p>
<p><a href="${PAYMENT_RECOVERY_CASE_PATH}.json">Read the sanitized test summary (JSON)</a> · <a href="${TEST}">Inspect the pinned tests</a> · <a href="${ADR}">Read the recovery decision record</a>.</p>
<p>To reproduce locally, use the pinned repository code and its existing test command. The following selects the specific synthetic tests, without real signing or sending payments:</p>
<pre><code>cd deploy/cloudflare-worker
node --test --test-name-pattern="successful standard payment returns|pending settlement hides|a facilitator success without" test/x402-v2.test.js</code></pre></section>
<section id="citation-source-recovery"><h2>Citation delivery: recheck the source, not the payment</h2>
<p>When a delivered answer cites an unavailable source, payment confirmation and a matching delivery digest do not establish correct citation placement. The <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/df5ce1f0a74de27c013695f4d12e4915a5a7274d/examples/output-verification/source-recovery">offline source-recovery example</a> records two observations of the same delivered bytes, delivery ID, payment ID and payment reference digest. Only the originally pinned source is restored.</p>
<ul><li>Correct pages: inconclusive while the source is unavailable; matched for human review when the exact source returns.</li><li>Wrong page: inconclusive, then rejected when the exact source establishes the mismatch.</li><li>Missing required quote: rejected before and after source restoration; a different source snapshot cannot resolve uncertainty.</li></ul>
<p><strong>Test evidence, 1 January 2027:</strong> 13/13 new local regression tests passed. <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/pull/822">Merged PR #822</a> and the <a href="https://github.com/x402-foundation/x402/issues/3678#issuecomment-8279221750">public x402 discussion</a> document the demonstration.</p>
<p class="fine">Synthetic, AI-assisted, local example; no live payment, settlement or source-authenticity verification, factuality assessment, network retry, seller re-execution or ext-delivery conformance claim. A matching citation still requires human review. No hosted tool or payment workflow has changed; independent review of this example is not yet established.</p></section>
<section id="independent-delivery"><h2>Separate public evidence: independent paid delivery</h2>
<p>On 26 December 2026, a public <a href="${SETTLED}">Settled checker record</a> for Agentic Interaction Trust and its <a href="${CHAIN}">public transaction explorer record</a> provide evidence of an independently paid delivery on that separate service. This is not a demonstrated 503 recovery, a production repeat-payment test, a customer order trend or a claim of factual assessment. The linked records are public; no private authorization or payer identity is reproduced here.</p></section>
<section id="business-af-comparison"><h2>Offline comparison with Business AF</h2>
<p><a href="https://github.com/businessafservices-sys/business-af-agent-utilities/blob/main/integration-kit/examples/merchant-reconciliation.md">ReceiptVerify AF</a> checks finalized Base USDC transfer evidence, while Agenda Output Verification assesses delivery evidence. In an offline comparison using simulated transfer verdicts, Business AF independently reproduced all five expected decisions, with one eligible for human review and four held. Ten repeat/order-invariance checks and four additional negative checks also passed. No real funds, customer data, live paid calls, authenticated delivery evidence or automatic posting were involved. This was a synthetic comparison, not a production integration or commercial partnership.</p></section>
<section id="reconciliation"><h2>Distinguish evidence before taking the next action</h2>
<ol><li>Keep the original authorized request, payment evidence and response status privately; do not provide signatures, credentials or private logs.</li><li>Reconcile the receipt/authorization, independently observed outcome and exact requested effect; payment confirmation alone does not establish delivery.</li><li>If evidence is uncertain, stop for a human decision. Use the serving provider's documented recovery path within its applicable window only when authorized. Do not automatically retry, obtain a new signature, or transfer funds.</li></ol>
<p><a href="${DOCS}">Existing payment and recovery documentation</a> · <a href="/research/agent-effect-acceptance">Action-to-outcome evidence: verify the recorded effect</a> · <a href="/research/ai-agent-security-gateway">Authorization and effect benchmark (synthetic)</a> · <a href="https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab">Recorded AI evidence lab fixtures</a>.</p></section>
<section id="kits"><h2>Choose a redacted evidence review workflow</h2>
<p>Use the free public examples first. If the team needs a supplied-record review workflow, the existing Agent Payment Evidence Assurance Kit is offered in two alternatives:</p>
<ul><li><a href="${CORE}">Core kit (individual cases)</a>: six synthetic scenarios and local workflow examples.</li><li><a href="${TEAM}">Team kit (portfolio review)</a>: includes Core and a 1–100-case portfolio workflow. Choose Team instead of buying both.</li></ul>
<p class="fine">These products organize supplied redacted evidence; they do not independently authenticate signatures, establish settlement or factual accuracy, guarantee recovery or authorize an agent action. No automatic signing, payment, retry or dispatch. Product links open the merchant's browser-rendered listings; review current terms there. No payment is initiated by this case.</p>
<p><a href="/work-with-vassiliy#contact">Discuss one scoped payment/effect review with Vassiliy Lakhonin</a>. Start with a non-confidential description of the case and desired deliverable, no raw keys, signatures, customer records or logs.</p></section></article></main></body></html>`;
}
export function paymentRecoveryCaseGuide(origin) {
  return '\n\n## Agent payment recovery and delivery evidence\n'
   + `- [x402 payment recovery offline replay](${origin}${PAYMENT_RECOVERY_CASE_PATH}) and [sanitized case summary](${origin}${PAYMENT_RECOVERY_CASE_PATH}.json) — read-only synthetic evidence; independent paid delivery is a separate observation, not proof of error recovery.\n`
   + `- [Existing recovery protocol documentation](${DOCS}) — retain original authorization/request privately; review before action. No automatic payment, signing or replay.\n`
   + `- Existing supplied-evidence workflows: [Core](${CORE}) or [Team, includes Core](${TEAM}) (browser-rendered merchant listings; human purchase decision). Not independent settlement verification.\n`;
}
export function paymentRecoveryCaseCatalog(origin,host) {
  return [['','text/html',PAYMENT_RECOVERY_CASE_TITLE],['.json','application/json','x402 payment recovery evidence summary']].map(([suffix,type,displayName])=>{
    return {identifier:'urn:air:'+host+':artifact:x402-payment-recovery-evidence'+suffix,displayName,type,url:origin+PAYMENT_RECOVERY_CASE_PATH+suffix,
      description:'Read-only sample and synthetic offline test outcomes; not a payment tool or an independent production recovery proof.',
      capabilities:['read-public-case'],tags:['x402','payment-recovery','outcome-evidence','read-only'],representativeQueries:['x402 payment confirmed but API response missing','prevent duplicate payment when agent receives HTTP 503','agent payment delivery evidence recovery']};
  });
}
export function paymentRecoveryCaseEntity(origin) {
  return {id:origin+'/entitymap.json#payment-recovery-evidence',slug:'payment-recovery-evidence',name:'Agent payment recovery evidence',type:'public_work_sample',
    url:origin+PAYMENT_RECOVERY_CASE_PATH,description:'Offline x402 tests for uncertain payment and the original result; independent paid delivery is distinct from recovery.',
    relatedEntities:['human-review-packet','evidence-pack'],
    evidence:[origin+PAYMENT_RECOVERY_CASE_PATH+'.json',TEST,DOCS,SETTLED],
    boundaries:['Not a payment, automatic retry, factual verification, independent production recovery or custody service.']};
}
