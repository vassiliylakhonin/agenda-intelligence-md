import { agendaNavCss, agendaNavHtml } from './site-nav.js';
export const CAREC_REPLAY_PATH = '/research/kazakhstan-china-border-crossing-times';
const deck = 'https://carecprogram.org/uploads/25th-CCC-S2a-CI-CPMM-2026-Rev.pdf';
const cpmm2024Report = 'https://www.carecinstitute.org/wp-content/uploads/2026/07/CPMM-Annual-Report-2024.pdf';
const altynkolAppendix = [
  { year: 2023, hours: 76.9, observationCount: 147 },
  { year: 2024, hours: 59.9, observationCount: 150 }
];
export const replay = {
  years: [2022, 2023, 2024],
  unit: 'hours',
  series: [
    { location: 'Nur Zholy (Kazakhstan)', mode: 'Road', hours: [10.7, 16.5, 22.0] },
    { location: 'Horgos (China)', mode: 'Road', hours: [23.5, 51.4, 44.8] },
    { location: 'Altynkol (Kazakhstan)', mode: 'Rail', hours: [82.6, ...altynkolAppendix.map(row => row.hours)] }
  ],
  possibleSourceDiscrepancy: {
    location: 'Altynkol (Kazakhstan)', year: 2023, chartHours: 76.9, inboundTextHours: 76.4,
    status: 'comparability_unknown',
    publishedDiscrepancy: true,
    differenceHours: 0.5,
    note: 'The 2024 report prints both figures; it does not identify the sample, filters, or a revision for 76.4. The 147 observations are tied to the appendix value of 76.9 only.'
  },
  sources: { chart: deck + '#page=12', narrative: deck + '#page=9',
    indicators: 'https://cpmm.carecprogram.org/about/indicators/',
    officialAggregates: 'https://cpmm.carecprogram.org/downloads/CPMM_Country_BCP_Indicators.zip',
    report2023Appendix: 'https://cpmm.carecprogram.org/uploads/CPMM-Annual-Report-2023_4th.pdf#page=94',
    report2024Appendix: cpmm2024Report + '#page=87',
    report2024Narrative: cpmm2024Report + '#page=35',
    report2024Figure: cpmm2024Report + '#page=52' },
  limits: 'Selected published aggregates, not individual trips, live queues or an end-to-end route estimate.'
};

// Separate checkpoint averages, not matched observations on one shipment.
const railBrief = {
  year: 2024,
  unit: 'hours',
  railGateways: [
    { kazakhstan: 'Dostyk', china: 'Alashankou', kazakhstanHours: 61.0, chinaHours: 19.2, source: deck + '#page=11' },
    { kazakhstan: 'Altynkol', china: 'Horgos', kazakhstanHours: 59.9, chinaHours: 22.6, source: deck + '#page=12' }
  ],
  limits: 'Separate historical checkpoint observations, not the same shipments; do not add them or treat them as current waits or delivery forecasts.',
  ktz: {
    infrastructure: 'https://railways.kz/en/news2026/freight-traffic-between-kazakhstan-and-china-increased-over-firs/',
    november: 'https://railways.kz/en/news2026/construction-of-the-bakhtyayagoz-railway-line-is-on-schedule/'
  }
};

export function replayResult() {
  const [start, end] = altynkolAppendix;
  const altynkolInboundRail = {
    indicator: 'TFI1',
    statistic: 'mean',
    direction: 'inbound',
    mode: 'rail',
    checkpointCode: 'P53-2',
    unit: 'hours',
    series: altynkolAppendix.map((item, i) => ({
      ...item,
      source: i === 0 ? replay.sources.report2023Appendix : replay.sources.report2024Appendix
    })),
    change2023To2024Percent: Math.round((end.hours / start.hours - 1) * 1000) / 10
  };
  return { ...replay, railBrief, altynkolInboundRail, series: replay.series.map(item => ({
    ...item, change2023To2024Hours: Math.round((item.hours[2] - item.hours[1]) * 10) / 10
  })) };
}

