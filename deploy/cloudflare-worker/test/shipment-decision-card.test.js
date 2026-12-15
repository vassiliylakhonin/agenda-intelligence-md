import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { SHIPMENT_CARD_PATH, shipmentDecisionCardReplay } from '../src/shipment-decision-card.js';
import { KURYK_DELAY_PATH } from '../src/kuryk-alat-delay-case.js';

const host = 'https://agendamcp.dpdns.org';
const request = (path, method='GET', origin=host, profile='agenda') =>
  handleRequest(new Request(origin + path,{method}), {AGENT_PROFILE:profile});

test('delivery quote ranks only after pricing the same synthetic warehouse scope', () => {
  const card = shipmentDecisionCardReplay();
  assert.equal(card.synthetic,true);
  const d = card.delay_cost_example;
  assert.equal(d.break_even_days, 2);
  assert.equal(d.wait_base_usd + (d.break_even_days * d.incremental_wait_cost_per_day_usd), d.reroute_base_usd);
  assert.equal(d.reroute_cheaper_from_whole_day, 3);
  assert.equal(d.wait_base_usd + (d.reroute_cheaper_from_whole_day * d.incremental_wait_cost_per_day_usd) - d.reroute_base_usd, 75);
  assert.equal(card.shipment_id,'EU-SYN-01');
  assert.equal(card.origin_id,'CN-PICKUP-01');
  assert.equal(card.warehouse_id,'EU-WH-01');
  assert.equal(card.quotes.A.base.usd,3100);
  assert.equal(card.quotes.B.additional_freight.usd,0);
  assert.equal(card.quotes.B.warehouse_id,card.warehouse_id);
  const [before,after] = card.scenarios;
  assert.equal(before.quote_a_last_mile.status,'missing');
  assert.equal(before.quote_a_warehouse_total_usd,null);
  assert.equal(before.lower_cost_quote,null);
  assert.equal(before.difference_usd,null);
  assert.equal(after.quote_a_last_mile.usd,450);
  assert.equal(after.quote_a_warehouse_total_usd,3550);
  assert.equal(after.quote_b_warehouse_total_usd,3400);
  assert.equal(after.lower_cost_quote,'B');
  assert.equal(after.difference_usd,150);
  assert.deepEqual(card.receiving.estimated_arrival,{time:'02:00',status:'estimated'});
  assert.deepEqual(card.receiving.receiving_slot,{time:'08:00',status:'confirmed'});
});

test('Agenda Worker locales expose identical facts with distinct readable copy, and link the ferry case', async () => {
  for (const [suffix,lang,decisions] of [
    ['', 'en',['Do not rank the quotes.', 'B is $150 cheaper', 'Estimated warehouse arrival','Warehouse receiving slot','The costs tie at two days','Do not assume delay is insured']],
    ['?lang=zh-Hans','zh-Hans',['暂不比较哪份更便宜','B 便宜 150 美元','送到同一个仓库','预计到仓时间','仓库预约收货时段','两种方案费用相同','不要默认延误有保险赔付']]
  ]) {
    const r = await request(SHIPMENT_CARD_PATH+suffix);
    assert.equal(r.status,200);
    const html=await r.text();
    assert.ok(html.includes('<html lang="'+lang+'">'),lang);
    assert.ok(html.includes('rel="canonical" href="'+host+SHIPMENT_CARD_PATH+suffix+'"'));
    for (const value of ['EU-SYN-01','CN-PICKUP-01','EU-WH-01','$3,100','$450','$3,550','$3,400','02:00','08:00','data-status="confirmed"','data-status="missing"','data-status="estimated"','hreflang="zh-Hans"','hreflang="en"',...decisions]) assert.ok(html.includes(value),value);
    assert.ok(html.includes('href="'+KURYK_DELAY_PATH+'"'));
    assert.match(html, /data-portfolio-page="shipment"/);
    assert.match(html, /src="\/work-with-vassiliy\/analytics\.js" defer/);
    assert.doesNotMatch(html, /owner_test/);
    assert.equal((html.match(/data-shipment-language/g)||[]).length,2);
    assert.equal((await request(KURYK_DELAY_PATH)).status,200);
  }
  const json = await request(SHIPMENT_CARD_PATH+'.json?lang=zh-Hans&amount=1');
  assert.equal(json.status,200);
  assert.deepEqual(await json.json(),shipmentDecisionCardReplay());
  assert.match(json.headers.get('content-type'),/application\/json/);
});

test('card only serves GET/HEAD on Agenda and is discoverable', async () => {
  for (const path of [SHIPMENT_CARD_PATH,SHIPMENT_CARD_PATH+'.json']) {
    assert.equal(await (await request(path,'HEAD')).text(),'');
    assert.equal((await request(path,'POST')).status,405);
    assert.equal((await request(path,'GET','https://market-entry-readiness.agendamcp.dpdns.org','market_entry_readiness')).status,404);
  }
  const redirect = await request(SHIPMENT_CARD_PATH+'/?lang=zh-Hans');
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get('location'),host+SHIPMENT_CARD_PATH+'?lang=zh-Hans');
  for(const path of ['/work-with-vassiliy','/project-directory','/sitemap.xml']) {
    const r=await request(path);assert.equal(r.status,200);assert.ok((await r.text()).includes(SHIPMENT_CARD_PATH),path);
  }
});
