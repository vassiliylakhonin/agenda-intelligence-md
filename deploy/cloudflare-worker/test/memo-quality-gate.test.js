import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const origin = 'https://example.test';
const env = {AGENT_PROFILE:'agenda', BILLING_MODE:'pay_per_call', X402_STANDARD:'1'};
const tool = 'strategic_risk_memo_quality_gate';
const request = (path, body, headers = {}) => new Request(origin + path, {method:'POST',
  headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(body)});
const mcp = (args, headers) => request('/mcp/agent', {jsonrpc:'2.0',id:1,method:'tools/call',
  params:{name:tool,arguments:args}}, headers);
const a2a = part => request('/message/send', {jsonrpc:'2.0',id:1,method:'SendMessage',
  params:{message:{messageId:'synthetic-memo',role:'ROLE_USER',parts:[part]}}}, {'a2a-version':'1.0'});
const get = async (path, environment = env) => (await handleRequest(new Request(origin + path), environment)).json();

test('the advertised memo example runs on MCP and both A2A clients with zero payment', async () => {
  const card = await get('/.well-known/agent-card.json');
  const example = await get('/.well-known/examples/tools/' + tool + '.json');
  const skill = card.skills.find(item => item.id === 'agenda-validate-memo');
  const text = skill.examples.find(value => value.startsWith('{'));
  assert.deepEqual(JSON.parse(text), {tool,...example.arguments});
  const offer = (await get('/.well-known/x402')).offers.find(item => item.tool === tool);
  assert.equal(offer.price_usdc, 0);
  assert.equal(offer.payment_required, false);

  const response = await handleRequest(mcp(example.arguments), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.has('payment-required'), false);
  const expected = (await response.json()).result.structuredContent;
  assert.equal(expected.schema_valid, true);
  assert.equal(expected.route, 'revise');
  assert.deepEqual(expected.findings.map(item => item.code), ['missing_fact_source','missing_actions','vague_indicator']);
  assert.equal(expected.human_review_required, true);
  assert.equal(expected.evidence_verified, false);
  assert.equal(expected.authorization_granted, false);
  assert.equal(expected.payment_required, false);
  for (const part of [{data:JSON.parse(text),mediaType:'application/json'}, {text}]) {
    const a2aResponse = await handleRequest(a2a(part), env);
    assert.equal(a2aResponse.status, 200);
    const {task} = (await a2aResponse.json()).result;
    assert.equal(task.status.state, 'TASK_STATE_COMPLETED');
    assert.deepEqual(task.artifacts[0].parts[0].data, expected);
  }
});

test('the memo gate returns invalid fields or human review and is scoped to Agenda', async () => {
  const example = await get('/.well-known/examples/tools/' + tool + '.json');
  const args = example.arguments;
  args.memo_json.audit.provenance[0].source = 'Synthetic continuity plan, page 2';
  args.memo_json.recommended_actions = [{action:'Request the test record.',priority:'high',time_horizon:'Before circulation'}];
  args.memo_json.watch_next = [{indicator:'The supplier misses its test deadline.',trigger:'No report by Friday'}];
  const read = async input => (await (await handleRequest(mcp(input), env)).json()).result.structuredContent;
  const valid = await read(args);
  assert.equal(valid.route, 'human_review');
  assert.deepEqual(valid.findings, []);
  assert.equal(valid.human_review_required, true);
  const invalid = await read({memo_json:{}});
  assert.equal(invalid.schema_valid, false);
  assert.equal(invalid.route, 'revise');
  assert.ok(invalid.findings.some(item => item.path === '/memo_json' && item.code === 'schema_required' && item.message.includes("'meta'")));
  assert.equal((await handleRequest(mcp(args, {'payment-signature':'not-a-payment'}), env)).status, 400);

  const other = {...env, AGENT_PROFILE:'gulf_maritime_exposure'};
  assert.equal((await get('/.well-known/agent-card.json', other)).skills.some(item => item.id === 'agenda-validate-memo'), false);
  assert.equal((await handleRequest(new Request(origin + '/.well-known/schemas/tools/' + tool + '.json'), other)).status, 404);
});

