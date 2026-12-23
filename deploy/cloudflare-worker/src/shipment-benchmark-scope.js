// Historical benchmarks contextualize a quote; they never establish today's rate or ETA.
const SCOPE_FIELDS = ['mode', 'checkpoint_or_geography', 'direction', 'year', 'metric', 'unit', 'delivery_scope', 'charge_basis'];
const supplied = value => typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && value.trim() !== '' && value !== 'unknown';
const sourcePresent = item => supplied(item?.source?.reference) && supplied(item?.source?.locator);
export function reviewBenchmarkScope(benchmark, quote) {
  const issues = [];
  for (const field of SCOPE_FIELDS) {
    if (!supplied(benchmark?.[field]) || !supplied(quote?.[field])) issues.push({ field, reason: 'missing_scope' });
    else if (benchmark[field] !== quote[field]) issues.push({ field, reason: 'different_scope' });
  }
  for (const [side, item] of [['benchmark', benchmark], ['quote', quote]]) {
    if (!sourcePresent(item)) issues.push({ field: side + '.source', reason: 'missing_provenance' });
    if (typeof item?.value !== 'number' || !Number.isFinite(item.value) || item.value < 0) issues.push({ field: side + '.value', reason: 'missing_value' });
    if (!Number.isInteger(item?.year) || item.year < 1900) {
      if (!issues.some(issue => issue.field === 'year')) issues.push({field:'year', reason:'missing_scope'});
    }
  }
  return {
    status: issues.length ? 'REVIEW' : 'CONTEXT_ONLY',
    issues,
    benchmark,
    quote,
    // Even identical scope cannot convert a sample average into a signed offer.
    price_or_eta_comparison_allowed: false,
    human_review_required: true
  };
}

const report = 'https://asiantransportobservatory.org/documents/472/2026-11_ATO_CAREC_Regional_Report_final.pdf';
const cpmm = 'https://cpmm.carecprogram.org/data/';
const lpi = 'https://lpi.worldbank.org/en/about/methodology';
function benchmark(value, scope, page, underlying, sample_note) {
  return { value, ...scope, source: {kind:'historical_benchmark', reference:report+'#page='+page, locator:'printed page '+(page-10), underlying, sample_note} };
}
function quote(value, scope, locator) {
  return { value, ...scope, source: {kind:'synthetic_quote', reference:'Fictional quotation for scope regression only', locator} };
}

export function shipmentBenchmarkScopeReplay() {
  const base = {year:2024, charge_basis:'not_applicable'};
  return [
    {
      id:'road-regional-vs-inbound-rail',
      ...reviewBenchmarkScope(
        benchmark(14.1, {...base, mode:'road', checkpoint_or_geography:'CAREC regional aggregate', direction:'regional aggregate', metric:'border_crossing_time', unit:'hours', delivery_scope:'border crossing only'}, 20, cpmm, '2024 CPMM dataset covered 1850 commercial shipments across modes; this individual metric sample is not stated here.'),
        quote(18, {...base, year:2027, mode:'rail', checkpoint_or_geography:'Altynkol', direction:'Kazakhstan inbound', metric:'border_crossing_time', unit:'hours', delivery_scope:'border crossing only'}, 'Hypothetical Altynkol rail quote')
      )
    },
    {
      id:'maritime-lldc-vs-direct-road',
      ...reviewBenchmarkScope(
        benchmark(12, {...base, mode:'maritime', checkpoint_or_geography:'coastal transit ports for Kazakhstan imports', direction:'Kazakhstan imports', metric:'port_dwell_time', unit:'days', delivery_scope:'vessel discharge to transit port exit'}, 29, lpi, 'Rounded indicator for Kazakhstan-bound containers; World Bank LPI 2.0 2024 tracked containers, not the direct China–Kazakhstan road route.'),
        quote(8, {...base, year:2027, mode:'road', checkpoint_or_geography:'Yiwu to Almaty', direction:'China to Kazakhstan', metric:'delivery_duration', unit:'days', delivery_scope:'pickup to warehouse'}, 'Hypothetical direct road quote')
      )
    },
    {
      id:'standardized-freight-vs-client-quote',
      ...reviewBenchmarkScope(
        benchmark(733, {...base, mode:'road', checkpoint_or_geography:'CAREC regional aggregate', direction:'regional aggregate', metric:'freight_cost', unit:'USD per standardized 20 tonnes / 500 km', delivery_scope:'standardized corridor shipment', charge_basis:'unknown'}, 20, cpmm, 'CAREC 2024 standardized 20-tonne shipment over 500 km; report does not itemize charges in this figure.'),
        quote(9600, {...base, year:2027, mode:'road', checkpoint_or_geography:'Yiwu to Almaty', direction:'China to Kazakhstan', metric:'freight_cost', unit:'CNY per actual shipment', delivery_scope:'pickup to named warehouse', charge_basis:'freight plus named delivery; storage and detention excluded'}, 'Hypothetical client freight quote')
      )
    }
  ];
}
