export const PORTFOLIO_SCRIPT = '/work-with-vassiliy/analytics.js';
export const PORTFOLIO_EVENT = '/work-with-vassiliy/event';
const CHANNELS = ['linkedin', 'github', 'google', 'bing', 'chatgpt', 'claude', 'gemini', 'perplexity', 'agenstry', 'agenda', 'other', 'unknown'];
const ACTIONS = ['page_view', 'aktau_case', 'carec_case', 'mointy_case', 'ecmr_case', 'cim_smgs_case', 'corridor_demo', 'corridor_card', 'contact_section', 'email_research', 'email_freight', 'email_contact', 'copper_case_view', 'copper_download_click', 'mointy_case_view', 'mointy_contact_click'];
const ENTRY = ['research', 'freight', 'contact', 'page', 'copper', 'mointy'];

export const portfolioScript = `(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.webdriver) return;
  const channels = ${JSON.stringify(CHANNELS)};
  const tags = new URLSearchParams(location.search);
  const page = document.body?.dataset?.portfolioPage;
  const isCopper = page === 'copper';
  const isMointy = page === 'mointy';
  const entry = isCopper || isMointy ? page : ({'#central-asia-research':'research','#freight-handoff-review':'freight','#contact':'contact'})[location.hash] || 'page';
  let source = tags.get('src');
  if (!channels.includes(source) || ['unknown','other'].includes(source)) {
    source = 'unknown';
    if (document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.toLowerCase();
        const from = d => host === d || host.endsWith('.' + d);
        const table = {linkedin:['linkedin.com','lnkd.in'],github:['github.com'],google:['google.com','google.kz'],
          bing:['bing.com'],chatgpt:['chatgpt.com','chat.openai.com'],claude:['claude.ai'],gemini:['gemini.google.com'],
          perplexity:['perplexity.ai'],agenstry:['agenstry.com'],agenda:['agendamcp.dpdns.org']};
        source = Object.keys(table).find(k => table[k].some(from)) || 'other';
        if (from('gemini.google.com')) source = 'gemini';
      } catch {}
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
  const countView = () => { if (document.visibilityState === 'visible') emit(isCopper ? 'copper_case_view' : isMointy ? 'mointy_case_view' : 'page_view'); };
  document.addEventListener('visibilitychange', countView);
  countView();
  const countClick = e => {
    if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return;
    const action = e.target.closest?.('a[data-portfolio-action]')?.dataset.portfolioAction;
    if (action && (isCopper ? action === 'copper_download_click' : isMointy ? action === 'mointy_contact_click' :
      !['copper_download_click', 'mointy_contact_click'].includes(action))) emit(action);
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
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== 3 ||
        !ACTIONS.includes(data.action) || !CHANNELS.includes(data.source) || !ENTRY.includes(data.entry)) return empty(400);
    const {action,source,entry} = data;
    if ((action === 'copper_case_view' || action === 'copper_download_click') !== (entry === 'copper')) return empty(400);
    if ((action === 'mointy_case_view' || action === 'mointy_contact_click') !== (entry === 'mointy')) return empty(400);
    log({event:'agenda_portfolio_engagement', event_version:1, action, source, entry});
    return empty(204);
  } catch { return empty(400); }
}
