import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const origin = 'https://agendamcp.dpdns.org';
const env = {AGENT_PROFILE:'agenda'};
async function page(path, userAgent='Mozilla/5.0', requestEnv=env) {
  const r = await handleRequest(new Request(new URL(path,origin),{headers:{
    accept:'text/html', 'user-agent':userAgent,
  }}),requestEnv);
  assert.equal(r.status,200,path);
  return r.text();
}
function section(html,id) {
  const result=html.match(new RegExp('<section[^>]+(?:id|aria-labelledby)="'+id+'"[^>]*>[\\s\\S]*?<\\/section>'))?.[0];
  assert.ok(result,id); return result;
}

test('two buyer routes appear above existing freight content on canonical home and root, also for search crawlers',async()=>{
  for(const route of ['/','/overview']) {
    for(const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)','Googlebot','ExaSearchBot']) {
      const html=await page(route,ua);
      const paths=section(html,'buyer-review-paths');
      assert.ok(html.indexOf('id="buyer-review-paths"')<html.indexOf('class="home-freight-actions"'));
      assert.match(paths,/Check an AI or donor report before sending it/);
      assert.match(paths,/120 participants, source 102; an 18-person discrepancy/);
      assert.match(paths,/written discrepancy table/);
      assert.match(paths,/Check an AI agent workflow before go-live/);
      assert.match(paths,/without a signed grant was blocked before dispatch/);
      assert.match(paths,/success acknowledgement without the matching record was held for review/);
      assert.match(paths,/written findings table/);
      assert.match(paths,/Not a production security audit or certification/);
      for(const href of [
        '/research/donor-report-evidence-check#comparison',
        '/work-with-vassiliy#donor-report-qa',
        '/research/ai-agent-security-gateway#scenario-replay',
        '/work-with-vassiliy#mcp-a2a-review',
      ]) assert.ok(paths.includes('href="'+href+'"'),href);
      assert.match(html,/No account, wallet, files or technical JSON are needed to request a written price/);
      assert.doesNotMatch(paths,/<(?:form|input|script|button)\b|onclick=|walletconnect|payment-signature/i);
      assert.match(html,/<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/overview"/);
      assert.equal((html.match(/id="buyer-review-paths"/g)||[]).length,1);
      assert.match(html,/@media \(max-width:550px\) \{ \.home-tasks \{ grid-template-columns:1fr; \} \}/);
    }
  }
});

test('each sample and scope resolves, with actual written-email quote and privacy safeguards',async()=>{
  const report=await page('/research/donor-report-evidence-check');
  assert.match(section(report,'comparison'),/120 participants/);
  assert.match(report,/102 participants/);
  const agent=await page('/research/ai-agent-security-gateway');
  assert.match(section(agent,'scenario-replay'),/Missing signed grant/);
  assert.match(agent,/Success acknowledgement without a write/);
  assert.match(agent,/href="\/work-with-vassiliy#mcp-a2a-review">See the one-workflow review scope and request a written quote/);
  const services=await page('/work-with-vassiliy');
  const donor=section(services,'donor-report-qa'), workflow=section(services,'mcp-a2a-review');
  assert.ok(donor.indexOf('href="#donor-report-quote"')<donor.indexOf('id="donor-report-fictional-example"'));
  assert.ok(donor.includes('id="donor-report-quote"'));
  assert.ok(donor.indexOf('id="donor-report-sample"')<donor.indexOf('data-portfolio-action="email_donor_review"'));
  assert.ok(workflow.indexOf('data-portfolio-action="email_mcp_review"')<workflow.indexOf('id="agent-workflow-sample"'));
  for(const s of [donor,workflow]) {
    assert.match(s,/mailto:vassiliy\.lakhonin@gmail\.com\?subject=/);
    assert.match(s,/Pricing on request/);
    assert.doesNotMatch(s,/<(?:form|input|script)\b/i);
  }
  assert.match(donor,/No upload or attachments, confidential records, or personal data in the first email/);
  assert.match(workflow,/Do not send credentials, secret keys, private logs or production data/);
  assert.match(workflow,/one non-production workflow/);
  assert.match(workflow,/not penetration testing, a security certification/);
  assert.match(workflow,/href="\/research\/ai-agent-security-gateway#scenario-replay"/);
});

test('buyer routes do not appear on Output specialist or JSON discovery',async()=>{
  const specialist=await page('https://output-verification.agendamcp.dpdns.org/','Mozilla/5.0',{AGENT_PROFILE:'agent_output_verification'});
  assert.doesNotMatch(specialist,/id="buyer-review-paths"/);
  const r=await handleRequest(new Request(origin+'/',{headers:{accept:'application/json'}}),env);
  assert.equal(r.status,200);
  assert.equal((await r.json()).ok,true);
});