export function carecReplayHtml(origin, escapeHtml) {
  const url = origin + CAREC_REPLAY_PATH;
  const headline = 'Kazakhstan–China border crossing times: CAREC data';
  const title = headline + ' | Agenda Intelligence';
  const description = 'Historical CAREC road figures for Nur Zholy and Horgos, plus separate 2024 rail figures at the Dostyk and Altynkol border gateways.';
  const result = replayResult();
  const [rail2023, rail2024] = result.altynkolInboundRail.series;
  const decline = (-result.altynkolInboundRail.change2023To2024Percent).toFixed(1);
  const rows = result.series.map(({ location, mode, hours, change2023To2024Hours }) =>
    '<tr><th scope="row">' + escapeHtml(location) + '</th><td>' + mode + '</td>' +
    hours.map(v => '<td>' + v.toFixed(1) + '</td>').join('') +
    '<td>' + (change2023To2024Hours > 0 ? '+' : '') + change2023To2024Hours.toFixed(1) + '</td></tr>').join('');
  const railRows = railBrief.railGateways.map(gateway => '<tr><th scope="row">' +
    escapeHtml(gateway.kazakhstan + ' / ' + gateway.china) + '</th><td>' + gateway.kazakhstanHours.toFixed(1) +
    '</td><td>' + gateway.chinaHours.toFixed(1) + '</td><td><a href="' + escapeHtml(gateway.source) +
    '">CAREC slide</a></td></tr>').join('');
  const bars = replay.series[0].hours.map((v, i) =>
    '<div class="bar-row"><span>' + replay.years[i] + '</span><span class="track"><span style="--w:' +
    (v / 25 * 100) + '%"></span></span><strong>' + v.toFixed(1) + ' h</strong></div>').join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(url)}"><meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline,description,url,
