import test from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/index.js";

const host = "https://agendamcp.dpdns.org";
const path = "/work-with-vassiliy";
const portfolio = host + path;
const request = (url, headers, method = "GET") => handleRequest(new Request(url, { headers, method }));

test("portfolio HTML is readable without scripts, including default and explicit crawler Accept headers", async () => {
  for (const headers of [undefined, { accept: "*/*" }, { accept: "text/html" }]) {
    const response = await request(portfolio, headers);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    assert.doesNotMatch(response.headers.get("x-robots-tag") ?? "", /noindex/i);
    const html = await response.text();
    for (const needle of [`rel="canonical" href="${portfolio}"`, "<h1>Vassiliy Lakhonin — Central Asia Research &amp; Programme Management</h1>", "Independent research by Vassiliy Lakhonin",
      "AI citation checks and evidence review", "AI agent authorization and human oversight",
      "Middle Corridor and Central Asia research", 'href="mailto:', "/.well-known/mcp/server-card.json"]) {
      assert.ok(html.includes(needle), needle);
    }
    const json = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]);
    assert.equal(json["@type"], "ProfilePage");
    assert.equal(json.mainEntity.name, "Vassiliy Lakhonin");
    assert.equal(json.mainEntity["@id"], portfolio + "#person");
    assert.match(json.description, /donor report evidence review/);
    assert.ok(json.mainEntity.sameAs.includes("https://orcid.org/0000-0002-7967-8150"));
    assert.match(html, /href="https:\/\/orcid\.org\/0000-0002-7967-8150" rel="me"[^>]*>ORCID<\/a>/);
  }
  const head = await request(portfolio, undefined, "HEAD");
  assert.equal(head.status, 200);
  assert.match(head.headers.get("content-type"), /^text\/html/);
  assert.equal(await head.text(), "");
});

test("research identity, dated background and source links are present in crawlable HTML", async () => {
  const response = await request(portfolio, { accept: "text/html", "user-agent": "Googlebot" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Vassiliy Lakhonin \| Central Asia Research &amp; Programme Management<\/title>/);
  const section = html.match(/<section[^>]*aria-labelledby="research-background">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for (const needle of [
    "2023–2025", "Project Management Specialist (April 2023)", "Regional Monitoring and Evaluation Manager (title change dated 29 May 2024)", "2019–2021", "2015–2016", "Making Cents International, a DAI subcontractor",
    "https://doi.org/10.1353/jda.2016.0153", "https://www.jstor.org/stable/26415516",
    "https://www.nupi.no/admin/publikasjoner/cristin-pub/listening-to-aid-recipients",
    "https://doi.org/10.15722/jds.17.03.201903.41", "historical author affiliations",
    "Neither is presented as a current employer", "https://mt.osce-academy.kg/handle/123456789/326"
  ]) assert.ok(section.includes(needle), needle);
  const person = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1]).mainEntity;
  assert.equal(person.jobTitle, "Independent researcher and programme management specialist");
  assert.deepEqual(new Set(person.sameAs), new Set([
    "https://orcid.org/0000-0002-7967-8150",
    "https://openalex.org/A5032294413",
    "https://scholar.google.com/citations?user=lCHDLIgAAAAJ",
    "https://www.alphaxiv.org/@vassiliy-lakhonin",
    "https://www.linkedin.com/in/vassiliy-lakhonin/",
    "https://github.com/vassiliylakhonin",
    "https://huggingface.co/vassiliylakhonin"
  ]));
  assert.equal(person.sameAs.length, 7);
  for (const link of person.sameAs) assert.ok(section.includes('href="' + link + '" rel="me"'), link);
  const openWork = html.match(/<section[^>]*aria-labelledby="open-work">[\s\S]*?<\/section>/)?.[0];
  for (const [link, label] of [
    ["https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill", "Central Asia–Caspian Hybrid Intelligence Skill"],
    ["https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/", "Middle Corridor Deal Risk Gate: shipment evidence review"],
    ["https://output-verification.agendamcp.dpdns.org/", "Agent Output Verification citation checker"],
    ["https://github.com/vassiliylakhonin/agenda-intelligence-md", "Agenda Intelligence MD source code"],
    ["https://github.com/vassiliylakhonin/vizier", "Vizier source code and pilot guide"],
    ["https://vizier.agendamcp.dpdns.org/playground#missing-grant", "Vizier authorization playground (saved example)"]
  ]) assert.ok(openWork.includes('href="' + link + '">' + label + '</a>'), link);
  for (const path of ["/research/data-center-power-readiness-kazakhstan-memphis", "/research/ai-agent-security-gateway"]) {
    assert.ok(section.includes('href="' + path + '"'), path);
    assert.equal((await request(host + path, { accept: "text/html" })).status, 200);
  }
});

