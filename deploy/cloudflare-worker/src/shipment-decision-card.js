import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { PORTFOLIO_SCRIPT } from './portfolio-analytics.js';
import { SUPPORT_CONTACT_EMAIL } from './profiles.js';
import { shipmentBenchmarkScopeReplay } from './shipment-benchmark-scope.js';
import { KURYK_DELAY_PATH } from './kuryk-alat-delay-case.js';

export const SHIPMENT_CARD_PATH = '/research/shipment-decision-card';
export const SHIPMENT_CARD_TITLE = 'Compare China–Kazakhstan freight quotes to an Almaty warehouse';
export const SHIPMENT_CARD_DESCRIPTION = 'Compare terminal-only and warehouse-delivered freight quotes from China to Almaty. See how last-mile and handling charges can change which offer costs less.';

const A_BASE = 3100;
const A_LAST_MILE = 450;
const B_WAREHOUSE = 3400;
const WAREHOUSE = 'EU-WH-01';
const DELAY_DAY_USD = 75;
const WAIT_BASE = B_WAREHOUSE;
const REROUTE_BASE = A_BASE + A_LAST_MILE;
const BREAK_EVEN_DAYS = (REROUTE_BASE - WAIT_BASE) / DELAY_DAY_USD;

// Both views use this fixture. Missing values are never treated as zero.
function compare(lastMile) {
  const a = lastMile === null ? null : A_BASE + lastMile;
  const b = B_WAREHOUSE;
  return {
    quote_a_warehouse_total_usd: a, quote_b_warehouse_total_usd: b,
    lower_cost_quote: a === null || a === b ? null : a < b ? 'A' : 'B',
    difference_usd: a === null ? null : Math.abs(a - b)
  };
}

export function shipmentDecisionCardReplay() {
  return {
    synthetic: true,
    shipment_id: 'EU-SYN-01',
    origin_id: 'CN-PICKUP-01',
    warehouse_id: WAREHOUSE,
    currency: 'USD',
    terms: 'Same synthetic warehouse and cargo. Figures are not live freight rates or service guarantees.',
    quotes: {
      A: {quoted_endpoint: 'terminal', base: {usd:A_BASE, status:'confirmed'}},
      B: {quoted_endpoint: 'warehouse', warehouse_id:WAREHOUSE, base: {usd:B_WAREHOUSE, status:'confirmed'}, additional_freight: {usd:0, status:'confirmed'}}
    },
    scenarios: [
      {id:'last-mile-missing', quote_a_last_mile:{usd:null, status:'missing'}, ...compare(null)},
      {id:'last-mile-confirmed', quote_a_last_mile:{usd:A_LAST_MILE, status:'confirmed'}, ...compare(A_LAST_MILE)}
    ],
    receiving: {
      clock: 'warehouse_local', same_example_day: true,
      estimated_arrival: {time:'02:00', status:'estimated'},
      receiving_slot: {time:'08:00', status:'confirmed'}
    },
    delay_cost_example: {
      wait_base_usd: WAIT_BASE, reroute_base_usd: REROUTE_BASE,
      incremental_wait_cost_per_day_usd: DELAY_DAY_USD,
      break_even_days: BREAK_EVEN_DAYS,
      reroute_cheaper_from_whole_day: Math.floor(BREAK_EVEN_DAYS) + 1,
      assumption: 'Equal scope; reroute cost includes delivery to the same warehouse and assumes no extra waiting charges.'
    },
    historical_benchmark_scope: shipmentBenchmarkScopeReplay(),
    next_worked_example: KURYK_DELAY_PATH
  };
}

