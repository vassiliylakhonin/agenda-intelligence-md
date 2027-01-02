import { PORTFOLIO_SCRIPT } from './portfolio-analytics.js';
import { SUPPORT_CONTACT_EMAIL } from './profiles.js';
import { agendaNavCss, agendaNavHtml } from './site-nav.js';
export const ECMR_CASE_PATH = '/research/ecmr-d25a-handoff';
const REPO = 'https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill';
const DEMO = REPO + '/tree/main/examples/ecmr-d25a-handoff';
const FIXTURES = REPO + '/tree/main/examples/ecmr-d25a-handoff/fixtures/equal_mass_reordered_renumbered';
const REPLAY_REF = 'f1adf8c1dc74560fff498229bbf2a0e5e82e54df';
const REPLAY_SOURCES = REPO + '/blob/' + REPLAY_REF + '/examples/ecmr-d25a-handoff';
const CARRIER_PAIR = REPLAY_SOURCES + '/fixtures/missing_carrier';
const RESULTS = REPO + '/blob/main/examples/ecmr-d25a-handoff/results.json';
const RELEASE = 'https://unece.org/trade/documents/2026/06/ecmr-d25a';
const CMR = 'https://unece.org/fileadmin/DAM/trans/conventn/cmr_e.pdf#page=4';
export function ecmrCaseHtml(origin, escapeHtml) {
  const url = origin + ECMR_CASE_PATH;
  const headline = 'eCMR D25A XML validation: what a freight handoff can lose';
  const title = 'eCMR XML validation in Kazakhstan: D25A missing carrier example';
  const desc = 'Two eCMR D25A XML files pass validation, but one loses the carrier. See the files, 20 synthetic XML handoffs, and how to check your own exchange.';
  const quoteHref = `mailto:${escapeHtml(SUPPORT_CONTACT_EMAIL)}?subject=eCMR%20handoff%20review%20%7C%20Agenda&amp;body=Route%20or%20handoff%3A%0ASender%20and%20receiver%20formats%3A%0ACheck%20already%20in%20place%3A%0AAcceptance%20date%3A%0A`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(desc)}"><link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(desc)}"><meta property="og:url" content="${escapeHtml(url)}">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline,description:desc,url,mainEntityOfPage:url,inLanguage:'en',dateModified:'2026-12-22',author:{'@type':'Person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'}})}</script>
