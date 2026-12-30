import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRequest } from '../src/index.js';
import { handleResearch } from "../src/research-http.js";
import { PUBLIC_PROJECT_GROUPS } from '../src/web-discovery.js';
import { PUBLIC_RESEARCH_CASES } from '../src/public-research-cases.js';

const root = 'https://agendamcp.dpdns.org';
const specialist = 'https://output-verification.agendamcp.dpdns.org';
const get = (origin, path, method = 'GET') =>
  handleRequest(new Request(origin + path, {method, headers:{accept:'text/html'}}), origin === specialist ? {AGENT_PROFILE:'agent_output_verification'} : {});

test('project directory has crawlable links and no interactions or scripts to discover them', async () => {
  const response = await get(root,'/project-directory');
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/^text\/html/);
  const html = await response.text();
  assert.ok(html.includes(`rel="canonical" href="${root}/project-directory"`));
  assert.ok(html.includes('href="/work-with-vassiliy#contact"'));
  // Non-executable JSON-LD is descriptive only; the links stay in the HTML.
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1);
  const collection = JSON.parse(blocks[0][1]);
  assert.equal(collection['@type'], 'CollectionPage');
  assert.equal(collection.url, root + '/project-directory');
  assert.equal(collection.mainEntity['@type'], 'ItemList');
  assert.deepEqual(collection.mainEntity.itemListElement, PUBLIC_RESEARCH_CASES.map(({path,title,description},index) => ({
    '@type':'ListItem',position:index+1,item:{'@type':'WebPage',url:root+path,name:title,description},
  })));
  assert.doesNotMatch(html.replace(blocks[0][0], ''),/<(?:form|script)\b/i);
  assert.match(html, /<a class="skip" href="#main-content">Skip to content<\/a>[\s\S]*<main id="main-content">/);
  const aiChecks = html.match(/<section><h2>AI output and approval checks<\/h2>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(aiChecks);
  assert.ok(aiChecks.includes('href="https://huggingface.co/spaces/vassiliylakhonin/ai-agent-evidence-lab"'));
  assert.ok(aiChecks.includes('href="https://huggingface.co/datasets/vassiliylakhonin/ai-evidence-evaluation-fixtures"'));
  assert.match(aiChecks, /24 synthetic regression fixtures\. No live evaluations or agent actions\./);
  const paths = PUBLIC_PROJECT_GROUPS.flatMap(([,group]) => group.map(([,url]) => url));
  assert.equal(new Set(paths).size,paths.length);
  for (const path of paths) assert.ok(html.includes(`href="${path}"`),path);
  assert.equal(await (await get(root,'/project-directory','HEAD')).text(),'');
  assert.equal((await get(root,'/project-directory/?a=b')).headers.get('location'),root+'/project-directory?a=b');
  assert.equal((await get(specialist,'/project-directory')).status,404);
});

test('the research heading stays correct as the case registry grows', async () => {
  const html = await (await get(root,'/project-directory')).text();
  const section = html.match(/<section aria-labelledby="featured-cases">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section);
  assert.match(section, /<h2 id="featured-cases">Published research cases<\/h2>/);
  assert.deepEqual(Array.from(section.matchAll(/<h3><a href="([^"]+)">/g), match => match[1]),
    PUBLIC_RESEARCH_CASES.map(({path}) => path));
});

test('search discovery connects public project pages without changing general robots policy', async () => {
  for(const host of [root,specialist]){
    const pages= await Promise.all(['/', '/llms.txt','/robots.txt'].map(path=>get(host,path)));
    const [home,llms,robots]=await Promise.all(pages.map(response=>response.text()));
    assert.ok(home.includes(root+'/project-directory'));
    assert.ok(home.includes(root+'/work-with-vassiliy'));
    assert.ok(llms.includes(root+'/project-directory'));
    assert.ok(llms.includes(root+'/work-with-vassiliy'));
    assert.ok(robots.includes('User-agent: OAI-SearchBot\nAllow: /'));
    assert.ok(robots.includes('User-agent: Claude-SearchBot\nAllow: /'));
    assert.ok(robots.includes('User-agent: Claude-User\nAllow: /'));
    assert.ok(robots.includes('Content-Signal: ai-train=no, search=yes, ai-input=yes'));
  }
  const xml = await (await get(root,'/sitemap.xml')).text();
  for(const path of ['/project-directory','/trust','/terms','/privacy']) assert.ok(xml.includes(`<loc>${root}${path}</loc>`));
  assert.ok(!(await (await get(specialist,'/sitemap.xml')).text()).includes('/project-directory'));
});

