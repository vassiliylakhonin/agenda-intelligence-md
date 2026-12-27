// Local acceptance preflight using the same deterministic answer checker as the
// hosted service. No package installation, network, credentials, or payment.
import { readFileSync } from 'node:fs';
import { reviewAnswer } from '../../deploy/cloudflare-worker/src/answer-review.js';
import { donorEvidenceReplay } from '../../deploy/cloudflare-worker/src/donor-report-evidence-case.js';

const args = process.argv.slice(2);
let packet;
try {
  if (args.length !== 1) throw new Error('input required');
  if (args[0] === '--example' || args[0] === '--corrected-example') {
    const id = args[0] === '--example' ? 'original-draft' : 'corrected-draft';
    packet = donorEvidenceReplay().cases.find(c => c.id === id).input;
  } else {
    const raw = readFileSync(args[0] === '-' ? 0 : args[0], 'utf8');
    if (raw.length > 1_000_000) throw new Error('input too large');
    packet = JSON.parse(raw);
  }
  const result = reviewAnswer(packet);
  const {next_action: _hostedAction, ...review} = result;
  const repair = result.route === 'revise';
  process.stdout.write(JSON.stringify({
    decision: repair ? 'hold_for_repair' : 'hold_for_human_review',
    release_allowed: false,
    next_action: repair
      ? 'Resolve the listed findings against actual evidence, then rerun locally.'
      : 'Ask a human to check meaning, provenance, currency, scope and approval.',
    review
  }, null, 2) + '\n');
  // Neither result permits release. Callers may branch on the distinct hold types.
  process.exitCode = repair ? 2 : 3;
} catch {
  // Do not echo submitted text, local file paths or untrusted error messages.
  process.stdout.write(JSON.stringify({
    decision: 'hold_for_invalid_input',
    release_allowed: false,
    next_action: 'Provide a readable JSON file or stdin with {answer,sources,numeric_context_check?}; see the README.'
  }, null, 2) + '\n');
  process.exitCode = 64;
}
