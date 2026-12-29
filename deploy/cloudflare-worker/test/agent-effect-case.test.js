import assert from 'node:assert/strict';
import test from 'node:test';
import { EFFECT_ACCEPTANCE_CASE_PATH as path } from '../src/agent-effect-case.js';
import worker from '../src/index.js';

const origin = 'https://agendamcp.dpdns.org';
const url = origin + path;

test('Agenda serves a crawlable evidence case with bounded claims and reproducible sources', async () => {
  const response = await worker.fetch(new Request(url + '?source=example'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const html = await response.text();
  assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
  assert.match(html, /<title>AI agent execution verification:/);
  assert.match(html, /SQLite recorded two rows/);
  assert.match(html, /Fixing the working tree to v7 did not change the committed receipt/);
  assert.match(html, /deliberately wrong expected value/);
  assert.match(html, /synthetic replays, not production audits/);
  assert.ok(html.includes('https://github.com/vassiliylakhonin/vizier/pull/195'));
  assert.ok(html.includes('https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/.github/actions/effect-acceptance'));
  assert.ok(html.includes('href="/work-with-vassiliy#contact"'));
  assert.doesNotMatch(html, /<script\b|<form\b|noindex/);
});

test('external synthetic evaluation is bounded and linked from the portfolio', async () => {
  const html = await (await worker.fetch(new Request(url))).text();
  const section = html.match(/<section id="independent-synthetic-check"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for (const phrase of [
    'Sealsmith Verify: PASS, 188 cases.',
    'Each of two runs matched all 188 expected classifications, with zero detected input mutations.',
    'five repeated runs of a 51-case subset (Plus), and 68/68 RED cases with zero findings',
    'We did not independently reproduce those additional checks.',
    'not the deployed Output Verification endpoint or the Agenda CI action',
    'does not establish authorization, settlement, delivery, evidence authenticity, or snapshot completeness',
  ]) assert.ok(section.includes(phrase), phrase);
  assert.doesNotMatch(section, /[a-f0-9]{64}|@|<a\b|<script\b|<form\b/);
  const portfolio = await worker.fetch(new Request(origin + '/selected-work'));
  assert.equal(portfolio.status, 200);
  const portfolioHtml = await portfolio.text();
  assert.ok(portfolioHtml.includes('href="' + path + '#independent-synthetic-check"'));
  assert.match(portfolioHtml, /188\/188 expected classifications in each of two runs/);
});

test('case redirects trailing slashes, only serves read methods and is not a specialist route', async () => {
  const slash = await worker.fetch(new Request(url + '/?from=directory'));
  assert.equal(slash.status, 308);
  assert.equal(slash.headers.get('location'), url + '?from=directory');

  const head = await worker.fetch(new Request(url, {method: 'HEAD'}));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');

  for (const method of ['POST','OPTIONS']) {
    const refused = await worker.fetch(new Request(url, {method}));
    assert.equal(refused.status, 405);
    assert.equal(refused.headers.get('allow'), 'GET, HEAD');
  }
  const specialist = await worker.fetch(new Request('https://output-verification.agendamcp.dpdns.org' + path), {
    AGENT_PROFILE: 'agent_output_verification',
  });
  assert.equal(specialist.status, 404);
});

test('Agenda directory, related bank case and sitemap link the public page', async () => {
  for (const route of ['/project-directory', '/work-with-vassiliy']) {
    const response = await worker.fetch(new Request(origin + route));
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(`href="${path}"`));
  }
  const sitemap = await worker.fetch(new Request(origin + '/sitemap.xml'));
  assert.equal(sitemap.status, 200);
  assert.ok((await sitemap.text()).includes(`<loc>${url}</loc>`));
});
