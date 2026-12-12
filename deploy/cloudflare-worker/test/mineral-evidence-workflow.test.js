import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleRequest} from '../src/index.js';
import {memoryD1} from './helpers/d1.js';

const origin='https://example.test';
const headers={'content-type':'application/json','cf-connecting-ip':'192.0.2.53','x-client-id':'agenda-owner-evidence-loop-test'};
const environment=()=>({AGENT_PROFILE:'critical_minerals_due_diligence',WORKER_FREE_TRIAL:'1',BILLING_MODE:'pay_per_call',VIZIER_DISABLED:'1',PAYMENT_LEDGER:memoryD1()});
function dossier() {
  // Synthetic structural control, never an authenticated record or user result.
  const request=JSON.parse(readFileSync(new URL('../../../examples/critical-minerals-due-diligence/contract/ready_for_human_review.request.json',import.meta.url),'utf8'));
  for(const source of request.supplied_sources) {
    source.title=source.title.replace('Illustrative','Provided');
    source.excerpt=source.excerpt.replace('ILLUSTRATIVE ONLY. ','');
  }
  return request;
}
const send=(env,path,body,extra={})=>handleRequest(new Request(origin+path,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)}),env);
const rpc=async(env,name,args)=>(await send(env,'/mcp/agent',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})).json();
const count=async env=>(await env.PAYMENT_LEDGER.prepare('SELECT COUNT(*) AS n FROM output_verification_trials').first()).n;
const a2a=input=>({jsonrpc:'2.0',id:1,method:'SendMessage',params:{message:{messageId:crypto.randomUUID(),role:'ROLE_USER',metadata:{'com.agenda/free-trial':{operation:'evaluate'}},parts:[{data:input,mediaType:'application/json'}]}}});

test('MCP initial dossier to updated A2A trial exposes requests, coverage changes and shares the campaign allowance',async()=>{
  const env=environment(),original=console.log;console.log=()=>{};
  try {
    const input=dossier();input.supplied_sources=input.supplied_sources.slice(0,1);
    const first=await rpc(env,'free_trial',input);
    const flow=first.result.structuredContent.evaluation.dossier_review.evidence_workflow;
    assert.equal(flow.evidence_requests.length,7);
    assert.equal(flow.evidence_requests[0].source_template.excerpt,'');
    const updated=dossier();updated.supplied_sources=updated.supplied_sources.slice(0,3);
    updated.previous_submission=input;
    const response=await send(env,'/message/send',a2a(updated),{'a2a-version':'1.0'});
    assert.equal(response.status,200);
    const task=(await response.json()).result.task;
    const second=task.artifacts[0].parts.find(part=>part.data).data;
    const revision=second.dossier_review.evidence_workflow.revision;
    assert.equal(revision.status,'compared');
    assert.deepEqual(revision.newly_reviewable_source_types,updated.supplied_sources.slice(1).map(source=>source.source_type));
    assert.equal(revision.still_missing_source_types.length,5);
    assert.equal(second.authorization_granted,false);
    assert.equal(await count(env),2);
    for(let i=2;i<10;i++) assert.equal((await rpc(env,'free_trial',updated)).result.isError,false);
    const exhausted=await rpc(env,'free_trial',updated);
    assert.equal(exhausted.result.isError,true);
    assert.equal(await count(env),10);
    const feedback=await rpc(env,'free_trial_feedback',{attempt_id:task.metadata.trial.attempt_id,response:'still_blocked'});
    assert.equal(feedback.result.isError,false);
    assert.equal(await count(env),10);
  } finally {console.log=original;}
});