test("only Agenda publishes the portfolio and both humans and agents can discover it", async () => {
  const [home, sitemap, llms, robots, legacy, slash] = await Promise.all([
    request(host + "/", { accept: "text/html" }), request(host + "/sitemap.xml"),
    request(host + "/llms.txt"), request(host + "/robots.txt"),
    request("https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev" + path),
    request(portfolio + "/?source=example")
  ]);
  assert.ok((await home.text()).includes(`href="${path}"`));
  assert.ok((await sitemap.text()).includes(`<loc>${portfolio}</loc>`));
  assert.ok((await llms.text()).includes(portfolio));
  const rules = await robots.text();
  for (const bot of ["OAI-SearchBot", "Claude-SearchBot", "Claude-User", "PerplexityBot"]) {
    assert.ok(rules.includes(`User-agent: ${bot}\nAllow: /`));
  }
  assert.equal(legacy.status, 308);
  assert.equal(legacy.headers.get("location"), portfolio);
  assert.equal(slash.status, 308);
  assert.equal(slash.headers.get("location"), portfolio + "?source=example");
  const specialist = "https://output-verification.agendamcp.dpdns.org";
  const specialistEnv = { AGENT_PROFILE: "agent_output_verification" };
  assert.equal((await handleRequest(new Request(specialist + path), specialistEnv)).status, 404);
  assert.ok(!(await (await handleRequest(new Request(specialist + "/sitemap.xml"), specialistEnv)).text()).includes(path));
  assert.match((await request(host + "/", { accept: "application/json" })).headers.get("content-type"), /^application\/json/);
});

test("freight offer links both examples and scopes a paid review without collecting uploads", async () => {
  const response = await request(portfolio);
  const html = await response.text();
  const section = html.match(/<section[^>]*aria-labelledby="freight-handoff-review">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for (const needle of ['id="freight-handoff-review"', 'one anonymized matched exchange',
    'No attachments in the first email', 'discrepancy table with source references', 'scope, fee',
    'secure transfer method', 'regulatory certificate', '/research/ecmr-d25a-handoff',
    '/tree/main/examples/cim-smgs-handoff', '?subject=eCMR%20exchange%20acceptance%20review']) {
    assert.ok(section.includes(needle), needle);
  }
  assert.doesNotMatch(section, /<(form|input|script)\b/i);
});

test("human portfolio leads with a contact path and keeps inbound anchors and telemetry actions", async () => {
  const html = await (await request(portfolio)).text();
  const main = html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1];
  assert.ok(main);
  const firstAction = main.match(/data-portfolio-action="([^"]+)"/)?.[1];
  assert.equal(firstAction, "email_research");
  assert.ok(main.indexOf("Request an eCMR review") < main.indexOf("Email about a research project"));
  assert.ok(main.indexOf('id="freight-handoff-review"') < main.indexOf('id="central-asia-research"'));
  assert.match(main, /Vassiliy Lakhonin — Central Asia Research &amp; Programme Management/);
  assert.ok(main.indexOf('id="contact"') < main.indexOf('id="agent-developers"'));
  for (const id of ["programme-mel", "central-asia-research", "freight-handoff-review", "corridor", "evidence", "agents", "contact"]) {
    assert.equal([...main.matchAll(new RegExp(`id="${id}"`, "g"))].length, 1, id);
  }
  for (const action of ["aktau_case", "carec_case", "ecmr_case", "cim_smgs_case", "email_freight",
    "email_contact", "contact_section", "corridor_demo", "corridor_card"]) {
    assert.ok(main.includes(`data-portfolio-action="${action}"`), action);
  }
});

