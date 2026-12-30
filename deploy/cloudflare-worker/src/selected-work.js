import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { researchAuthorLinks } from './research-portfolio.js';
import { TRIPP_PATH, TRIPP_REPORT_DOI, TRIPP_REPORT_TITLE } from './tripp-readiness-case.js';

export const SELECTED_WORK_PATH='/selected-work';
const TITLE='Vassiliy Lakhonin — Selected research & assurance work';
const DESCRIPTION='Three evidence-backed work examples for research, programme management and technology assurance roles: donor report review, AI agent controls, and Central Asia infrastructure evidence.';
const PROFILE='/work-with-vassiliy';
const DONOR='/research/donor-report-evidence-check';
const PAYMENT='/research/x402-payment-recovery-evidence';
const HF='https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab';
const DATASET='https://huggingface.co/datasets/vassiliylakhonin/ai-evidence-evaluation-fixtures';
const ORCID='https://orcid.org/0000-0002-7967-8150';
const PAYMENT_DOI='https://doi.org/10.5281/zenodo.25703944';
const PAYMENT_PREPRINT='https://www.alphaxiv.org/abs/2612.x402-payment-reconciliation-http-failures';
const AGENTDOJO_DOI='https://doi.org/10.5281/zenodo.25705614';
const INSPECT_EXAMPLE='https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/481eb2d72144848ba62ecef812ec130d65cfb8ce/examples/agent-control-assurance-inspect';
const EFFECT_CONTRACT_DOI='https://doi.org/10.5281/zenodo.25737516';
const AGENTDOJO_DATASET='https://huggingface.co/datasets/vassiliylakhonin/agentdojo-outcome-oracle-audit';

export function selectedWorkHtml(origin,escapeHtml,contactEmail) {
  const e=escapeHtml,url=origin+SELECTED_WORK_PATH;
  const schema={'@context':'https://schema.org','@type':'CollectionPage',name:TITLE,description:DESCRIPTION,url,
    about:{'@id':origin+PROFILE+'#person'},citation:['https://doi.org/10.5281/zenodo.25661816','https://doi.org/10.5281/zenodo.25662451','https://doi.org/10.5281/zenodo.25662601',PAYMENT_DOI,AGENTDOJO_DOI,EFFECT_CONTRACT_DOI,TRIPP_REPORT_DOI],mainEntity:{'@type':'ItemList',itemListElement:[
      {'@type':'ListItem',position:1,item:{'@type':'WebPage',name:'Donor report evidence check',url:origin+DONOR}},
      {'@type':'ListItem',position:2,item:{'@type':'WebPage',name:'AI Agent Evidence Lab',url:HF}},
      {'@type':'ListItem',position:3,item:{'@type':'WebPage',name:'Aktau Port financing evidence',url:origin+'/research/aktau-port-financing'}}
    ]}};
  const subject=s=>e('mailto:'+contactEmail+'?subject='+encodeURIComponent(s));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(TITLE)}</title><meta name="description" content="${e(DESCRIPTION)}"><link rel="canonical" href="${e(url)}"><meta property="og:type" content="website"><meta property="og:title" content="${e(TITLE)}"><meta property="og:description" content="${e(DESCRIPTION)}"><meta property="og:url" content="${e(url)}"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