test('malformed or recursive baselines are refused before trial reservation across HTTP, MCP and A2A',async()=>{
  const env=environment(),original=console.log;console.log=()=>{};
  try {
    const invalid=[null,{}, {...dossier(),previous_submission:{}}, {...dossier(),supplied_sources:[{source_type:'x',scope:{commodity:12}}]},
      {...dossier(),decision_readiness_score:100}];
    for(const previous_submission of invalid) {
      const input={...dossier(),previous_submission};
      assert.equal((await send(env,'/v1/trial',input)).status,400);
      assert.equal((await rpc(env,'free_trial',input)).result.isError,true);
      const a=await (await send(env,'/message/send',a2a(input),{'a2a-version':'1.0'})).json();
      assert.ok(a.error);
    }
    assert.equal(await count(env),0);
  } finally {console.log=original;}
});

test('decision change, backwards dates, expired evidence and blocker removal cannot masquerade as coverage improvement',()=>{
  // The actual service seam is covered above; compare pure review for deterministic edge cases.
  return import('../src/critical_minerals_dossier.js').then(({reviewMineralDossier})=>{
    const current=dossier(),previous=structuredClone(current);
    previous.blockers=['Ownership disputed'];
    current.previous_submission=previous;
    let flow=reviewMineralDossier(current).evidence_workflow;
    assert.deepEqual(flow.revision.newly_reviewable_source_types,[]);
    assert.deepEqual(flow.revision.removed_caller_blockers,['Ownership disputed']);
    previous.supplied_sources[0].valid_until=previous.assessment_date;
    current.supplied_sources[0].valid_until=previous.assessment_date;
    current.assessment_date='2026-10-06';
    flow=reviewMineralDossier(current).evidence_workflow;
    assert.deepEqual(flow.revision.no_longer_reviewable_source_types,[current.supplied_sources[0].source_type]);
    current.assessment_date='2026-10-04';
    flow=reviewMineralDossier(current).evidence_workflow;
    assert.ok(flow.revision.comparison_blockers.includes('assessment_date_moved_backwards'));
    current.decision_stage='pre_exploration';
    flow=reviewMineralDossier(current).evidence_workflow;
    assert.equal(flow.revision.status,'not_comparable');
    assert.deepEqual(flow.revision.newly_reviewable_source_types,[]);
    assert.ok(flow.revision.changed_scope_fields.includes('decision_stage'));
  });
});

test('MCP lot link distinguishes same-dossier control from broken shipment reference', async () => {
  const input = dossier();
  input.lot_lineage = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/pair.json', import.meta.url), 'utf8'));
  const env = environment();
  const linked = (await rpc(env,'free_trial',input)).result.structuredContent.evaluation;
  assert.equal(linked.dossier_review.lot_lineage_review.status,'linked_as_supplied');
  assert.equal(linked.dossier_review.lot_lineage_review.origin_verified,false);
  input.lot_lineage.transformation.output_lot_ids = ['urn:example:other-lot'];
  const broken = (await rpc(env,'free_trial',input)).result.structuredContent.evaluation;
  assert.equal(broken.dossier_review.lot_lineage_review.issues[0].code,'shipment_output_link_missing');
  assert.equal(broken.operational_decision.decision,'request_evidence');
  assert.equal(broken.dossier_review.evidence_workflow.documentary_next_step,'collect_evidence');
  assert.equal(broken.decision_readiness_score,linked.decision_readiness_score);
});

test('lot links report wrong-case, absent and duplicate records without certifying origin', async () => {
  const {reviewMineralLotLink} = await import('../src/mineral_lot_link.js');
  const lineage = {shipment:{lot_id:'LOT-A',source_ref:'supplied_sources[0]'},
    transformation:{input_lot_ids:['ORE-A'],output_lot_ids:['lot-a'],source_ref:'supplied_sources[1]'},
    origins:[{lot_id:'ORE-B',source_ref:'supplied_sources[0]'},{lot_id:'ORE-B',source_ref:'supplied_sources[0]'}]};
  const result = reviewMineralLotLink(lineage,[{source_ref:'supplied_sources[0]',status:'eligible_for_review'}]);
  assert.deepEqual(result.issues.map(row=>row.code),['record_not_reviewable','shipment_output_link_missing',
    'duplicate_origin_lot','input_origin_link_missing','origin_not_used_in_transformation']);
  assert.equal(result.origin_verified,false);
});

