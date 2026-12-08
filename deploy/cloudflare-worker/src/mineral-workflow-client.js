// Local page memory only. Preparing a revision performs no request or evaluation.
export const MINERAL_WORKFLOW_CLIENT_SCRIPT = String.raw`
var agendaMineralSubmission = null;
function renderMineralWorkflow(review, submitted) {
  review = review.evaluation || review;
  var panel = document.getElementById('mineral-workflow');
  var dossier = review.dossier_review;
  var flow = dossier && dossier.evidence_workflow;
  if (!panel || !flow) return;
  agendaMineralSubmission = JSON.parse(JSON.stringify(submitted));
  delete agendaMineralSubmission.previous_submission;
  panel.hidden = false;
  var html = '<h3>Evidence before this action</h3><p>' + safeHtml(flow.decision.question) +
    ' — ' + safeHtml(flow.decision.project_name) + ' (' + safeHtml(flow.decision.stage) + ')</p>';
  var decision = review.operational_decision || {};
  var reasons = {
    dlp_secret_leak_detected: 'The sensitive-data check flagged this dossier. Pause and send it only through your approved security review process.',
    sanctions_violation_ofac_50: 'The name screen flagged a potential match. Pause for human compliance review; this is not a confirmed match.',
    upstream_screening_incomplete: 'A screening check did not complete. Resolve it before taking any action.',
    dossier_ready_for_human_review: 'The dossier can go to a human reviewer. No purchase or shipment is authorized.',
    critical_evidence_gaps: 'Request the missing evidence before a decision.'
  };
  var labels = {stop: 'Stopped', request_evidence: 'Evidence required', require_approval: 'Human approval required'};
  var stop = decision.decision === 'stop';
  html += '<h4>Dossier decision</h4><p><strong>' +
    safeHtml(Object.hasOwn(labels, decision.decision) ? labels[decision.decision] : 'Review required') +
    '.</strong> ' + safeHtml(Object.hasOwn(reasons, decision.reason_code) ? reasons[decision.reason_code] :
      (stop ? 'Pause and ask a human reviewer to check the screening result.' : 'Human review is required before any action.')) + '</p>';
  var lot = dossier.lot_lineage_review;
  var lotActions = (dossier.owner_actions || []).filter(function(item) { return item.source_type === 'lot_lineage'; });
  if (lot) {
    var linked = lot.status === 'linked_as_supplied';
    html += '<h4>Shipment-to-lot link</h4><p><strong>' +
      (linked ? 'Linked in the supplied records' : 'Link not established') +
      '.</strong> This check does not verify origin or authorize a transaction.</p>';
    if (lotActions.length && !stop) html += '<ul>' + lotActions.map(function(item) {
      return '<li>' + safeHtml(item.action) + '</li>';
    }).join('') + '</ul>';
  }
  if (stop) {
    html += '<p>Supplier request draft is withheld while the dossier is stopped. Do not forward this result before human review.</p>';
    panel.innerHTML = html;
    return;
  }
  var requestDraft = lotActions.map(function(item) { return item.owner + ' — shipment-to-lot link\n' + item.action; })
    .concat(flow.evidence_requests.map(function(item) { return item.owner + ' — ' + item.source_type + '\n' + item.request_text; })).join('\n\n');
  if (requestDraft) {
    html += '<p>Review the draft below before sending it through your approved channel.</p>' +
      '<label for="mineral-request-draft">Evidence request draft — review before sending</label><textarea id="mineral-request-draft" readonly rows="8">' + safeHtml(requestDraft) + '</textarea>';
  }
  flow.evidence_requests.forEach(function(item) {
    html += '<details><summary>' + safeHtml(item.source_type) + ' — ' + safeHtml(item.owner) + '</summary><p>' +
      safeHtml(item.request_text) + '</p><p>Records: ' + safeHtml(item.source_refs.join(', ') || 'not supplied') +
      '</p><pre>' + safeHtml(JSON.stringify(item.source_template, null, 2)) + '</pre></details>';
  });
  if (flow.caller_blockers.length) html += '<p>Caller-declared blockers: ' + safeHtml(flow.caller_blockers.join('; ')) + '</p>';
  var revision = flow.revision;
  if (revision.status !== 'not_provided') {
    html += '<h4>Updated package comparison: ' + safeHtml(revision.status) + '</h4>';
    if (revision.status === 'compared') html += '<p>Newly reviewable document types: ' + safeHtml(revision.newly_reviewable_source_types.join(', ') || 'none') +
      '</p><p>No longer reviewable: ' + safeHtml(revision.no_longer_reviewable_source_types.join(', ') || 'none') +
      '</p><p>Still missing: ' + safeHtml(revision.still_missing_source_types.join(', ') || 'none') + '</p>';
    else html += '<p>Comparison unavailable: ' + safeHtml(revision.comparison_blockers.join(', ')) +
      '. Changed fields: ' + safeHtml(revision.changed_scope_fields.join(', ') || 'none') + '</p>';
    if (revision.removed_caller_blockers.length) html += '<p>Removed blocker statements require human review; removal is not proof of resolution: ' + safeHtml(revision.removed_caller_blockers.join('; ')) + '</p>';
  }
  html += '<p>Templates contain no evidence. Fill blanks from authorized documents, repair the referenced records or add genuinely new documents, and retain unfavorable facts. No messages are sent to suppliers.</p>' +
    '<button type="button" onclick="prepareMineralRevision()">Prepare updated dossier — no check yet</button>' +
    '<p id="mineral-revision-status" role="status"></p>';
  panel.innerHTML = html;
}
function prepareMineralRevision() {
  if (!agendaMineralSubmission) return;
  var editor = document.getElementById('profile-request');
  var current;
  try {
    current = JSON.parse(editor.value);
    if (!current || typeof current !== 'object' || Array.isArray(current)) throw Error('object required');
  } catch (error) {
    var invalid = document.getElementById('mineral-revision-status');
    if (invalid) invalid.textContent = 'Correct Structured request JSON before preparing the updated dossier. Nothing was submitted.';
    return;
  }
  current.previous_submission = JSON.parse(JSON.stringify(agendaMineralSubmission));
  editor.value = JSON.stringify(current, null, 2);
  var intake = document.getElementById('profile-intake');
  if (intake && intake.updateFromJson) intake.updateFromJson();
  var status = document.getElementById('mineral-revision-status');
  if (status) status.textContent = 'Previous submission attached in this page only. Add or correct actual evidence, then explicitly run the next check. A submitted evaluation consumes another attempt; preparation does not.';
}
`;
