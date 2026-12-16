import assert from 'node:assert/strict';
import test from 'node:test';
import { handleRequest } from '../src/index.js';
import { handleResearch } from '../src/research-http.js';

const origin = 'https://agendamcp.dpdns.org';
const env = { AGENT_PROFILE: 'agenda', RESEARCH_ENABLED: '1' };

test('Agenda editorial pages share the same ordered navigation and contextual active state', async () => {
  const pages = [
    ['/', '/overview', 'page'],
    ['/overview', '/overview', 'page'],
    ['/project-directory', '/project-directory', 'page'],
    ['/work-with-vassiliy', '/work-with-vassiliy', 'page'],
    ['/research', '/project-directory', 'location'],
    ['/research/aktau-port-financing', '/project-directory', 'location'],
    ['/research/kazakhstan-china-border-crossing-times', '/project-directory', 'location'],
    ['/research/ecmr-d25a-handoff', '/project-directory', 'location'],
  ];
  for (const [path, active, current] of pages) {
    const request = new Request(origin + path, { headers: { accept: 'text/html' } });
    const response = await (path === '/research' ? handleResearch : handleRequest)(request, env);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    const nav = html.match(/<nav class="agenda-nav" aria-label="Site">(.+?)<\/nav>/s)?.[1];
    assert.ok(nav, path);
    const brandHref = ['/', '/overview', '/project-directory'].includes(path) ? '/overview' : '/';
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(m => m[1]), [brandHref, '/project-directory', '/work-with-vassiliy'], path);
    assert.equal((nav.match(/aria-current/g) || []).length, 1, path);
    assert.ok(nav.includes(`href="${active}" aria-current="${current}"`), path);
    assert.match(html, /\.agenda-masthead \.agenda-nav a:focus-visible/);
    assert.match(html, /\.agenda-masthead \.agenda-nav a\[aria-current\][^}]+border-color/);
    if (path === '/work-with-vassiliy') {
      for (const section of ['central-asia-research', 'freight-handoff-review', 'contact']) {
        assert.ok(html.includes(`href="#${section}"`), section);
        assert.ok(html.includes(`id="${section}"`), section);
      }
      assert.match(html, /data-portfolio-action="contact_section" href="#contact"/);
    }
  }
});


test('home and directory share editorial foundations; specialist tools keep their own surface', async () => {
  const pages = await Promise.all([
    [origin, '/', env],
    [origin, '/project-directory', env],
    ['https://output-verification.agendamcp.dpdns.org', '/', { AGENT_PROFILE: 'agent_output_verification' }],
  ].map(async ([host, path, config]) => (await handleRequest(
    new Request(host + path, {headers:{accept:'text/html'}}), config)).text()));
  for (const body of pages.slice(0, 2)) {
    assert.match(body, /<body class="agenda-editorial(?: agenda-home)?">/);
    assert.match(body, /\.agenda-editorial > main > h1/);
    assert.match(body, /max-width:var\(--agenda-width\)/);
  }
  for (const id of ['start-here', 'memo-example', 'profile-console', 'agent-integration', 'review-directory']) {
    assert.match(pages[0], new RegExp(`id="${id}"`));
  }
  assert.doesNotMatch(pages[2], /<body class="agenda-editorial/);
});
