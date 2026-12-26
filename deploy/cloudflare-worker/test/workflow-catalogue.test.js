import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';

const root = 'https://agendamcp.dpdns.org';
const path = '/workflow-catalogue';
const marketplace = 'https://automationworkflows.io/product/';
const expected = [
  ['agent-payment-evidence-assurance-kit-core', 49],
  ['agent-payment-evidence-assurance-kit-team', 149],
  ['llm-bill-leak-finder-offline-n8n-cost-reconciliation', 79],
  ['agent-effect-guard-n8n-ledger-reconciliation', 19],
  ['ai-email-reply-evidence-guard-n8n-draft-preflight', 15],
  ['freight-quote-truth-check-n8n-quote-audit', 29],
  ['tender-evidence-gate-n8n-bid-document-audit', 39],
];
const get = (p = path, options = {}, host = root, env = {}) =>
  handleRequest(new Request(host + p, options), env);

test('catalogue presents seven actual public marketplace destinations and prices, not downloads', async () => {
  const response = await get();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/html/);
  assert.match(response.headers.get('content-security-policy'), /connect-src 'none'; form-action 'none'/);
  const html = await response.text();
  const articles = [...html.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)].map(match => match[1]);
  assert.equal(articles.length, 7);
  for (const [i, [slug, amount]] of expected.entries()) {
    assert.ok(articles[i].includes(`href="${marketplace}${slug}"`), slug);
    assert.ok(articles[i].includes(`class="price">$${amount} <span>USD</span>`), slug);
    assert.match(articles[i], /<dt>Bring<\/dt>[\s\S]*<dt>Get<\/dt>[\s\S]*<dt>Synthetic example<\/dt>[\s\S]*<dt>Limit<\/dt>/);
  }
  assert.equal([...html.matchAll(/href="https:\/\/automationworkflows\.io\/product\//g)].length, 7);
  assert.match(html, /https:\/\/automationworkflows\.io\/seller\/vassiliy-lakhonin/);
  assert.match(html, /before any applicable marketplace or payment-provider fees and taxes/);
  assert.match(html, /Purchase and fulfilment happen there, not in Agenda Intelligence/);
  assert.match(html, /test results are local synthetic checks, not customer results, a certification or a guarantee of savings/);
  assert.match(html, /not proof of overcharging/);
  assert.doesNotMatch(html, /drive\.google\.com|docs\.google\.com|<form\b|\bdownload=|paywall|walletconnect/i);
  const [block] = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(block);
  assert.doesNotMatch(html.replace(block[0], ''), /<script\b|<iframe\b/);
  const data = JSON.parse(block[1]);
  assert.equal(data['@type'], 'CollectionPage');
  assert.equal(data.url, root + path);
  const items = data.mainEntity.itemListElement;
  assert.deepEqual(items.map(({item}) => [item.offers.url, item.offers.price, item.offers.priceCurrency]),
    expected.map(([slug, amount]) => [marketplace + slug, amount, 'USD']));
  assert.equal(new Set(items.map(({item}) => item.url)).size, 7);
  assert.doesNotMatch(block[0], /aggregateRating|reviewRating|reviewCount|ratingValue/);
});

test('canonical browser, crawler and machine-request HTML are identical', async () => {
  const variants = [
    {accept:'text/html','user-agent':'Mozilla/5.0'},
    {accept:'*/*','user-agent':'Googlebot'},
    {accept:'*/*','user-agent':'Google-InspectionTool'},
    {accept:'*/*','user-agent':'OAI-SearchBot'},
    {accept:'application/json','user-agent':'curl'},
  ];
  const pages = await Promise.all(variants.map(headers => get(path,{headers})));
  assert.ok(pages.every(r => r.status === 200 && r.headers.get('content-type').startsWith('text/html')));
  const html = await Promise.all(pages.map(r => r.text()));
  assert.ok(html.every(t => t === html[0]));
  assert.ok(html[0].includes(`rel="canonical" href="${root}${path}"`));
  assert.match(html[0], /<meta name="description" content="[^"]+"/);
  assert.match(html[0], /<meta name="viewport" content="width=device-width,initial-scale=1"/);
  assert.match(html[0], /<main id="main-content">/);
  assert.equal((await get(path,{method:'HEAD'})).status, 200);
  assert.equal(await (await get(path,{method:'HEAD'})).text(), '');
  assert.equal((await get(path,{method:'POST'})).headers.get('allow'),'GET, HEAD');
  const redirect = await get(path + '/?source=example');
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get('location'),root+path+'?source=example');
  const specialist = 'https://output-verification.agendamcp.dpdns.org';
  assert.equal((await get(path,{},specialist,{AGENT_PROFILE:'agent_output_verification'})).status,404);
});

test('root home, overview, project directory, guide and sitemap connect catalogue without advertising to specialist sitemap', async () => {
  for (const page of ['/', '/overview', '/project-directory']) {
    const html = await (await get(page,{headers:{accept:'text/html'}})).text();
    assert.ok(html.includes(`href="${root}${path}"`),page);
  }
  const llms = await (await get('/llms.txt')).text();
  assert.ok(llms.includes(root+path));
  const xml = await (await get('/sitemap.xml')).text();
  assert.ok(xml.includes(`<loc>${root}${path}</loc>`));
  assert.equal(xml.split(root+path).length,2);
  const specialist = 'https://output-verification.agendamcp.dpdns.org';
  const specialistXml = await (await get('/sitemap.xml',{},specialist,{AGENT_PROFILE:'agent_output_verification'})).text();
  assert.doesNotMatch(specialistXml,/workflow-catalogue/);
});
