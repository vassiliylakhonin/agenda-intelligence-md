import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {reviewAnswer} from '../src/answer-review.js';
import {donorEvidenceReplay} from '../src/donor-report-evidence-case.js';
import {handleRequest} from '../src/index.js';
const cli = fileURLToPath(new URL('../../../examples/output-verification/acceptance-check.mjs', import.meta.url));
const run = (arg, input) => {
  const child = spawnSync(process.execPath, [cli, arg], {input, encoding:'utf8'});
  assert.equal(child.error, undefined);
  assert.equal(child.stderr, '');
  return {exit:child.status, body:JSON.parse(child.stdout)};
};
for (const [i, flag, exit, decision] of [
  [0,'--example',2,'hold_for_repair'],
  [1,'--corrected-example',3,'hold_for_human_review']
]) {
  test('local synthetic '+flag+' matches actual hosted checker without release', () => {
    const {body, exit:status} = run(flag);
    assert.equal(status,exit);
    assert.equal(body.decision,decision);
    assert.equal(body.release_allowed,false);
    const {next_action, ...expected} = reviewAnswer(donorEvidenceReplay().cases[i].input);
    assert.deepEqual(body.review,expected);
    assert.equal(body.review.human_review_required,true);
    assert.equal(body.review.authorization_granted,false);
    assert.doesNotMatch(JSON.stringify(body), /trial attempt/);
  });
}
test('local input, unknown source, no link fetching and no approval', () => {
  const {exit,body} = run('-', JSON.stringify({answer:'Unverified [missing](https://example.invalid/)',sources:[]}));
  assert.equal(exit,2);
  assert.equal(body.review.findings[0].code,'unknown_source');
  assert.equal(body.release_allowed,false);
});
test('invalid input fails closed without echoing submitted text', () => {
  for (const input of ['sensitive malformed content', '{"answer":"sensitive", "sources":"bad"}','null']) {
    const {exit,body}=run('-',input);
    assert.equal(exit,64);
    assert.equal(body.decision,'hold_for_invalid_input');
    assert.equal(body.release_allowed,false);
    assert.equal(body.review,undefined);
    assert.doesNotMatch(JSON.stringify(body),/sensitive/);
  }
});
test('Output landing advertises dependency-free local route and non-authorizing synthetic hold decisions', async () => {
  const res=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org/',{headers:{accept:'text/html'}}),{AGENT_PROFILE:'agent_output_verification',WORKER_FREE_TRIAL:'1',BILLING_MODE:'pay_per_call'});
  assert.equal(res.status,200);
  const html=await res.text();
  for (const phrase of ['#local-report-acceptance-preflight','hold_for_repair','hold_for_human_review','No account, wallet, model call, npm install or evidence upload','https://agendamcp.dpdns.org/research/donor-report-evidence-check'])
    assert.ok(html.includes(phrase), phrase);
  const card=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org/.well-known/agent-card.json'),{AGENT_PROFILE:'agent_output_verification',WORKER_FREE_TRIAL:'1',BILLING_MODE:'pay_per_call'});
  assert.equal(card.status,200);
  const description=(await card.json()).description;
  assert.match(description,/no account or wallet/);
  assert.match(description,/before a person reviews/);
});