test('MCP reads first-party-shaped DTE payloads and declines missing or different-container loading', async () => {
  const input = dossier();
  const original = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json', import.meta.url), 'utf8'));
  const cases = {
    linked: [() => {}, null],
    absent: [l => { delete l.dte_container_handoff.loading; }, 'container_loading_record_missing'],
    wrong: [l => { l.dte_container_handoff.loading.credential.credentialSubject[0].parentID = 'urn:example:wrong'; },
      'container_loading_wrong_container'],
    stale_order: [l => { l.dte_container_handoff.loading.credential.credentialSubject[0].eventTime = '2025-03-23T00:00:00Z'; },
      'container_loading_time_not_established'],
    unreviewable: [l => { l.dte_container_handoff.loading.source_ref = 'supplied_sources[99]'; },
      'container_loading_source_not_reviewable'],
  };
  for (const [modify, issue] of Object.values(cases)) {
    input.lot_lineage = structuredClone(original);
    modify(input.lot_lineage);
    const result = (await rpc(environment(),'free_trial',input)).result.structuredContent.evaluation;
    const review = result.dossier_review.lot_lineage_review;
    assert.equal(review.shipment_container_id, original.shipment.lot_id);
    assert.equal(review.origin_verified, false);
    assert.equal(review.shipment_lot_id, issue ? null : original.transformation.output_lot_ids[0]);
    assert.deepEqual(review.issues.map(row => row.code), issue ? [issue] : []);
    assert.equal(result.operational_decision.decision, issue ? 'request_evidence' : 'require_approval');
  }
});

test('buyer screen separates linkage from a DLP stop and gives specific evidence requests', async () => {
  const {runInNewContext} = await import('node:vm');
  const {MINERAL_WORKFLOW_CLIENT_SCRIPT} = await import('../src/mineral-workflow-client.js');
  const original = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json', import.meta.url), 'utf8'));
  const container = original.shipment.lot_id;
  const different = 'urn:example:other-container';
  const outcomes = {};
  const el = {innerHTML:'',hidden:true};
  const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const page = {document:{getElementById:id => id === 'mineral-workflow' ? el : null}, safeHtml:escape};
  runInNewContext(MINERAL_WORKFLOW_CLIENT_SCRIPT, page);
  for (const scenario of ['linked','absent','wrong','stopped']) {
    const input = dossier();
    input.lot_lineage = structuredClone(original);
    if (scenario === 'absent') delete input.lot_lineage.dte_container_handoff.loading;
    if (scenario === 'wrong') input.lot_lineage.dte_container_handoff.loading.credential.credentialSubject[0].parentID = different;
    const env = environment();
    if (scenario === 'stopped') {
      delete env.VIZIER_DISABLED;
      env.VIZIER = {fetch:async url => {
        assert.ok(url.endsWith('/v1/dlp/scan'));
        return Response.json({clean:false, findings:[{detector:'synthetic-test'}]});
      }};
    }
    const result = await rpc(env,'free_trial',input);
    const response = result.result?.structuredContent;
    assert.ok(response?.evaluation, scenario + ': ' + JSON.stringify(result));
    assert.equal(response.evaluation.authorization_granted,false);
    assert.equal(response.evaluation.dossier_review.lot_lineage_review.origin_verified,false);
    if (scenario === 'wrong') {
      // Independently exercise escaping of untrusted review text in the browser.
      response.evaluation.dossier_review.owner_actions.find(row => row.source_type === 'lot_lineage')
        .action += ' </textarea><img src=x>';
    }
    page.renderMineralWorkflow(response, input);
    assert.equal(el.hidden,false);
    assert.match(el.innerHTML,/<h4>Dossier decision<\/h4>/);
    assert.match(el.innerHTML,/<h4>Shipment-to-lot link<\/h4>/);
    outcomes[scenario] = el.innerHTML;
  }
  assert.match(outcomes.linked,/Human approval required.*Linked in the supplied records/);
  assert.doesNotMatch(outcomes.linked,/<textarea/);
  assert.ok(outcomes.absent.includes('Request the loading record for container ' + container));
  assert.ok(outcomes.wrong.includes('refers to container ' + escape(different)));
  assert.ok(outcomes.wrong.includes('the shipment lists ' + container));
  assert.doesNotMatch(outcomes.wrong,/<img/);
  assert.match(outcomes.wrong,/&lt;img src=x&gt;/);
  assert.match(outcomes.stopped,/Stopped.*sensitive-data check.*Linked in the supplied records/);
  assert.doesNotMatch(outcomes.stopped,/<textarea|Prepare updated dossier|synthetic-test/);
});

