export const PORTFOLIO_SCRIPT = '/work-with-vassiliy/analytics.js';
export const PORTFOLIO_EVENT = '/work-with-vassiliy/event';
// npm_proxy and vizier_worker are explicit link tags only, not verified callers.
const CHANNELS = ['linkedin', 'youtube', 'github', 'google', 'bing', 'chatgpt', 'claude', 'gemini', 'perplexity', 'agenstry', 'agenda', 'mcp_provider', 'npm_proxy', 'vizier_worker', 'other', 'unknown'];
const PORTFOLIO_ACTIONS = ['page_view', 'aktau_case', 'carec_case', 'mointy_case', 'ecmr_case', 'cim_smgs_case', 'corridor_demo', 'corridor_card', 'contact_section', 'email_research', 'email_freight', 'email_contact', 'email_mcp_review', 'email_recurring_review', 'email_programme_mel', 'email_donor_review', 'email_sanctions_review', 'email_bank_review'];
const PORTFOLIO_ENTRIES = ['research', 'freight', 'contact', 'page', 'packages', 'mcp_review', 'recurring_review', 'programme_mel', 'donor_review', 'sanctions_review', 'bank_review'];
// Case entries are separate from outgoing portfolio-to-case clicks.
const CONTACT_FUNNEL = ['copper', 'ecmr', 'aktau'];
const CASE_ACTIONS = {
  copper: ['copper_case_view', 'copper_download_click', 'copper_contact_click', 'copper_contact_visible', 'copper_review_email_click'],
  mointy: ['mointy_case_view', 'mointy_contact_click'],
  ecmr: ['ecmr_case_view', 'ecmr_contact_click', 'ecmr_replay_open_click', 'ecmr_replay_result_displayed', 'ecmr_contact_visible', 'ecmr_review_email_click'],
  shipment: ['shipment_case_view', 'shipment_review_email_click'],
  aktau: ['aktau_case_view', 'aktau_contact_click', 'aktau_contact_visible']
};
const TEST_SOURCE = 'owner_test';
const LINKEDIN_CASE_SOURCE = 'linkedin_ecmr_review';
const LINKEDIN_CASE_CAMPAIGN = 'ecmr_review_2026_12';
const knownPortfolioSource = (source, entry) => CHANNELS.includes(source) || (source === LINKEDIN_CASE_SOURCE && entry === 'ecmr');
// The private rollup also keeps its source dimension bounded to these categories.
export const normalizePortfolioSource = (source, entry) => knownPortfolioSource(source, entry) ? source : 'unknown';