test('Agenda explicitly allows ExaSearchBot without changing the existing crawl policy or other hosts', async () => {
  const knownGroups = ['*', 'GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot'];
  const signal = 'Content-Signal: ai-train=no, search=yes, ai-input=yes';
  for (const host of [root, specialist]) {
    const response = await get(host, '/robots.txt');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/plain/);
    const oldGroups = knownGroups.map(bot => `User-agent: ${bot}\nAllow: /${bot === '*' ? '\n' + signal : ''}\n\n`).join('');
    const exaGroup = host === root ? `User-agent: ExaSearchBot\nAllow: /\n${signal}\n\n` : '';
    const tail = `Agentmap: ${host}/.well-known/ai-catalog.json\nSitemap: ${host}/sitemap.xml`;
    assert.equal(await response.text(), oldGroups + exaGroup + tail);
    const head = await get(host, '/robots.txt', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  }
  // These user-agent strings exercise only ordinary public document access;
  // they do not establish real Exa identity or bypass any access controls.
  for (const bot of ['ExaUser', 'ExaSearchBot']) {
    for (const path of ['/', '/selected-work', '/project-directory']) {
      const response = await handleRequest(new Request(root + path, {
        headers: { accept: 'text/html', 'user-agent': `Mozilla/5.0 (compatible; ${bot}/1.0)` }
      }));
      assert.equal(response.status, 200, bot + ' ' + path);
      assert.match(response.headers.get('content-type'), /^text\/html/);
      assert.match(await response.text(), /<main[\s>]/i);
    }
    const denied = await handleRequest(new Request(root + '/stats', {
      headers: { 'user-agent': `Mozilla/5.0 (compatible; ${bot}/1.0)` }
    }), { STATS_TOKEN: 'synthetic-token' });
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('cache-control'), 'no-store');
  }
});

test('indexable document workspaces use their root canonicals, legal pages use their serving host', async () => {
  for(const path of ['/supplier-desk','/document-archive','/archive-review','/supplier-review']){
    for(const host of [root,specialist]){
      const response=await get(host,path);
      const html=await response.text();
      assert.equal(response.status,200);
      assert.ok(html.includes(`rel="canonical" href="${root}${path}"`),path);
      assert.match(html,/<meta name="description" content="[^"]+/i);
    }
  }
  for(const path of ['/trust','/terms','/privacy']){
    for(const host of [root,specialist]){
      const html=await (await get(host,path)).text();
      assert.ok(html.includes(`rel="canonical" href="${host}${path}"`),path);
      assert.match(html,/<meta name="description" content="[^"]+/i);
    }
  }
});


test('public example and research have their own canonical URLs without indexing user exports', async () => {
  const research = await handleResearch(new Request(root + '/research'), {RESEARCH_ENABLED:'1'});
  assert.equal(research.status,200);
  assert.ok((await research.text()).includes('href="'+root+'/research"'));
  const example = await get(root,'/sample-dossier.html');
  assert.ok((await example.text()).includes('href="'+root+'/sample-dossier.html"'));
  const output = await get(root,'/dossier/export?cargo=caller-data');
  assert.ok((await output.text()).includes('<meta name="robots" content="noindex">'));
  const catalog = await (await get(root,'/.well-known/ai-catalog.json')).json();
  assert.equal(catalog.entries.at(-1).url,root+'/project-directory');
});

test('home, case and directory distinguish the free demo from scoped eCMR work', async () => {
  const [home, replay, directory]=await Promise.all(
    ['/', '/research/ecmr-d25a-handoff', '/project-directory'].map(async path=>(await get(root,path)).text()));
  assert.match(home, /Free A2A orientation request/);
  assert.match(home, /Legacy payment activation and recovery/);
  assert.match(home, /Request a quote for one eCMR exchange/);
  assert.match(replay, /Synthetic Kazakhstan–Uzbekistan example/);
  assert.match(replay, /Request a quote for one eCMR exchange/);
  assert.match(directory, /Corridor financing scenario demo/);
  assert.match(directory, /Discuss an eCMR exchange acceptance review/);
});