const COPY = {
  en: {
    role:'Consignee view', label:'Worked example · Synthetic shipment',
    headline:'Compare China to Kazakhstan freight quotes: terminal or Almaty warehouse?',
    byline:'By', updated:'Page updated', dateLabel:'23 December 2026', related:'Related research in English: Dostyk or Altynkol rail crossing?',
    meta:SHIPMENT_CARD_DESCRIPTION,
    kzHeading:'Terminal or warehouse: which quote actually costs less?',
    kzIntro:'In this fictional China-to-Almaty example, both offers cover the same cargo, pickup point and delivery date. Offer A is $1,850 to the terminal. Offer B is $2,050 to the receiving warehouse. Until A confirms the terminal-to-warehouse cost, there is no like-for-like ranking.',
    kzResult:'If A confirms $320 for the remaining leg and handling, A totals $2,170. B is then $120 cheaper on the agreed freight scope. These are made-up amounts, not market rates. Customs brokerage, duty and VAT are outside this comparison.',
    kzChecks:['Match the cargo, pickup and delivery addresses, delivery terms, currency and quote expiry.', 'Ask what is included: terminal handling, last-mile delivery, brokerage, duties and taxes. List each separately; never count an unpriced item as zero.', 'Ask who pays for storage or waiting and get the warehouse receiving slot confirmed in writing.'],
    benchmarkTitle:'Historical benchmarks are context, not quotes',
    benchmarkIntro:'The CAREC November 2026 baseline uses historical 2024 data. A regional road crossing time, a maritime transit-port dwell and standardized freight costs cannot be ranked against a specific carrier quote. The three replay examples use fictional quotes and preserve the source and scope of each benchmark.',
    benchmarkCases:['14.1 hours: regional road average versus inbound Altynkol rail estimate','12 days: coastal transit-port dwell for Kazakhstan-bound maritime containers versus direct China–Kazakhstan road delivery','$733 per 20 tonnes / 500 km: standardized road cost versus a shipment-specific quote'],
    benchmarkNotice:'REVIEW: check mode, checkpoint, direction, observation year, metric, unit, delivery point and charge basis. Even a matching benchmark is not a current signed rate or ETA.',
    benchmarkSource:'CAREC / ATO official baseline (PDF)',
    europeHeading:'Separate China–Europe worked example',
    intro:'Compare two China–Europe freight quotes using the same delivery point. Check missing last-mile charges, waiting costs and when the warehouse can receive the cargo.',
    limits:'Fictional rates, documents, and times. No live rate, booking, or delivery guarantee.',
    labels:{confirmed:'Confirmed', estimated:'Estimated', missing:'Missing'},
    quote:'Quote', base:'Quoted amount', scope:'Quoted delivery point', terminal:'Terminal', warehouse:'Warehouse',
    last:'A: terminal to warehouse', at:'A: total to warehouse', bt:'B: total to warehouse', decision:'Decision',
    before:'Before the last-mile charge is confirmed', after:'After the last-mile charge is confirmed',
    fixedScope:'Both quotes cover the same pickup and cargo. B explicitly lists $0 extra freight charges within that scope. Taxes and customs are not assessed.',
    noRank:'Do not rank the quotes. A only prices delivery to the terminal.',
    lower:q=>q.lower_cost_quote + ' is $' + q.difference_usd + ' cheaper to the same warehouse.',
    receiving:'Arrival is not a receiving appointment', eta:'Estimated warehouse arrival', slot:'Warehouse receiving slot',
    times:'Both times use the same fictional day and the warehouse’s local clock. Early arrival does not guarantee early unloading.',
    delayHeading:'When does rerouting cost less than waiting?',
    delayExample:'In a separate illustration, waiting starts at $3,400 and adds $75 per day; rerouting costs $3,550 to the same warehouse, with no extra waiting charge. The costs tie at two days. At three full days, rerouting is $75 cheaper.',
    delayCaveat:'That is a cost comparison, not a booking recommendation. Before switching, confirm that the operator will accept this cargo on the proposed date, who pays for waiting, and what the policy actually says. Mark missing evidence as unconfirmed. Do not assume delay is insured.',
    reviewHeading:'Compare two quotes for your shipment',
    reviewPrompt:'I compare the offers on one delivery scope and return a short note: what is included, what is missing and what to ask before booking. Price on request. For the first email, send only a redacted summary: origin and destination cities, both quote totals, and what each includes. No attachments or sensitive details.',
    reviewAction:'Request a two-quote review', opensEmail:'Opens email',
    next:'Next example: Can we prove why a ferry departed late?', data:'Read the fixed synthetic data (JSON)'
  },
  'zh-Hans': {
    role:'发货方视图', label:'案例演示 · 虚构货运数据',
    headline:'中国发哈萨克斯坦：到站价与阿拉木图到仓价怎么比？',
    byline:'作者：', updated:'页面更新：', dateLabel:'2026年12月23日', related:'相关英文研究：多斯特克与阿腾科里铁路口岸历史通关时间',
    meta:'核对中国发哈萨克斯坦的运费报价：是否送到阿拉木图仓库，是否含场站操作费、末端配送费和等待费。另附中国发欧洲的示例。',
    kzHeading:'到场站还是到仓？先算同一个交货点',
    kzIntro:'以一票发往阿拉木图的虚构货物为例：两份报价对应同一票货、同一个提货点和同一天交付。A 报 1,850 美元，只送到货运站；B 报 2,050 美元，送到收货仓库。A 的场站到仓费用没确认，不能直接比哪家便宜。',
    kzResult:'如果 A 确认场站操作费和送仓费合计 320 美元，A 的到仓价就是 2,170 美元，比 B 贵 120 美元。金额仅为演示，不是市场报价。清关服务费、关税和增值税不在此次比较范围内。',
    kzChecks:['核对货物、提货和交货地址、交货条款、币种与报价有效期。', '逐项问清场站操作、末端配送、清关服务、关税和增值税是否包含。未报价不等于免费。', '问清仓储费和等待费由谁承担，并请仓库书面确认收货时段。'],
    benchmarkTitle:'历史统计不是当前报价',
    benchmarkIntro:'CAREC于2026年11月发布的报告使用2024年的历史数据。区域公路口岸平均时间、海运中转港停留时间、标准化运输成本，不能与某票货的具体报价直接排名。下面三组对照使用虚构报价，并保留历史统计的来源和范围。',
    benchmarkCases:['14.1小时：区域公路平均值与阿腾科里入境铁路估时','12天：运往哈萨克斯坦的海运集装箱在沿海中转港停留时间，与中哈直达公路配送不可比','733美元 / 20吨 / 500公里：公路标准成本与某票货报价不可直接比较'],
    benchmarkNotice:'需要人工复核（REVIEW）：核对运输方式、口岸、方向、数据年份、指标、单位、交付点及费用范围。即使统计口径一致，也不能视为当前签署的报价或到达时间。',
    benchmarkSource:'CAREC / ATO 官方基线报告（PDF）',
    europeHeading:'另一个案例：中国发往欧洲',
    intro:'中国发往欧洲的两份运费报价，先按同一个交货点比较。核对末端配送费、等待费和仓库收货时间。',
    limits:'运费、单据和时间均为虚构示例，不是实时报价、订舱确认或交付保证。',
    labels:{confirmed:'已确认', estimated:'预估', missing:'缺失'},
    quote:'报价', base:'报价金额', scope:'报价送达点', terminal:'货运站', warehouse:'仓库',
    last:'A：货运站到仓库', at:'A：送到仓库的总费用', bt:'B：送到仓库的总费用', decision:'结论',
    before:'末端配送费未确认', after:'末端配送费已确认',
    fixedScope:'两份报价对应同一个提货点和同一票货。B 在比较范围内明确列出额外运费为 0 美元，本示例不核算税费或清关费用。',
    noRank:'暂不比较哪份更便宜。A 的报价只到货运站。',
    lower:q=>'送到同一个仓库，' + q.lower_cost_quote + ' 便宜 ' + q.difference_usd + ' 美元。',
    receiving:'预计到仓不等于预约收货', eta:'预计到仓时间', slot:'仓库预约收货时段',
    times:'两个时间均为示例中同一天的仓库当地时间。提前到仓不代表能提前卸货。',
    delayHeading:'等几天，改线才更便宜？',
    delayExample:'另举一个例子：原路线到仓价为 3,400 美元，等待每天加收 75 美元；改线送到同一仓库为 3,550 美元，假设没有额外等待费。等两天，两种方案费用相同；等满三天，改线便宜 75 美元。',
    delayCaveat:'这只是费用比较，不是订舱建议。改线前，先确认承运方能否在拟定日期接收这票货、等待费由谁承担，以及保单条款怎么写。没有凭证的事项标为未确认，不要默认延误有保险赔付。',
    reviewHeading:'想比较你手上的两份报价？',
    reviewPrompt:'我按同一个交货范围核对两份报价，给你一页说明：已包含哪些费用、还有哪些没确认、订舱前要问什么。费用另询。首次联系只需发脱敏摘要：起运和到达城市、两份报价金额和已包含的费用。请勿发送附件或敏感信息。',
    reviewAction:'发邮件，请我核对两份报价', opensEmail:'打开邮件应用',
    next:'下一个案例：能否证明渡轮延迟出发的原因？', data:'查看固定示例数据（JSON）'
  }
};

