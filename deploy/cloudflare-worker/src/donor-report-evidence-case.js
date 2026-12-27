import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';

export const DONOR_EVIDENCE_PATH = '/research/donor-report-evidence-check';
export const DONOR_EVIDENCE_TITLE = 'AI report citation verification: 120 participants vs 102';
export const DONOR_EVIDENCE_DESCRIPTION = 'Verify AI report citations against supplied source excerpts before publication: a reproducible fictional donor report review flags an 18-person discrepancy, then requires human review.';
const PREVIEW = 'https://output-verification.agendamcp.dpdns.org/#one-claim-review';
const HUMAN = '/work-with-vassiliy#donor-report-qa';
const OUTPUT = 'https://output-verification.agendamcp.dpdns.org';
const SOURCE = 'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/d60a8fcb0724327e90d08f215b239e9367362937/deploy/cloudflare-worker/src/citation-review.js';
const CHECKER = 'https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/d60a8fcb0724327e90d08f215b239e9367362937/deploy/cloudflare-worker/src/answer-review.js';
const draft = n => ({answer: 'The workshop had ' + n + ' participants. [s1]', sources:[{source_id:'s1',text:'The workshop had 102 participants.'}], numeric_context_check:true});
const observed = (route, findings, support, unmatched) => ({
  route, findings, numeric_support_status: support, unmatched_numbers: unmatched,
  validation_scope:'citation_quote_and_numeric_context', factuality:'not_assessed',
  semantic_support:'not_assessed', human_review_required:true, authorization_granted:false
});

// Recorded offline replay, not a live evaluation or an authentic source record.
export function donorEvidenceReplay() {
  return {
    schema_version:'agenda.donor-report-evidence-example.v1',
    fixture_type:'synthetic', case_scope:'one fictional workshop headcount comparison',
    source_code: SOURCE, checker_code:CHECKER,
    source_value:102, report_value:120, difference:18,
    cases:[
      {id:'original-draft',input:draft(120),recorded:observed('revise',['number_absent_from_cited_sources'],'contradicted',['120'])},
      {id:'corrected-draft',input:draft(102),recorded:observed('human_review',[],'supported',[])}
    ],
    human_review:'Verify the same workshop, reporting period, indicator definition, counting rules, deduplication and authorized source before changing the report. A matched number alone is not a factual finding.',
    limitations:['No real client, beneficiary records, audit, source authentication or independent factual verification.','The recorded numeric-context result compares supplied text only. Nothing is authorized or submitted.'],
  };
}

