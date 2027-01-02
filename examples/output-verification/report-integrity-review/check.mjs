/**
 * Opt-in, deterministic review aid for a reviewer-mapped report packet.
 * No model, network, external evidence lookup, authentication or approval.
 */
const AGGREGATE = '@aggregate';
const MAX = 500;
const SCALE = 1_000_000_000n;

const token = v => typeof v === 'string' && v.length > 0 && v.length <= 200 && v === v.trim();
const plain = v => v !== null && typeof v === 'object'
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const dense = v => Array.isArray(v) && v.length <= MAX
  && Array.from(v.keys()).every(i => Object.hasOwn(v, i));
const key = (metric, subject) => JSON.stringify([metric, subject]);

// Bounded decimal strings; do not accept JS numbers, exponents, rounding or unit conversion.
function decimal(v) {
  if (!token(v) || !/^[+-]?\d{1,15}(?:\.\d{1,9})?$/.test(v)) throw Error('decimal_format');
  const [i, f = ''] = v.replace(/^[+-]/, '').split('.');
  return (v.startsWith('-') ? -1n : 1n) * (BigInt(i) * SCALE + BigInt(f.padEnd(9, '0')));
}

function display(v) {
  const a = v < 0n ? -v : v;
  const f = (a % SCALE).toString().padStart(9, '0').replace(/0+$/, '');
  return (v < 0n ? '-' : '') + (a / SCALE).toString() + (f ? '.' + f : '');
}