const money = amount => amount === null ? '—' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(amount);

export function shipmentDecisionCardHtml(origin, lang, e) {
  const locale = lang === 'zh-Hans' ? 'zh-Hans' : 'en';
  const t = COPY[locale];
  const data = shipmentDecisionCardReplay();
  const [before, after] = data.scenarios;
  const link = origin + SHIPMENT_CARD_PATH;
  const reviewHref = 'mailto:' + SUPPORT_CONTACT_EMAIL + '?subject=' + encodeURIComponent('Shipment quote review | Agenda');
  const title = locale === 'en'
    ? 'Compare China to Kazakhstan freight quotes: terminal vs Almaty warehouse | Agenda Intelligence'
    : '中国到哈萨克斯坦运费报价怎么比？到站与到仓费用核对 | Agenda Intelligence';
  const canonical = link + (locale === 'en' ? '' : '?lang=zh-Hans');
  const article = {'@context':'https://schema.org','@type':'Article',headline:t.headline,description:t.meta,url:canonical,mainEntityOfPage:canonical,inLanguage:locale,dateModified:'2026-12-23',author:{'@type':'Person',name:'Vassiliy Lakhonin',url:origin+'/work-with-vassiliy'}};
  const badge = state => '<span class="badge ' + state + '" data-status="' + state + '">' + e(t.labels[state]) + '</span>';
  const cost = (sum, state = sum === null ? 'missing' : 'confirmed') => money(sum) + ' ' + badge(state);
  const row = (label, left, right) => '<tr><th scope="row">' + e(label) + '</th><td>' + left + '</td><td>' + right + '</td></tr>';
  const langLink = (key, label, href) => '<a data-shipment-language hreflang="' + key + '" lang="' + key + '" href="' + e(href) + '"' + (locale === key ? ' aria-current="page"' : '') + '>' + label + '</a>';
  return '<!doctype html><html lang="' + locale + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + e(title) + '</title><meta name="description" content="' + e(t.meta) + '">' +
    '<link rel="canonical" href="' + e(canonical) + '"><link rel="alternate" hreflang="en" href="' + e(link) + '"><link rel="alternate" hreflang="zh-Hans" href="' + e(link + '?lang=zh-Hans') + '">' +
    '<script type="application/ld+json">' + JSON.stringify(article).replace(/</g,'\\u003c') + '</script>' +
    '<style>' + agendaEditorialCss + agendaNavCss +
    'section{margin:1.4rem 0}.language{display:flex;gap:1rem;flex-wrap:wrap}.language a[aria-current]{font-weight:750}.limits{padding:.75rem;background:#f1f5f3;border-left:3px solid #205a4c}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{text-align:left;vertical-align:top;padding:.55rem .4rem;border-bottom:1px solid #d9e5df;overflow-wrap:anywhere}caption{text-align:left;font-weight:750}.badge{display:inline-block;border:1px solid #bccfc5;border-radius:.3rem;padding:.02rem .25rem;color:#1c4940}.estimated{color:#674a14;border-color:#ecdabc}.missing{color:#802d24;border-color:#eed5d1}a{color:#205a4c;text-underline-offset:.2em}a:focus-visible{outline:3px solid #205a4c;outline-offset:3px}</style></head>' +
    '<body class="agenda-editorial" data-portfolio-page="shipment"><div lang="en">' + agendaNavHtml('projects') + '</div><main id="main-content"><header><p class="agenda-kicker">' + e(t.label) + '</p>' +
    '<p class="language">' + langLink('zh-Hans','中文 · 发货方',SHIPMENT_CARD_PATH+'?lang=zh-Hans') + langLink('en','English · Consignee',SHIPMENT_CARD_PATH) + '</p>' +
    '<h1>' + e(t.headline) + '</h1><p>' + e(t.byline) + ' <a rel="author" href="/work-with-vassiliy"' + (locale === 'zh-Hans' ? ' lang="en" hreflang="en"' : '') + '>Vassiliy Lakhonin</a> · ' + e(t.updated) + ' <time datetime="2026-12-23">' + e(t.dateLabel) + '</time></p></header>' +
    '<section id="china-kazakhstan-quote-check"><h2>' + e(t.kzHeading) + '</h2><p>' + e(t.kzIntro) + '</p><p>' + e(t.kzResult) + '</p><ul>' +
    t.kzChecks.map(item => '<li>' + e(item) + '</li>').join('') + '</ul><p><a href="#shipment-review">' + e(t.reviewAction) + '</a></p></section>' +
    '<section aria-labelledby="historical-benchmark-scope"><h2 id="historical-benchmark-scope">' + e(t.benchmarkTitle) + '</h2><p>' + e(t.benchmarkIntro) + '</p><ul>' +
    data.historical_benchmark_scope.map((item,index) => '<li><strong>' + e(item.status) + '</strong> — ' + e(t.benchmarkCases[index]) + ' (<a href="' + e(item.benchmark.source.reference) + '">' + e(t.benchmarkSource) + '</a>)</li>').join('') +
    '</ul><p class="limits">' + e(t.benchmarkNotice) + '</p><p><a href="' + SHIPMENT_CARD_PATH + '.json">' + e(t.data) + '</a></p></section>' +
    '<section aria-labelledby="china-europe-example"><h2 id="china-europe-example">' + e(t.europeHeading) + '</h2><p>' + e(t.role) + ' · <code>' + data.shipment_id + ' · ' + data.origin_id + ' → ' + data.warehouse_id + '</code></p><p>' + e(t.intro) + '</p><p>' + e(t.fixedScope) + '</p><p class="limits">' + e(t.limits) + '</p></section>' +
    '<section class="table-scroll"><table><caption>' + e(t.scope) + '</caption><thead><tr><th scope="col">' + e(t.quote) + '</th><th scope="col">' + e(t.scope) + '</th><th scope="col">' + e(t.base) + ' (USD)</th></tr></thead>' +
    '<tbody>' + row('A',e(t.terminal),cost(data.quotes.A.base.usd)) + row('B',e(t.warehouse) + ' <code>' + data.warehouse_id + '</code>',cost(data.quotes.B.base.usd)) + '</tbody></table></section>' +
    '<section class="table-scroll"><table><caption>' + e(t.decision) + '</caption><thead><tr><th scope="col">' + e(t.quote) + '</th><th scope="col">' + e(t.before) + '</th><th scope="col">' + e(t.after) + '</th></tr></thead>' +
    '<tbody>' + row(t.last,cost(before.quote_a_last_mile.usd),cost(after.quote_a_last_mile.usd)) +
    row(t.at,cost(before.quote_a_warehouse_total_usd),cost(after.quote_a_warehouse_total_usd)) +
    row(t.bt,cost(before.quote_b_warehouse_total_usd),cost(after.quote_b_warehouse_total_usd)) +
    row(t.decision,e(t.noRank),'<strong>' + e(t.lower(after)) + '</strong>') + '</tbody></table></section>' +
    '<section><h2>' + e(t.receiving) + '</h2><ul><li>' + e(t.eta) + ': <strong>' + data.receiving.estimated_arrival.time + '</strong> ' + badge('estimated') + '</li>' +
    '<li>' + e(t.slot) + ': <strong>' + data.receiving.receiving_slot.time + '</strong> ' + badge('confirmed') + '</li></ul><p>' + e(t.times) + '</p></section>' +
    '<section aria-labelledby="delay-cost"><h2 id="delay-cost">' + e(t.delayHeading) + '</h2><p>' + e(t.delayExample) + '</p><p>' + e(t.delayCaveat) + '</p></section>' +
    '<section aria-labelledby="shipment-review"><h2 id="shipment-review">' + e(t.reviewHeading) + '</h2><p>' + e(t.reviewPrompt) + '</p>' +
    '<p><a data-portfolio-action="shipment_review_email_click" href="' + e(reviewHref) + '">' + e(t.reviewAction) + '</a> <small>(' + e(t.opensEmail) + ')</small></p></section>' +
    '<p><a href="/research/kazakhstan-china-border-crossing-times#route-brief" hreflang="en">' + e(t.related) + '</a></p>' +
    '<p><a href="' + KURYK_DELAY_PATH + '"' + (locale === 'zh-Hans' ? ' hreflang="en"' : '') + '>' + e(t.next) + '</a></p><p><a href="' + SHIPMENT_CARD_PATH + '.json">' + e(t.data) + '</a></p></main><script src="' + PORTFOLIO_SCRIPT + '" defer></script></body></html>';
}
