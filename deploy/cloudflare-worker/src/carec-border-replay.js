export const CAREC_REPLAY_PATH = '/research/kazakhstan-china-border-crossing-times';
const deck = 'https://carecprogram.org/uploads/25th-CCC-S2a-CI-CPMM-2026-Rev.pdf';
export const replay = {
  years: [2022, 2023, 2024],
  unit: 'hours',
  series: [
    { location: 'Nur Zholy (Kazakhstan)', mode: 'Road', hours: [10.7, 16.5, 22.0] },
    { location: 'Horgos (China)', mode: 'Road', hours: [23.5, 51.4, 44.8] },
    { location: 'Altynkol (Kazakhstan)', mode: 'Rail', hours: [82.6, 76.9, 59.9] }
  ],
  possibleSourceDiscrepancy: {
    location: 'Altynkol (Kazakhstan)', year: 2023, chartHours: 76.9, inboundTextHours: 76.4,
    status: 'comparability_unknown'
  },
  sources: { chart: deck + '#page=12', narrative: deck + '#page=9',
    indicators: 'https://cpmm.carecprogram.org/about/indicators/' },
  limits: 'Selected published aggregates, not individual trips, live queues or an end-to-end route estimate.'
};

export function replayResult() {
  return { ...replay, series: replay.series.map(item => ({
    ...item, change2023To2024Hours: Math.round((item.hours[2] - item.hours[1]) * 10) / 10
  })) };
}

export function carecReplayHtml(origin, escapeHtml) {
  const url = origin + CAREC_REPLAY_PATH;
  const title = 'Kazakhstan–China border crossing times | Vassiliy Lakhonin';
  const description = 'An independent replay of CAREC crossing-time data for Nur Zholy, Horgos and Altynkol, with source links, reproducible calculations and limits.';
  const rows = replayResult().series.map(({ location, mode, hours, change2023To2024Hours }) =>
    '<tr><th scope="row">' + escapeHtml(location) + '</th><td>' + mode + '</td>' +
    hours.map(v => '<td>' + v.toFixed(1) + '</td>').join('') +
    '<td>' + (change2023To2024Hours > 0 ? '+' : '') + change2023To2024Hours.toFixed(1) + '</td></tr>').join('');
  const bars = replay.series[0].hours.map((v, i) =>
    '<div class="bar-row"><span>' + replay.years[i] + '</span><span class="track"><span style="--w:' +
    (v / 25 * 100) + '%"></span></span><strong>' + v.toFixed(1) + ' h</strong></div>').join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(url)}"><meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'Article',headline:title,description,url,
author:{'@type':'Person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'},datePublished:'2026-12-08'}).replace(/</g,'\\u003c')}</script>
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
.note{border-left:.25rem solid #b6792b;padding-left:1rem}.small{font-size:.9rem;color:#435a59}
</style></head><body><header><nav aria-label="Site"><a href="/">Agenda Intelligence</a> · <a href="/work-with-vassiliy#central-asia-research">Central Asia Research Desk</a></nav></header>
<main><article><p class="eyebrow">Independent research · CAREC Corridor 1b</p>
<h1>Kazakhstan–China border crossing times: what the CAREC numbers show</h1>
<p class="byline">Vassiliy Lakhonin · 8 December 2026 · Observations from 2022–2024</p>
<p class="lead">The CAREC Institute’s case study shows Nur Zholy road crossing time rising from 16.5 hours in 2023 to 22.0 in 2024. The same deck shows a fall at Horgos on the road and at Altynkol on rail. These are different observations, not one estimate of transit time across the whole border.</p>
<figure><figcaption>Nur Zholy road crossing time, hours</figcaption>${bars}
<p class="small">Bars start at zero; the scale ends at 25 hours. <a href="${replay.sources.chart}">CAREC Institute case-study slide</a>.</p></figure>
<div class="table-wrap"><table><caption>Published crossing-time series (hours)</caption><thead><tr><th scope="col">Location</th><th scope="col">Mode</th><th scope="col">2022</th><th scope="col">2023</th><th scope="col">2024</th><th scope="col">Change 2023–24</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2>One number needs a scope check</h2>
<p class="note">The case-study chart gives Altynkol 76.9 hours for 2023. <a href="${replay.sources.narrative}">The narrative on inbound rail</a> reports 76.4. Both report 59.9 for 2024. The deck does not tell us whether the 2023 values use the same sample. The table follows the chart and does not silently merge the figures.</p>
<h2>Reproduce the calculation</h2>
<p>For each row, subtract the 2023 chart value from the 2024 value. The <a href="${CAREC_REPLAY_PATH}.json">source register and results (JSON)</a> include both Altynkol values.
<a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/deploy/cloudflare-worker/src/carec-border-replay.js">Read the calculation code on GitHub</a>.</p>
<p class="small">This is a replay of selected published aggregates, not a recomputation from individual shipments, a live queue monitor or a forecast. See the <a href="${replay.sources.indicators}">CPMM indicator definitions</a>. No CAREC Institute or ADB affiliation or endorsement is implied.</p>
</article></main><footer><a href="/work-with-vassiliy#contact">Discuss a transport research assignment</a> · <a href="/project-directory">More research examples</a></footer></body></html>`;
}