<style>${agendaEditorialCss}${agendaNavCss}article{max-width:76ch}.work{border-top:1px solid #cbd1c7;padding:1.2rem 0;margin:1rem 0}.work h2{font-family:var(--agenda-serif);line-height:1.15}.links{display:flex;gap:.7rem 1rem;flex-wrap:wrap}a{color:#185743;text-underline-offset:.2em}.fine{color:#45544c}.cta{display:inline-block;padding:.65rem 1rem;background:#17543f;color:white;text-decoration:none;border-radius:.2rem}</style></head>
<body class="agenda-editorial">${agendaNavHtml('services')}<main><article><p class="agenda-kicker">Vassiliy Lakhonin · Research operations & programme management</p><h1>Selected research &amp; assurance work</h1>
<p>I bring programme delivery and monitoring experience in Central Asia to research operations and evidence assurance. These three public work samples show the decisions I help a team make, the records that can be checked, and the uncertainties that remain. I use software as a tool for review, not as a substitute for subject expertise or the decision owner.</p>
<p class="fine">Based in Almaty, Kazakhstan. Open to research operations, programme management and independent desk-research opportunities.</p>
<p class="links"><a class="cta" href="${subject('Research operations or programme management opportunity')}">Discuss a role</a><a href="${subject('Desk research or evidence assurance inquiry')}">Discuss a research assignment</a><a href="${PROFILE}">Full professional and research background</a></p>
<section class="work" id="programme-evidence"><p class="agenda-kicker">01 · International development and evidence review</p><h2>From partner-reported results to a reviewable donor report</h2>
<p><strong>Experience:</strong> At DAI on USAID’s Resilient Communities Activity (2023–2025), I coordinated programme delivery across five Central Asian countries as Project Management Specialist, then led monitoring and evaluation across four countries as Regional Monitoring and Evaluation Manager. My work included indicator reporting, reviewing partner evidence, site checks and identifying evidence gaps before donor reporting.</p>
<p><strong>Public work sample:</strong> a fictional draft reports 120 participants while its supplied source says 102. The existing deterministic checker flags the mismatch; replacing the number still leaves human review required. The sample is reproducible and is not a DAI, USAID or client record.</p>
<p class="links"><a href="${DONOR}">Read the synthetic donor evidence case</a><a href="${DONOR}.json">Exact synthetic data and recorded results</a><a href="${PROFILE}#programme-mel">Role and programme history</a></p></section>
<section class="work" id="ai-assurance"><p class="agenda-kicker">02 · AI research operations and assurance</p><h2>Separate an approved agent action from the outcome it actually produced</h2>
<p><strong>Public work:</strong> <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md">Agenda Intelligence MD</a> and <a href="https://github.com/vassiliylakhonin/vizier">Vizier</a> demonstrate how evidence and authorization gaps can be made reviewable. The Hugging Face AI Agent Evidence Lab replays 24 synthetic regression fixtures covering citation and action-effect evidence. The test dataset and public examples make the expected checks inspectable. The results do not certify a live AI system, establish factual truth, or measure production readiness.</p>
<p><strong>Reproduce the offline control-assurance check:</strong> <a href="${INSPECT_EXAMPLE}">Native Inspect AI example (pinned GitHub source)</a>. Inspect AI 0.3.298 and Vizier SDK 0.5.19 replayed 22 synthetic cases in each of two runs (44/44 matched expected classifications), with no LLM calls. This is a synthetic reference replay, not a model-behavior evaluation, production integration, or Hawk cloud run; human review remains required.</p>
<p><strong>Citeable public artifacts:</strong> <a href="https://doi.org/10.5281/zenodo.25661816">Agenda Effect Acceptance v1.0.0 (Zenodo DOI)</a> and <a href="https://doi.org/10.5281/zenodo.25662451">Vizier Signed Agent Authorization (Zenodo DOI)</a>. The latter used the actual Vizier SDK v0.5.18 and records 12 of 12 synthetic cases; it is separate from the 20-case gateway benchmark and is not certification. Both are AI-assisted research artifacts by Vassiliy Lakhonin (<a href="${ORCID}">ORCID</a>).</p>
<p>An x402 payment may settle without a delivered result. Published offline tests compare exact-request replay, pending settlement and mismatched evidence; a separate public 26 December paid-delivery checker record is not proof of error recovery or repeat-payment prevention.</p>
<p><strong>Further reproducible research:</strong> <a href="${PAYMENT_PREPRINT}">Paid but Not Delivered (alphaXiv preprint)</a> · <a href="${PAYMENT_DOI}">archived payment evidence study (DOI)</a>. The 21 constructed synthetic scenarios evaluate matching supplied records, not live recovery. <a href="${AGENTDOJO_DOI}">AgentDojo Outcome Oracle Audit (DOI)</a> · <a href="${AGENTDOJO_DATASET}">paired outcome-audit fixtures</a> documents a bounded native mutation study, not a benchmark-wide estimate, independent production assessment, or peer-reviewed result.</p>
<p><strong>Authorization-to-effect evidence check:</strong> <a href="${EFFECT_CONTRACT_DOI}">Archived CapProof-inspired offline study (Zenodo DOI)</a>. In 15 synthetic scenarios through pinned Vizier and Agenda source, Output Verification blocked 12 unsupported premature exactly-one-effect claims; the three matching cases still required human review. This is not a CapProof replication, production audit, or factuality certification.</p>
<p><strong>External synthetic checker evaluation:</strong> Sealsmith reported PASS on 188 Verify cases for a standalone exactly-one-effect checker. Our independent offline replay matched 188/188 expected classifications in each of two runs, with zero detected input mutations. This is separate from the deployed Output Verification service and does not establish real-world delivery, authorization, or evidence completeness. <a href="/research/agent-effect-acceptance#independent-synthetic-check">Read the evaluation scope and limits</a>.</p>
<p class="links"><a href="${HF}">AI Agent Evidence Lab (24 recorded fixtures)</a><a href="${DATASET}">Synthetic evaluation fixture dataset</a><a href="/research/ai-agent-security-gateway">20-case synthetic authorization and effect benchmark</a><a href="${PAYMENT}">Payment recovery evidence case</a><a href="/research/agent-effect-acceptance">Recorded action-effect acceptance checks</a></p></section>
<section class="work" id="infrastructure-evidence"><p class="agenda-kicker">03 · Technology and infrastructure research</p><h2>Distinguish announced capacity or financing from evidence of delivery</h2>
<p><strong>Public-source research:</strong> the Aktau Port financing case is based on my November 2026 research draft. The EBRD project summary discloses a €55 million total cost, up to €35 million in lending and up to €10 million in grant financing. Different published amounts and scopes cannot establish the actual funding gap or disbursement.</p>
<p>For technology research teams, the related Kazakhstan–Memphis data-center evidence case applies the same discipline to gas supply, power readiness, approvals and availability. It compares public records and missing evidence, not financial advice, site engineering verification, or an investment recommendation.</p>
<p><strong>Archived research:</strong> <a href="https://doi.org/10.5281/zenodo.25662601">Data Center Power Readiness, v1.0 (Zenodo DOI)</a>, by Vassiliy Lakhonin (<a href="${ORCID}">ORCID</a>), is an AI-assisted comparison of Kazakhstan JMOT04 and Memphis Colossus I with 11 source-ledger records and 18 regression tests. Both evidence packets remain <code>review_required</code>, not national or operational readiness scores.</p>
<p><strong>Archived transport research:</strong> <a href="${e(TRIPP_REPORT_DOI)}">${e(TRIPP_REPORT_TITLE)} (Zenodo DOI, v1.0)</a>, by Vassiliy Lakhonin, CC BY 4.0, not peer reviewed. It separates a Kazakhstan procurement opportunity from commercial through-freight readiness; the <a href="${TRIPP_PATH}">dated TRIPP evidence review</a> remains <code>HOLD_FOR_EVIDENCE</code>.</p>
<p class="links"><a href="/research/aktau-port-financing">Aktau Port financing research and primary sources</a><a href="/research/data-center-power-readiness-kazakhstan-memphis">Kazakhstan and Memphis data-center power readiness</a></p></section>
<section class="work" id="inquiries"><h2>Research or employment inquiries</h2><p>For an employment opportunity, send the role, research team and intended start. For a desk-research or assurance assignment, send the decision question, geography and deadline. A non-confidential summary is enough for the first email; no client records, credentials or transaction logs.</p><p class="links"><a href="${subject('Research operations or programme management opportunity')}">Employment or research role</a><a href="${subject('Desk research or evidence assurance inquiry')}">Independent desk research</a></p><p class="links">${researchAuthorLinks(e)}<a href="${PROFILE}">Complete background and services</a></p></section>
</article></main></body></html>`;
}

export function selectedWorkGuide(origin) {
  return '\n- [Vassiliy Lakhonin: selected research and assurance work]('+origin+SELECTED_WORK_PATH+') — evidence-led programme management, public AI assurance samples and infrastructure research; employment and scoped desk-research inquiries.\n'
    + '- [External synthetic checker evaluation]('+origin+'/research/agent-effect-acceptance#independent-synthetic-check) — Sealsmith Verify reported PASS on 188 standalone synthetic cases; our independent offline replay matched 188/188 expected classifications in each of two runs. Not a hosted service evaluation or production audit.\n'
    + '- [CSV-to-JSON delivery handoff](https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/output-verification/csv-json-handoff) — local synthetic preflight and claim/evidence review, not a hosted document-comparison tool; human review required.\n';
}
export function selectedWorkCatalog(origin,host) {
  return {identifier:'urn:air:'+host+':artifact:selected-research-assurance-work',displayName:TITLE,type:'text/html',url:origin+SELECTED_WORK_PATH,description:DESCRIPTION,
    capabilities:['read-public-case'],tags:['research-operations','programme-management','evidence-assurance','portfolio','read-only'],
    representativeQueries:['Central Asia research operations programme management evidence review','AI assurance research operations portfolio','Kazakhstan technology infrastructure desk research']};
}
