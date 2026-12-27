// Embed the tested offline artifact without introducing another evaluator.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reconcile } from '../../../examples/output-verification/report-reconciliation/reconcile.mjs';

const exampleDir = new URL('../../../examples/output-verification/report-reconciliation/', import.meta.url);
const read = name => readFileSync(new URL(name, exampleDir), 'utf8');
const check = spawnSync(process.execPath, [fileURLToPath(new URL('build-browser.mjs', exampleDir)), '--check'], {encoding:'utf8'});
if (check.status !== 0) throw new Error(check.stderr || 'Offline report-reconciliation artifact is stale');
const offline = read('report-reconciliation.html');
const example = reconcile(read('draft.csv'), read('sources.csv'));
const primary = example.rows.find(row => row.metric_id === 'participants');
if (primary?.status !== 'value_discrepancy' || !primary.suggested_value) throw new Error('Expected fictional participant discrepancy');
const revised = reconcile(read('draft.csv').replace(',120,Report p.7', ',102,Report p.7'),read('sources.csv')).rows.find(row => row.metric_id === 'participants');
if (revised?.status !== 'match' || revised.delta !== '0') throw new Error('Expected fictional revised participant match');
const escape = value => String(value).replace(/[&<>"']/g, symbol => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[symbol]));
const title = 'Report Evidence Reconciliation | Agenda Intelligence';
const path = '/report-evidence-reconciliation';
const url = 'https://agendamcp.dpdns.org' + path;
const desc = 'Compare report metrics against source records locally in your browser. Download a CSV or JSON repair queue with exact differences, missing evidence and source references; human review required.';
function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error('Unexpected offline HTML template: ' + from);
  return text.replace(from, () => to);
}
const head = '<title>'+title+'</title><meta name="description" content="'+desc+'"><link rel="canonical" href="'+url+'"><meta property="og:title" content="'+title+'"><meta property="og:description" content="'+desc+'"><meta property="og:url" content="'+url+'"><meta property="og:type" content="website">';
const review = '<section id="worked-comparison" aria-labelledby="worked-comparison-title"><h2 id="worked-comparison-title">See the repair queue before preparing your own file</h2><p>Fictional example: <strong>'+escape(example.summary.rows_requiring_review)+' of '+escape(example.summary.draft_rows)+' draft records need attention.</strong> The source record, rather than a generic risk score, tells the reviewer where to check.</p><div class="scroll"><table><thead><tr><th scope="col">Review scenario</th><th scope="col">Reported value</th><th scope="col">Source value</th><th scope="col">Difference</th><th scope="col">Next action</th></tr></thead><tbody><tr><th scope="row">Before: '+escape(primary.draft_reference)+'</th><td>'+escape(primary.reported)+' '+escape(primary.report_unit)+'</td><td>'+escape(primary.source_value)+' ('+escape(primary.source_reference)+')</td><td>+'+escape(primary.delta)+'</td><td>Confirm the source and counting scope; consider the correction.</td></tr><tr><th scope="row">After: illustrative revised draft</th><td>'+escape(revised.reported)+' '+escape(revised.report_unit)+'</td><td>'+escape(revised.source_value)+' ('+escape(revised.source_reference)+')</td><td>'+escape(revised.delta)+'</td><td>Exact supplied numeric match. Human still verifies source authenticity, meaning, and approval.</td></tr></tbody></table></div><p>The other fictional findings include a currency mismatch, competing source records and missing evidence. Nothing is corrected or submitted automatically.</p></section>';
const next = '<section id="next-step"><h2>Use it in your workflow</h2><p><a href="'+path+'.html" download>Download the standalone tool for offline use</a>. Open it locally, including without internet. No hosted evaluation, wallet, key, payment or subscription is required for this local comparison.</p><h3>Optional human review of one donor report</h3><p>Need someone to review the evidence behind a draft? A separate paid human review covers 10–20 agreed figures or claims, with exact source references, discrepancies and follow-up questions. The fee and scope are agreed in writing; email is sufficient, with no introductory call required. <a href="https://agendamcp.dpdns.org/work-with-vassiliy#donor-report-qa">See the review scope and request a written quote</a>. Opening the link does not request work or transfer your CSV data. Share only a non-confidential description in the initial inquiry, not report files or personal data.</p><p>If your workflow needs a different input, such as PDF/Word tables, a larger queue or a different result, <a href="/find-capability#missing-panel">voluntarily request the missing capability</a>. Send only a non-sensitive description of the intended result, never your report or source data. This link opens a separate page; it does not submit a request or transfer your local files.</p><p><a href="/research/donor-report-evidence-check">Read the related fictional donor report evidence example</a> · <a href="/project-directory">Other Agenda tools and research</a> · <a href="/overview">Return to Agenda Intelligence</a>.</p></section>';
let page = replaceOnce(offline, '<title>Report Evidence Reconciliation | Offline report reconciliation</title>', head);
page = replaceOnce(page, '<main><p class="muted">AGENDA INTELLIGENCE / OFFLINE SAMPLE WORKFLOW · OFFLINE</p>', '<main><p class="muted">AGENDA INTELLIGENCE / FREE LOCAL REPORT REVIEW</p>');
page = replaceOnce(page, '<section><b>Two CSV inputs, same header</b>', review+'<section id="compare"><h2>Compare your report and source records locally</h2><b>Two CSV inputs, same header</b>');
page = replaceOnce(page, 'The preloaded example is synthetic; you may replace it with your own local CSV files.', 'The preloaded example is synthetic; you may replace it with your own local CSV files. Input stays in this browser tab and is not uploaded. No automatic correction, source authentication or semantic inference is performed.');
page = replaceOnce(page, '</main><script>', next+'</main><script>');
page = replaceOnce(page, 'section{background:#fff', 'section{margin:20px 0;background:#fff');
const source = /<script>([\s\S]*?)<\/script>/.exec(offline);
if (!source || /<script>([\s\S]*?)<\/script>/.exec(page)?.[1] !== source[1]) throw new Error('Public page changed the tested evaluator script');
const hash = createHash('sha256').update(source[1]).digest('base64');
const output = '// Generated from examples/output-verification/report-reconciliation/ by scripts/generate-report-reconciliation.js.\n'
  + 'export const REPORT_RECONCILIATION_PUBLIC_HTML='+JSON.stringify(page)+';\n'
  + 'export const REPORT_RECONCILIATION_OFFLINE_HTML='+JSON.stringify(offline)+';\n'
  + 'export const REPORT_RECONCILIATION_SCRIPT_HASH='+JSON.stringify(hash)+';\n';
const target = new URL('../src/report-reconciliation-generated.js',import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(target,'utf8') !== output) { console.error('Report reconciliation page is stale'); process.exitCode=1; }
} else writeFileSync(target, output);
