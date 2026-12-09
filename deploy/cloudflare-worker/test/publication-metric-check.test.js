import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewPublicationMetric as review } from '../scripts/lib/publication-metric-check.js';
import { replayResult } from '../src/carec-border-replay.js';

const april = 'https://en.ndrc.gov.cn/netcoo/goingout/202204/t20220421_1323569.html';
const may = 'https://english.www.gov.cn/news/internationalexchanges/202205/05/content_WS627321e1c6d02e533532a3fc.html';
const train = {
  indicator: 'freight train trips', unit: 'trips', direction: 'reported aggregate',
  method: 'recorded trips', population: 'China–Laos railway freight operations',
  start: '2021-12-03', end: '2022-04-03', source: april, qualifier: 'exact',
};
const share = {
  kind: 'share', percent: 21.1,
  left: { ...train, scope: 'cross-border freight trips', parentScope: 'all freight trips', value: 427 },
  right: { ...train, scope: 'all freight trips', value: 2023 },
};
const cargo = {
  ...share, percent: 23.7,
  left: { ...share.left, indicator: 'freight weight', unit: 'tonnes', value: 310000, qualifier: 'greater-than' },
  right: { ...share.right, indicator: 'freight weight', unit: 'tonnes', value: 1310000, qualifier: 'reported-rounded' },
};

test('China–Laos: only a matched exact fraction supports 21.1% of freight trips', () => {
  assert.equal(review(share), 'ok');
  assert.equal(review({ ...share, right: undefined }), 'incomplete-observation');
  assert.equal(review({ ...share, percent: 21.2 }), 'wrong-percentage');
  assert.equal(review({ ...share, right: { ...share.right, value: 400 } }), 'invalid-share');
  assert.equal(review({ ...share, right: { ...share.right, scope: 'some freight trips' } }), 'unmatched-subset');
  assert.equal(review({ ...share, right: { ...share.right, indicator: 'passenger train trips' } }), 'different-measurement-basis');
  assert.equal(review(cargo), 'non-exact-share-input');
  assert.equal(review({
    ...cargo, right: { ...cargo.right, end: '2022-05-03', source: may, value: 2900000 },
  }), 'different-period');
  assert.equal(review({ kind: 'absolute', left: share.left }), 'ok');
  assert.equal(review({ kind: 'absolute', left: cargo.left }), 'ok');
  assert.equal(review({ kind: 'absolute', left: { ...train, scope: 'all freight trips', value: 1, end: '2022-02-31' } }), 'incomplete-observation');
});

test('Altynkol: validate the actual case percentage and hold the 76.4 narrative out of it', () => {
  const { altynkolInboundRail: rail, possibleSourceDiscrepancy: disputed, sources } = replayResult();
  const [left, right] = rail.series.map(row => ({
    value: row.hours, source: row.source, unit: rail.unit, direction: rail.direction,
    indicator: rail.indicator, method: rail.statistic,
    population: rail.mode, scope: rail.checkpointCode,
    start: `${row.year}-01-01`, end: `${row.year}-12-31`,
  }));
  const comparison = { kind: 'annual-change', left, right, percent: rail.change2023To2024Percent };
  assert.equal(review(comparison), 'ok');
  assert.equal(review({ ...comparison, percent: -21.6 }), 'wrong-percentage');
  assert.equal(review({ ...comparison, left: { ...left, source: sources.report2024Narrative, value: disputed.inboundTextHours, method: null } }), 'incomplete-observation');
  for (const mutation of [{ unit: 'minutes' }, { direction: 'outbound' }, { method: 'median' }, { population: 'road' }]) {
    assert.equal(review({ ...comparison, right: { ...right, ...mutation } }), 'different-measurement-basis');
  }
  assert.equal(review({ ...comparison, right: { ...right, scope: 'other checkpoint' } }), 'different-scope');
  assert.equal(review({ ...comparison, right: { ...right, start: '2024-02-01' } }), 'not-adjacent-calendar-years');
});
