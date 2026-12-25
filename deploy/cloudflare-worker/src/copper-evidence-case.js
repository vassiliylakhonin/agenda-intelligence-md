import { COPPER_AUDIT_REPLAY_FILENAME } from './copper-audit-replay-archive.js';
import { PORTFOLIO_SCRIPT } from './portfolio-analytics.js';
import { SUPPORT_CONTACT_EMAIL } from './profiles.js';

export const COPPER_CASE_PATH = '/research/copper-shipment-evidence';
export const COPPER_CASE_TITLE = 'Copper shipment traceability: why matching container IDs are not enough';
export const COPPER_CASE_DESCRIPTION = 'Synthetic copper shipment traceability examples from UNECE UNTP: compare loading and departure timestamps, despatch records and smelter audit scope.';
export const COPPER_DOSSIER_PATH = COPPER_CASE_PATH + '.json';
export const COPPER_AUDIT_REPLAY_PATH = COPPER_CASE_PATH + '/audit-scope-replay.zip';
const artefacts = 'https://untp.unece.org/artefacts/samples/v0.8.0/dte/DigitalTraceabilityEvent_';
const evidence = {
  refinery: 'anodes_refined_into_cathode',
  loading: 'cathode_loaded_into_container',
  departure: 'container_leaves_refinery'
};
const sources = Object.fromEntries(Object.entries(evidence).map(([k,v]) => [k, artefacts + v + '_instance.json']));

export const copperDossier = {
  title:'Copper shipment evidence: buyer-side training dossier',
  scope:'Training example adapted from UNECE UNTP DTE v0.8.0. Not a real shipment, authenticated evidence, XML importer or compliance decision.',
  sources,
  shared:{batch:'2025-Q1-0812',container:'SFCU3054383',quantity:2000,unit:'KGM',
    departure:{eventTime:'2025-03-22T23:00:00+09:00',eventTimeZoneOffset:'+09:00'}},
  transformation:'The example refinery produces the declared cathode batch. The loading record, not the departure record, names the batch inside the container.',
  adaptation:'Published times were expressed in UTC. The eventTime values here express those same instants at +09:00. For the negative control, only the loading eventTime is changed: it is one hour after departure. A timestamp can use a different offset from the separate site metadata.',
  cases:[
    {id:'A',loading:{eventTime:'2025-03-21T15:00:00+09:00',eventTimeZoneOffset:'+09:00'},schema:'pass',
      link:'linked_as_supplied',decision:'require_approval',authorization_granted:false},
    {id:'B',loading:{eventTime:'2025-03-23T00:00:00+09:00',eventTimeZoneOffset:'+09:00'},schema:'pass',
      link:'needs_evidence',issue:'container_loading_time_not_established',decision:'request_evidence',
      next_action:'Request dated loading and departure records for SFCU3054383 with explicit timestamp offsets and a sequence showing that loading came first.',authorization_granted:false}
  ],
  verification:'Regression tests compare equivalent timestamp encodings and a loading event reported after departure. The timing check does not validate the accuracy of local site metadata.',
  correction:'The initial example incorrectly treated different timestamp and site offsets as evidence of uncertain chronology. GS1 EPCIS 2.0 section 7.4.1.1 treats these as separate fields.',
  standard:'https://ref.gs1.org/standards/epcis/#page=75'
};