export const portfolioScript = `(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.webdriver) return;
  const channels = ${JSON.stringify(CHANNELS)};
  const tags = new URLSearchParams(location.search);
  const page = document.body?.dataset?.portfolioPage;
  const caseActions = ${JSON.stringify(CASE_ACTIONS)};
  const actions = Object.hasOwn(caseActions, page) ? caseActions[page] : null;
  const entry = actions ? page : ({'#central-asia-research':'research','#freight-handoff-review':'freight','#contact':'contact','#review-packages':'packages','#mcp-a2a-review':'mcp_review','#recurring-research-review':'recurring_review','#programme-mel':'programme_mel','#donor-report-qa':'donor_review','#sanctions-feed-assurance':'sanctions_review','#bank-agent-readiness':'bank_review'})[location.hash] || 'page';
  const contactAction = page + '_contact_click';
  const contactVisible = page + '_contact_visible';
  const hasContactFunnel = ${JSON.stringify(CONTACT_FUNNEL)}.includes(page);
  const taggedSource = value => channels.includes(value) && value !== 'unknown' && value !== 'other';
  let source = [tags.get('src'), tags.get('utm_source')].find(taggedSource);
  if (!source) {
    source = 'unknown';
    if (document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.toLowerCase();
        const from = d => host === d || host.endsWith('.' + d);
        const table = {linkedin:['linkedin.com','lnkd.in'],youtube:['youtube.com','youtu.be'],github:['github.com'],google:['google.com','google.kz'],
          bing:['bing.com'],chatgpt:['chatgpt.com','chat.openai.com'],claude:['claude.ai'],gemini:['gemini.google.com'],
          perplexity:['perplexity.ai'],agenstry:['agenstry.com'],agenda:['agendamcp.dpdns.org']};
        source = Object.keys(table).find(k => table[k].some(from)) || 'other';
        if (from('gemini.google.com')) source = 'gemini';
      } catch {}
    }
  }
  if (page === 'ecmr' && tags.get('utm_source') === 'linkedin'
    && tags.get('utm_campaign') === ${JSON.stringify(LINKEDIN_CASE_CAMPAIGN)}) source = ${JSON.stringify(LINKEDIN_CASE_SOURCE)};
  if (tags.get('owner_test') === '1') source = ${JSON.stringify(TEST_SOURCE)};
  if (page === 'shipment' && source === ${JSON.stringify(TEST_SOURCE)}) {
    for (const link of document.querySelectorAll?.('[data-shipment-language]') || []) {
      const href = new URL(link.href);
      if (href.origin !== location.origin) continue;
      href.searchParams.set('owner_test', '1');
      link.href = href.toString();
    }
  }
  const seen = new Set();
  const emit = action => {
    if (seen.has(action)) return;
    seen.add(action);
    fetch('${PORTFOLIO_EVENT}', {method:'POST', mode:'same-origin', credentials:'omit',
      cache:'no-store', referrerPolicy:'origin', keepalive:true, headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action,source,entry})}).catch(() => {});
  };
  let contactObserver;
  const monitorContact = () => {
    contactObserver?.disconnect();
    if (!hasContactFunnel || seen.has(contactVisible) || document.visibilityState !== 'visible'
      || typeof IntersectionObserver !== 'function') return;
    const links = document.querySelectorAll('a[data-portfolio-action="' + contactAction + '"]');
    if (!links.length) return;
    const observer = new IntersectionObserver(entries => {
      if (contactObserver !== observer || document.visibilityState !== 'visible') return;
      if (!entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.5
        && e.intersectionRect.width > 0 && e.intersectionRect.height > 0)) return;
      emit(contactVisible);
      observer.disconnect();
    }, {threshold:0.5});
    contactObserver = observer;
    for (const link of links) observer.observe(link);
  };
  const countView = () => {
    if (document.visibilityState === 'visible') emit(actions?.[0] || 'page_view');
    monitorContact();
  };
  document.addEventListener('visibilitychange', countView);
  countView();
  // Count the replay activation and the opened saved result separately. Opening
  // the native disclosure is not a new run of the validator.
  const replay = page === 'ecmr' ? document.getElementById?.('ecmr-synthetic-replay') : null;
  let replayRequested = false;
  replay?.addEventListener('toggle', () => {
    if (replayRequested && replay.open && document.visibilityState === 'visible') emit(actions[3]);
    replayRequested = false;
  });
  const countClick = e => {
    if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return;
    if (e.type === 'click' && replay && !replay.open && e.target.closest?.('summary')?.parentElement === replay) {
      replayRequested = true;
      emit(actions[2]);
    }
    const action = e.target.closest?.('a[data-portfolio-action]')?.dataset.portfolioAction;
    if (action && (actions ? (action === actions[1] || (hasContactFunnel && action === contactAction) || (action === page + '_review_email_click' && actions.includes(action))) : ${JSON.stringify(PORTFOLIO_ACTIONS.slice(1))}.includes(action))) emit(action);
  };
  document.addEventListener('click', countClick);
  document.addEventListener('auxclick', countClick);
})();`;

const empty = (status, extra = {}) => new Response(null, {status, headers: {'cache-control':'no-store', ...extra}});

export async function recordPortfolioEvent(request, origin, log = event => console.log(event)) {
  if (request.method !== 'POST') return empty(405, {allow:'POST'});
  if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') !== 'same-origin') return empty(403);
  if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return empty(204);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return empty(415);
  const limit = 192;
  if (!request.body || Number(request.headers.get('content-length')) > limit) return empty(400);
  const reader = request.body.getReader();
  let size = 0;
  const buffer = new Uint8Array(limit);
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) { await reader.cancel(); return empty(400); }
      buffer.set(value, size);
      size += value.byteLength;
    }
    const data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(buffer.subarray(0,size)));
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 3) return empty(400);
    const {action,source,entry} = data;
    if (typeof entry !== 'string' || (!knownPortfolioSource(source, entry) && source !== TEST_SOURCE)) return empty(400);
    const valid = Object.hasOwn(CASE_ACTIONS, entry) ? CASE_ACTIONS[entry].includes(action)
      : PORTFOLIO_ENTRIES.includes(entry) && PORTFOLIO_ACTIONS.includes(action);
    if (!valid) return empty(400);
    const event = source === TEST_SOURCE ? 'agenda_portfolio_engagement_test' : 'agenda_portfolio_engagement';
    log({event, event_version:1, action, source, entry});
    return empty(204);
  } catch { return empty(400); }
}
