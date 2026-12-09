import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';

const env={AGENT_PROFILE:'agent_output_verification',BILLING_MODE:'freemium',VIZIER_DISABLED:'1'};
const headers={'content-type':'application/json','x-client-id':'agenda-owner-quote-repair-tests'};
const excerpt='In the sample period, deliveries rose 24% compared with the previous period.';
const fixture=content=>({
  claims:[{claim_id:'c1',claim:'Deliveries rose 42%.',support_level:'direct',evidence_ids:['e1'],
    supporting_quotes:[{evidence_id:'e1',quote:'deliveries rose 42%'}]}],
  evidence:[{evidence_id:'e1',name:'Synthetic fixture',source_type:'illustrative_placeholder',content}]
});
async function review(data) {
  const result=await handleRequest(new Request('https://example.test/v1/agent-output/verification',{
    method:'POST',headers,body:JSON.stringify(data)
  }),env);
  const out=await result.json();
  assert.equal(result.status,200,JSON.stringify(out));
  return out;
}

test('a clear quote gap shows both figures and the supplied excerpt without clearing the claim',async()=>{
  const out=await review(fixture(excerpt));
  assert.equal(out.verdict,'block_unsafe_claims');
  assert.equal(out.human_review_required,true);
  assert.equal(out.authorization_granted,false);
  assert.equal(out.factual_verification_performed,false);
  assert.match(out.owner_actions[0],/42%.*24%/);
  assert.ok(out.owner_actions[0].includes(excerpt));
  assert.equal(out.owner_actions.filter(x=>x.includes('claim c1')).length,1);
  assert.deepEqual(out.checks.find(x=>x.id==='quote.matched_excerpt'),
    {id:'quote.matched_excerpt',claim_id:'c1',result:'fail',reason_code:'QUOTE_MISMATCH'});
});

test('ambiguous text never becomes a replacement quote; a matched quote still passes the occurrence check',async()=>{
  for (const content of ['Deliveries did not rise 24%.','Deliveries rose 24% and revenue rose 42%.',
    'Deliveries rose 24%. Deliveries rose 31%.',
    'In the sample period, shipments fell 24% compared with the previous period.',
    'In the sample period, deliveries rose 24% according to a forecast.', excerpt.repeat(4)]) {
    const out=await review(fixture(content));
    assert.equal(out.human_review_required,true);
    assert.ok(!out.owner_actions.some(x=>x.includes('the submitted quote says')),content);
  }
  const data=fixture(excerpt);
  data.evidence.push({...data.evidence[0],name:'Second synthetic item'});
  const duplicate=await review(data);
  assert.ok(!duplicate.owner_actions.some(x=>x.includes('the submitted quote says')));
  const matched=await review(fixture('Deliveries rose 42%.'));
  assert.equal(matched.checks.find(x=>x.id==='quote.matched_excerpt').result,'pass');
  assert.ok(!matched.owner_actions.some(x=>x.includes('the submitted quote says')));
});
