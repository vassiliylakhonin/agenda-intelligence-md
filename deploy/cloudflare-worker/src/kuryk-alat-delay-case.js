import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';

export const KURYK_DELAY_PATH = '/research/kuryk-alat-departure-evidence';
export const KURYK_DELAY_TITLE = 'Kuryk–Alat ferry delay: what departure records can prove';
export const KURYK_DELAY_DESCRIPTION = 'Replay three synthetic ferry cases to separate measured departure delay, operator attribution and missing booking evidence. Not live port data.';

function textPresent(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// An explicit, known offset is required. Validate the wall-clock values
// separately because Date.parse can silently normalize impossible dates.
function instant(value) {
  if (typeof value !== 'string') return null;
  const parts = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(value);
  if (!parts || parts[2] === '-00:00' || /^[+-]14:(?!00)/.test(parts[2])) return null;
  const wall = Date.parse(parts[1] + 'Z');
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 19) !== parts[1]) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function scoped(record) {
  return record && ['source_ref', 'shipment_id', 'leg_id'].every(key => textPresent(record[key]))
    && record.event === 'departure';
}

function sameLeg(record, reference) {
  return record.shipment_id === reference.shipment_id && record.leg_id === reference.leg_id;
}

function recordEvidence(record) {
  if (!record) return null;
  const keys = ['source_ref', 'shipment_id', 'leg_id', 'event', 'status', 'timestamp'];
  return Object.fromEntries(keys.filter(key => typeof record[key] === 'string').map(key => [key, record[key]]));
}

// Only case fixtures reach the public replay route; it accepts no caller data.
export function auditDepartureDelay({
  baseline = null, actual = null, operator_notice = null, weather_context = null
} = {}) {
  const evidence = {baseline: recordEvidence(baseline), actual: recordEvidence(actual)};
  if (textPresent(weather_context?.source_ref) && textPresent(weather_context?.summary)) {
    evidence.weather_context = {...weather_context, role: 'context_only'};
  }
  const reasons = [];
  const planned = instant(baseline?.timestamp);
  const observed = instant(actual?.timestamp);
  if (!scoped(baseline) || baseline.status !== 'confirmed' || planned === null) reasons.push('confirmed_departure_baseline_required');
  if (!scoped(actual) || actual.status !== 'actual' || observed === null) reasons.push('actual_departure_record_required');
  if (scoped(baseline) && scoped(actual) && !sameLeg(actual, baseline)) reasons.push('shipment_or_leg_mismatch');
  if (reasons.length) {
    return {status: 'needs_human_review', offset_seconds: null, cause_status: 'not_assessed', reasons, evidence};
  }
  const offset_seconds = (observed - planned) / 1000;
  if (offset_seconds <= 0) {
    return {status: 'not_delayed', offset_seconds, cause_status: 'not_assessed', reasons, evidence};
  }
  const attributed = scoped(operator_notice) && sameLeg(operator_notice, baseline) && textPresent(operator_notice.cause);
  if (attributed) evidence.operator_notice = {source_ref: operator_notice.source_ref, shipment_id: operator_notice.shipment_id, leg_id: operator_notice.leg_id, event: operator_notice.event};
  return {
    status: 'delayed', offset_seconds, cause_status: attributed ? 'operator_attributed' : 'unconfirmed',
    ...(attributed ? {operator_cause: operator_notice.cause} : {}), reasons, evidence
  };
}

const scope = Object.freeze({shipment_id: 'S01', leg_id: 'V01', event: 'departure'});
const baseline = Object.freeze({...scope, source_ref: 'B01', status: 'confirmed', timestamp: '2026-11-18T14:00:00+05:00'});
const actual = Object.freeze({...scope, source_ref: 'D01', status: 'actual', timestamp: '2026-11-19T08:00:00+05:00'});
const weather_context = Object.freeze({source_ref: 'W01', summary: 'Strong winds in the area around the planned departure window.'});
const operator_notice = Object.freeze({...scope, source_ref: 'N01', cause: 'Operator cites high winds for the postponement of sailing V01.'});

export function kurykDepartureReplay() {
  return {
    synthetic: true, route: 'Kuryk → Alat', shipment_id: scope.shipment_id, leg_id: scope.leg_id,
    limits: 'Fictional records, not live port data; no contractual, force-majeure or liability conclusion.',
    scenarios: [
      {id: 'weather-only', ...auditDepartureDelay({baseline, actual, weather_context})},
      {id: 'operator-notice', ...auditDepartureDelay({baseline, actual, weather_context, operator_notice})},
      {id: 'missing-baseline', ...auditDepartureDelay({actual, weather_context})}
    ]
  };
}

