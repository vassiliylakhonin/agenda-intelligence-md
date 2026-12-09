// Deliberately data-level only: this cannot infer measurement context from prose.
const basisKeys = ['indicator', 'unit', 'direction', 'method', 'population'];
const text = value => typeof value === 'string' && value.trim().length > 0;
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const instant = new Date(value);
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === value;
}
function observation(row) {
  return row && basisKeys.every(key => text(row[key])) && text(row.scope) &&
    date(row.start) && date(row.end) && row.start <= row.end &&
    Number.isFinite(row.value) && row.value >= 0 && text(row.source);
}
const sameBasis = (a, b) => basisKeys.every(key => a[key] === b[key]);

// Structural basis is declared by the editor; this does not verify source contents.
export function reviewPublicationMetric({ kind, left, right, percent } = {}) {
  if (!observation(left)) return 'incomplete-observation';
  if (kind === 'absolute') return 'ok';
  if (!['share', 'annual-change'].includes(kind)) return 'unsupported-comparison';
  if (!observation(right)) return 'incomplete-observation';
  if (!sameBasis(left, right)) return 'different-measurement-basis';
  let expected;
  if (kind === 'share') {
    if (left.start !== right.start || left.end !== right.end) return 'different-period';
    if (left.parentScope !== right.scope || left.scope === right.scope) return 'unmatched-subset';
    if (left.qualifier !== 'exact' || right.qualifier !== 'exact') return 'non-exact-share-input';
    if (right.value <= 0 || left.value > right.value) return 'invalid-share';
    expected = left.value / right.value * 100;
  } else {
    if (left.scope !== right.scope) return 'different-scope';
    const priorYear = Number(left.start.slice(0, 4));
    const nextYear = right.start.slice(0, 4);
    if (left.start !== `${left.end.slice(0, 4)}-01-01` || left.end !== `${priorYear}-12-31` ||
        right.start !== `${nextYear}-01-01` || right.end !== `${nextYear}-12-31` ||
        Number(nextYear) !== priorYear + 1) return 'not-adjacent-calendar-years';
    if (left.value <= 0) return 'zero-change-baseline';
    expected = (right.value / left.value - 1) * 100;
  }
  return percent === Math.round(expected * 10) / 10 ? 'ok' : 'wrong-percentage';
}
