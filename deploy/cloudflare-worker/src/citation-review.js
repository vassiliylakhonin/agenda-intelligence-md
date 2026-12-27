import {reviewAnswer} from './answer-review.js';
import {CATALOG_CASES} from './catalog-cases.js';
import {OUTPUT_LOCAL_REVIEW_DOCS} from './output-trial.js';
import {AGENDA_PUBLIC_ORIGIN} from './web-discovery.js';
import {DONOR_REPORT_QA_ANCHOR, RESEARCH_PORTFOLIO_PATH} from './research-portfolio.js';
// Browser source is kept literal to survive Wrangler's keepNames bundling.
// This prepares one caller-declared claim, never infers support or fetches a URL.
export const CITATION_REVIEW_SCRIPT = String.raw`
var rawLastInput = null;
var rawLastCount = null;
var rawBusy = false;
var outputReviewRecords = {};
var outputRecoveryKind = 'structured_claims';
var rawRecoveryController = null;
var agendaNumericExampleTraceId = null;
var numericExampleOpening = null;
var numericExampleLoaded = false;
var numericExample = {
  answer: 'The workshop had 120 participants. [s1]',
  source: 'The workshop had 102 participants.'
};
function sendNumericExampleStep(step) {
  return fetch('/telemetry/worked-example', {method:'POST', keepalive:true,
    headers:agendaTelemetryHeaders('/telemetry/worked-example', {
      'x-example-trace-id':agendaNumericExampleTraceId, 'x-agenda-example':'numeric-context-v1',
      'x-agenda-example-step':step
    })}).catch(function() {});
}
function recordNumericExample(open) {
  if (!open || !window.crypto?.randomUUID) return;
  if (!numericExampleOpening) {
    agendaNumericExampleTraceId = window.crypto.randomUUID();
    numericExampleOpening = sendNumericExampleStep('open');
  }
  return numericExampleOpening;
}
if (window.location?.href) {
  var citationLandingUrl = new URL(window.location.href);
  if (['agenstry', 'agenda-home'].includes(citationLandingUrl.searchParams.get('source')) &&
      citationLandingUrl.hash === '#one-claim-review') {
    recordNumericExample(true);
    window.agendaExampleTraceId = agendaNumericExampleTraceId;
  }
}
function loadNumericExample(allowMatchingSample = false) {
  var answer = document.getElementById('raw-answer');
  var source = document.getElementById('raw-source');
  document.getElementById('raw-answer-details').open = true;
  outputRecoveryKind = 'answer_citations';
  var status = document.getElementById('raw-status'), loading;
  if ((!answer.value.trim() && !source.value.trim()) ||
      (allowMatchingSample && answer.value === numericExample.answer && source.value === numericExample.source)) {
    answer.value = numericExample.answer;
    source.value = numericExample.source;
    document.getElementById('raw-numeric').checked = true;
    status.textContent = 'Example loaded. Edit it or run a review using one shared trial attempt.';
    if (!numericExampleLoaded) {
      numericExampleLoaded = true;
      loading = recordNumericExample(true)?.then(function() { return sendNumericExampleStep('load'); });
    }
  } else {
    status.textContent = 'Your draft is still in the form.';
  }
  answer.focus();
  return loading;
}
async function runNumericExample(event) {
  if (rawBusy || agendaOutputReviewPending) return;
  var answer = document.getElementById('raw-answer');
  var source = document.getElementById('raw-source');
  if ((answer.value.trim() || source.value.trim()) &&
      (answer.value !== numericExample.answer || source.value !== numericExample.source)) {
    document.getElementById('raw-answer-details').open = true;
    document.getElementById('raw-status').textContent = 'Your draft is still in the form. Clear it to run the fictional example.';
    answer.focus();
    return;
  }
  // Let the open/load beacons finish independently of the evaluation request.
  loadNumericExample(true);
  await runRawReview(event);
  var output = document.getElementById('raw-result');
  var status = document.getElementById('raw-status');
  (status.textContent.startsWith('Completed:') ? output : status).focus();
}
function rawReviewInput() {
  var answer=document.getElementById('raw-answer').value, source=document.getElementById('raw-source').value;
  var input={answer:answer,sources:source.trim() ? [{source_id:'s1',text:source}] : []};
  if (document.getElementById('raw-numeric').checked) input.numeric_context_check=true;
  return input;
}
async function validateOutputRecoveryInput() {
  if (outputRecoveryKind!=='answer_citations') return agendaNextSteps.validateInput();
  if (!rawRecoveryController) rawRecoveryController=createTrialNextSteps({document:document,
    fetch:function(url,init){return fetch(url,init);},
    headers:function(){return agendaTelemetryHeaders('/v1/validate-input',{'content-type':'application/json'});},
    readInput:function(){return JSON.stringify(rawReviewInput());},tool:'review_answer',
    validationUrl:'/v1/validate-input',paidPrice:''});
  return rawRecoveryController.validateInput();
}
function rememberOutputReview(kind, input, response) {
  var scope = 'Supplied claim and evidence structure; see the result for individual checks.';
  if (kind === 'answer_citations') {
    var validationScope = response?.evaluation?.validation_scope;
    scope = validationScope === 'citation_quote_and_numeric_context'
      ? 'Citation structure, quote occurrence and heuristic numeric context checks on the supplied excerpts.'
      : validationScope === 'citation_and_quote_structure_only'
        ? 'Citation structure and quote occurrence only.'
        : 'Checks on the supplied answer and excerpts; see the result for the recorded scope.';
  }
  outputReviewRecords[kind] = JSON.parse(JSON.stringify({schema_version:'output-review-record.v1',
    review_kind:kind, completed_at:new Date().toISOString(), input:input, response:response,
    scope:scope + ' Meaning, factual truth and source authenticity are not assessed. Human review is required.'}));
  var button=document.getElementById(kind==='answer_citations' ? 'raw-save' : 'profile-save-review');
  if (button) button.hidden=false;
}
function getOutputReviewRecord(kind) {
  return outputReviewRecords[kind] ? JSON.stringify(outputReviewRecords[kind],null,2) : null;
}
function saveOutputReview(kind) {
  var text=getOutputReviewRecord(kind);
  if (!text) return;
  var url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  var link=document.createElement('a');link.href=url;link.download='output-review-'+kind+'.json';link.click();
  setTimeout(function(){URL.revokeObjectURL(url);},0);
}
async function runRawReview(event) {
  event.preventDefault();
  if (rawBusy || agendaOutputReviewPending) return;
  outputRecoveryKind='answer_citations';
  var status=document.getElementById('raw-status'), output=document.getElementById('raw-result');
  var button=document.getElementById('raw-run');
  if (agendaTrialBlocked) {
    status.textContent='Free allowance is exhausted. Your input and last completed result are preserved. Check allowance again or view the saved example; no request was sent.';
    setTrialRecovery(true);return;
  }
  var answer=document.getElementById('raw-answer').value, source=document.getElementById('raw-source').value;
  if (!answer.trim() || answer.length > 20000 || source.length > 20000) {
    status.textContent='Enter an answer of up to 20,000 characters and an optional excerpt of up to 20,000 characters. No review requested.'; return;
  }
  if (/^https?:\/\/\S+$/iu.test(source.trim())) {
    status.textContent='A URL alone is not a source excerpt. Paste the actual text or leave the excerpt empty; URLs are not fetched. No review requested.'; return;
  }
  var input=rawReviewInput();
  var serialized=JSON.stringify(input);
  if (serialized===rawLastInput) { status.textContent='Nothing changed since the completed review; no request or attempt used.'; return; }
  rawBusy=true;agendaOutputReviewPending=true;button.disabled=true;status.textContent='Reviewing citation structure…';
  try {
    var id=(window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'raw-'+Date.now();
    var headers=agendaTelemetryHeaders('/mcp/output-verification',{'content-type':'application/json','MCP-Protocol-Version':'2025-11-25'});
    if (numericExampleLoaded && agendaNumericExampleTraceId && input.numeric_context_check &&
        answer === numericExample.answer && source === numericExample.source) {
      headers['x-example-trace-id'] = agendaNumericExampleTraceId;
      headers['x-agenda-review-flow'] = 'numeric-example-review-v1';
    }
    var response=await fetch('/mcp/output-verification',{method:'POST',headers:headers,
      body:JSON.stringify({jsonrpc:'2.0',id:id,method:'tools/call',params:{name:'review_answer',arguments:input}})});
    var body=await response.json();
    var result=body.result, payload=result && (result.structuredContent || JSON.parse(result.content?.find(function(x){return x.type==='text';})?.text || '{}'));
    var evaluation=payload && payload.evaluation;
    if (response.ok && body.jsonrpc==='2.0' && body.id===id && result?.isError===true &&
        payload?.code==='trial_exhausted' && payload.trial?.attempt_consumed===false &&
        ['network_allowance_exhausted','daily_capacity_exhausted'].includes(payload.trial?.limit_reason)) {
      agendaTrialBlocked=true;
      document.getElementById('profile-run').disabled=true;
      setTrialRecovery(true);agendaNextSteps.showRecovery(payload.trial.limit_reason,payload.trial.reset_at);
      status.textContent='Free allowance is exhausted. Your input and last completed result are preserved. Check allowance again or view the saved example; no automatic retry.';
      return;
    }
    if (!response.ok || body.jsonrpc!=='2.0' || body.id!==id || body.error || !result || result.isError || !evaluation || evaluation.schema_version!=='answer-citation-review.v1' ||
        !['revise','human_review'].includes(evaluation.route) || !Array.isArray(evaluation.findings) ||
        evaluation.human_review_required!==true || evaluation.authorization_granted!==false || evaluation.factuality!=='not_assessed' ||
        evaluation.semantic_support!=='not_assessed' || typeof evaluation.next_action!=='string' ||
        (evaluation.route==='revise')!==(evaluation.findings.length>0) ||
        evaluation.findings.some(function(f){return !Number.isInteger(f?.line) || typeof f.next_action!=='string' || typeof f.code!=='string';}) ||
        payload.trial?.attempt_consumed!==true) {
      status.textContent='Review did not complete ('+(payload?.code || body.error?.message || response.status)+'). Previous result is unchanged. No automatic retry.'; return;
    }
    var delta=rawLastCount===null ? '' : 'Previous: '+rawLastCount+' issues; current: '+evaluation.findings.length+'. Review changes to the answer and source.\n\n';
    output.hidden=false;
    output.textContent=delta+(evaluation.route==='revise' ? 'REVISE' : 'HUMAN REVIEW')+' — no permission to relay or act.\n'+
      'Next: '+(evaluation.findings.length ? 'Line '+evaluation.findings[0].line+': '+evaluation.findings[0].next_action : evaluation.next_action)+'\n\n'+
      (evaluation.findings.length ? evaluation.findings.map(function(f){return 'Line '+f.line+': '+f.code+(f.source_id ? ' ['+f.source_id+']' : '');}).join('\n') : 'No citation or quote structure issues found.');
    status.textContent='Completed: '+evaluation.findings.length+' citation/quote issues. One shared trial attempt used. Factuality and semantic support were not assessed. Source authenticity was not assessed. Human review is required.';
    rawLastInput=serialized;rawLastCount=evaluation.findings.length;
    rememberOutputReview('answer_citations',input,payload);
    var continuation=document.getElementById('raw-paid-continuation');
    if (continuation) continuation.hidden=!(payload.trial.completion_recorded===true && payload.trial.paid_continuation?.same_input_schema===false);
  } catch(error) { status.textContent='The result could not be received. An attempt may have been consumed; previous result is unchanged. No automatic retry.'; }
  finally {rawBusy=false;agendaOutputReviewPending=false;button.disabled=false;}
}
// Navigation only: leave the existing structured draft untouched. A separate
// explicit paid button and wallet confirmation are still required.
function prepareOutputPaidReview() {
  var form=document.getElementById('profile-console');
  var paid=document.getElementById('profile-paid');
  var notice=document.getElementById('output-paid-prepare-status');
  if (!paid || !notice) return;
  paid.hidden=false;
  notice.hidden=false;
  form?.scrollIntoView?.({behavior:'smooth',block:'start'});
  notice.focus?.();
}
function showCitationDemo(which) {
  document.getElementById('citation-demo-before').hidden=which!=='before';
  document.getElementById('citation-demo-after').hidden=which!=='after';
}
async function copyCitationDemoRequest() {
  var command=document.getElementById('citation-demo-request');
  var status=document.getElementById('citation-copy-status');
  try {
    await navigator.clipboard.writeText(command.value);
    status.textContent='Request copied.';
  } catch {
    command.focus();
    command.select();
    status.textContent='Copy the selected request.';
  }
}
async function runCitationReview(event) {
  event.preventDefault();
  var status = document.getElementById('citation-status');
  var button = document.getElementById('citation-run');
  if (button.disabled || (document.getElementById('profile-run').disabled && !agendaTrialBlocked)) {
    status.textContent = 'A check is already running. Wait for its response.';
    return;
  }
  outputRecoveryKind='structured_claims';
  var claim = document.getElementById('citation-claim').value;
  var source = document.getElementById('citation-source').value;
  var quote = document.getElementById('citation-quote').value;
  var support = document.getElementById('citation-support').value;
  if (!claim.trim() || !source.trim() || !['direct', 'partial', 'weak', 'unsupported'].includes(support)) {
    status.textContent = 'Add an assertion, its source excerpt and your assessment of its support before checking.';
    return;
  }
  var item = {claim_id:'claim-1', claim:claim, support_level:support, evidence_ids:['source-1']};
  if (quote.trim()) item.supporting_quotes = [{evidence_id:'source-1', quote:quote}];
  var packet = {topic:'One-claim citation review', claims:[item],
    evidence:[{evidence_id:'source-1', source_type:'user_provided', content:source}]};
  document.getElementById('profile-request').value = JSON.stringify(packet, null, 2);
  var editor = document.getElementById('profile-intake');
  if (editor && editor.updateFromJson) editor.updateFromJson();
  button.disabled = true;
  try {
    await runProfileExample(event, false, 'one-claim-v1');
    status.textContent = document.getElementById('profile-status').textContent.replace(/ Trace: .*$/, '');
  } finally { button.disabled = false; }
}
`;

