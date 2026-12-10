import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import { handleRequest } from '../src/index.js';

const origin = 'https://agendamcp.dpdns.org';
const path = '/research/copper-shipment-evidence';
const download = path + '/audit-scope-replay.zip';
const get = (url, init, profile = 'agenda') =>
  handleRequest(new Request(url, init), { AGENT_PROFILE: profile });

test('Agenda copper case links to the intact no-account audit replay, not a new page', async () => {
  const page = await get(origin + path);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/research\/copper-shipment-evidence">/);
  assert.ok(html.includes('id="smelter-audit-scope"'));
  assert.ok(html.includes(`href="${download}" download=`));
  assert.ok(html.includes(`href="${path}.json" download=`));
  const response = await get(origin + download);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/zip');
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="UNTP-RMI_Smelter_Audit_Lot_Evidence_v1.zip"');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'c19a207718735154c931a18097ab008d1f31032f20fbf013335d60559978125b');
  const files = unzipSync(bytes);
  assert.deepEqual(Object.keys(files).sort(), ['01-lot-record.json', '02-facility-audit-as-origin.json', 'README.md', 'replay.mjs']);
  const good = JSON.parse(strFromU8(files['01-lot-record.json']));
  const bad = JSON.parse(strFromU8(files['02-facility-audit-as-origin.json']));
  assert.equal(good.lot_lineage.origins[0].source_ref, 'supplied_sources[8]');
  assert.equal(bad.lot_lineage.origins[0].source_ref, 'supplied_sources[4]');
  bad.lot_lineage.origins[0].source_ref = good.lot_lineage.origins[0].source_ref;
  assert.deepEqual(bad, good);
  const head = await get(origin + download, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  assert.equal((await get(origin + download, { method: 'POST' })).status, 405);
  assert.equal((await get('https://critical-minerals-due-diligence.agendamcp.dpdns.org' + download, undefined, 'critical_minerals_due_diligence')).status, 404);
  const original = await get(origin + path + '.json');
  assert.equal(original.status, 200);
  assert.equal((await original.json()).cases.length, 2);
});
