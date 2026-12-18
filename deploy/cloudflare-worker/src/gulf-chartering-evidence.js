// Editorial snapshot, not a live feed. Publish seven-day aggregates only.
export const GULF_EVIDENCE_PATH = "/research/hormuz-chartering-evidence";
export const GULF_EVIDENCE_ZH_PATH = "/zh/research/hormuz-chartering-evidence";
export const GULF_EVIDENCE_JSON_PATH = GULF_EVIDENCE_PATH + ".json";
export const GULF_EVIDENCE_ORIGIN = "https://gulf-maritime-exposure.agendamcp.dpdns.org";

const GULF_EVIDENCE_STYLE = "<style>\n:root{color-scheme:light;--ink:#182531;--muted:#425465;--paper:#f4f7fa;--rule:#d4dee8;--link:#145086;--note:#fff4df;}\nbody{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,sans-serif;}main{max-width:64rem;margin:auto;padding:2rem 1rem 3rem;}a{color:var(--link);text-underline-offset:.2em}a:focus-visible{outline:2px solid #145086;outline-offset:3px}.eyebrow{font-size:.85rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}h1{font-size:clamp(2rem,6vw,3.2rem);line-height:1.08;max-width:23ch}p{max-width:75ch}.note{padding:.75rem 1rem;background:var(--note);border-left:4px solid #936300}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}caption{text-align:left;padding:.6rem 0;font-weight:650}th,td{padding:.65rem;border:1px solid var(--rule);text-align:left;vertical-align:top}thead{background:#e3edf5}td p{margin:.4rem 0}.card{background:#fff;border:1px solid var(--rule);padding:.6rem 1rem;margin:.8rem 0}.card dt{font-weight:650}.card dd{margin:0 0 .55rem}.footer{margin-top:2rem;color:var(--muted)}\n</style>";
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
<link rel="canonical" href="${GULF_EVIDENCE_ORIGIN}${GULF_EVIDENCE_PATH}"><link rel="alternate" hreflang="en" href="${GULF_EVIDENCE_ORIGIN}${GULF_EVIDENCE_PATH}"><link rel="alternate" hreflang="zh-Hans" href="${GULF_EVIDENCE_ORIGIN}${GULF_EVIDENCE_ZH_PATH}"><link rel="alternate" type="application/json" href="${GULF_EVIDENCE_JSON_PATH}">
${GULF_EVIDENCE_STYLE}</head><body><main><nav><a href="/">Gulf Voyage and Vessel Document Review</a> · <a href="${GULF_EVIDENCE_JSON_PATH}">Download JSON</a> · <a href="${GULF_EVIDENCE_ZH_PATH}" lang="zh-Hans" hreflang="zh-Hans">简体中文</a></nav>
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


