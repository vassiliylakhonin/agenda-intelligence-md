// Offline projection of an authorized, pre-extracted Workers log window.
// Emits totals only, never the raw event, hash, token, or example text.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

const OWNER = new Set(['owner_synthetic','self_test']);
const PROBE = new Set(['verification_probe','service_probe','benchmark_probe']);
const WINDOW_MS = 30 * 60 * 1000;
const empty = () => ({observed_tags:0, card_tags:0, ordered_requirements_tags:0, ordered_completed_tags:0});

function classify(kind) {
  if (OWNER.has(kind)) return 'owner_or_self_test';
  if (PROBE.has(kind)) return 'probe';
  return kind === 'external' ? 'external_candidate' : 'unknown';
}

function valid(row) {
  if (!row || row.event !== 'agenda_intelligence_a2a_funnel' || row.a2a_journey_version !== 1 ||
      !/^sha256:[0-9a-f]{64}$/.test(row.a2a_journey_hash || '') ||
      !/^[a-z][a-z0-9_]{1,63}$/.test(row.a2a_journey_profile || '') ||
      typeof row.host !== 'string' || !/^[a-z0-9.-]{1,253}$/.test(row.host) ||
      typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp))) return false;
  if (row.a2a_journey_stage === 'card') return row.step === 'card' && row.method === 'GET';
  if (row.a2a_journey_stage === 'requirements') return row.step === 'catalog_input_requirements' && row.method === 'POST';
  return row.a2a_journey_stage === 'evaluation_completed' && row.step === 'a2a_task_stage' &&
    row.method === 'POST' && row.http_status === 200 && row.a2a_stage === 'evaluation_completed' &&
    row.evaluation_performed === true && row.a2a_trial_outcome !== 'evaluate_replayed';
}

export function summarizeA2aJourneys(rows) {
  if (!Array.isArray(rows)) throw new TypeError('Expected a JSON array of authorized Workers log events');
  const result = {measurement:'client_declared_tag_sequences_not_conversion',
    source_completeness:'not_inferred', window_minutes:30, stage_events_without_usable_tag:0,
    rejected_tagged_events:0, ambiguous_tags:0, groups:{
      external_candidate: empty(), owner_or_self_test: empty(), probe: empty(), unknown: empty()
    }};
  const buckets = new Map();
  for (const row of rows) {
    if (!row || row.event !== 'agenda_intelligence_a2a_funnel') continue;
    const relevant = row.step === 'card' || row.step === 'catalog_input_requirements' ||
      row.step === 'a2a_task_stage' && row.a2a_stage === 'evaluation_completed' &&
      row.evaluation_performed === true && row.a2a_trial_outcome !== 'evaluate_replayed';
    if (!valid(row)) {
      if (row.a2a_journey_version !== undefined) result.rejected_tagged_events++;
      else if (relevant) result.stage_events_without_usable_tag++;
      continue;
    }
    const ts = Date.parse(row.timestamp);
    const day = new Date(ts).toISOString().slice(0,10);
    const key = JSON.stringify([row.host,row.a2a_journey_profile,day,row.a2a_journey_hash]);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ts, group:classify(row.caller_kind), stage:row.a2a_journey_stage});
  }
  for (const rows of buckets.values()) {
    const origins = new Set(rows.map(row => row.group));
    if (origins.size !== 1) {result.ambiguous_tags++; continue;}
    const bucket = result.groups[rows[0].group];
    bucket.observed_tags++;
    rows.sort((a,b)=>a.ts-b.ts);
    let card = -Infinity, lastCardAtRequirements = -Infinity, completed = false;
    for (let i = 0; i < rows.length;) {
      const now = rows[i].ts;
      const stages = new Set();
      do {stages.add(rows[i++].stage);} while (i < rows.length && rows[i].ts === now);
      // Process each timestamp as a group: a simultaneous event cannot prove order.
      if (stages.has('evaluation_completed') && now - lastCardAtRequirements <= WINDOW_MS) completed = true;
      if (stages.has('requirements') && now - card <= WINDOW_MS) lastCardAtRequirements = card;
      if (stages.has('card')) card = now;
    }
    if (card !== -Infinity) bucket.card_tags++;
    if (lastCardAtRequirements !== -Infinity) bucket.ordered_requirements_tags++;
    if (completed) bucket.ordered_completed_tags++;
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const rows = JSON.parse(fs.readFileSync(process.argv[2] || 0, 'utf8'));
    console.log(JSON.stringify(summarizeA2aJourneys(rows), null, 2));
  } catch {
    console.error('Expected a JSON array of pre-extracted, authorized Workers log events.');
    process.exitCode = 1;
  }
}
