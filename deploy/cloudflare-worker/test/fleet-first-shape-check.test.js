import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const profiles = ['agenda', 'kazakhstan', 'cis_secondary_sanctions', 'agentic_interaction_trust',
  'agent_output_verification', 'gulf_maritime_exposure', 'market_entry_readiness', 'corridor_sanctions_assistant',
  'critical_minerals_due_diligence', 'dual_use_technology_export', 'agent_financial_guard', 'm2m_escrow_arbiter'];
const origin = 'https://fleet.example.test';
const envFor = profile => ({ AGENT_PROFILE: profile, BILLING_MODE: 'pay_per_call', WORKER_FREE_TRIAL: '1' });
const rpc = (profile, method, params, env = {}, path = '/mcp/agent') => handleRequest(new Request(origin + path, {
  method:'POST', headers:{'Content-Type':'application/json', 'x-client-id':'agenda-owner-fleet-first-shape'},
  body:JSON.stringify({jsonrpc:'2.0', id:'test', method, params})
}), { ...envFor(profile), ...env });

for (const profile of profiles) test(`first shape checks are executable and non-evaluating: ${profile}`, async () => {
  const list = await rpc(profile, 'tools/list', {});
  assert.equal(list.status, 200);
  const tools = (await list.json()).result.tools;
  assert.ok(tools[0]._meta['com.agenda/readiness'].first_shape_check);
  for (const tool of tools) {
    const guide = tool._meta?.['com.agenda/readiness'];
    if (!guide?.first_shape_check) {
      assert.ok(tool.name === 'validate_input' || guide?.example_arguments == null, tool.name);
      continue;
    }
    const check = guide.first_shape_check;
    assert.match(tool.description, /params\.arguments/);
    assert.equal(guide.argument_location, 'params.arguments');
    assert.deepEqual(tool.inputSchema.examples[0], guide.example_arguments);
    assert.equal(check.endpoint, origin + '/mcp/agent');
    assert.equal(check.authentication, 'none');
    assert.equal(check.body.params.arguments.tool, tool.name);
    assert.equal(check.body.params.name, 'validate_input');
    assert.equal(check.automatic_retry, false);
    assert.equal(check.automatic_payment, false);
    const r = await handleRequest(new Request(check.endpoint, {
      method:check.method, headers:{...check.headers, 'x-client-id':'agenda-owner-fleet-first-shape'},
      body:JSON.stringify(check.body)
    }), envFor(profile));
    assert.equal(r.status, 200, tool.name);
    assert.equal(r.headers.has('payment-required'), false);
    const result = (await r.json()).result;
    assert.equal(result.isError, false, tool.name);
    for (const [key,expected] of Object.entries(check.expected)) assert.equal(result.structuredContent[key], expected, tool.name + ': ' + key);
  }
});

test('unknown and missing tool names recover through their own profile without a replay', async () => {
  for (const params of [{name:'not-a-tool', arguments:{evidence:'do-not-copy-me'}}, {arguments:{private:'do-not-copy-me'}}]) {
    const r = await rpc('cis_secondary_sanctions', 'tools/call', params);
    const b = await r.json();
    const hint = b.result?.structuredContent?.tool_hint || b.error?.data?.tool_hint || b.request_hint?.tool_hint;
    assert.ok(hint);
    assert.equal(hint.automatic_retry, false);
    assert.equal(hint.automatic_payment, false);
    assert.equal(hint.argument_location, 'params.arguments');
    assert.equal(hint.discovery_request.body.method, 'tools/list');
    assert.ok(hint.available_tools.includes('cis_secondary_sanctions_exposure'));
    assert.ok(!hint.available_tools.includes('agent_output_verification'));
    assert.doesNotMatch(JSON.stringify(hint), /do-not-copy-me|not-a-tool/);
  }
});

test('first shape guidance preserves Bearer auth and the Output plugin endpoint', async () => {
  const env = { CIS_SECONDARY_SANCTIONS_API_KEY: 'test-only-key' };
  const p = 'cis_secondary_sanctions';
  const listed = await rpc(p, 'tools/list', {}, env);
  const check = (await listed.json()).result.tools[0]._meta['com.agenda/readiness'].first_shape_check;
  assert.equal(check.authentication, 'bearer_required');
  assert.doesNotMatch(JSON.stringify(check), /test-only-key/);
  assert.equal((await rpc(p, check.body.method, check.body.params, env)).status, 401);
  const path = '/mcp/output-verification';
  const plugin = await rpc('agent_output_verification', 'tools/list', {}, {}, path);
  const pluginCheck = (await plugin.json()).result.tools[0]._meta['com.agenda/readiness'].first_shape_check;
  assert.equal(pluginCheck.endpoint, origin + path);
  assert.equal(pluginCheck.authentication, 'none');
});
