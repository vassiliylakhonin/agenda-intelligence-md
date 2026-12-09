import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { cardExtensionParams } from '../src/card-extension.js';
import { WORKED_EXAMPLES } from '../src/worked-examples.js';
import { routingToolForProfile } from '../src/pricing-policy.js';

const origin = 'https://example.test';
const owner = {'X-Client-Id': 'agenda-owner-public-card-fixtures'};
const cardPath = '/.well-known/agent-card.json';

test('all 12 cards separate setup and safe next step from evaluation admission', async () => {
  const original = console.log;
  console.log = () => {};
  try {
    const profiles = Object.keys(WORKED_EXAMPLES);
    assert.equal(profiles.length, 12);
    for (const profile of profiles) for (const enabled of ['1', '0']) {
      const env = {AGENT_PROFILE: profile, WORKER_FREE_TRIAL: enabled, BILLING_MODE: 'pay_per_call'};
      const card = await (await handleRequest(new Request(origin + cardPath, {headers: owner}), env)).json();
      const discovery = cardExtensionParams(card).x_agenda_intelligence;
      const handbook = discovery.catalog_onboarding;
      const next = handbook.next_after_setup;
      assert.equal(next.automatic_payment, false, profile);
      assert.equal(next.automatic_evaluation_retry, false, profile);
      const first = handbook.first_wire_request;
      assert.equal(first.url, card.supportedInterfaces[0].url, profile);
      const r = await handleRequest(new Request(first.url, {
        method: first.method, headers: {...first.headers, ...owner}, body: first.body
      }), env);
      assert.equal(r.status, 200, profile);
      assert.equal(r.headers.has('payment-required'), false, profile);
      const result = (await r.json()).result.task;
      assert.equal(result.metadata.attempt_consumed, false, profile);
      assert.equal(result.metadata.evaluation_performed, false, profile);
      assert.equal(result.metadata.task_persisted, false, profile);
      if (routingToolForProfile(profile)) {
        assert.equal(next.kind, 'free_orientation', profile);
        assert.equal(next.tool, routingToolForProfile(profile), profile);
        assert.equal(next.attempt_consumed, false, profile);
      } else {
        assert.equal(next.fallback_is_live_evaluation, false, profile);
        assert.ok(handbook.commands.some(({prompt,operation})=>prompt===next.fallback_prompt&&operation==='worked_example'));
        if (enabled === '1') {
          assert.equal(next.kind, 'optional_trial', profile);
          assert.equal(next.check_status_first, true, profile);
          const ext = card.capabilities.extensions.find(x => x.uri === next.extension_uri);
          const status = ext.params[next.status_key];
          const evalMessage = ext.params[next.evaluation_message_key];
          assert.equal(status.url, first.url, profile);
          assert.equal(Object.values(JSON.parse(status.body).params.message.metadata)[0].operation,'status',profile);
          assert.equal(Object.values(evalMessage.metadata)[0].operation,'evaluate',profile);
        } else {
          assert.equal(next.kind, 'inspect_admission', profile);
          assert.equal(next.extension_uri, undefined, profile);
          assert.equal(next.pricing_url, origin + '/.well-known/x402', profile);
        }
        const msg=JSON.parse(first.body);
        msg.id='saved-fallback';
        msg.params.message.messageId='saved-fallback';
        msg.params.message.parts=[{text:next.fallback_prompt}];
        const example = await handleRequest(new Request(first.url,{method:'POST',headers:{...first.headers,...owner},body:JSON.stringify(msg)}),env);
        assert.equal(example.status,200,profile);
        assert.equal(example.headers.has('payment-required'),false,profile);
        const task=(await example.json()).result.task;
        assert.equal(task.metadata.attempt_consumed,false,profile);
        assert.equal(task.metadata.evaluation_performed,false,profile);
      }
    }
  } finally { console.log = original; }
});

test('browser preflight accepts the advertised optional journey header without requiring it', async () => {
  const response = await handleRequest(new Request(origin+'/message/send',{
    method:'OPTIONS',headers:{origin:'https://client.example','access-control-request-method':'POST',
      'access-control-request-headers':'X-Agenda-Journey-Id'}
  }),{AGENT_PROFILE:'agent_output_verification'});
  assert.equal(response.status,204);
  assert.ok(response.headers.get('access-control-allow-headers').split(',').map(x=>x.trim().toLowerCase()).includes('x-agenda-journey-id'));
});
