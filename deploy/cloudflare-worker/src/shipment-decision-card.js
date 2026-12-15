import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { KURYK_DELAY_PATH } from './kuryk-alat-delay-case.js';

export const SHIPMENT_CARD_PATH = '/research/shipment-decision-card';
export const SHIPMENT_CARD_TITLE = 'Shipment decision card: compare quotes to the same warehouse';
export const SHIPMENT_CARD_DESCRIPTION = 'One synthetic shipment, two languages: compare quotes to the same warehouse, separate ETA from the receiving slot, and see when evidence is missing.';

const A_BASE = 3100;
const A_LAST_MILE = 450;
const B_WAREHOUSE = 3400;
const WAREHOUSE = 'EU-WH-01';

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
    next_worked_example: KURYK_DELAY_PATH
  };
}

const COPY = {
  en: {
    role:'Consignee view', label:'Worked example · Synthetic shipment',
    headline:'Which quote is cheaper to the same warehouse?',
    intro:'Two freight quotes, one delivery point. Review the missing charges and check when the warehouse can actually receive the cargo.',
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
    next:'Next example: Can we prove why a ferry departed late?', data:'Read the fixed synthetic data (JSON)'
  },
  'zh-Hans': {
    role:'发货方视图', label:'案例演示 · 虚构货运数据',
    headline:'送到同一个仓库，哪份报价更便宜？',
    intro:'两份运费报价，先按同一个交货点比较。核对缺少的费用，再确认仓库什么时候能收货。',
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
  const title = t.headline + ' | Agenda Intelligence';
  const badge = state => '<span class="badge ' + state + '" data-status="' + state + '">' + e(t.labels[state]) + '</span>';
  const cost = (sum, state = sum === null ? 'missing' : 'confirmed') => money(sum) + ' ' + badge(state);
  const row = (label, left, right) => '<tr><th scope="row">' + e(label) + '</th><td>' + left + '</td><td>' + right + '</td></tr>';
  const langLink = (key, label, href) => '<a hreflang="' + key + '" lang="' + key + '" href="' + href + '"' + (locale === key ? ' aria-current="page"' : '') + '>' + label + '</a>';
  return '<!doctype html><html lang="' + locale + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + e(title) + '</title><meta name="description" content="' + e(t.intro) + '">' +
    '<link rel="canonical" href="' + e(link + (locale === 'en' ? '' : '?lang=zh-Hans')) + '"><link rel="alternate" hreflang="en" href="' + e(link) + '"><link rel="alternate" hreflang="zh-Hans" href="' + e(link + '?lang=zh-Hans') + '">' +
    '<style>' + agendaEditorialCss + agendaNavCss +
    'section{margin:1.4rem 0}.language{display:flex;gap:1rem;flex-wrap:wrap}.language a[aria-current]{font-weight:750}.limits{padding:.75rem;background:#f1f5f3;border-left:3px solid #205a4c}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{text-align:left;vertical-align:top;padding:.55rem .4rem;border-bottom:1px solid #d9e5df;overflow-wrap:anywhere}caption{text-align:left;font-weight:750}.badge{display:inline-block;border:1px solid #bccfc5;border-radius:.3rem;padding:.02rem .25rem;color:#1c4940}.estimated{color:#674a14;border-color:#ecdabc}.missing{color:#802d24;border-color:#eed5d1}a{color:#205a4c;text-underline-offset:.2em}a:focus-visible{outline:3px solid #205a4c;outline-offset:3px}</style></head>' +
    '<body class="agenda-editorial"><div lang="en">' + agendaNavHtml('projects') + '</div><main id="main-content"><header><p class="agenda-kicker">' + e(t.label) + '</p>' +
    '<p class="language">' + langLink('zh-Hans','中文 · 发货方',SHIPMENT_CARD_PATH+'?lang=zh-Hans') + langLink('en','English · Consignee',SHIPMENT_CARD_PATH) + '</p>' +
    '<h1>' + e(t.headline) + '</h1><p>' + e(t.role) + ' · <code>' + data.shipment_id + ' · ' + data.origin_id + ' → ' + data.warehouse_id + '</code></p><p>' + e(t.intro) + '</p><p>' + e(t.fixedScope) + '</p><p class="limits">' + e(t.limits) + '</p></header>' +
    '<section class="table-scroll"><table><caption>' + e(t.scope) + '</caption><thead><tr><th scope="col">' + e(t.quote) + '</th><th scope="col">' + e(t.scope) + '</th><th scope="col">' + e(t.base) + ' (USD)</th></tr></thead>' +
    '<tbody>' + row('A',e(t.terminal),cost(data.quotes.A.base.usd)) + row('B',e(t.warehouse) + ' <code>' + data.warehouse_id + '</code>',cost(data.quotes.B.base.usd)) + '</tbody></table></section>' +
    '<section class="table-scroll"><table><caption>' + e(t.decision) + '</caption><thead><tr><th scope="col">' + e(t.quote) + '</th><th scope="col">' + e(t.before) + '</th><th scope="col">' + e(t.after) + '</th></tr></thead>' +
    '<tbody>' + row(t.last,cost(before.quote_a_last_mile.usd),cost(after.quote_a_last_mile.usd)) +
    row(t.at,cost(before.quote_a_warehouse_total_usd),cost(after.quote_a_warehouse_total_usd)) +
    row(t.bt,cost(before.quote_b_warehouse_total_usd),cost(after.quote_b_warehouse_total_usd)) +
    row(t.decision,e(t.noRank),'<strong>' + e(t.lower(after)) + '</strong>') + '</tbody></table></section>' +
    '<section><h2>' + e(t.receiving) + '</h2><ul><li>' + e(t.eta) + ': <strong>' + data.receiving.estimated_arrival.time + '</strong> ' + badge('estimated') + '</li>' +
    '<li>' + e(t.slot) + ': <strong>' + data.receiving.receiving_slot.time + '</strong> ' + badge('confirmed') + '</li></ul><p>' + e(t.times) + '</p></section>' +
    '<p><a href="' + KURYK_DELAY_PATH + '"' + (locale === 'zh-Hans' ? ' hreflang="en"' : '') + '>' + e(t.next) + '</a></p><p><a href="' + SHIPMENT_CARD_PATH + '.json">' + e(t.data) + '</a></p></main></body></html>';
}
