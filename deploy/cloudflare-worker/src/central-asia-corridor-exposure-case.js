import { agendaNavCss, agendaNavHtml } from './site-nav.js';

export const CORRIDOR_EXPOSURE_PATH = '/research/central-asia-corridor-exposure-2027';
export const CORRIDOR_EXPOSURE_TITLE = 'Central Asia corridor exposure 2027: Uzbekistan, Iran and Kazakhstan';
export const CORRIDOR_EXPOSURE_DESCRIPTION = 'Uzbekistan’s 2025 trade through Iran was $5.221 billion. Evidence review of transit dependence, Kazakhstan’s role, the China–Kyrgyzstan–Uzbekistan railway and commercial risk.';

const budget = 'https://api-portal.gov.uz/uploads/3/2026/12/09/868a6243-2ac8-3d66-3083-8df5e25521bb_media_.pdf';
const sources = {
  budget: budget + '#page=116',
  risk: budget + '#page=117',
  cooperation: 'https://gov.uz/oz/mintrans/news/view/247562',
  muscat: 'https://gov.uz/en/news/view/249251',
  train: 'https://www.interfax.ru/amp/1115325',
  agreement: 'https://www.interfax.ru/world/1138696',
  construction: 'https://gov.uz/ru/mintrans/news/view/193833',
  strategy: 'https://gov.uz/en/news/view/253329',
  worldBank: 'https://www.worldbank.org/en/region/eca/publication/world-class-trade-logistics-along-trans-caspian-transport-corridor',
  financing: 'https://www.worldbank.org/en/news/press-release/2026/02/19/world-bank-support-to-enhance-rail-connectivity-and-logistics-in-kazakhstan',
  carec: 'https://asiantransportobservatory.org/analytical-outputs/carec-baseline/',
  ofac: 'https://ofac.treasury.gov/sanctions-programs-and-country-information/iran-sanctions'
};

const trade = Object.freeze({
  importsUsdMillion: 3861,
  exportsUsdMillion: 1360,
  directImportsUsdMillion: 421.5,
  directExportsUsdMillion: 156.5
});

const imports = [
  ['Technology equipment',999.9], ['Food',725.0], ['Chemicals',339.4],
  ['Metals and metal articles',319.1], ['Transport equipment and parts',278.7],
  ['Pharmaceuticals',259.7], ['Electrical equipment',229.7]
];
const exports = [
  ['Textiles',546.5],['Metals and metal articles',422.3],
  ['Chemicals',143.6],['Fuel and petroleum products',100.2],['Electrical equipment',60.5]
];