maintainer:{'@type':'Person','@id':origin+'/work-with-vassiliy#person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'},datePublished:'2026-12-08',dateModified:'2026-12-09'}).replace(/</g,'\\u003c')}</script>
<style>
:root{color-scheme:light;color:#18282e;background:#eef4f2;font:100%/1.6 system-ui,sans-serif}*{box-sizing:border-box}
body{margin:0}header,main,footer{max-width:58rem;margin:auto;padding:1rem clamp(1rem,5vw,3rem)}
a{color:#005c56;text-underline-offset:.16em}a:focus-visible{outline:2px solid #005c56;outline-offset:3px}
.eyebrow{color:#305f58;font-weight:700;letter-spacing:.07em;text-transform:uppercase;font-size:.8rem}
h1{font-size:clamp(2rem,5.6vw,3.55rem);line-height:1.04;margin:.15em 0 .45em;max-width:19ch}
h2{line-height:1.21;margin-top:1.6em}.byline{color:#3e5957}.lead{font-size:1.1rem;max-width:61ch}
figure{margin:1.5rem 0;padding:clamp(.85rem,3vw,1.5rem);background:white;border:1px solid #cdded9;border-radius:.65rem}
figcaption{font-weight:700;margin-bottom:.75rem}.bar-row{display:grid;grid-template-columns:3.3rem 1fr 4.3rem;gap:.45rem;align-items:center;margin:.43rem 0}
.track{background:#e9f0ed;height:.8rem;border-radius:.25rem}.track span{display:block;background:#147667;height:100%;width:var(--w);border-radius:.25rem}
.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff;text-align:left}
th,td{padding:.44rem .6rem;border-bottom:1px solid #d8e6e1}thead th{background:#e4efeb}td{font-variant-numeric:tabular-nums}
.route-brief{margin:1.5rem 0;padding:clamp(1rem,4vw,1.65rem);background:#fff;border:1px solid #cdded9;border-radius:.65rem}
.route-brief h2{margin:.2rem 0 .6rem}.route-brief h3{margin:1.15rem 0 .25rem}
.route-brief p{margin:.6rem 0}.route-brief caption{text-align:left;font-weight:600}
.route-brief ul{padding-left:1.35rem}.route-brief li{margin:.35rem 0}
.note{border-left:.25rem solid #b6792b;padding-left:1rem}.small{font-size:.9rem;color:#435a59}
${agendaNavCss}</style></head><body>${agendaNavHtml('projects', true)}
<main><article><p class="eyebrow">Independent research · CAREC Corridor 1 (1a and 1b)</p>
<h1>${escapeHtml(headline)}</h1>
<p class="byline">Agenda Intelligence research · Research inquiries: <a href="/work-with-vassiliy">Vassiliy Lakhonin</a> · 8 December 2026 · Updated 9 December 2026 · Observations from 2022–2024</p>
<p class="lead">Published CAREC data put the 2024 road crossing time at 22.0 hours at Nur Zholy and 44.8 hours at Horgos. On the inbound Kazakhstan side, the 2024 rail figures were 61.0 hours at Dostyk and 59.9 hours at Altynkol. These are historical checkpoint averages, not live waits or an end-to-end freight estimate.</p>
<section class="route-brief" id="route-brief" aria-labelledby="route-brief-heading">
<p class="eyebrow">Route Brief 01 · Rail freight</p>
<h2 id="route-brief-heading">China to Kazakhstan by rail: Dostyk or Altynkol?</h2>
<p><strong>Decision:</strong> Request quotes for both gateways. A 1.1-hour difference in historical averages on the Kazakhstan side is not a basis for choosing a time-sensitive route.</p>
<div class="table-wrap"><table><caption>CAREC average rail border-crossing times in 2024, hours</caption>
<thead><tr><th scope="col">Gateway</th><th scope="col">Kazakhstan (inbound)</th><th scope="col">China (outbound)</th><th scope="col">Source</th></tr></thead>
<tbody>${railRows}</tbody></table></div>
<p class="small">${escapeHtml(railBrief.limits)}</p>
<h3>What KTZ reported in 2026</h3>
<p>KTZ reported track and yard upgrades serving Altynkol and a second track on the Moiynty–Dostyk section. In November, it still described both crossings as operating at maximum capacity. Neither update provides a live dwell estimate or confirms a slot. <a href="${railBrief.ktz.infrastructure}">KTZ infrastructure update</a> · <a href="${railBrief.ktz.november}">KTZ November update</a>.</p>
<h3>What to ask before booking</h3>
<ul><li>A confirmed departure and transshipment slot for the same shipment and departure window.</li>
<li>Recent median and 90th-percentile border dwell, if available, for the same direction.</li>
<li>An all-in rate, including terminal charges and storage terms, and a quoted delivery window.</li></ul>
<p>For an actual delivery decision, <a href="/research/shipment-decision-card">compare terminal-only and Almaty warehouse-delivered freight quotes</a> using the same destination. The linked example uses illustrative costs, not historical CAREC rates or live quotes.</p>
<p><a href="/work-with-vassiliy#contact">Request a route or source review</a></p>
</section>
<h2>Underlying research: CAREC’s historical data</h2>
<p class="lead">The CAREC Institute’s case study shows Nur Zholy road crossing time rising from 16.5 hours in 2023 to 22.0 in 2024. The same deck shows a fall at Horgos on the road and at Altynkol on rail. These are different observations, not one estimate of transit time across the whole border.</p>
<figure><figcaption>Nur Zholy road crossing time, hours</figcaption>${bars}
<p class="small">Bars start at zero; the scale ends at 25 hours. <a href="${replay.sources.chart}">CAREC Institute case-study slide</a>.</p></figure>
<div class="table-wrap"><table><caption>Published crossing-time series (hours)</caption><thead><tr><th scope="col">Location</th><th scope="col">Mode</th><th scope="col">2022</th><th scope="col">2023</th><th scope="col">2024</th><th scope="col">Change 2023–24</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2>Which Altynkol number to use</h2>
<p><strong>Use ${rail2023.hours.toFixed(1)} hours for 2023 and ${rail2024.hours.toFixed(1)} for 2024.</strong> These are mean times for inbound rail border-crossing at Altynkol (TFI1), a decline of ${decline}%. Both figures match the <a href="${replay.sources.officialAggregates}">official CPMM aggregate download</a> (rail, Kazakhstan, checkpoint P53-2). The annual-report appendices list <a href="${rail2023.source}">${rail2023.observationCount} observations for 2023</a> and <a href="${rail2024.source}">${rail2024.observationCount} for 2024</a>. This is not a measure of the entire route.</p>
<p class="note">The <a href="${replay.sources.report2024Narrative}">2024 report's corridor-performance section</a> gives 76.4 hours as the 2023 baseline; <a href="${replay.sources.report2024Figure}">Figure 7.8 in the same report</a> gives 76.9. The published figures differ by 30 minutes. The report does not say whether 76.4 uses the same sample or a revised calculation, so this case does not treat it as a typo or attribute the 147 observations to it.</p>
<h2>Reproduce the calculation</h2>
<p>For each row, subtract the selected 2023 value from the 2024 value. The <a href="${CAREC_REPLAY_PATH}.json">source register and results (JSON)</a> preserve both published Altynkol figures, label the selected series and record its appendix counts.
<a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/deploy/cloudflare-worker/src/carec-border-replay.js">Read the calculation code on GitHub</a>.</p>
<p class="small">This is a replay of selected published aggregates, not a recomputation from individual shipments, a live queue monitor or a forecast. See the <a href="${replay.sources.indicators}">CPMM indicator definitions</a>. No CAREC Institute or ADB affiliation or endorsement is implied.</p>
</article></main><footer><a href="/work-with-vassiliy#contact">Discuss a transport research assignment</a> · <a href="/project-directory">More research examples</a></footer></body></html>`;
}