<style>:root{color:#18282e;background:#eef4f2;font:100%/1.65 system-ui,sans-serif}body{margin:0}main,header,footer{max-width:52rem;margin:auto;padding:1rem clamp(1rem,5vw,3rem)}a{color:#005c56;text-underline-offset:.18em}a:focus-visible{outline:2px solid #005c56;outline-offset:3px}h1{font-size:clamp(2rem,6vw,3.42rem);line-height:1.08;margin:.15em 0}.kicker{font-size:.82rem;letter-spacing:.07em;font-weight:700;text-transform:uppercase;color:#2e635a}.byline{color:#475f59}.panel{border:1px solid #cbddd6;background:white;border-radius:.65rem;padding:1rem clamp(.9rem,3vw,1.5rem)}dl{display:grid;grid-template-columns:3rem 1fr;gap:.35rem .8rem}dt{font-weight:800;font-size:1.17rem}dd{margin:0}code{overflow-wrap:anywhere}.replay{margin:1.4rem 0}.replay summary{padding:.55rem 0;min-height:2.75rem;box-sizing:border-box;color:#005c56;font-weight:750;cursor:pointer}.replay summary:focus-visible{outline:2px solid #005c56;outline-offset:3px}.replay table{width:100%;border-collapse:collapse;text-align:left;font-size:.95rem}.replay caption{text-align:left}.replay th,.replay td{padding:.5rem .3rem;border-bottom:1px solid #cbddd6;overflow-wrap:anywhere}.review-link{display:inline-block;border-radius:.35rem;background:#07574f;color:white;padding:.6rem .9rem;font-weight:700}${agendaNavCss}</style></head>
<body data-portfolio-page="ecmr">${agendaNavHtml('projects', true)}
<main><article><p class="kicker">Independent technical example · Electronic freight documents</p><h1>${escapeHtml(headline)}</h1>
<p class="byline">By <a rel="author" href="/work-with-vassiliy">Vassiliy Lakhonin</a>, independent freight data reviewer · Synthetic Kazakhstan–Uzbekistan example · Page updated <time datetime="2026-12-22">22 December 2026</time></p>
<p><strong>Both XML files passed schema validation. The receiver’s file still lost the carrier.</strong> In one synthetic electronic road consignment note (eCMR) exchange, the sender had <code>DEMO-CARRIER-013</code> and the receiver omitted the carrier. Both passed the locally supplied eCMR D25A XSD bundle tested here (version <code>100.D25A</code>; see the <a href="${RELEASE}">UNECE release listing</a>). The handoff check flagged the pair for review. This was not a real shipment or an eFTI certification test.</p>
<section class="panel" aria-labelledby="ecmr-review"><h2 id="ecmr-review">Compare two versions of one eCMR before go-live</h2>
<p>For TMS and integration teams onboarding a carrier or partner. I compare one anonymized sender/receiver pair against the fields you expect to preserve. You get a discrepancy table with source references, unmatched items and checks your team can repeat.</p>
<p id="ecmr-sample-result"><strong>Sample result (synthetic):</strong> Carrier ID changed from <code>DEMO-CARRIER-013</code> to missing. Both files passed the tested schema, but the handoff needs review. Check the carrier mapping in the receiving system before accepting the exchange. <a href="#carrier-evidence">See the source files</a>.</p>
<p>In your first email, tell me the two formats, what you already check and when you need to accept the exchange. No attachments in the first email.</p>
<p><a class="review-link" data-portfolio-action="ecmr_review_email_click" href="${quoteHref}">Request a quote for one eCMR exchange</a> <small>(opens email, no file upload)</small></p></section>
<section class="panel" aria-labelledby="carrier-evidence"><h2 id="carrier-evidence">See the two files</h2>
<p><a href="${CARRIER_PAIR}/sender.xml">Sender XML</a> · <a href="${CARRIER_PAIR}/receiver.xml">Receiver XML</a> · <a href="${REPLAY_SOURCES}/results.json">Saved results</a></p>
<p>To reproduce the field comparison without an XSD archive, check out <code>${REPLAY_REF}</code>, then run these commands from the repository root:</p>
<pre style="white-space:pre-wrap"><code>cd examples/ecmr-d25a-handoff
python -m pip install 'lxml&gt;=5,&lt;7'
python -m unittest -v test_offline_fixtures.py</code></pre>
<p>This does not rerun XSD validation. For the full replay, see the <a href="${REPLAY_SOURCES}/README.md#replay">schema archive requirements</a>.</p></section>
<details class="panel replay" id="ecmr-synthetic-replay">
<summary>See what XML validation misses</summary>
<h2>Same weights, different goods lines</h2>
<p>This is a saved result from the two synthetic XMLs. Nothing is uploaded, and this page does not rerun XSD validation.</p>
<p><strong>Schema result:</strong> Both files passed the tested bundle. Both list 1,250 kg and 12 packages at each sequence number.</p>
<table><caption>Line IDs shown in the synthetic XMLs</caption><thead><tr><th scope="col">Sequence</th><th scope="col">Sender</th><th scope="col">Receiver</th></tr></thead><tbody>
<tr><th scope="row">1</th><td><code>DEMO-ROW-1</code></td><td><code>DEMO-ROW-2</code></td></tr>
<tr><th scope="row">2</th><td><code>DEMO-ROW-2</code></td><td><code>DEMO-ROW-1</code></td></tr></tbody></table>
<p><strong>Handoff result: review needed.</strong> The sequence numbers were reused after reordering. No stable line key had been agreed, so matching by number, weight and count cannot verify that the same goods line survived.</p>
<p><a href="${FIXTURES}">Open the two synthetic XMLs</a> · <a href="${RESULTS}">See the saved replay results</a></p>
<p><a data-portfolio-action="ecmr_contact_click" href="/work-with-vassiliy#freight-handoff-review">Discuss one real exchange</a>. Start with the two formats and a redacted summary, not attachments.</p>
</details>
<p>Where the CMR Convention applies, <a href="${CMR}">Article 6(1)(c)</a> requires the consignment note to contain the name and address of the carrier. Passing the tested XSD does not show that the note meets that requirement.</p>
<section class="panel"><h2>20 synthetic handoffs</h2><dl>
<dt>11</dt><dd>Both XML files passed validation against the tested bundle, but the pair needed review for a change, missing value, or unconfirmed line identity. This includes an unchanged control with no agreed line key.</dd>
<dt>5</dt><dd>Unchanged or equivalent in the fields tested; passed both checks.</dd>
<dt>4</dt><dd>Rejected by the XML parser or schema. One used <code>TNE</code>; the tested weight field’s code list allows <code>KGM</code>.</dd>
</dl><p><a href="${DEMO}">Inspect the replay code, synthetic XML pairs and reproduction instructions</a>.</p></section>
<section id="line-matching" aria-labelledby="line-matching-heading">
<h2 id="line-matching-heading">Both XML files pass. The goods lines still need review.</h2>
<p>In a second synthetic example, two goods lines have equal weights and package counts. The receiver reorders the lines and assigns new sequence numbers. Both files pass the tested D25A XSD bundle, and a comparison by sequence number, weight and count alone sees no change.</p>
<p><strong>Handoff result:</strong> Without an agreed stable line key, send the pair to review. The result means the lines could not be matched reliably, not that the schema failed or a real carrier lost data.</p>
<p><a href="${DEMO}/fixtures/equal_mass_reordered_renumbered">Inspect the two synthetic XML files</a> · <a href="${RESULTS}">See the replay results</a>.</p>
</section>
<section id="worked-transport-data-review" aria-labelledby="transport-data-review-heading"><h2 id="transport-data-review-heading">Worked sample: equal numbers are not equal transport evidence</h2>
<p>Two fictional January 2030 corridor records both report 120 tonnes. With the same declared ports A–C coverage and selected bulletin v1, the checker returns <code>comparable_metadata_in_scope</code> (not independent corroboration: both declare the same publisher). Keep both numbers unchanged but omit port C in the API coverage and substitute unselected bulletin v2: the earlier four-field comparison reports <code>SUPPORTED</code>, while the expanded review flags <code>coverage.mismatch:src-api</code> and <code>edition.mismatch:src-api</code>.</p>
<p>In a separate fictional eCMR pair, 1,502 KGM and 32 packages are unchanged but the receiver header changes from <code>DEMO-001</code> to <code>DEMO-DIFFERENT</code>. The business-field comparison finds no change; document identity review flags <code>document.receiver.identity_mismatch</code>.</p>
<p><strong>Decision:</strong> ask for the intended source edition, coverage or agreed document crosswalk before accepting the data. These are separate synthetic fixtures, not one actual shipment. Neither case establishes actual coverage, independent source authenticity, XSD validity, authority clearance or delivery.</p>
<p><a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/tree/38b4a770b91c2e87b3198118047d797ae2ba9d87/examples/corridor-observation-comparison">Pinned corridor example and instructions</a> · <a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/38b4a770b91c2e87b3198118047d797ae2ba9d87/examples/ecmr-d25a-handoff/ACCEPTANCE.md">Pinned eCMR acceptance checklist</a>.</p>
<p>From the pinned transport repository root, with its local Python environment (the eCMR tests need lxml):</p>
<pre style="white-space:pre-wrap;overflow-wrap:anywhere"><code>python3 examples/corridor-observation-comparison/compare.py examples/corridor-observation-comparison/synthetic.json
python3 -m unittest discover -s tests -p 'test_corridor_observation_comparison.py' -v
python3 -m unittest discover -s examples/ecmr-d25a-handoff -p test_offline_fixtures.py -v</code></pre>
<p><a href="#ecmr-review">Scope one redacted handoff review</a>, starting with the two declared formats, metadata or document identity rules. No upload is needed to read this example.</p>
</section>
<section id="kazakhstan-ecmr-status" aria-labelledby="kazakhstan-ecmr-heading">
<h2 id="kazakhstan-ecmr-heading">eCMR in Kazakhstan: what to check before a cross-border pilot</h2>
<p><strong>Status checked 18 December 2026.</strong> The <a href="https://treaties.un.org/Pages/ViewDetails.aspx?chapter=11&amp;mtdsg_no=XI-B-11-b&amp;src=TREATY">UN Treaty Collection list dated 17 December 2026</a> includes Uzbekistan and Kyrgyzstan as parties to the eCMR Additional Protocol, but does not list Kazakhstan. Separately, the <a href="https://www.eeas.europa.eu/delegations/kazakhstan/central-asian-experts-advance-regional-pilot-digital-freight-transport_en">EU Delegation's September 2026 update</a> describes work on a regional eCMR pilot concept involving all five Central Asian countries. Treaty status, a regional pilot concept and an operator's acceptance rules are three different things. Neither source establishes that a particular Kazakhstan shipment can go paperless.</p>
<p>For a TMS or carrier onboarding test, establish four things before changing the handoff:</p>
<ol><li>Confirm with the responsible parties which document format and signatures are accepted for the particular shipment and jurisdictions.</li><li>Record the sender and receiver profiles, mandatory fields and code lists; do not assume they are identical.</li><li>Compare the carrier identifiers and addresses, locations, references, units and goods lines, including stable line keys after reordering.</li><li>Keep both versions and the discrepancy record, and agree who resolves any missing or unmatched evidence before acceptance.</li></ol>
<p>This is a technical review checklist, not legal advice or an assessment of a live route. <a href="#carrier-evidence">Replay the synthetic XML pair</a> or <a href="#ecmr-review">scope an independent exchange review</a> for your own agreed requirements.</p>
</section>
<h2>Evidence and limits</h2><p>Both sides were tested against 28 unmodified XSDs from the locally supplied schema bundle. Its entry point, <code>eCMR_100pD25A.xsd</code>, declares version <code>100.D25A</code>. The repo records the exact byte fingerprint and does not redistribute the bundle. The fingerprint is not a UNECE-published checksum; the tested bundle was not independently matched to the public download.</p>
<p>A full replay of XSD validation requires the matching schema archive. Without it, public CI regenerates the synthetic fixtures and rechecks comparisons for the 16 pairs previously accepted by the schema. That offline check does not rerun XSD validation.</p>
<p>Only selected roles, location codes, reference and cargo fields were compared. The experiment does not establish legal compliance, approval by UNECE, deployment, compatibility with any GIZ/Expertise France implementation, field error rates or time savings.</p>
<p><strong>Staged handoff acceptance:</strong> <a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/e53c2a7bd4be2bcca3e5ba29880c0c3db01267a3/examples/ecmr-d25a-handoff/ACCEPTANCE.md">Reproduce the scoped acceptance checklist (pinned source)</a>. Four archived, schema-valid synthetic pairs distinguish a matching segment from a missing carrier, lost goods line or unconfirmed line identity. The offline comparison does not rerun XSD validation; a separate onward-export example uses different synthetic identities. No authority receipt or physical delivery is verified.</p>
<h2>What would make this a field pilot?</h2><p>Start with an operator’s exact profile and a consented anonymized before/after pair. Then use held-out pairs to compare against the operator’s existing checks. Proceed only if it finds material missed changes or reduces full review time without dropping important checks.</p>
<p>Related cases: <a href="/research/shipment-decision-card">Compare China–Kazakhstan freight quotes on the same delivery scope</a> · <a href="/research/kuryk-alat-departure-evidence">Check the departure evidence behind a ferry delay</a>.</p>
</article></main><footer><a data-portfolio-action="ecmr_review_email_click" href="${quoteHref}">Request a quote for one eCMR exchange</a> · <a data-portfolio-action="ecmr_contact_click" href="/work-with-vassiliy#freight-handoff-review">See the full eCMR review scope</a> · <a href="/project-directory">More independent examples</a></footer><script src="${PORTFOLIO_SCRIPT}" defer></script></body></html>`;
}