test('MCP compares event instants without rounding or guessing the time zone', async () => {
  const cases = JSON.parse(readFileSync(new URL('../../../tests/fixtures/mineral-handoff-time.json', import.meta.url), 'utf8'));
  const original = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json', import.meta.url), 'utf8'));
  for (const row of cases) {
    const input = dossier();
    input.lot_lineage = structuredClone(original);
    const handoff = input.lot_lineage.dte_container_handoff;
    for (const [event, time] of [[handoff.departure.credentialSubject[0], row.departure],
      [handoff.loading.credential.credentialSubject[0], row.loading]]) {
      delete event.eventTimeZoneOffset;
      Object.assign(event, time);
    }
    const result = await rpc(environment(),'free_trial',input);
    const review = result.result?.structuredContent?.evaluation;
    assert.ok(review, row.name + ': ' + JSON.stringify(result));
    assert.deepEqual(review.dossier_review.lot_lineage_review.issues.map(item => item.code),
      row.linked ? [] : ['container_loading_time_not_established'], row.name);
    assert.equal(review.operational_decision.decision, row.linked ? 'require_approval' : 'request_evidence', row.name);
    assert.equal(review.authorization_granted, false, row.name);
    if (!row.linked) assert.match(review.dossier_review.owner_actions.find(x => x.source_type === 'lot_lineage').action,
      /explicit timestamp offsets/, row.name);
  }
});

test('published copper dossier matches the local MCP decisions for its exact timestamps', async () => {
  const {copperDossier} = await import('../src/copper-evidence-case.js');
  const original = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json', import.meta.url), 'utf8'));
  for (const example of copperDossier.cases) {
    const input = dossier();
    input.lot_lineage = structuredClone(original);
    const handoff = input.lot_lineage.dte_container_handoff;
    Object.assign(handoff.departure.credentialSubject[0], copperDossier.shared.departure);
    Object.assign(handoff.loading.credential.credentialSubject[0], example.loading);
    const result = await rpc(environment(), 'free_trial', input);
    const evaluation = result.result?.structuredContent?.evaluation;
    assert.ok(evaluation, example.id + ': ' + JSON.stringify(result));
    assert.equal(evaluation.operational_decision.decision, example.decision);
    assert.equal(evaluation.authorization_granted, false);
    assert.deepEqual(evaluation.dossier_review.lot_lineage_review.issues.map(issue => issue.code),
      example.issue ? [example.issue] : []);
  }
});

test('MCP counts a facility audit for sourcing review, not as evidence of a lot link', async () => {
  const input = dossier();
  input.lot_lineage = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/pair.json', import.meta.url), 'utf8'));
  const auditRef = 'supplied_sources[4]';
  input.supplied_sources[4].excerpt = 'RMAP assessment of the smelter management system only; no material or lot was assessed.';
  const env = environment();
  const control = (await rpc(env, 'free_trial', input)).result.structuredContent.evaluation;
  assert.equal(control.dossier_review.lot_lineage_review.status, 'linked_as_supplied');
  assert.equal(control.operational_decision.decision, 'require_approval');
  input.lot_lineage.origins[0].source_ref = auditRef;
  const disputed = (await rpc(env, 'free_trial', input)).result.structuredContent.evaluation;
  assert.deepEqual(disputed.dossier_review.lot_lineage_review.issues, [
    {code: 'sourcing_audit_not_lot_evidence', reference: auditRef}
  ]);
  assert.equal(disputed.operational_decision.decision, 'request_evidence');
  assert.equal(disputed.dossier_review.evidence_workflow.documentary_next_step, 'collect_evidence');
  assert.ok(disputed.dossier_review.owner_actions.some(row => row.action.includes(auditRef) && row.action.includes('lot-specific')));
  assert.equal(disputed.decision_readiness_score, control.decision_readiness_score);
  assert.equal(disputed.dossier_review.lot_lineage_review.origin_verified, false);
});