export function kurykDelayHtml(origin, e) {
  const replay = kurykDepartureReplay();
  const [weather, notice, missing] = replay.scenarios;
  const hours = weather.offset_seconds / 3600;
  const b = weather.evidence.baseline;
  const d = weather.evidence.actual;
  const url = origin + KURYK_DELAY_PATH;
  const article = {'@context':'https://schema.org','@type':'Article',headline:KURYK_DELAY_TITLE,description:KURYK_DELAY_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',dateModified:'2026-12-22',author:{'@type':'Person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'}};
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + e(KURYK_DELAY_TITLE) + ' | Agenda Intelligence</title><meta name="description" content="' + e(KURYK_DELAY_DESCRIPTION) + '">' +
    '<link rel="canonical" href="' + e(url) + '"><script type="application/ld+json">' + JSON.stringify(article).replace(/</g,'\\u003c') + '</script><style>' + agendaEditorialCss + agendaNavCss +
    'header,section{margin-bottom:1.8rem}p,li{max-width:70ch}a{color:#205a4c;text-underline-offset:.2em}a:focus-visible{outline:3px solid #205a4c;outline-offset:3px}code{overflow-wrap:anywhere}.callout{padding:1rem;border-left:4px solid #205a4c;background:#f0f6f3}</style></head>' +
    '<body class="agenda-editorial">' + agendaNavHtml('projects') + '<main id="main-content"><header>' +
    '<p class="agenda-kicker">Worked example · Synthetic records only</p><h1>' + e(KURYK_DELAY_TITLE) + '</h1>' +
    '<p>By <a rel="author" href="/work-with-vassiliy">Vassiliy Lakhonin</a> · Page updated <time datetime="2026-12-22">22 December 2026</time></p>' +
    '<p>Shipment ' + e(replay.shipment_id) + ' · sailing ' + e(replay.leg_id) + ' · no real shipment or voyage is depicted.</p></header>' +
    '<p class="callout"><strong>' + hours + ' hours after the booked departure. Cause not established.</strong> Weather near the port is context, not proof of why this sailing moved.</p>' +
    '<section><h2>The two records behind the calculation</h2><ul><li><strong>' + e(b.source_ref) + ' · booking:</strong> <code>' + e(b.timestamp) + '</code> (' + e(new Date(b.timestamp).toISOString().slice(11,16)) + ' UTC, 18 November).</li>' +
    '<li><strong>' + e(d.source_ref) + ' · loading and departure record:</strong> <code>' + e(d.timestamp) + '</code> (' + e(new Date(d.timestamp).toISOString().slice(11,16)) + ' UTC, 19 November). It links this cargo to the departed sailing.</li></ul></section>' +
    '<section><h2>Three ways the evidence can change</h2><ol>' +
    '<li data-result="' + e(weather.cause_status) + '"><strong>Booking + actual departure + weather (' + e(weather.evidence.weather_context.source_ref) + '):</strong> ' + hours + ' hours after baseline; no cause established.</li>' +
    '<li data-result="' + e(notice.cause_status) + '"><strong>Add matching operator notice (' + e(notice.evidence.operator_notice.source_ref) + '):</strong> ' + e(notice.operator_cause) + ' That is the operator’s account, not an independent finding.</li>' +
    '<li data-result="' + e(missing.status) + '"><strong>Remove the confirmed booking:</strong> actual departure remains on record, but no delay is calculated. A weather snapshot or map estimate cannot substitute for a confirmed baseline.</li></ol>' +
    '<p>Ask the operator for the notice tied to the exact sailing and the latest agreed booking if any revision exists. This replay does not establish force majeure, liability or an agreed service remedy.</p></section>' +
    '<section><h2>Inspect the replay</h2><p><a href="' + KURYK_DELAY_PATH + '.json">Open the three worked results (JSON)</a>. The same Agenda Worker calculates them from fixed synthetic inputs. No sign-in, upload or live voyage lookup.</p>' +
    '<p>Related cases: <a href="/research/shipment-decision-card#delay-cost">Compare waiting and rerouting costs using the same delivery point</a> · <a href="/research/kazakhstan-china-border-crossing-times#route-brief">Compare historical border crossing times</a>.</p>' +
    '<p><a href="/work-with-vassiliy#central-asia-research">Discuss a scoped corridor evidence review</a> · <a href="/project-directory">See other cases</a></p></section></main></body></html>';
}
