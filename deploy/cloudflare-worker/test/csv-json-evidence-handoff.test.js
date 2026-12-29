import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { callOutputVerification } from '../../../examples/output-verification/client.mjs';
import { handleRequest } from '../src/index.js';

const fixture = name => JSON.parse(readFileSync(new URL(
  `../../../examples/output-verification/csv-json-handoff/${name}.packet.json`,
  import.meta.url
)));
const local = {
  endpoint: 'https://example.test/mcp',
  headers: { 'x-client-id': 'synthetic-csv-handoff-test' },
  fetchImpl: (url, options) => handleRequest(new Request(url, options), {
    AGENT_PROFILE: 'agent_output_verification', BILLING_MODE: 'freemium', VIZIER_DISABLED: '1',
  }),
};

test('caller-supplied CSV preflight evidence never earns relay authorization', async () => {
  const answer = await callOutputVerification(fixture('correct'), local);
  assert.equal(answer.status, 'evaluated');
  assert.equal(answer.result.verdict, 'verify_before_relay');
  assert.equal(answer.result.human_review_required, true);
});

test('caller marks incomplete delivery unsupported and actual MCP handler blocks relay', async () => {
  const answer = await callOutputVerification(fixture('missing'), local);
  assert.equal(answer.status, 'evaluated');
  assert.equal(answer.result.verdict, 'block_unsafe_claims');
  assert.equal(answer.result.human_review_required, true);
  assert.ok(answer.result.unsafe_claims.some(item => item.claim_id === 'delivery-complete'));
});