// Translated presentation; the snapshot remains the only observation data source.
export function gulfCharteringEvidenceZhHtml(data,esc) {
  const localePath=GULF_EVIDENCE_ORIGIN+GULF_EVIDENCE_ZH_PATH;
  const labels={imf_previous:"IMF PortWatch：前一个观测周",imf_current:"IMF PortWatch：报告同期观测周",ukmto_current:"UKMTO：周报第 19 期"};
  const rows=data.observations.map(r=>{
    const th=`<tr><th scope="row">${esc(labels[r.id]||r.label)}</th>`;
    if(r.availability!=="reported") return th+"<td>未知</td><td>未知</td><td>缺少可比数据，不能按零处理。</td></tr>";
    const imf=r.method_id===IMF.method_id, ukmto=r.method_id===UKMTO.method_id;
    const unit=imf?"次基于 AIS 统计的通行记录":ukmto?"次经核实的通行（最低值）":r.unit;
    const method=imf?"按七天的 PortWatch n_total 求和，每天一条数据。AIS 覆盖和数据完整性有限；这不是通行总量，也不是不同船舶的数量。":ukmto?"根据 AIS、自身收到的报告及经核实的美国 NCAGS 信息汇总。核实口径调整后，不宜与早期周报直接比较。":r.definition;
    return `${th}<td>${esc(r.start)} 至 ${esc(r.end)}</td><td><strong data-count="${r.count}">${r.count}</strong> ${esc(unit)}</td><td>${r.freshness==="stale_historical"?"历史资料已过时":"注明日期的历史资料"}（距观测期结束 ${r.age_days} 天）<p>${esc(method)}</p><a href="${esc(r.source_url)}">查看来源</a></td></tr>`;
  }).join("");
  const delta=data.imf_weekly_change.delta;
  const compare=["comparable_windows","historical_only"].includes(data.imf_weekly_change.status)
    ? `同一口径下，第二个历史周的 PortWatch 记录比前一周${delta===0?"没有变化":(delta>0?"多 ":"少 ")+Math.abs(delta)+" 次"}。这不是当前通行量，也不能说明通行量已经持续恢复。`
    : "这份快照无法提供同一口径的周度比较。";
  const checklist=[
    ["历史通行数据","仅确认上表有数据的历史周；统计以各来源口径为准。","如需近期情况，核对来源有无更新。通行次数不能证明某一航次安全、获准通行或已获承保。","租船分析人员核对来源日期和统计口径。"],
    ["战争险条款","本页没有关于具体航次的承保确认。","向保险人或获授权的经纪人索取书面确认，核对适用船舶、航次、期间、保单、承保区域、有效期、除外责任和附加保费的承担方。意向报价不等于承保确认。","船东或保险经理索取材料；保险人或获授权经纪人确认。"],
    ["保赔险（P&I）","本页未核实保赔险证书和承保范围。","核对列名船舶、有效期、签发方、条款及除外责任。请签发方确认范围，不要只凭证书推断该航次有战争险。","船东提供材料，签发协会或保险人确认，租船审核人员留档。"],
    ["租船合同","本页未收到或核实双方约定的订租条款。","核对保费及其他费用由谁承担，以及变更或取消如何处理。有解释争议时由双方有资质的人员审阅。","船东和租船人会同各自的商务或法务团队核对。"],
  ];
  const items=data.chartering_review.map((r,i)=>{
    const [item,confirmed,remaining,accountable]=checklist[i]||[r.item,r.confirmed,r.remaining,r.accountable];
    return `<article class="card"><h3>${esc(item)}</h3><dl><dt>已确认信息</dt><dd>${esc(confirmed)}</dd><dt>仍需核实的材料</dt><dd>${esc(remaining)}</dd><dt>由谁核实</dt><dd>${esc(accountable)}</dd></dl></article>`;
  }).join("");
  const sourceLabels=["IMF PortWatch：霍尔木兹海峡及 AIS 数据局限","UKMTO：第 19 期周报通行统计","国际保赔协会集团：伊朗及中东地区承保背景"];
  return `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>霍尔木兹海峡：通行数据与租船核查 | Gulf Maritime Exposure</title>
<meta name="description" content="霍尔木兹海峡历史周度通行数据（IMF PortWatch 与 UKMTO），附租船合同、战争险和保赔险材料核对清单。">
<link rel="canonical" href="${localePath}"><link rel="alternate" hreflang="en" href="${GULF_EVIDENCE_ORIGIN}${GULF_EVIDENCE_PATH}"><link rel="alternate" hreflang="zh-Hans" href="${localePath}"><link rel="alternate" type="application/json" href="${GULF_EVIDENCE_JSON_PATH}">
${GULF_EVIDENCE_STYLE}
</head><body><main><nav><a href="/">海湾航次与船舶文件核查（英文）</a> · <a href="${GULF_EVIDENCE_JSON_PATH}">下载 JSON</a> · <a href="${GULF_EVIDENCE_PATH}" lang="en" hreflang="en">English</a></nav>
<p class="eyebrow">历史资料简报</p><h1>霍尔木兹海峡：通行数据与租船核查</h1>
<p>各来源观察到多少通行记录是一回事，保险是否适用于某个航次是另一回事。</p>
<p class="note">仅用于核对历史资料。不提供实时船舶跟踪、航行指引、安全放行、承保证明、法律或保险建议；不授权订租或开航。</p>
<h2>各来源观察到了什么</h2><p>来源核查日期：<time datetime="${esc(data.source_checked_on)}">${esc(data.source_checked_on)}</time>。时效评估日期（UTC）：${esc(data.freshness_assessed_on_utc||"未知")}。距观测期结束超过 ${data.stale_after_window_end_days} 天的资料标为已过时。本页不实时更新。</p>
<div class="scroll" tabindex="0" role="region" aria-label="各来源周度观测数据"><table><caption>七天历史汇总</caption><thead><tr><th scope="col">来源</th><th scope="col">观测日期</th><th scope="col">统计次数</th><th scope="col">时效与统计口径</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>${esc(compare)} PortWatch 与 UKMTO 统计口径不同，不能相加、相减、求平均或用比值估算遗漏的船舶。</p>
<h2>租船材料核对清单</h2><p>在专业人员审核租约前，用这份清单记录还有哪些材料需要核实。</p>${items}
<h2>演示案例：不涉及真实船舶或租约</h2><article class="card"><p>某租船团队发现，同一口径的第二个历史周通行次数有所增加。但手头只有意向报价，没有适用的战争险书面承保确认；保赔险的承保范围也未核实。</p><p>船东的保险经理应向保险人或获授权的经纪人索取确认，并向签发方核对保赔险文件。</p><p><strong>证据尚不齐全。</strong> 通行次数增加不代表已承保或获准通行。仅凭这些材料，审核人员不能认为该航次已具备作出决定的条件。</p></article>
<p>如需独立核对租船材料里的证据与缺项，<a href="https://agendamcp.dpdns.org/work-with-vassiliy#contact">可联系瓦西里商谈文件核对</a>。不提供保险经纪、报价或承保认定。</p>
<h2>资料来源</h2><ul>${data.sources.map((i,n)=>`<li><a href="${esc(i.url)}">${esc(sourceLabels[n]||i.label)}</a></li>`).join("")}</ul>
<p class="footer">快照 ${esc(data.snapshot_id)} · 数据结构版本 ${esc(data.schema_version)}。</p></main></body></html>`;
}