test('Middle Corridor exposes its own free memo example and keeps dossier admission separate', async () => {
  const corridor = {...env, AGENT_PROFILE:'kazakhstan'};
  const card = await get('/.well-known/agent-card.json', corridor);
  const sample = await get('/.well-known/examples/tools/' + tool + '.json', corridor);
  assert.match(sample.arguments.memo_json.risk_summary.short,/Aktau to Baku/);
  const declared = card.skills.find(s => s.id === 'middle-corridor-shipment-memo-check').examples.find(x => x.startsWith('{'));
  assert.deepEqual(JSON.parse(declared), {tool,...sample.arguments});
  const reply = await handleRequest(mcp(sample.arguments),corridor);
  const expected = (await reply.json()).result.structuredContent;
  assert.equal(expected.route,'revise');
  assert.equal(expected.payment_required,false);
  const a2aReply = await handleRequest(a2a({text:declared}),corridor);
  const task = (await a2aReply.json()).result.task;
  assert.deepEqual(task.artifacts[0].parts[0].data,expected);
  const offers = (await get('/.well-known/x402',corridor)).offers;
  assert.equal(offers.find(item => item.tool === 'middle_corridor_deal_risk').payment_required,true);
  assert.equal(offers.find(item => item.tool === tool).payment_required,false);
});

test('Agenda Docs leads to the saved memo result without a live request', async () => {
  const card = await get('/.well-known/agent-card.json');
  const url = new URL(card.documentationUrl);
  assert.equal(url.href, origin + '/?source=agenstry#memo-example');
  assert.match(card.description, /^Before sharing a strategic-risk memo, open Docs/);
  const page = await handleRequest(new Request(url, {headers:{accept:'text/html'}}), env);
  assert.equal(page.status, 200);
  const saved = (await page.text()).match(/<section class="card" id="memo-example"[\s\S]*?<\/section>/)?.[0];
  assert.ok(saved);
  assert.match(saved, /no live check or trial attempt/);
  assert.match(saved, /31 December 2025/);
  assert.match(saved, /supports that the plan is listed, not that the reviewer received it/);
  assert.match(saved, /does not read the excerpt or verify facts/);
});

test('canonical Agenda Docs opens saved memo as HTML even for generic directory clients', async () => {
  const canonical = 'https://agendamcp.dpdns.org';
  const card = await (await handleRequest(new Request(canonical + '/.well-known/agent-card.json'), env)).json();
  assert.equal(card.documentationUrl, canonical + '/overview?source=agenstry#memo-example');
  for (const accept of ['*/*', 'application/json', 'text/html']) {
    const page = await handleRequest(new Request(card.documentationUrl, {headers:{accept}}), env);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(await page.text(), /id="memo-example"/);
  }
  const head = await handleRequest(new Request(card.documentationUrl, {method:'HEAD',headers:{accept:'*/*'}}), env);
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /text\/html/);
  assert.equal(await head.text(), '');
  const machineHome = await handleRequest(new Request(canonical + '/', {headers:{accept:'*/*'}}), env);
  assert.match(machineHome.headers.get('content-type'), /application\/json/);
});

test('Output card retains a free saved example and early independent proof with bounded AI report review intent', async () => {
  const output = 'https://output-verification.agendamcp.dpdns.org';
  const outputEnv = {AGENT_PROFILE:'agent_output_verification', WORKER_FREE_TRIAL:'1', BILLING_MODE:'pay_per_call'};
  const card = await (await handleRequest(new Request(output + '/.well-known/agent-card.json'), outputEnv)).json();
  assert.equal(card.documentationUrl, output + '/?source=agenstry#one-claim-review');
  assert.match(card.description, /AI-generated report for possible hallucinations against supplied excerpts.*for human review, not independent factual verification/);
  assert.match(card.description, /before a person reviews/);
  assert.match(card.description, /Not a fact check/);
  assert.ok(card.description.slice(0,500).includes('https://resolvebots.com/x402-trust-index/resources/paid-vassiliy-lakhonin-agent-output-verification'));
  assert.doesNotMatch(card.description, /\/research\/donor-report-evidence-check/);
  // Specialist home still requires explicit HTML negotiation: do not change its API default.
  const example = await handleRequest(new Request(card.documentationUrl, {headers:{accept:'text/html'}}), outputEnv);
  assert.equal(example.status, 200);
  assert.match(example.headers.get('content-type'), /text\/html/);
  const html = await example.text();
  assert.match(html, /id="one-claim-review"/);
  assert.match(html, /120/);
  assert.match(html, /102/);
});
