// Editorial snapshot, not a live feed. Publish seven-day aggregates only.
export const GULF_EVIDENCE_PATH = "/research/hormuz-chartering-evidence";
export const GULF_EVIDENCE_JSON_PATH = GULF_EVIDENCE_PATH + ".json";
export const GULF_EVIDENCE_ORIGIN = "https://gulf-maritime-exposure.agendamcp.dpdns.org";

const DAY_MS = 86400000;
const MAX_WINDOW_AGE_DAYS = 14;
const SOURCE_CHECKED_ON = "2026-12-18";
const IDS = ["imf_previous", "imf_current", "ukmto_current"];
const IMF = {
  source_id: "imf_portwatch",
  method_id: "portwatch_daily_n_total_sum",
  scope: "Strait of Hormuz; chokepoint6",
  unit: "AIS-based transit calls",
  definition: "Sum of PortWatch n_total over seven dated rows, one per day. An AIS-based count of calls, not total traffic or unique vessels. PortWatch cautions that AIS coverage and integrity are incomplete."
};
const UKMTO = {
  source_id: "ukmto",
  method_id: "ukmto_19_corroborated_minimum",
  scope: "Strait of Hormuz",
  unit: "corroborated transits",
  definition: "UKMTO's corroborated seven-day count using AIS, its reporting and information from US NCAGS. A minimum, not the full traffic count. UKMTO changed its corroboration method; earlier reports are not directly comparable."
};
const labels = {
  imf_previous: "IMF PortWatch — previous weekly window",
  imf_current: "IMF PortWatch — reporting-aligned weekly window",
  ukmto_current: "UKMTO — weekly overview no. 19"
};
const snapshots = {
  imf_previous: {...IMF, start:"2026-11-26", end:"2026-12-02", days:7, count:19, source_url:"https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query?where=portid%3D'chokepoint6'%20AND%20date%20%3E%3D%20DATE%20'2026-11-26'%20AND%20date%20%3C%3D%20DATE%20'2026-12-02'&outStatistics=%5B%7B%22statisticType%22%3A%22sum%22%2C%22onStatisticField%22%3A%22n_total%22%2C%22outStatisticFieldName%22%3A%22transit_calls_total%22%7D%2C%7B%22statisticType%22%3A%22count%22%2C%22onStatisticField%22%3A%22n_total%22%2C%22outStatisticFieldName%22%3A%22days_present%22%7D%5D&returnGeometry=false&f=pjson"},
  imf_current: {...IMF, start:"2026-12-03", end:"2026-12-09", days:7, count:31, source_url:"https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query?where=portid%3D'chokepoint6'%20AND%20date%20%3E%3D%20DATE%20'2026-12-03'%20AND%20date%20%3C%3D%20DATE%20'2026-12-09'&outStatistics=%5B%7B%22statisticType%22%3A%22sum%22%2C%22onStatisticField%22%3A%22n_total%22%2C%22outStatisticFieldName%22%3A%22transit_calls_total%22%7D%2C%7B%22statisticType%22%3A%22count%22%2C%22onStatisticField%22%3A%22n_total%22%2C%22outStatisticFieldName%22%3A%22days_present%22%7D%5D&returnGeometry=false&f=pjson"},
  ukmto_current: {...UKMTO, start:"2026-12-03", end:"2026-12-09", days:7, count:161,
    published_on:"2026-12-11", source_url:"https://www.ukmto.org/-/media/ukmto/products/20261211-ukmto_vra_overview_u.pdf#page=2"}
};
const sources = [
  {label:"IMF PortWatch — Strait of Hormuz and AIS limitations", url:"https://portwatch.imf.org/pages/cb5856222a5b4105adc6ee7e880a1730/"},
  {label:"UKMTO — weekly overview no. 19, transit section", url:snapshots.ukmto_current.source_url},
  {label:"International Group of P&I Clubs — Iran & Middle East cover context", url:"https://www.igpandi.org/article/iranpersian-gulf-update-on-cover/"}
];
const review = [
  {item:"Historical traffic", confirmed:"Only the source-defined historical counts in the weekly windows above, where available.", remaining:"A refreshed source observation if the desk needs more recent context. Traffic never establishes that a voyage is safe, permitted or insured.", accountable:"Chartering analyst checks the source date and counting method."},
  {item:"War-risk terms", confirmed:"No voyage-specific confirmation is supplied or verified by this page.", remaining:"Obtain written confirmation from the relevant insurer or authorized broker for the specific vessel, voyage, period and policy. Verify quote validity and binding status, area, effective dates, notice, exclusions, conditions, additional premium and who pays it, as applicable. An indicative quote is not confirmation.", accountable:"Owner or insurance manager obtains the writing; insurer or authorized broker confirms what applies."},
  {item:"Protection and indemnity (P&I)", confirmed:"No applicable certificate or scope is verified by this page.", remaining:"Request the relevant P&I certificate or evidence of entry and check the named vessel, period, issuing club or insurer, terms, exclusions and war-risk relationship. Confirm with the issuer what the entry covers; do not infer voyage-specific war cover from a certificate.", accountable:"Owner supplies the document; issuing club or insurer confirms scope; chartering reviewer records it."},
  {item:"Charter-party allocation", confirmed:"No agreed fixture terms are supplied or verified.", remaining:"Check the agreed clause or rider, the allocation of premium and other costs, and how the contract handles changes or cancellation. Refer unresolved interpretation to the parties' qualified reviewer.", accountable:"Owner and charterer review the agreed terms with their commercial/legal teams."}
];
const synthetic = {
  label:"Synthetic briefing example — not a real vessel or fixture",
  confirmed_observation:"A fictional desk sees an increase between two comparable weekly observations.",
  remaining_evidence:"It has only an indicative quote and no written confirmation of applicable war-risk cover; the P&I scope is unverified.",
  accountable_party:"The owner's insurance manager seeks confirmation from the insurer or authorized broker and checks the P&I documentation with its issuer.",
  status:"evidence_incomplete",
  assessment:"An increase in traffic is not proof of coverage or permission. The human fixture reviewer cannot treat this file as decision-ready on those facts."
};
const boundary = "Historical commercial evidence only. Not live vessel tracking, navigation guidance, safety clearance, proof of insurance, or legal or insurance advice. No decision to charter or sail, or authorization of any kind.";

