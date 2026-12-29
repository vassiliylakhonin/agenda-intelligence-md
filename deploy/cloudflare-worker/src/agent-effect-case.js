import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';

export const EFFECT_ACCEPTANCE_CASE_PATH = '/research/agent-effect-acceptance';
const TITLE = 'AI agent execution verification: duplicate tool calls and audit evidence';
const DESCRIPTION = 'See why AI agent retries can create duplicate records, how to check effects in CI, and what an 188-case external synthetic checker evaluation establishes.';
const AGENDA_REPO = 'https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main';
const ACTION_URL = AGENDA_REPO + '/.github/actions/effect-acceptance';

export function effectAcceptanceCaseHtml(origin, escapeHtml) {
  const canonical = escapeHtml(origin + EFFECT_ACCEPTANCE_CASE_PATH);
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${TITLE} | Agenda Intelligence</title>
<meta name="description" content="${DESCRIPTION}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:url" content="${canonical}">
<style>
${agendaEditorialCss}
${agendaNavCss}
.effect-case p,.effect-case ol,.effect-case ul{max-width:70ch}
.effect-case h2{font-family:var(--agenda-serif);line-height:1.25;margin:1.75em 0 .45em}
.effect-case a{color:var(--agenda-link)}
.effect-case .table-wrap{overflow:auto;border:1px solid var(--agenda-line);border-radius:.35rem}
.effect-case table{width:100%;border-collapse:collapse;background:var(--agenda-surface)}
.effect-case caption{text-align:left;padding:.65rem .8rem;font-weight:650;background:var(--agenda-soft)}
.effect-case th,.effect-case td{padding:.65rem .8rem;text-align:left;vertical-align:top;border-top:1px solid var(--agenda-line)}
.effect-case .scope{padding:0 1.1rem .65rem;background:var(--agenda-soft);border-left:.22rem solid var(--agenda-link)}
.effect-case .scope h2{padding-top:.75rem}
</style></head>
<body class="agenda-editorial">
${agendaNavHtml('projects', true)}
<main class="effect-case">
<p class="agenda-kicker">Vassiliy Lakhonin · Reproducible engineering case</p>
<h1>How to verify what an AI agent actually did</h1>
<p>An agent can say “completed” after creating the same ticket twice. In our offline LangGraph replay, the first write committed, but its acknowledgement was lost. The retry policy stayed the same; changing only how the destination handled repeated writes changed the observed outcome from two rows to one.</p>
<h2>Compare the expected effect with the recorded result</h2>
<div class="table-wrap" role="region" aria-label="Expected and observed effects" tabindex="0">
<table>
<caption>Three synthetic tests, with evidence read separately from the agent report</caption>
<thead><tr><th scope="col">Test</th><th scope="col">Expected</th><th scope="col">Observed</th></tr></thead>
<tbody>
<tr><th scope="row"><a href="${AGENDA_REPO}/examples/agent-effect-acceptance">LangGraph retry</a></th><td>One ticket after a lost acknowledgement.</td><td>Both runs said “completed.” SQLite recorded two rows with an append-only retry and one with a deduplicating destination.</td></tr>
<tr><th scope="row"><a href="${AGENDA_REPO}/examples/git-effect-acceptance">Git release receipt</a></th><td>One committed receipt for version v7.</td><td>Git recorded v8. Fixing the working tree to v7 did not change the committed receipt. Both observations require review.</td></tr>
<tr><th scope="row"><a href="https://github.com/vassiliylakhonin/vizier/pull/195">Vizier → Agenda CI</a></th><td>One ledger row with the agreed values.</td><td>Vizier exported an actual row from a synthetic SQLite ledger. The separate Agenda action matched it against the correct expectation and failed the same observation when given a deliberately wrong expected value.</td></tr>
</tbody></table></div>
<p><strong>Archived publication:</strong> Vassiliy Lakhonin (<a href="https://orcid.org/0000-0002-7967-8150">ORCID</a>), <a href="https://doi.org/10.5281/zenodo.25661816">Agenda Effect Acceptance v1.0.0: deterministic synthetic regression and reproducibility package (Zenodo DOI)</a>. This AI-assisted synthetic evidence artifact is not a production audit or certification.</p>
<section id="independent-synthetic-check" aria-labelledby="independent-synthetic-check-title">
<h2 id="independent-synthetic-check-title">External evaluation of a standalone synthetic checker</h2>
<p><strong>Sealsmith Verify: PASS, 188 cases.</strong> Sealsmith evaluated a standalone exactly-one-effect acceptance checker using supplied synthetic observations. On 29 December 2026, we independently replayed all 188 supplied Verify cases against the original checker with our own offline test harness. Each of two runs matched all 188 expected classifications, with zero detected input mutations. This means a case with an expected rejection or unresolved result can pass the test without confirming the underlying effect.</p>
<p><strong>Additional Sealsmith-reported results:</strong> agreement in five repeated runs of a 51-case subset (Plus), and 68/68 RED cases with zero findings. We did not independently reproduce those additional checks. Only the permitted aggregate results are presented here; the test suite and private evidence are not published.</p>
<p><strong>Assurance boundary:</strong> this evaluation concerns the standalone synthetic checker, not the deployed Output Verification endpoint or the Agenda CI action. It is not an endorsement, security certification, or a production audit, and does not establish authorization, settlement, delivery, evidence authenticity, or snapshot completeness.</p>
</section>
<h2>Run an after-action check in CI</h2>
<ol>
<li>Specify the operation, target, effect type, expected record count (zero or one), and fingerprint of the agreed values when a record is expected.</li>
<li>Read all records for that operation from the system of record. Derive the fingerprints from the values it returned. Preserve duplicates. Mark missing or incomplete exports rather than reporting zero.</li>
<li>Use the <a href="${ACTION_URL}">Agenda effect acceptance GitHub Action</a> with the <a href="${AGENDA_REPO}/examples/effect-acceptance-input">two-file input example</a>. A duplicate, mismatch, missing or partial observation leaves the CI step requiring review.</li>
</ol>
<p><strong>Limits:</strong> These are synthetic replays, not production audits, evidence of customer adoption, or a LangGraph security finding. The checker does not establish authenticity, confirm that an export is complete, authorize a tool call, or decide whether to retry. For the separate approval question, see the <a href="/work-with-vassiliy#bank-agent-case">bank-agent lost-acknowledgement example</a>.</p>
<section class="scope" aria-labelledby="effect-review-scope">
<h2 id="effect-review-scope">Request a quote for one workflow</h2>
<p>Send the action as described by the agent, the type of record that should independently show its effect, and one failure you want to test. I can scope an expected-versus-observed CI check and a short evidence-gap report. Start with a redacted description, without logs, credentials or customer records.</p>
<p><a href="/work-with-vassiliy#contact">Discuss one workflow with Vassiliy</a></p>
</section>
</main></body></html>`;
}