export function donorEvidenceCsv() {
  const replay = donorEvidenceReplay();
  const row = values => values.map(value => '"' + String(value).replace(/"/g,'""') + '"').join(',');
  return [
    row(['case_id','draft_claim','source_excerpt','draft_count','source_count','difference','route','finding_codes','factuality','human_review_required']),
    ...replay.cases.map((c,i) => row([c.id,c.input.answer,c.input.sources[0].text,
      i === 0 ? replay.report_value : replay.source_value,replay.source_value,i === 0 ? replay.difference : 0,
      c.recorded.route,c.recorded.findings.join(';'),c.recorded.factuality,c.recorded.human_review_required]))
  ].join('\r\n') + '\r\n';
}

export function donorEvidenceHtml(origin, escapeHtml) {
  const e=escapeHtml, url=origin+DONOR_EVIDENCE_PATH, replay=donorEvidenceReplay();
  const rows=replay.cases.map((c,i)=>'<tr><th scope="row">'+e(c.id==='original-draft'?'Original draft':'Corrected draft')+'</th><td>'+e(c.input.answer)+'</td><td>'+e(c.input.sources[0].text)+'</td><td><code>'+e(c.recorded.route)+'</code></td><td>'+e(c.recorded.findings.join(', ') || 'No numeric finding')+'</td><td>Still required</td></tr>').join('');
  const article={'@context':'https://schema.org','@type':'Article',headline:DONOR_EVIDENCE_TITLE,description:DONOR_EVIDENCE_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',datePublished:'2026-12-26'};
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(DONOR_EVIDENCE_TITLE)} | Agenda Intelligence</title><meta name="description" content="${e(DONOR_EVIDENCE_DESCRIPTION)}"><link rel="canonical" href="${e(url)}"><meta property="og:type" content="article"><meta property="og:title" content="${e(DONOR_EVIDENCE_TITLE)}"><meta property="og:description" content="${e(DONOR_EVIDENCE_DESCRIPTION)}"><meta property="og:url" content="${e(url)}"><script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script>
<style>${agendaEditorialCss}${agendaNavCss}article{max-width:75ch}section{border-top:1px solid #cbd1c7;margin-block:1.3rem;padding-top:1.1rem}h2{font-family:var(--agenda-serif)}a{color:#185743;text-underline-offset:.2em}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;text-align:left}th,td{border:1px solid #cbd1c7;padding:.5rem;vertical-align:top}pre{white-space:pre-wrap;overflow-wrap:anywhere}code{overflow-wrap:anywhere}.fine{color:#45544c}</style></head>
<body class="agenda-editorial">${agendaNavHtml('projects')}<main><article>
<p class="agenda-kicker">Agenda Intelligence · Synthetic monitoring and evaluation example</p><h1>${e(DONOR_EVIDENCE_TITLE)}</h1>
<p>A draft donor report says 120 participants while the excerpt provided as its evidence says 102. The difference is 18 people. An evidence check can identify the disagreement; it cannot tell which count is valid for submission.</p>
<p class="fine">Fictional workshop and records only. No actual donor, beneficiary data or client audit. Recorded offline replay of the published numeric-context check.</p>
<section id="comparison"><h2>Compare the draft and cited excerpt</h2><div class="table-wrap"><table><thead><tr><th scope="col">Scenario</th><th scope="col">Draft with citation</th><th scope="col">Cited excerpt (s1)</th><th scope="col">Recorded route</th><th scope="col">Recorded finding</th><th scope="col">Human review</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>The first output flags the unmatched 120. In the corrected draft the number matches the supplied text, but the route is still <code>human_review</code>: no factual or semantic support is established. If period, indicator, deduplication or workshop scope differ, hold the claim and obtain the correct source rather than replacing a count automatically.</p></section>
<section id="acceptance-workflow"><h2>AI report acceptance before publication: repair or human review</h2>
<p>For a research team or an AI agent delivering a report, pass the draft text with one source ID per cited excerpt. Compare the figures and quotes against the supplied excerpts. A missing source ID, mismatched quote or unmatched number requires repair, while matching text still needs a person to assess meaning, authenticity and authority.</p>
<p><strong>Recorded example:</strong> the original draft returns <code>revise</code>, and the corrected version returns <code>human_review</code>. The dependency-free local Node script maps those to <code>hold_for_repair</code> (exit 2) and <code>hold_for_human_review</code> (exit 3), with <code>release_allowed: false</code> for both. No automated publication or approval.</p>
<pre><code>node examples/output-verification/acceptance-check.mjs --example</code></pre>
<p><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/output-verification#local-report-acceptance-preflight">Run the actual citation-check logic offline against your own JSON</a> (requires a repository checkout and Node 20+; no npm install, account, wallet, model call or upload). Numeric-context checking is an optional heuristic, not semantic entailment or independent fact verification.</p></section>
<section id="reproduce"><h2>Reproduce the synthetic example</h2><p>Download the exact input and recorded output projection, or inspect the two-row comparison as CSV. The existing source code and checker are pinned to the reviewed repository revision.</p><p><a href="${DONOR_EVIDENCE_PATH}.json">Fixture and recorded results (JSON)</a> · <a href="${DONOR_EVIDENCE_PATH}.csv">Comparison table (CSV)</a> · <a href="${SOURCE}">Original synthetic fixture source</a> · <a href="${CHECKER}">Numeric-context checker</a>.</p>
<p><a href="${PREVIEW}">Open the saved fictional example</a> at Output Verification. Reading or loading it uses no trial; running the interactive check explicitly consumes an admitted trial attempt. No evaluation or payment is initiated by this page.</p></section>
<section id="next-step"><h2>Review one real report claim or agreed set of figures</h2>
<p>For a programme or MEL team, agree the draft passages and the authorized source table, reporting period, indicator definition and counting rules. The reviewer returns a discrepancy table, source locator, unresolved issue and next question. Your team decides what to report.</p>
<p><a href="${HUMAN}">Scope a donor report evidence review with Vassiliy Lakhonin</a>. Start with a non-confidential summary of the report type and deadline, no files or personal data. Pricing is on request.</p>
<p>For a separate automated structured evidence check, agents may read the <a href="${OUTPUT}/.well-known/agent-contract.json">Output Verification contract</a> and <a href="${OUTPUT}/.well-known/schemas/tools/agent_output_verification/input.schema.json">claim/evidence input schema</a>. The paid REST operation is <code>POST /v1/agent-output/verification</code> on that origin, not a raw-answer submission or a donor audit. Validate the compatible structured input first; check the current payment requirements only before explicit payment approval. Never pay automatically.</p>
<p><a href="/project-directory">Other published evidence cases</a>.</p></section></article></main></body></html>`;
}

export function donorEvidenceGuide(origin) {
  return '\n\n## Donor report evidence review (read-only example)\n- Task: verify that reported figures match authorized source material before a team submits a donor report.\n'
    + `- [Synthetic 120 versus 102 example](${origin}${DONOR_EVIDENCE_PATH}) — recorded mismatch and corrected draft; not an audit or factual verification. [JSON](${origin}${DONOR_EVIDENCE_PATH}.json) · [CSV](${origin}${DONOR_EVIDENCE_PATH}.csv).\n`
    + `- [Free saved example](${PREVIEW}) — read or load at no cost; explicitly running a check uses an admitted trial attempt.\n`
    + `- [Scoped human review](${origin}${HUMAN}) — agreed source passages and discrepancy table; inquiry only, quote on request.\n`
    + `- [Separate structured evaluation contract](${OUTPUT}/.well-known/agent-contract.json) · [input schema](${OUTPUT}/.well-known/schemas/tools/agent_output_verification/input.schema.json) — POST ${OUTPUT}/v1/agent-output/verification requires compatible structured claims/evidence and current admission/payment requirements; never automatically pay. It does not review an entire donor report or establish factual truth.\n`;
}

export function donorEvidenceCatalog(origin, host) {
  return [['', 'text/html','Donor report evidence check: fictional 120 versus 102 example'],
    ['.json','application/json','Recorded synthetic inputs and results'],['.csv','text/csv','Two-row synthetic discrepancy comparison']].map(([suffix,type,displayName])=>({
    identifier:'urn:air:'+host+':artifact:donor-report-evidence-check'+suffix,
    displayName,type,url:origin+DONOR_EVIDENCE_PATH+suffix,
    description:'Public read-only synthetic donor report evidence review, not a tool call, actual client report or factual verification.',
    capabilities:['read-public-case'],tags:['monitoring-evaluation','donor-report','synthetic','read-only'],
    representativeQueries:['reconcile donor report participant numbers with a source table','donor report evidence verification monitoring and evaluation']
  }));
}
export function donorEvidenceEntity(origin) {
  return {
    id:origin+'/entitymap.json#donor-report-evidence-review',slug:'donor-report-evidence-review',name:'Donor report evidence review',
    type:'public_work_sample',url:origin+DONOR_EVIDENCE_PATH,
    description:'Synthetic example of checking a draft report count against its cited excerpt before human review.',
    relatedEntities:['human-review-packet','evidence-pack'],
    evidence:[origin+DONOR_EVIDENCE_PATH+'.json',origin+DONOR_EVIDENCE_PATH+'.csv',PREVIEW,origin+HUMAN],
    boundaries:['No live evaluation, client records, source authentication, factual verification or authorization. Scope a human review separately.']
  };
}