export function corridorExposureCaseHtml({origin, escapeHtml}) {
  const url = origin + CORRIDOR_EXPOSURE_PATH;
  const total = trade.importsUsdMillion + trade.exportsUsdMillion;
  const direct = trade.directImportsUsdMillion + trade.directExportsUsdMillion;
  const ratio = (total / direct).toFixed(1);
  const link = (key, label) => `<a href="${escapeHtml(sources[key])}">${escapeHtml(label)}</a>`;
  const rows = (values, denominator) => values.map(([name, amount]) => `<tr><th scope="row">${escapeHtml(name)}</th><td>${amount.toFixed(1)}</td><td>${(100*amount/denominator).toFixed(1)}%</td></tr>`).join('');
  const stress = [5,10,20].map(p => `<tr><th scope="row">${p}%</th><td>$${(total*p/100).toFixed(2)}m</td></tr>`).join('');
  const article = {
    '@context':'https://schema.org','@type':'Article',headline:CORRIDOR_EXPOSURE_TITLE,
    description:CORRIDOR_EXPOSURE_DESCRIPTION,url,mainEntityOfPage:url,inLanguage:'en',
    datePublished:'2026-12-25',dateModified:'2026-12-25',
    author:{'@type':'Organization',name:'Agenda Intelligence',url:origin+'/overview'}
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(CORRIDOR_EXPOSURE_TITLE)} | Agenda Intelligence</title>
<meta name="description" content="${escapeHtml(CORRIDOR_EXPOSURE_DESCRIPTION)}"><link rel="canonical" href="${escapeHtml(url)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(CORRIDOR_EXPOSURE_TITLE)}">
<meta property="og:description" content="${escapeHtml(CORRIDOR_EXPOSURE_DESCRIPTION)}"><meta property="og:url" content="${escapeHtml(url)}">
<script type="application/ld+json">${JSON.stringify(article).replace(/</g,'\\u003c')}</script>
<style>
${agendaNavCss}
:root{color-scheme:light;background:#faf9f5;color:#192722;font:100%/1.65 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}main,footer{width:min(100% - 2rem,68rem);margin:auto}
main{padding:clamp(1.5rem,5vw,3.5rem) 0 2.5rem}footer{border-top:1px solid #cbd6ce;padding:1rem 0 2rem}
a{color:#174a39;text-underline-offset:.2em;overflow-wrap:anywhere}a:focus-visible{outline:2px solid #174a39;outline-offset:3px}
.skip{position:absolute;left:1rem;top:1rem;background:#fff;padding:.5rem;transform:translateY(-200%);z-index:5}.skip:focus{transform:none}
h1,h2{font:500 clamp(2rem,5.2vw,3.7rem)/1.14 Georgia,serif;letter-spacing:-.025em}
h1{margin:.35em 0 .6em;max-width:25ch}h2{font-size:clamp(1.45rem,3vw,2.2rem);margin:1.5em 0 .5em}
h3{font-size:1.1rem;margin:0 0 .5rem}p{max-width:76ch}
.kicker,.label{font-size:.77rem;letter-spacing:.08em;text-transform:uppercase;color:#435b50;font-weight:750}
.byline{color:#43534a;font-size:.94rem}.lead{font-size:1.15rem;max-width:72ch}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.75rem;margin:1.5rem 0}
.metric,.panel{padding:1rem;border:1px solid #cbd6ce;border-radius:.65rem;background:#fffefa;min-width:0}
.metric strong{font:700 clamp(1.55rem,4vw,2.4rem)/1.2 Georgia,serif;display:block;margin:.25rem 0}
.note{padding:.7rem 1rem;border-left:4px solid #8c5b1c;background:#fff7e8;margin:1.2rem 0}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}caption{text-align:left;font-weight:700;margin:0 0 .6rem}
th,td{border-bottom:1px solid #d7dfd8;padding:.55rem .35rem;text-align:left;vertical-align:top}td{text-align:right}
.list{display:grid;gap:.65rem;padding-left:1.25rem}.list li{padding-left:.2rem}
.evidence{border:1px solid #cbd6ce;padding:1rem;border-radius:.65rem;margin:.75rem 0;background:white}
.tag{display:inline-block;border-radius:4px;padding:.1rem .4rem;background:#e1eee7;font-size:.78rem;font-weight:700;color:#174a39}
.tag.project{background:#fff0d5;color:#704800}.cta{background:#e7f1e9;padding:1.2rem;border:1px solid #b9d0c0;border-radius:.75rem;margin-top:1.5rem}
@media(max-width:650px){.metrics,.columns{grid-template-columns:1fr}.metric{padding:.8rem}th,td{padding:.45rem .22rem}}
</style></head><body><a class="skip" href="#main-content">Skip to content</a>${agendaNavHtml('projects',true)}
<main id="main-content">
<p class="kicker">Agenda Intelligence · Transport evidence review</p>
<h1>${escapeHtml(CORRIDOR_EXPOSURE_TITLE)}</h1>
<p class="byline">Agenda Intelligence · Evidence checked <time datetime="2026-12-25">25 December 2026</time> · 2025 trade data</p>
<p class="lead">Uzbekistan’s reliance on shipping through Iran is much larger than its direct trade with Iran. The evidence supports a substantial logistics exposure and growing competition among Central Asian corridors, but not a finding that Kazakhstan has already lost transit traffic.</p>
<div class="metrics"><div class="metric"><span class="label">2025 trade via Iran</span><strong>$${(total/1000).toFixed(3)}bn</strong>Imports plus exports, not transport revenue.</div><div class="metric"><span class="label">Relative scale</span><strong>${ratio}×</strong>Versus direct bilateral trade of $578m in the budget charts.</div><div class="metric"><span class="label">Official impact estimate</span><strong>$1–1.5bn</strong>Potential macroeconomic impact, not a realized loss.</div></div>
<p>Source: Uzbekistan Ministry of Economy and Finance, ${link('budget','Budget Message 2027–2029, printed pages 114–115, charts 34, 36, 38 and 39')}; ${link('risk','printed page 116, economic risk assessment')}.</p>
<h2 id="trade">Trade exposure: what the numbers actually measure</h2>
<p>In 2025 the ministry reports $3.861bn of imports through Iran (9% of all imports) and $1.360bn of goods exports through Iran (10% of goods exports excluding gold). Technology equipment alone accounted for about $1bn, representing 14.8% of Uzbekistan’s technology equipment imports. The percentages have different denominators and cannot be added.</p>
<div class="columns"><div class="panel"><table><caption>Selected import categories · 2025</caption><thead><tr><th scope="col">Product group</th><th scope="col">US$m</th><th scope="col">Share of route</th></tr></thead><tbody>${rows(imports,trade.importsUsdMillion)}</tbody></table><p>Published chart total: $3,861m. Selected categories only; the total is reported separately, not reconstructed from these rows.</p></div>
<div class="panel"><table><caption>Major export categories · 2025</caption><thead><tr><th scope="col">Product group</th><th scope="col">US$m</th><th scope="col">Share of route</th></tr></thead><tbody>${rows(exports,trade.exportsUsdMillion)}</tbody></table><p>Chart total: $1,360m. Remaining categories are not individually quantified in this summary.</p></div></div>
<p class="note"><strong>Scope:</strong> $5.221bn means the value of Uzbekistan’s goods moving through Iran, not the revenue of carriers, the volume of China–Europe transit or the amount Kazakhstan would lose.</p>
<h2 id="corridor-status">Current network versus proposed infrastructure</h2>
<div class="evidence"><span class="tag">Reported event · September 2026</span><h3>Existing Kazakhstan connection</h3><p>A first 55-container block train from China toward Iran via Uzbekistan was reported by Interfax, citing the Uzbek container operator. Kazakhstan formed part of the reported route. The event does not establish regular completed departures, capacity or cargo diverted from Kazakhstan. ${link('train','10 September report')}.</p></div>
<div class="evidence"><span class="tag project">Under construction · July 2026</span><h3>China–Kyrgyzstan–Uzbekistan railway</h3><p>Uzbekistan's transport ministry records ongoing construction. The government later projected 15–16 million tonnes of annual freight traffic with commissioning. This is a prospective capacity/traffic statement as reported, not an observed current volume or proof of a particular future diversion. ${link('construction','Construction update')}; ${link('strategy','transport strategy meeting')}.</p></div>
<div class="evidence"><span class="tag">Policy intent · November–December 2026</span><h3>Southern connectivity and complementary corridors</h3><p>Uzbekistan and Iran discussed logistics costs and port connectivity in November; the foreign ministers of Uzbekistan, Oman and Iran discussed transit in Muscat. A December cooperation programme was reported by Interfax. These are policy developments, not evidence of a guaranteed shipping service or completed capital works. ${link('cooperation','Uzbek transport ministry')}; ${link('muscat','Uzbek foreign ministry')}; ${link('agreement','24 December report')}.</p><p>Separately Uzbekistan's government identified opportunities in the Middle Corridor and electronic freight documents. The World Bank's September 2026 report prioritizes cross-border digital systems, operational coordination and infrastructure investment. ${link('strategy','Uzbek government')}; ${link('worldBank','World Bank report')}.</p></div>
<h2 id="commercial-risk">Commercial implications and missing evidence</h2>
<p>For Kazakhstan the strategic exposure is competition for future discretionary freight and investment, not a quantified loss today. The World Bank approved a guarantee in February 2026 to mobilize commercial rail financing for Kazakhstan’s Trans-Caspian corridor, showing a parallel investment response. ${link('financing','World Bank announcement')}.</p>
<ul class="list">
<li><strong>Route reliability:</strong> compare dated, like-for-like observations of lead times, border delays and cargo handling. The ${link('carec','2026 CAREC baseline')} provides historic regional context, not live waiting times.</li>
<li><strong>Cost risk:</strong> obtain a consistent quote boundary and agreed service scope; quantify delay, storage and inventory carrying costs only from supplied price and timing evidence.</li>
<li><strong>Bankability:</strong> distinguish announcements, funding commitments, contracted works and operational acceptance; verify utilization and repayment assumptions independently.</li>
<li><strong>Compliance and insurance:</strong> require qualified, transaction-specific legal and insurer review before any commercial commitment. The ${link('ofac','current OFAC Iran programme')} illustrates why physical connectivity is not permission to transact.</li>
</ul>
<p class="note"><strong>Decision status: review required.</strong> No verified current live rates, insurer terms, consignment-level legality, cargo volumes diverted from Kazakhstan or operational acceptance of the new railway were established for this case. This is not a freight recommendation, transaction clearance, insurance offer or legal advice.</p>
<h2 id="sensitivity">Sensitivity example: exposure, not losses</h2>
<p>Using only the 2025 reported goods value of $5.221bn, the table shows the historical value represented by three hypothetical disruption shares. No probability is assigned and no share is a prediction.</p>
<div class="panel"><table><caption>Illustrative exposure = $5,221m × assumed affected share</caption><thead><tr><th scope="col">Assumed share</th><th scope="col">Historical value affected</th></tr></thead><tbody>${stress}</tbody></table></div>
<p>These figures are not freight costs, economic losses, annual revenue or estimates of Kazakhstan's traffic diversion. They must not be added to the ministry’s $1–1.5bn economic-impact estimate.</p>
<h2 id="next-evidence">What would change this assessment?</h2>
<ol class="list"><li>Official commissioning and acceptance of completed infrastructure.</li><li>Comparable monthly freight data split by direction, cargo, and corridor, with duplicates removed.</li><li>Observed journey-time distributions, operator service commitments and independent insurance/compliance review.</li><li>Evidence that volumes moved away from existing routes rather than arising from new demand.</li></ol>
<div class="cta"><h2>Independent evidence review for a transport decision</h2><p>For a logistics company, lender or research team, Agenda can prepare a source-linked exposure memo, a comparable quote review, or a project-evidence gap register from supplied records. No shipment or payment is authorized by this work.</p><p><a href="/work-with-vassiliy#contact">Discuss a research or documentary review</a> · <a href="/corridor-bankability-screener">Corridor Bankability</a> · <a href="https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org">Middle Corridor risk review</a> · <a href="https://gulf-maritime-exposure.agendamcp.dpdns.org">Gulf Maritime Exposure</a></p></div>
<p>Related cases: <a href="/research/north-south-rail-evidence">Eastern North–South rail corridor</a> · <a href="/research/aktau-port-financing">Aktau Port financing evidence</a> · <a href="/research/kazakhstan-china-border-crossing-times">Kazakhstan–China historical border crossing times</a>.</p>
</main><footer><a href="/project-directory#featured-cases">All published research cases</a> · <a href="/work-with-vassiliy">Research and advisory services</a></footer></body></html>`;
}