test('project directory foregrounds defined review tasks and not standalone payment or archive products', async () => {
  const html = await (await get(root, '/project-directory')).text();
  assert.ok(html.indexOf('Freight handoff checks and corridor research') < html.indexOf('AI output and approval checks'));
  assert.match(html, /Prepare one eCMR exchange for acceptance/);
  assert.match(html, /Supplier document review: see the deliverable/);
  assert.match(html, /organisations linked above are not clients or partners/);
  assert.doesNotMatch(html, /href="(?:[^"]*agent-financial-guard\.agendamcp|[^"]*m2m-escrow-arbiter\.agendamcp|\/document-archive|\/archive-review)/);
  assert.match(html, /<details><summary>Other tools and experiments<\/summary>[\s\S]*?href="\/corridor-bankability-screener"/);
  for (const path of ['/document-archive','/archive-review']) assert.equal((await get(root, path)).status, 200);
});

test('home leads with a synthetic eCMR example and keeps supplier and AI checks secondary', async () => {
  const [home, replay, portfolio, supplier, specialistHome] = await Promise.all([
    get(root, '/'), get(root, '/research/ecmr-d25a-handoff?source=agenda-home'),
    get(root, '/work-with-vassiliy'), get(root, '/supplier-review'), get(specialist, '/')
  ].map(p => p.then(async r => { assert.equal(r.status, 200); return r.text(); })));
  assert.match(home, /<h1>Kazakhstan and Central Asia research &amp; AI report evidence review<\/h1>/);
  assert.match(home, /<h2>Check an eCMR handoff before go-live<\/h2>/);
  const primary = 'href="/research/ecmr-d25a-handoff?source=agenda-home#ecmr-review"';
  assert.ok(home.includes(primary));
  assert.ok(home.indexOf(primary) < home.indexOf('See the supplier review sample'));
  assert.ok(home.indexOf(primary) < home.indexOf('See the citation example'));
  assert.match(home, /href="\/work-with-vassiliy#freight-handoff-review"/);
  assert.match(home, /In the synthetic example, the sender’s file listed the carrier/);
  assert.match(replay, /id="ecmr-review"/);
  assert.doesNotMatch(home, /\$99 indicative price/);
  assert.match(replay, /id="line-matching"/);
  assert.match(portfolio, /id="freight-handoff-review"/);
  assert.match(supplier, /id="supplier-sample"/);
  assert.doesNotMatch(specialistHome, /Check an eCMR handoff before go-live/);
});

test('browser links lead to canonical HTML without changing the machine root or dossier alias', async () => {
  const home = await (await get(root, '/overview')).text();
  assert.match(home, /href="https:\/\/agendamcp\.dpdns\.org\/sample-dossier\.html"/);
  assert.doesNotMatch(home, /href="(?:https:\/\/agendamcp\.dpdns\.org)?\/sample-dossier"/);
  for (const path of ['/research/ecmr-d25a-handoff', '/work-with-vassiliy', '/supplier-desk', '/supplier-review', '/document-archive', '/archive-review', '/trust', '/sample-dossier.html']) {
    const page = await get(root,path);
    assert.equal(page.status,200,path);
    assert.match(await page.text(), /href="(?:https:\/\/agendamcp\.dpdns\.org)?\/overview"/,path);
  }
  const sitemap = await (await get(root,'/sitemap.xml')).text();
  assert.match(sitemap, /<loc>https:\/\/agendamcp\.dpdns\.org\/sample-dossier\.html<\/loc>/);
  const legacy = await get(root,'/sample-dossier');
  assert.equal(legacy.status,200);
  assert.match(await legacy.text(), /rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/sample-dossier\.html"/);
  const markdown = await get(root,'/sample-dossier?format=md');
  assert.match(markdown.headers.get('content-type'), /^text\/markdown/);
  for (const accept of ['*/*','application/json']) {
    const machine = await handleRequest(new Request(root + '/', {headers:{accept}}), {});
    assert.equal(machine.status,200);
    assert.match(machine.headers.get('content-type'),/^application\/json/);
  }
});

test('search-oriented freight case links are crawlable with dated limits and stable canonicals', async () => {
  const [directory, ecmr, en, zh] = await Promise.all([
    '/project-directory', '/research/ecmr-d25a-handoff', '/research/shipment-decision-card',
    '/research/shipment-decision-card?lang=zh-Hans'
  ].map(async path => {
    const r = await get(root, path); assert.equal(r.status, 200, path); return r.text();
  }));
  assert.match(directory, /<title>Kazakhstan logistics &amp; Middle Corridor shipping risk/);
  assert.match(directory, /href="\/research\/ecmr-d25a-handoff#kazakhstan-ecmr-status"/);
  assert.match(directory, /historical CAREC figures/);
  assert.match(ecmr, /<title>eCMR XML validation in Kazakhstan:/);
  assert.match(ecmr, /id="kazakhstan-ecmr-status"/);
  assert.match(ecmr, /Status checked 18 December 2026/);
  assert.match(ecmr, /does not list Kazakhstan/);
  assert.match(ecmr, /Neither source establishes that a particular Kazakhstan shipment can go paperless/);
  assert.ok(ecmr.includes('https://treaties.un.org/Pages/ViewDetails.aspx?chapter=11&amp;mtdsg_no=XI-B-11-b&amp;src=TREATY'));
  assert.ok(ecmr.includes('https://www.eeas.europa.eu/delegations/kazakhstan/central-asian-experts-advance-regional-pilot-digital-freight-transport_en'));
  assert.ok(ecmr.includes('rel="canonical" href="' + root + '/research/ecmr-d25a-handoff"'));
  assert.match(directory, /href="\/research\/shipment-decision-card">Compare freight quotes from China to Kazakhstan/);
  assert.match(en, /<title>Compare China to Kazakhstan freight quotes/);
  assert.match(zh, /<title>中国到哈萨克斯坦运费报价怎么比/);
  assert.match(en, /A totals \$2,170\. B is then \$120 cheaper/);
  assert.match(zh, /2,170 美元，比 B 贵 120 美元/);
  for (const html of [en, zh]) {
    assert.match(html, /id="china-kazakhstan-quote-check"/);
    assert.match(html, /id="china-europe-example"/);
    assert.match(html, /href="#shipment-review"/);
    assert.match(html, /data-portfolio-action="shipment_review_email_click" href="mailto:/);
  }
  for (const [html, suffix] of [[en, ''], [zh, '?lang=zh-Hans']]) {
    assert.ok(html.includes('rel="canonical" href="' + root + '/research/shipment-decision-card' + suffix + '"'));
    assert.ok(html.includes('hreflang="en"'));
    assert.ok(html.includes('hreflang="zh-Hans"'));
  }
});

test('buyer problem discovery uses existing pages and bounded free examples without an API request', async () => {
  const response=await get(root,'/project-directory');
  const html=await response.text();
  const nav=html.match(/<nav aria-label="Find the relevant review">([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav);
  for(const [href,label] of [
    ['/work-with-vassiliy#kazakhstan-market-entry-due-diligence','Research a Kazakhstan distributor or market entry'],
    ['/research/shipment-decision-card','Compare freight forwarder quotes'],
    ['https://output-verification.agendamcp.dpdns.org/#one-claim-review','Check one AI report claim'],
    ['https://vizier.agendamcp.dpdns.org/playground#missing-grant','Check an agent']
  ]) assert.ok(nav.includes('href="'+href+'">'+label),href);
  for(const phrase of ['Kazakhstan market entry research for foreign companies','120-versus-102 participant case without payment or a trial attempt','not a factual accuracy or source authentication service','owner-signed delegation grant','Only an integrated gateway can stop a real call','not a live rate']) assert.ok(html.includes(phrase),phrase);
  const portfolio=await(await get(root,'/work-with-vassiliy')).text();
  for(const phrase of ['foreign companies','/supplier-review#supplier-sample','Both examples are free to read, with no account or payment','still hold for human review','direct tool access can bypass it','https://vizier.agendamcp.dpdns.org/playground#guard-one-release']) assert.ok(portfolio.includes(phrase),phrase);
  const output=await(await get(specialist,'/')).text();
  assert.match(output,/<title>AI Report Evidence &amp; Citation Checker \| Output Verification<\/title>/);
  assert.ok(output.includes('Browser and MCP evidence checks flag gaps for human review.'));
  assert.doesNotMatch(output,/Find the relevant review/);
});
