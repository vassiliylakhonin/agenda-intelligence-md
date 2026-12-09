import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {memoryD1} from './helpers/d1.js';
import {summarizeA2aJourneys} from '../scripts/summarize-a2a-journeys.js';

test('tagged card, safe setup and one evaluation link without changing caller hashes', async () => {
  const env = {AGENT_PROFILE:'agent_output_verification', WORKER_FREE_TRIAL:'1', BILLING_MODE:'pay_per_call',
    VIZIER_DISABLED:'1', OPENSANCTIONS_DISABLED:'1', PAYMENT_LEDGER:memoryD1()};
  const origin = 'https://example.test';
  const id = crypto.randomUUID();
  const common = {'content-type':'application/json','a2a-version':'1.0','cf-connecting-ip':'192.0.2.45',
    'x-client-id':'agenda-owner-local-note','x-agenda-journey-id':id};
  const headers = (ua, extras={}) => ({...common,'user-agent':ua,...extras});
  const rows = [];
  const original = console.log;
  console.log = (event) => rows.push(event);
  try {
    const cardRequest = () => new Request(origin+'/.well-known/agent-card.json',{headers:headers('Mozilla/5.0')});
    const card = await (await handleRequest(cardRequest(),env)).json();
    const call = (message, extra={}) => handleRequest(new Request(origin+'/message/send',{method:'POST',
      headers:headers('TestNativeSDK/1.0',extra),body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),
        method:'SendMessage',params:{configuration:{},message:{messageId:crypto.randomUUID(),role:'ROLE_USER',...message}}})}),env);
    const setup = await (await call({parts:[{text:'Show input requirements'}]})).json();
    const trial = card.capabilities.extensions.find(x=>x.uri.endsWith('/extensions/free-trial/v1')).params;
    const status = await (await call(trial.status_message)).json();
    assert.equal(status.result.task.metadata.evaluation_performed,false);
    const evaluated = await (await call(trial.evaluation_message)).json();
    assert.equal(evaluated.result.task.metadata.trial.completion_recorded,true);
    await call({parts:[{text:'Show input requirements'}]}, {'x-agenda-journey-id':'user@example.test'});
    const jr = rows.filter(e=>e?.a2a_journey_stage);
    const [discovery, requirements, completed] = jr;
    assert.deepEqual(jr.map(e=>e.a2a_journey_stage),['card','requirements','evaluation_completed']);
    assert.equal(new Set(jr.map(e=>e.a2a_journey_hash)).size,1);
    assert.ok(jr.every(e=>e.caller_kind==='owner_synthetic'));
    assert.notEqual(discovery.caller_hash,requirements.caller_hash);
    assert.ok(!JSON.stringify(rows).includes(id));
    assert.ok(!JSON.stringify(rows).includes('user@example.test'));
    assert.equal(requirements.trace_id,setup.result.task.metadata.trace_id);
    assert.equal(completed.trace_id,evaluated.result.task.metadata.trace_id);
    assert.notEqual(requirements.trace_id,completed.trace_id);
    const setupStage = rows.find(e=>e?.step==='a2a_task_stage' && e.trace_id===requirements.trace_id);
    assert.equal(setupStage.a2a_stage,'setup');
    const statusStage = rows.find(e=>e?.a2a_trial_outcome==='status_available');
    assert.equal(statusStage.trace_id,status.result.task.metadata.trace_id);
    assert.equal(statusStage.a2a_journey_stage,undefined);
  } finally {console.log = original;}
});

const row = (stage, sec, kind='external', extra={}) => ({
  event:'agenda_intelligence_a2a_funnel',a2a_journey_version:1,a2a_journey_stage:stage,
  a2a_journey_profile:'agent_output_verification',host:'test.example',caller_kind:kind,
  timestamp:new Date(Date.parse('2026-12-09T00:00:00Z')+sec*1000).toISOString(),
  a2a_journey_hash:'sha256:'+'a'.repeat(64),
  ...(stage==='card' ? {step:'card',method:'GET'} : stage==='requirements' ?
    {step:'catalog_input_requirements',method:'POST'} : {step:'a2a_task_stage',method:'POST',
      http_status:200,a2a_stage:'evaluation_completed',evaluation_performed:true}),
  ...extra,
});

test('aggregate counts ordered scoped tags, not raw rows, untagged requests or callers', () => {
  const valid = [row('card',1),row('requirements',2),row('evaluation_completed',3)];
  const report = summarizeA2aJourneys([...valid,...valid,row('evaluation_completed',10,'external',{
    a2a_trial_outcome:'evaluate_replayed'}),{event:'agenda_intelligence_a2a_funnel',step:'card'}]);
  assert.deepEqual(report.groups.external_candidate,{
    observed_tags:1,card_tags:1,ordered_requirements_tags:1,ordered_completed_tags:1
  });
  assert.equal(report.rejected_tagged_events,1);
  assert.equal(report.stage_events_without_usable_tag,1);
  assert.equal(report.source_completeness,'not_inferred');
  assert.equal(summarizeA2aJourneys([...valid.slice(0,2),row('evaluation_completed',1900)]).groups.external_candidate.ordered_completed_tags,0);
  assert.equal(summarizeA2aJourneys([row('card',1),row('requirements',1),row('evaluation_completed',3)]).groups.external_candidate.ordered_completed_tags,0);
  assert.equal(summarizeA2aJourneys([...valid.slice(0,2),row('evaluation_completed',3,'owner_synthetic')]).ambiguous_tags,1);
  assert.equal(summarizeA2aJourneys([...valid.slice(0,2),row('evaluation_completed',3,'external',{host:'other.example'})]).groups.external_candidate.ordered_completed_tags,0);
  assert.equal(summarizeA2aJourneys(valid.map(e=>({...e,caller_kind:'unsigned_external'}))).groups.unknown.ordered_completed_tags,1);
});
