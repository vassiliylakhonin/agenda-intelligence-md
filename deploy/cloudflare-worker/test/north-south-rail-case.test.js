import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {NORTH_SOUTH_CASE_PATH as path} from '../src/north-south-rail-case.js';

const root = 'https://agendamcp.dpdns.org';
const get = (suffix=path, method='GET', origin=root, env={}) => handleRequest(new Request(origin+suffix,{method}),env);

test('North–South public case puts the table first and does not confirm a shipment', async () => {
  const r = await get();
  assert.equal(r.status,200);
  assert.match(r.headers.get('content-type'),/^text\/html/);
  const html = await r.text();
  for (const token of [`rel="canonical" href="${root}${path}"`, 'Kazakhstan–Iran rail freight', '+69% · 2025',
    '+12% · 2025', 'Booking for a specific shipment', 'Insurance for a specific shipment', 'Incheh Borun',
    '1256372', '/work-with-vassiliy#contact', 'Construction agreement signed']) assert.ok(html.includes(token),token);
  assert.match(html, /<html lang="en">/);
  assert.doesNotMatch(html, /[\u0400-\u04ff]/);
  assert.equal(html.match(/Not confirmed/g).length,2);
  assert.ok(html.indexOf('<table>') < html.indexOf('<ol class="rail"'));
  assert.equal((await get(path,'HEAD')).status,200);
  assert.equal(await (await get(path,'HEAD')).text(),'');
  assert.equal((await get(path,'POST')).status,405);
  assert.equal((await get(path+'/?via=test')).headers.get('location'),root+path+'?via=test');
  assert.equal((await get(path,'GET','https://output-verification.agendamcp.dpdns.org',{AGENT_PROFILE:'agent_output_verification'})).status,404);
});

test('North–South case is discoverable on the portfolio and sitemap', async () => {
  for (const route of ['/work-with-vassiliy','/sitemap.xml']) assert.ok((await (await get(route)).text()).includes(path),route);
});
