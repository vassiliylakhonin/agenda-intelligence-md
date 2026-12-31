import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const root = 'https://agendamcp.dpdns.org';
const path = '/.well-known/x402.json';
const env = {AGENT_PROFILE:'agenda', BILLING_MODE:'freemium', X402_STANDARD:'1', VIZIER_DISABLED:'1'};
// Public seller record: https://github.com/forgemeshlabs/x402-verified/blob/56f4b4d1516b2d320208f2120774c35510256a47/sellers/agenda-intelligence.json
const listings = [
  ['agentic_interaction_trust', 'https://interaction-trust.agendamcp.dpdns.org/v1/agentic-interaction/trust'],
  ['gulf_maritime_exposure', 'https://gulf-maritime-exposure.agendamcp.dpdns.org/v1/gulf-maritime/exposure'],
  ['market_entry_readiness', 'https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org/v1/market-entry/readiness'],
  ['critical_minerals_due_diligence', 'https://critical-minerals-due-diligence.agendamcp.dpdns.org/v1/critical-minerals/due-diligence'],
  ['dual_use_technology_export', 'https://dual-use-technology-export.agendamcp.dpdns.org/v1/dual-use/technology-export'],
];
async function read(url, config) {
  const result = await handleRequest(new Request(url), config);
  assert.equal(result.status,200);
  const text = await result.text();
  return {text, document: JSON.parse(text)};
}
// ForgeMesh's public probe.js checks the complete serialized manifest for
// every declared full URL or pathname. Reproduce its predicate, no live probe.
function namesAllRoutes(text) {
  const normalize = u => String(u).replace(/\/+$/, '').toLowerCase();
  const hay = normalize(text);
  return listings.every(([,url]) => {
    const full = normalize(url), pathname = normalize(new URL(url).pathname);
    return hay.includes(full) || hay.includes(`"${pathname}"`) ||
      hay.includes(`"${pathname}/"`) || hay.includes(pathname + '"');
  });
}

test('canonical Agenda x402 manifest names the five cross-host routes without creating local payment offers', async t => {
  t.mock.method(globalThis,'fetch',() => { throw Error('No outbound requests in discovery tests'); });
  const {document, text} = await read(root + path, env);
  assert.equal(namesAllRoutes(text),true);
  const {x_agenda_related_rest_routes: directory,...legacy} = document;
  assert.equal(namesAllRoutes(JSON.stringify(legacy)),false);
  assert.match(directory.scope,/Not offers, resources or payment quotes on this host/);
  assert.deepEqual(directory.routes, listings.map(([,url])=>({
    url,method:'POST',manifest:new URL(url).origin+path,
  })));
  assert.equal(document.resources,undefined);
  const alias = await read(root+'/.well-known/x402',env);
  assert.deepEqual(alias.document,document);
  // Compare to the prior contract, which is still used for the compatibility
  // payment aliases: only local prices, offers and identity remain actionable.
  const compatibility = await read(root+'/.well-known/payment-manifest.json',env);
  assert.deepEqual(compatibility.document.offers,document.offers);
  for (const key of ['payTo','network','asset','x402Version']) {
    assert.equal(compatibility.document[key],document[key]);
  }
  assert.equal(compatibility.document.x_agenda_related_rest_routes,undefined);
  assert.ok(document.offers.every(offer=>offer.input_schema_url.startsWith(root+'/')));
});

test('specialist manifests retain exact canonical resources and current local payment admission', async t=>{
  t.mock.method(globalThis,'fetch',()=>{throw Error('No outbound requests in discovery tests');});
  for (const [profile,url] of listings) {
    const origin = new URL(url).origin;
    const config = {...env, AGENT_PROFILE:profile,BILLING_MODE:'pay_per_call'};
    const {document} = await read(origin+path,config);
    assert.equal(document.x_agenda_related_rest_routes,undefined);
    assert.equal(document.resources.length,1);
    const resource = document.resources[0];
    assert.equal(resource.url,url);
    assert.equal(resource.method,'POST');
    assert.equal(resource.accepts[0].amount,'10000');
    assert.equal(resource.accepts[0].payTo,document.payTo);
    assert.equal(resource.accepts[0].network,'eip155:8453');
    assert.equal(resource.accepts[0].asset,document.asset);
    const withoutPayment = await handleRequest(new Request(url,{method:'POST'}),config);
    assert.equal(withoutPayment.status,402);
    assert.equal((await withoutPayment.json()).attempt_consumed,false);
    assert.ok(withoutPayment.headers.has('payment-required'));
  }
  const {document: mirror} = await read('https://example.test'+path,env);
  assert.equal(mirror.x_agenda_related_rest_routes,undefined);
});