/** Input is a bounded JSON-compatible object; all metadata is reviewer-supplied. */
export function check(p) {
  const queue = [];
  const metrics = Object.create(null);
  const relations = [];
  const finding = (code, context = {}) =>
    queue.push({ code, ...context, action: 'review_and_request_evidence' });
  const finish = (fatal = false) => ({
    next_step: fatal ? 'repair_packet' : queue.length ? 'review_findings' : 'prepare_human_review',
    metrics,
    relations,
    repair_queue: queue,
    human_review_required: true,
    authorization_granted: false,
    source_authenticity: 'not_assessed',
    fraud: 'not_assessed',
  });
  const invalid = code => {
    finding(code);
    return finish(true);
  };

  if (!plain(p) || !dense(p.roster) || !p.roster.length || p.roster.length > MAX
      || !p.roster.every(x => token(x) && x !== AGGREGATE)
      || new Set(p.roster).size !== p.roster.length || p.roster_verified_by_reviewer !== true) {
    return invalid('roster_invalid_or_not_declared_complete');
  }
  if (!token(p.period) || !token(p.scope) || !dense(p.metrics) || !p.metrics.length
      || p.metrics.length > 20 || p.roster.length * p.metrics.length > MAX
      || !dense(p.rows) || p.rows.length > MAX || !dense(p.relations) || p.relations.length > 20) {
    return invalid('packet_invalid');
  }

  const definitions = new Map();
  for (const m of p.metrics) {
    if (!plain(m) || !token(m.id) || !token(m.unit) || definitions.has(m.id)
        || !['sum', 'none', 'binary'].includes(m.aggregation)) {
      return invalid('metric_contract_invalid');
    }
    definitions.set(m.id, m);
  }
  const relationIds = new Set();
  for (const r of p.relations) {
    if (!plain(r) || !token(r.id) || relationIds.has(r.id) || r.left === r.right
        || !definitions.has(r.left) || !definitions.has(r.right)
        || !['independent', 'declared_offset'].includes(r.kind)) {
      return invalid('relation_contract_invalid');
    }
    relationIds.add(r.id);
    if (r.kind === 'declared_offset') {
      try {
        decimal(r.offset);
      } catch {
        return invalid('relation_offset_invalid');
      }
    }
  }

  const subjects = new Set(p.roster);
  const groups = new Map();
  let unassignedContext = false;
  for (const [rowIndex, r] of p.rows.entries()) {
    const ref = {
      row_index: rowIndex + 1,
      reference: typeof r?.reference === 'string' ? r.reference.slice(0, 200) : '',
    };
    if (!plain(r) || !definitions.has(r.metric_id)) {
      finding('unknown_metric', ref);
      unassignedContext = true;
      continue;
    }
    if (!subjects.has(r.subject_id) && r.subject_id !== AGGREGATE) {
      finding('unexpected_subject', {
        ...ref, metric_id: r.metric_id,
        subject_id: token(r.subject_id) ? r.subject_id : null,
      });
      unassignedContext = true;
      continue;
    }
    const k = key(r.metric_id, r.subject_id);
    const records = groups.get(k) || [];
    const record = { ref };
    if (!token(r.reference) || r.period !== p.period || r.scope !== p.scope
        || r.unit !== definitions.get(r.metric_id).unit) {
      finding('row_context_or_unit_mismatch', {
        ...ref, metric_id: r.metric_id, subject_id: r.subject_id,
      });
      record.invalid = true;
    } else {
      try {
        record.value = decimal(r.value);
      } catch {
        finding('invalid_value', { ...ref, metric_id: r.metric_id, subject_id: r.subject_id });
        record.invalid = true;
      }
    }
    // Keep invalid and duplicate rows in the group; never select the convenient one.
    records.push(record);
    groups.set(k, records);
  }

  const values = new Map();
  const get = (metricId, subject, required) => {
    const a = groups.get(key(metricId, subject)) || [];
    if (a.length > 1) {
      finding('duplicate_subject_rows', { metric_id: metricId, subject_id: subject, rows: a.map(x => x.ref) });
      return undefined;
    }
    if (!a.length) {
      if (required) finding('missing_subject', { metric_id: metricId, subject_id: subject });
      return undefined;
    }
    return a[0].invalid ? undefined : a[0].value;
  };

  for (const [metricId, definition] of definitions) {
    const valid = new Map();
    for (const subject of p.roster) {
      const value = get(metricId, subject, true);
      if (value === undefined) continue;
      if (definition.aggregation === 'binary' && value !== 0n && value !== SCALE) {
        finding('nonbinary_value', { metric_id: metricId, subject_id: subject, value: display(value) });
        continue;
      }
      valid.set(subject, value);
    }
    values.set(metricId, valid);
    const observed = valid.size;
    const expected = p.roster.length;
    const row = { expected, observed, unresolved: expected - observed, aggregate: 'not_assessed' };
    const reported = get(metricId, AGGREGATE, definition.aggregation === 'sum');

    if (definition.aggregation === 'sum') {
      if (p.disjoint_and_additive_declared !== true || observed !== expected || unassignedContext) {
        finding('aggregate_scope_or_coverage_unresolved', { metric_id: metricId, observed, expected });
        row.aggregate = 'not_comparable';
      } else if (reported !== undefined) {
        const total = [...valid.values()].reduce((sum, value) => sum + value, 0n);
        row.aggregate = { expected: display(total), reported: display(reported), delta: display(reported - total) };
        if (reported !== total) finding('aggregate_discrepancy', { metric_id: metricId, ...row.aggregate });
      }
    } else if (reported !== undefined) {
      finding('unexpected_aggregate', { metric_id: metricId });
    }

    if (definition.aggregation === 'binary') {
      if (unassignedContext) {
        finding('binary_scope_unresolved', { metric_id: metricId });
        row.bounds = 'not_assessed_due_to_unexpected_context';
      } else {
        const positives = [...valid.values()].filter(v => v === SCALE).length;
        row.observed_rate = observed ? { numerator: positives, denominator: observed } : null;
        row.population_rate_bounds = {
          lower: { numerator: positives, denominator: expected },
          upper: { numerator: positives + expected - observed, denominator: expected },
        };
        if (observed !== expected) {
          finding('binary_denominator_incomplete', { metric_id: metricId, ...row.population_rate_bounds });
        }
      }
    }
    metrics[metricId] = row;
  }

  for (const r of p.relations) {
    const left = values.get(r.left);
    const right = values.get(r.right);
    const result = { id: r.id, kind: r.kind };
    if (definitions.get(r.left).unit !== definitions.get(r.right).unit || unassignedContext) {
      finding('relation_context_or_unit_unresolved', { relation_id: r.id });
      result.status = 'not_comparable';
      relations.push(result);
      continue;
    }
    const pairs = p.roster.filter(subject => left.has(subject) && right.has(subject));
    result.paired_observations = pairs.length;
    const offsets = pairs.map(subject => right.get(subject) - left.get(subject));
    if (r.kind === 'declared_offset') {
      const offset = decimal(r.offset);
      const different = pairs.filter((subject, i) => offsets[i] !== offset);
      if (different.length) {
        result.status = 'declared_formula_discrepancy';
        finding(result.status, { relation_id: r.id, expected_offset: r.offset, subjects: different });
      } else if (pairs.length !== p.roster.length) {
        result.status = 'declared_formula_incomplete';
        finding(result.status, { relation_id: r.id });
      } else {
        result.status = 'declared_formula_matches';
      }
    } else if (pairs.length < 6) {
      result.status = 'not_assessed_small_sample';
    } else if (new Set(pairs.map(subject => left.get(subject))).size < 2
        || new Set(pairs.map(subject => right.get(subject))).size < 2) {
      result.status = 'not_assessed_constant_series';
    } else if (new Set(offsets).size === 1) {
      result.status = 'unexplained_constant_offset_review';
      finding(result.status, {
        relation_id: r.id,
        paired_observations: pairs.length,
        offset: display(offsets[0]),
        note: 'Possible legitimate relation; request provenance. Not proof of fabrication.',
      });
    } else {
      result.status = 'no_constant_offset_observed';
    }
    relations.push(result);
  }
  return finish();
}