export function citationReviewHtml(attempts, allowancePanel, escapeHtml, openExample, paidContinuation) {
  const before=reviewAnswer({answer:'The report says "five warehouses" [s1]\nAnother claim [s2]',sources:[{source_id:'s1',text:'The report lists three warehouses.'}]});
  const after=reviewAnswer({answer:'The report says "three warehouses" [s1]\nAnother claim [s2]',sources:[{source_id:'s1',text:'The report lists three warehouses.'},{source_id:'s2',text:'Another claim.'}]});
  const request = {
    jsonrpc: '2.0', id: 'citation-example', method: 'SendMessage',
    params: {message: {messageId: 'citation-example-1', role: 'ROLE_USER',
      parts: [{text: CATALOG_CASES.agent_output_verification[0]}]}}
  };
  return `<section id="one-claim-review" aria-label="Review one claim">
    <section class="card" aria-label="One-Claim Review introduction">
      <h2>Check one report number before sharing</h2>
      <p>Use an evidence acceptance preflight before an AI report is released. Compare the draft with the supplied source excerpt and route discrepancies to repair; a clean check still goes to human review. A human reviewer checks meaning, source authenticity and factual accuracy.</p>
      <p><strong>Local, reproducible alternative:</strong> <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/output-verification#local-report-acceptance-preflight">Run the same citation checker offline</a> from a repository checkout with Node 20+. No account, wallet, model call, npm install or evidence upload. No factual or semantic verification or release authorization.</p>
      <p><a href="#citation-claim">Check your own claim</a>
      · <a href="${OUTPUT_LOCAL_REVIEW_DOCS}">Review a full answer locally</a></p>
      <details id="citation-numeric-example" ontoggle="recordNumericExample(this.open)"${openExample ? ' open' : ''}>
        <summary>Saved fictional example: draft 120 participants, source 102</summary>
        <p><strong>AI claim</strong> The workshop had 120 participants.<br>
        <strong>Exact source quote</strong> “The workshop had 102 participants.”</p>
        <p><strong>Warning</strong> The supplied excerpt does not support <strong>120 participants</strong>. If it covers the same workshop and count, revise the draft to 102; otherwise supply the dated excerpt that supports 120. A human still decides.</p>
        <p><strong>Acceptance decision:</strong> <code>hold_for_repair</code> (unmatched draft number, line 1). After correction to a matching 102 in the same synthetic example: <code>hold_for_human_review</code>, not approval. These are offline preflight decisions; no evaluation occurs when reading them.</p>
        <p><a href="https://agendamcp.dpdns.org/research/donor-report-evidence-check">See the recorded before/after evidence and download JSON or CSV</a>.</p>
        <p>Need a person to review a real donor report? <a href="${AGENDA_PUBLIC_ORIGIN}${RESEARCH_PORTFOLIO_PATH}#${DONOR_REPORT_QA_ANCHOR}">Scope one donor report review</a>.</p>
        <button type="button" class="primary-action primary-action-main" onclick="runNumericExample(event)">Run fictional citation example · uses 1 attempt</button>
        <button type="button" onclick="loadNumericExample()">Load this example into the review form</button>
        <p>The live check flags the line so you know what to review. It uses one free trial attempt if admitted. Opening or loading the sample is free and uses no attempt.</p>
      </details>
    </section>
    ${allowancePanel}
    <form onsubmit="runCitationReview(event)">
      <p><label for="citation-claim">Assertion from the AI answer</label><br><textarea id="citation-claim" rows="3" required style="width:100%;font:inherit;padding:8px"></textarea></p>
      <p><label for="citation-source">Original source excerpt</label><br><textarea id="citation-source" rows="5" required style="width:100%;font:inherit;padding:8px"></textarea></p>
      <p><label for="citation-quote">Exact supporting quote, if present in the answer (optional)</label><br><textarea id="citation-quote" rows="2" style="width:100%;font:inherit;padding:8px"></textarea></p>
      <p><label for="citation-support">How do you assess the source's support?</label><br>
      <select id="citation-support" required style="font:inherit;padding:8px"><option value="">Choose your assessment</option><option value="direct">Direct</option><option value="partial">Partial</option><option value="weak">Weak</option><option value="unsupported">Unsupported</option></select><br>
      <small>This records your assessment for the reviewer.</small></p>
      <button id="citation-run" type="submit" class="primary-action primary-action-main">Check this claim free</button>
      <p id="citation-status" role="status"></p>
    </form>
    <p>Up to ${attempts} shared campaign attempts per network. The allowance does not reset daily; shared daily capacity also applies. A revised submission uses another attempt. Use public or redacted material. <a href="/terms#access">Limits and privacy terms</a>.</p>
    <details id="raw-answer-details">
    <summary>Review a full answer or see API examples</summary>
    <section class="card" aria-label="Synthetic citation demonstration">
      <h2>See a citation check</h2>
      <p>Saved fictional example. Viewing it uses no trial attempt.</p>
      <p><strong>Answer:</strong> The report says “five warehouses” [s1]. A second claim cites [s2].<br>
      <strong>Supplied source [s1]:</strong> The report lists three warehouses.</p>
      <div aria-live="polite">
        <p id="citation-demo-before"><strong>Revise · ${before.findings.length} issues.</strong> The quote differs from [s1] and [s2] has no supplied source. Correct the quote and attach the missing excerpt.</p>
        <p id="citation-demo-after" hidden><strong>Human review · ${after.findings.length} citation or quote issues.</strong> The corrected quote matches and both references have excerpts. A reviewer still checks meaning and factual accuracy.</p>
      </div>
      <p><button type="button" onclick="showCitationDemo('before')">Show before</button> <button type="button" onclick="showCitationDemo('after')">Show after correction</button></p>
      <p><a href="#raw-answer">Try your own input</a></p>
      <details>
        <summary>A2A example · mismatched launch date quote</summary>
        <p>POST this request to <code>/message/send</code> with <code>Content-Type: application/json</code> and <code>A2A-Version: 1.0</code>. This separate fixture uses a fictional launch date. <a href="/?source=agenstry#worked-example" onclick="showWorkedExample(); return false;">See the saved launch-date request and result</a> or <a href="/landing-examples.json">read the JSON under <code>focused</code></a>.</p>
        <label for="citation-demo-request">A2A request body</label>
        <textarea id="citation-demo-request" rows="10" readonly style="width:100%;font-family:var(--mono)">${escapeHtml(JSON.stringify(request, null, 2))}</textarea>
        <button type="button" onclick="copyCitationDemoRequest()">Copy API request</button>
        <span id="citation-copy-status" role="status"></span>
      </details>
    </section>
    <h2>Review an AI answer before handoff</h2>
    <p>Paste the answer. Add the actual excerpt for [s1] if available. Other IDs stay unresolved; URLs are not fetched. This checks structure only, not truth or semantic support.</p>
    <p><small>For a quoted excerpt, put the citation directly after its closing quote: <code>&quot;exact source words&quot; [s1]</code>. Paste the matching source text below.</small></p>
    <form onsubmit="runRawReview(event)"><label for="raw-answer">AI answer</label><textarea id="raw-answer" rows="5" maxlength="20000" required style="width:100%;font:inherit;padding:8px"></textarea>
      <label for="raw-source">Source text for [s1] (optional)</label><textarea id="raw-source" rows="4" maxlength="20000" style="width:100%;font:inherit;padding:8px"></textarea>
      <p><label><input id="raw-numeric" type="checkbox"> Flag claim numbers the cited excerpt does not support (optional)</label><br><small>Canonical units, scales, dates and signs are compared against the closest number-bearing sentence; heuristic, not a meaning or truth check. Unresolved citations are not checked for numbers.</small></p>
      <button id="raw-run" type="submit" class="primary-action primary-action-main">Review answer · uses 1 attempt</button>
      <p id="raw-status" role="status" tabindex="-1"></p><pre id="raw-result" hidden tabindex="-1" style="white-space:pre-wrap;overflow-wrap:anywhere"></pre>
      <button id="raw-save" type="button" hidden onclick="saveOutputReview('answer_citations')">Save last completed answer review locally</button>
      <p><small>The download contains the checked answer, supplied source text and result. Later edits are not included until checked. Nothing is uploaded by saving; keep the file private if the material is private.</small></p>
      ${paidContinuation ? `<aside id="raw-paid-continuation" hidden><h3>Need a structured evidence review?</h3>
        <p>This completed citation check is free. Correct the answer and use an available free attempt, or run the local answer review. There is no paid version accepting this same answer/source input.</p>
        <p>For a separate claim-by-claim evidence review, prepare your own claim and evidence IDs, source types, excerpts and support assessments. Do not infer semantic support from citation or number matches. ${escapeHtml(String(paidContinuation.price_usdc))} USDC per paid evaluation on Base; human review still required.</p>
        <button type="button" onclick="prepareOutputPaidReview()">Open structured request — no payment or submission</button> · <a href="/.well-known/x402">Current API payment terms</a></aside>` : ''}
    </form>
    <p><a href="#profile-console">Review several claims with the full request form</a>.</p>
    </details>
  </section>`;
}