test('A2A does not accept a legacy audit as the supporting source for container loading', async () => {
  const input = dossier();
  input.lot_lineage = JSON.parse(readFileSync(new URL(
    '../../../examples/critical-minerals-due-diligence/lot-lineage/dte-handoff.synthetic.json', import.meta.url), 'utf8'));
  input.supplied_sources[4].source_type = 'csddd_human_rights_and_esg_audit';
  input.lot_lineage.dte_container_handoff.loading.source_ref = 'supplied_sources[4]';
  const response = await send(environment(), '/message/send', a2a(input), {'a2a-version':'1.0'});
  assert.equal(response.status, 200);
  const task = (await response.json()).result.task;
  const result = task.artifacts[0].parts.find(part => part.data).data;
  const lineage = result.dossier_review.lot_lineage_review;
  assert.equal(lineage.shipment_lot_id, null);
  assert.deepEqual(lineage.issues.map(issue => issue.code), [
    'sourcing_audit_not_lot_evidence', 'container_loading_source_not_reviewable'
  ]);
  assert.equal(result.operational_decision.decision, 'request_evidence');
});


test('MCP leaves background analysis reviewable but refuses it as shipment, transformation, origin or loading evidence', async () => {
  const cases = [['refinery_smelter_capacity_analysis', 'shipment'], ['global_market_pricing_benchmark', 'transformation'],
    ['substitute_chemistry_risk_assessment', 'origin'], ['refinery_smelter_capacity_analysis', 'loading']];
  for (const [type, role] of cases) {
    const input = dossier();
    const file = role === 'loading' ? 'dte-handoff.synthetic.json' : 'pair.json';
    input.lot_lineage = JSON.parse(readFileSync(new URL(
      '../../../examples/critical-minerals-due-diligence/lot-lineage/' + file, import.meta.url), 'utf8'));
    const lineage = input.lot_lineage;
    const ref = `supplied_sources[${input.supplied_sources.length}]`;
    input.supplied_sources.push({...input.supplied_sources[0], source_type: type, document_id: 'EX-BACKGROUND',
      title: 'Background analysis for the facility', excerpt: 'This record does not name a shipment or lot.'});
    const env = environment();
    const control = (await rpc(env, 'free_trial', input)).result.structuredContent.evaluation;
    assert.equal(control.dossier_review.lot_lineage_review.status, 'linked_as_supplied');
    const target = {shipment:lineage.shipment, transformation:lineage.transformation, origin:lineage.origins[0],
      loading:lineage.dte_container_handoff?.loading}[role];
    target.source_ref = ref;
    const result = (await rpc(env, 'free_trial', input)).result.structuredContent.evaluation;
    const review = result.dossier_review.lot_lineage_review;
    assert.deepEqual(review.issues[0], {code:'context_record_not_lot_evidence', reference:ref});
    assert.equal(review.status, 'needs_evidence');
    assert.equal(review.origin_verified, false);
    assert.equal(result.operational_decision.decision, 'request_evidence');
    assert.equal(result.decision_readiness_score, control.decision_readiness_score);
    assert.equal(result.dossier_review.evidence_workflow.documentary_next_step, 'collect_evidence');
    assert.ok(result.dossier_review.owner_actions.some(row => row.action.includes(ref) && row.action.includes('lot-specific')));
  }
});