test("home, project directory and portfolio share the editorial headline scale", async () => {
  const pages = await Promise.all(["/","/project-directory",path].map(async route => {
    const response = await request(host + route, {accept:"text/html"});
    assert.equal(response.status,200);
    return response.text();
  }));
  for (const html of pages) {
    assert.match(html, /<body class="agenda-editorial/);
    assert.match(html, /\.agenda-editorial > main > h1,\s*\.agenda-editorial > main > \.hero > h1 \{\s*font:700 clamp\(2\.15rem,6vw,4rem\)\/1\.12 var\(--agenda-serif\);/);
  }
  assert.equal((pages[2].match(/<h1>/g)||[]).length,1);
  assert.doesNotMatch(pages[2],/class="hero-line"/);
  assert.match(pages[2],/id="freight-handoff-review"/);
  assert.match(pages[2],/id="central-asia-research"/);
});

test("scoped engagement packages show quote-only offers and safe contact routes", async () => {
  const html = await (await request(portfolio)).text();
  const overview = html.match(/<section[^>]*aria-labelledby="review-packages">[\s\S]*?<\/section>/)?.[0];
  assert.ok(overview);
  assert.match(overview, /Pricing is on request for every package/);
  for (const [sectionId, action, subject] of [
    ["donor-report-qa", "email_donor_review", "Donor%20report%20evidence%20review"],
    ["mcp-a2a-review", "email_mcp_review", "MCP%2FA2A%20integration%20review"],
    ["bank-agent-readiness", "email_bank_review", "Bank%20AI%20Agent%20Readiness%20Review"],
    ["recurring-research-review", "email_recurring_review", "Recurring%20Central%20Asia%20research%20support"]
  ]) {
    const section = html.match(new RegExp('<section[^>]*aria-labelledby="' + sectionId + '">[\\s\\S]*?<\\/section>'))?.[0];
    assert.ok(section, sectionId);
    assert.ok(overview.includes('href="#'+sectionId+'"'), sectionId);
    if (action) assert.ok(section.includes('data-portfolio-action="'+action+'"'), action);
    else assert.doesNotMatch(section, /data-portfolio-action/i);
    assert.ok(section.includes('?subject='+subject), subject);
    assert.doesNotMatch(section, /<(form|input|script)\b/i);
    assert.doesNotMatch(section, /\$\d|USD\s*\d/);
  }
  assert.match(html,/not penetration testing, a security certification/);
  assert.match(html,/is a consultation, not an enacted requirement/);
  assert.match(html,/examples\/bank-agent-evidence/);
  assert.match(html,/Do not send credentials, secret keys, private logs or production data/);
});


test("donor report review shows a clear fictional example and protects first-contact privacy", async () => {
  const html = await (await request(portfolio)).text();
  const section = html.match(/<section[^>]*aria-labelledby="donor-report-qa">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  for (const phrase of ['draft 120 participants, source 102', 'same workshop, period and definition',
    'not an actual client record', 'selected draft passages', 'source table or extracts',
    'indicator definition and counting rules', 'non-confidential summary', 'personal data in the first email',
    'secure way to share redacted records', 'no introductory call is required', 'Non-confidential%20summary',
    'https://output-verification.agendamcp.dpdns.org/#one-claim-review', 'Pricing on request']) {
    assert.ok(section.includes(phrase), phrase);
  }
  assert.doesNotMatch(section, /<(form|input|script)\b/i);
  assert.ok(section.includes('id="donor-report-sample"'));
});

test("bank case explains authorization and evidence separately with reproducible synthetic outcomes", async () => {
  const html = await (await request(portfolio)).text();
  const article = html.match(/<article[^>]*aria-labelledby="bank-agent-case">[\s\S]*?<\/article>/)?.[0];
  assert.ok(article);
  assert.ok(html.includes('href="#bank-agent-case"'));
  for (const text of ['Synthetic offline case', 'not_performed', 'synthetic_posting_correlated', 'review_required', 'vizier_ledger_missing', 'factuality: not_assessed', 'No bank, customer, live transaction', 'examples/bank-agent-evidence', 'vizier/pull/192']) assert.ok(article.includes(text), text);
  assert.doesNotMatch(article, /<(form|input|script)\b/i);
});

test("sanctions feed assurance is crawlable and separates service from screening data readiness", async () => {
  const response = await request(portfolio, { accept: "text/html" });
  assert.equal(response.status, 200);
  const html = await response.text();
  const section = html.match(/<section[^>]*aria-labelledby="sanctions-feed-assurance">[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.ok(html.includes('href="#sanctions-feed-assurance"'));
  for (const value of [
    "163 listings", "89,470 names", "all 14 MCP client checks passed", "CIS data readiness failed",
    "/actions/runs/50276022307", "/actions/runs/50295378331", "/actions/runs/50302346337",
    "/examples/sanctions-feed-assurance", "No clearance, certification or legal advice",
    "subject=Sanctions%20Feed%20Assurance", 'href="#contact"'
  ]) assert.ok(section.includes(value), value);
});