export function copperCaseHtml({origin,escapeHtml,telemetry=true}) {
  const url = origin + COPPER_CASE_PATH;
  const article = {'@context':'https://schema.org','@type':'Article',headline:COPPER_CASE_TITLE,description:COPPER_CASE_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',author:{'@type':'Person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'}};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(COPPER_CASE_TITLE)} | Agenda Intelligence</title><meta name="description" content="${escapeHtml(COPPER_CASE_DESCRIPTION)}">
<link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(COPPER_CASE_TITLE)}"><meta property="og:description" content="${escapeHtml(COPPER_CASE_DESCRIPTION)}"><meta property="og:url" content="${escapeHtml(url)}">
<script type="application/ld+json">${JSON.stringify(article).replace(/</g, '\\u003c')}</script>
<style>
:root{font:100%/1.6 system-ui,sans-serif;color:#142c3a;background:#f4f7f5}*{box-sizing:border-box}
body{margin:0}main,footer{max-width:54rem;margin:auto;padding:clamp(1rem,5vw,3rem)}
h1{font-size:clamp(2rem,7vw,3.65rem);line-height:1.06;margin:.15em 0 .4em;max-width:17ch}
h2{line-height:1.2}p{max-width:70ch}.label{font-size:.82rem;letter-spacing:.11em;font-weight:750;text-transform:uppercase;color:#3f5658}
.action{background:#e7f3ee;border-left:5px solid #116559;padding:.85rem 1.2rem;max-width:none}.action p{margin:.25rem 0}
.cta{display:inline-block;background:#07574f;color:white;border-radius:.35rem;padding:.7rem 1rem;font-weight:700}
a{color:#06564e;text-underline-offset:.2em}a:focus-visible,summary:focus-visible{outline:3px solid #b46026;outline-offset:3px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem}
.card{background:white;border:1px solid #cedbd6;border-radius:.6rem;padding:1rem 1.2rem;overflow-wrap:anywhere}.card h3{margin-top:0}
code{font-size:.95em;color:#07574f}details{border-top:1px solid #cedbd6;padding-top:.8rem;margin-top:1.4rem}
.small,footer{font-size:.9rem;color:#3b5659}footer{padding-block:1rem}
</style>${telemetry?`<script src="${PORTFOLIO_SCRIPT}" defer></script>`:''}</head><body data-portfolio-page="copper"><main>
<p class="label"><a rel="author" href="/work-with-vassiliy">Vassiliy Lakhonin</a> · Teaching example</p><h1>${escapeHtml(COPPER_CASE_TITLE)}</h1>
<p>Both training dossiers claim the same link for 2,000 kg of copper cathodes from lot <strong>2025-Q1-0812</strong> to container <strong>SFCU3054383</strong>. In one, the records put loading one hour after departure.</p>
<section class="action" aria-label="Action for the buyer"><p><strong>Ask for dated loading and departure records for SFCU3054383.</strong></p><p>The supplier needs to reconcile the reported sequence before the buyer can rely on it. Neither dossier authorizes a purchase or a shipment.</p></section>
<p><a class="cta" href="${COPPER_DOSSIER_PATH}" download="copper-shipment-example.json" data-portfolio-action="copper_download_click">Download the example dossier <span aria-hidden="true">↓</span></a></p>
<section class="action" aria-labelledby="copper-review"><h2 id="copper-review">Check the evidence for one copper lot</h2>
<p>Tell me which link you need to check, such as whether the refinery receipt matches the shipment. Start with a redacted summary, without attachments.</p>
<p><a class="cta" data-portfolio-action="copper_review_email_click" href="mailto:${escapeHtml(SUPPORT_CONTACT_EMAIL)}?subject=Copper%20lot%20evidence%20review%20%7C%20Agenda">Request a one-lot evidence review</a> <small>(opens email)</small></p><p>Checking rights to a copper asset instead? <a href="/research/kounrad-copper-rights">See who holds the Kounrad copper rights</a>.</p></section>
<h2>What changed between the two dossiers?</h2>
<div class="grid">
<section class="card"><h3>A · Link established as supplied</h3><p>Loading time: <code>21 Mar 2025, 15:00 +09:00</code>. Separate offset: <code>+09:00</code>.</p><p>Departure: <code>22 Mar 2025, 23:00 +09:00</code>. The reported timestamps put loading before departure. <strong>Send for human approval.</strong></p></section>
<section class="card"><h3>B · Evidence still needed</h3><p>Same container and site, but loading is reported at <code>23 Mar 2025, 00:00 +09:00</code>, one hour after departure. Only the loading timestamp changed. <strong>Ask for corrected records.</strong></p></section>
</div>
<p class="small">Both requests passed the JSON schema. This demonstration checks documentary linkage, not origin, authenticity, legal status or permission to buy.</p>
<details><summary>Source records and technical notes</summary><ul>
<li><a href="${sources.refinery}">Refinery output</a>, <a href="${sources.loading}">loading</a> and <a href="${sources.departure}">departure</a> from UNECE UNTP DTE v0.8.0.</li>
<li>The source UTC times are shown at equivalent +09:00 times. Case B deliberately changes the instant of loading, not the site offset.</li>
<li><strong>Correction:</strong> The initial example mistakenly treated a difference between the timestamp’s offset and the site offset as uncertain chronology. <a href="${copperDossier.standard}">GS1 EPCIS 2.0 §7.4.1.1</a> treats these as separate fields. The revised test compares the instants; it does not verify the site’s local offset.</li>
</ul></details>
<section class="card" id="smelter-audit-scope" aria-labelledby="smelter-audit-title">
<p class="label">Separate worked example · Buyer due diligence</p>
<h2 id="smelter-audit-title">A smelter audit does not prove where a lot came from</h2>
<p>An RMAP assessment covers the facility’s due diligence systems and sourcing practices. It does not certify an individual lot or verify its mine of origin. Keep the assessment as facility evidence, not as a substitute for shipment or lot records. See the <a href="https://metals.untp.unece.org/communities/responsible-mineral-smelters-and-refiners/">UNTP pilot scope</a>.</p>
<p><a href="${COPPER_AUDIT_REPLAY_PATH}" download="${COPPER_AUDIT_REPLAY_FILENAME}">Download the audit-scope test (ZIP)</a></p>
<p class="small">Two fictional dossiers differ only in which document is cited for origin. The ZIP includes both inputs and an offline replay. It tests Agenda’s review rules, not UNTP conformance.</p>
</section>
<section class="card" id="mine-to-refinery-handoff" aria-labelledby="mine-to-refinery-handoff-title">
<p class="label">Worked example · Copper concentrate</p>
<h2 id="mine-to-refinery-handoff-title">Same container. Different despatch reference.</h2>
<p>The <a href="https://untp.unece.org/artefacts/samples/v0.8.0/dte/DigitalTraceabilityEvent_instance.json">mine’s shipping record</a> and the <a href="https://untp.unece.org/artefacts/samples/v0.8.0/dte/DigitalTraceabilityEvent_concentrate_arrives_at_refinery_instance.json">refinery’s receiving record</a> in the public UNTP samples name the same container, waybill and despatch advice. The negative example changes only the despatch advice identifier on the receiving side.</p>
<div class="grid">
<div><h3>A · References match</h3><p>Container, waybill and despatch advice agree. The two records link <strong>as supplied</strong>. This is not an independent finding about where the concentrate was mined.</p></div>
<div><h3>B · Transfer not confirmed</h3><p>The container and waybill still agree; the despatch advice does not. Send the pair to review. A mismatch does not disprove the stated origin.</p></div>
</div>
<p><strong>What to ask for:</strong> a corrected receiving event, or a dated refinery intake record that identifies the lot and links it to the same shipment. The buyer or pilot must decide which evidence is sufficient. See <a href="https://untp.unece.org/docs/specification/traceability-event/#matching-the-two-sides-of-a-transfer">how UNTP matches the two sides of a transfer</a>.</p>
<p class="small">Synthetic examples only. This check does not authenticate the documents or establish the physical origin of metal after processing or mixing.</p>
</section></main><footer>Educational demonstration only. No customer validation or UNECE endorsement is claimed. <a data-portfolio-action="copper_contact_click" href="/work-with-vassiliy#contact">Discuss a shipment evidence review</a> · <a href="/project-directory#featured-cases">Other published research cases</a></footer></body></html>`;
}
