import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewBenchmarkScope, shipmentBenchmarkScopeReplay } from '../src/shipment-benchmark-scope.js';
import { handleRequest } from '../src/index.js';
import { SHIPMENT_CARD_PATH } from '../src/shipment-decision-card.js';

test('three historical comparisons refuse ranking and preserve evidence scope', () => {
  const data = shipmentBenchmarkScopeReplay();
  assert.equal(data.length, 3);
  const expected = [
    ['mode','checkpoint_or_geography','direction','year'],
    ['mode','checkpoint_or_geography','direction','year','metric','delivery_scope'],
    ['checkpoint_or_geography','direction','year','unit','delivery_scope','charge_basis']
  ];
  data.forEach((item, i) => {
    assert.equal(item.status,'REVIEW');
    assert.equal(item.price_or_eta_comparison_allowed,false);
    assert.equal(item.human_review_required,true);
    assert.deepEqual(item.issues.map(issue=>issue.field), expected[i]);
    assert.match(item.benchmark.source.reference,/asiantransportobservatory\.org/);
    assert.match(item.benchmark.source.locator,/printed page/);
    assert.equal(item.quote.source.kind,'synthetic_quote');
  });
  assert.equal(data[0].benchmark.value,14.1);
  assert.equal(data[1].benchmark.value,12);
  assert.equal(data[2].benchmark.value,733);
  assert.equal(data[2].issues.find(i=>i.field==='charge_basis').reason,'missing_scope');
});

test('even like-for-like historical scope is context only; missing year or source is REVIEW', () => {
  const source = shipmentBenchmarkScopeReplay()[0].benchmark;
  const quote = {...source, source:{reference:'fictional quote', locator:'page 1'}};
  assert.equal(reviewBenchmarkScope(source,quote).status,'CONTEXT_ONLY');
  assert.equal(reviewBenchmarkScope(source,quote).price_or_eta_comparison_allowed,false);
  const partial = reviewBenchmarkScope(source,{...quote,year:null,source:null});
  assert.equal(partial.status,'REVIEW');
  assert.ok(partial.issues.some(i=>i.field==='year'));
  assert.ok(partial.issues.some(i=>i.field==='quote.source'));
  assert.equal(reviewBenchmarkScope(source,{...quote,value:null}).status,'REVIEW');
  assert.equal(reviewBenchmarkScope(source,{...quote,unit:'days'}).status,'REVIEW');
});

test('actual public quote decision card JSON and both languages show scope review without changing the fixed quote ranking', async () => {
  const request = suffix => handleRequest(new Request('https://agendamcp.dpdns.org'+SHIPMENT_CARD_PATH+suffix),{AGENT_PROFILE:'agenda'});
  const result = await request('.json');
  assert.equal(result.status,200);
  const json = await result.json();
  assert.deepEqual(json.historical_benchmark_scope,shipmentBenchmarkScopeReplay());
  assert.equal(json.scenarios[0].lower_cost_quote,null);
  assert.equal(json.scenarios[1].lower_cost_quote,'B');
  for (const [suffix,title] of [['','Historical benchmarks are context, not quotes'],['?lang=zh-Hans','历史统计不是当前报价']]) {
    const response = await request(suffix);
    assert.equal(response.status,200);
    const html = await response.text();
    assert.ok(html.includes(title));
    assert.ok(html.includes('asiantransportobservatory.org'));
    assert.ok(html.includes('REVIEW'));
  }
});
