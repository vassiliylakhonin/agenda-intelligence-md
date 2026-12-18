import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { handleRequest } from '../src/index.js';
import researchWorker from '../src/research-entry.js';
import middleCorridorWorker from '../src/middle-corridor-entry.js';

const origin = 'https://agendamcp.dpdns.org';
const config = await readFile(new URL('../wrangler.toml', import.meta.url), 'utf8');
const profiles = [...config.matchAll(/^AGENT_PROFILE = "([^"]+)"$/gm)].map(match => match[1]);

function route(path, env, headers, method = 'GET', rpc) {
  const req = new Request(origin + path, {
    method, headers, ...(rpc ? {body: JSON.stringify(rpc)} : {})
  });
  if (env.AGENT_PROFILE === 'agenda') return researchWorker.fetch(req, env);
  if (env.AGENT_PROFILE === 'kazakhstan') return middleCorridorWorker.fetch(req, env);
  return handleRequest(req, env);
}

test('every configured profile preserves discovery but refuses MCP SSE GET', async () => {
  assert.ok(profiles.length > 1, 'expected fleet configuration');
  assert.equal(new Set(profiles).size, profiles.length);
  for (const profile of profiles) {
    const env = {AGENT_PROFILE: profile};
    const paths = ['/mcp', '/mcp/agent'];
    if (profile === 'agent_output_verification') paths.push('/mcp/output-verification');
    for (const path of paths) {
      const sse = await route(path + '?codemode=false', env, {Accept:'text/event-stream'});
      assert.equal(sse.status, 405, profile + path);
      assert.equal(sse.headers.get('vary'), 'Accept');
      assert.equal(sse.headers.get('cache-control'), 'no-store');
      assert.equal(sse.headers.get('allow'), 'HEAD, POST, OPTIONS');
      assert.equal((await sse.json()).error, 'sse_not_supported');
      const discovery = await route(path, env, {Accept:'application/json'});
      assert.equal(discovery.status, 200);
      assert.equal(discovery.headers.get('vary'), 'Accept');
      assert.equal((await discovery.json()).supports_sse_get, false);
      const head = await route(path, env, {Accept:'text/event-stream'}, 'HEAD');
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('vary'), 'Accept');
      assert.equal(await head.text(), '');
    }
  }
});

test('MCP content negotiation distinguishes explicit SSE from JSON, browser and wildcard discovery', async () => {
  const env = {AGENT_PROFILE:'agenda'};
  const cases = [
    [undefined, 200], ['*/*', 200], ['text/html, */*;q=0.8', 200],
    ['application/json, text/event-stream;q=0', 200],
    ['application/json, Text/Event-Stream; Q=0.25', 405],
    ['application/json, text/event-stream', 405]
  ];
  for (const [accept, expected] of cases) {
    const res = await route('/mcp', env, accept === undefined ? {} : {Accept:accept});
    assert.equal(res.status, expected, String(accept));
  }
  const separate = await route('/.well-known/mcp-probing.json', env, {Accept:'text/event-stream'});
  assert.equal(separate.status, 200);
  assert.equal((await separate.json()).supports_sse_get, false);
  assert.equal((await route('/mcp/output-verification', env, {Accept:'text/event-stream'})).status, 404);
  const list = await route('/mcp', env, {
    Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json'
  }, 'POST', {jsonrpc:'2.0', id:1, method:'tools/list'});
  assert.equal(list.status, 200);
  assert.ok((await list.json()).result.tools.length > 0);
});