function dateValue(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const parsed = Date.parse(s + "T00:00:00Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === s ? parsed : NaN;
}

function observationFor(id, row, asOf) {
  const start=dateValue(row?.start), end=dateValue(row?.end);
  const published = row?.published_on === undefined ? end : dateValue(row.published_on);
  const valid = Number.isFinite(start) && Number.isFinite(end) && published >= end && published <= asOf &&
    end - start === 6 * DAY_MS && row.days === 7 && Number.isSafeInteger(row.count) &&
    row.count >= 0 && row.source_id && row.method_id && row.scope && row.unit &&
    row.definition && row.source_url;
  if (!valid) return {id,label:labels[id],availability:"unknown",count:null,freshness:"unknown"};
  const ageDays = (asOf - end) / DAY_MS;
  return {...row,id,label:labels[id],availability:"reported",age_days:ageDays,
    freshness:ageDays > MAX_WINDOW_AGE_DAYS ? "stale_historical" : "dated_historical"};
}

function weeklyChange(before, after) {
  if ([before,after].some(item => item?.availability !== "reported")) return {status:"unknown",delta:null};
  if (["source_id","method_id","scope","unit","days"].some(key => before[key] !== after[key]) ||
      dateValue(after.start) - dateValue(before.end) !== DAY_MS) return {status:"incompatible",delta:null};
  return {status:after.freshness === "stale_historical" ? "historical_only" : "comparable_windows", delta:after.count - before.count};
}

export function gulfCharteringEvidence({observations=snapshots, asOf=new Date().toISOString().slice(0,10)}={}) {
  const rows = Object.fromEntries(IDS.map(id => [id,observationFor(id,observations?.[id],dateValue(asOf))]));
  return {
    schema_version:"1.0",
    snapshot_id:"hormuz-chartering-2026-12-18-v1",
    source_checked_on:SOURCE_CHECKED_ON,
    freshness_assessed_on_utc:Number.isFinite(dateValue(asOf)) ? asOf : null,
    stale_after_window_end_days:MAX_WINDOW_AGE_DAYS,
    publication_granularity:"seven-day historical aggregates",
    live_feed:false,
    observations:Object.values(rows),
    imf_weekly_change:weeklyChange(rows.imf_previous,rows.imf_current),
    cross_source_comparison:{status:"incompatible",delta:null, explanation:"PortWatch AIS-based calls and UKMTO multisource corroborated transits have different coverage. Do not subtract, add, average or use their ratio as an estimate of missed vessel traffic."},
    not_established:["current traffic level","lasting traffic recovery","vessel or voyage clearance","insurance for a specific voyage"],
    chartering_review:review,
    example:synthetic,
    sources,
    boundary
  };
}

export function gulfCharteringEvidenceHtml(data, escapeHtml) {
  const esc = escapeHtml;
  const title = "Strait of Hormuz: traffic and chartering evidence";
  const list = items => items.map(i=>`<li><a href="${esc(i.url)}">${esc(i.label)}</a></li>`).join("");
  const observation = data.observations.map(row=>`<tr><th scope="row">${esc(row.label)}</th>${
    row.availability === "reported"
      ? `<td>${esc(row.start)} to ${esc(row.end)}</td><td><strong data-count="${row.count}">${row.count}</strong> ${esc(row.unit)}</td><td>${row.freshness==="stale_historical" ? "Stale historical context" : "Dated historical context"} (${row.age_days} days from window end)<p>${esc(row.definition)}</p><a href="${esc(row.source_url)}">Source observation</a></td>`
      : '<td>Unknown</td><td>Unknown</td><td>Comparable source data not available; do not assume zero.</td>'
  }</tr>`).join("");
  const compareText = ["comparable_windows","historical_only"].includes(data.imf_weekly_change.status)
    ? `The second IMF weekly window differs by ${data.imf_weekly_change.delta} AIS-based calls from the first. This is an archived comparison of two windows, not evidence of lasting recovery or current traffic.`
    : "No same-method weekly comparison is available from this snapshot.";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Gulf Maritime Exposure</title>
<meta name="description" content="Dated Strait of Hormuz weekly transit evidence from IMF PortWatch and UKMTO, plus a chartering and insurance evidence review card.">
<link rel="canonical" href="${GULF_EVIDENCE_ORIGIN}${GULF_EVIDENCE_PATH}"><link rel="alternate" type="application/json" href="${GULF_EVIDENCE_JSON_PATH}">
<style>
:root{color-scheme:light;--ink:#182531;--muted:#425465;--paper:#f4f7fa;--rule:#d4dee8;--link:#145086;--note:#fff4df;}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,sans-serif;}main{max-width:64rem;margin:auto;padding:2rem 1rem 3rem;}a{color:var(--link);text-underline-offset:.2em}a:focus-visible{outline:2px solid #145086;outline-offset:3px}.eyebrow{font-size:.85rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}h1{font-size:clamp(2rem,6vw,3.2rem);line-height:1.08;max-width:23ch}p{max-width:75ch}.note{padding:.75rem 1rem;background:var(--note);border-left:4px solid #936300}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}caption{text-align:left;padding:.6rem 0;font-weight:650}th,td{padding:.65rem;border:1px solid var(--rule);text-align:left;vertical-align:top}thead{background:#e3edf5}td p{margin:.4rem 0}.card{background:#fff;border:1px solid var(--rule);padding:.6rem 1rem;margin:.8rem 0}.card dt{font-weight:650}.card dd{margin:0 0 .55rem}.footer{margin-top:2rem;color:var(--muted)}
</style></head><body><main><nav><a href="/">Gulf Voyage and Vessel Document Review</a> · <a href="${GULF_EVIDENCE_JSON_PATH}">Download JSON</a></nav>
<p class="eyebrow">Historical evidence brief</p><h1>${esc(title)}</h1>
<p>How much traffic each source observed is one question. Whether an insurer covers a particular voyage is another.</p>
<p class="note">${esc(data.boundary)}</p>
<h2>What the sources observed</h2><p>Sources checked <time datetime="${esc(data.source_checked_on)}">${esc(data.source_checked_on)}</time>. On ${esc(data.freshness_assessed_on_utc || "an unknown date")} UTC, observations more than ${data.stale_after_window_end_days} days after the period end are labeled stale. This page does not refresh itself from live sources.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Weekly source observations"><table><caption>Seven-day historical aggregates</caption><thead><tr><th scope="col">Source</th><th scope="col">Observation dates</th><th scope="col">Measured count</th><th scope="col">Freshness and definition</th></tr></thead><tbody>${observation}</tbody></table></div>
<p>${esc(compareText)} ${esc(data.cross_source_comparison.explanation)}</p>
<h2>Chartering review card</h2><p>Use this to record the questions still open before someone qualified reviews the fixture.</p>
${data.chartering_review.map(r=>`<article class="card"><h3>${esc(r.item)}</h3><dl><dt>Confirmed observation</dt><dd>${esc(r.confirmed)}</dd><dt>Remaining evidence</dt><dd>${esc(r.remaining)}</dd><dt>Accountable party</dt><dd>${esc(r.accountable)}</dd></dl></article>`).join("")}
<h2>${esc(data.example.label)}</h2><article class="card"><p>${esc(data.example.confirmed_observation)} ${esc(data.example.remaining_evidence)}</p><p>${esc(data.example.accountable_party)}</p><p><strong>Evidence incomplete.</strong> ${esc(data.example.assessment)}</p></article>
<h2>Sources</h2><ul>${list(data.sources)}</ul><p class="footer">Snapshot ${esc(data.snapshot_id)} · Schema ${esc(data.schema_version)}.</p></main></body></html>`;
}
