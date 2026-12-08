import { COPPER_CASE_PATH } from './copper-evidence-case.js';
import { PORTFOLIO_SCRIPT } from "./portfolio-analytics.js";

export const RESEARCH_PORTFOLIO_PATH = "/work-with-vassiliy";

export function researchPortfolioHtml({ origin, escapeHtml, contactEmail }) {
  const url = origin + RESEARCH_PORTFOLIO_PATH;
  const title = "Vassiliy Lakhonin | Central Asia Transport Research & Freight Data Review";
  const description = "Independent Central Asia research from Almaty, Kazakhstan. Transport and trade research, freight document handoff reviews, and open-source tools for checking evidence and agent permissions.";
  const identity = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    name: title,
    url,
    description,
    mainEntity: {
      "@type": "Person",
      name: "Vassiliy Lakhonin",
      jobTitle: "Independent researcher and tool builder",
      url,
      sameAs: [
        "https://github.com/vassiliylakhonin",
        "https://www.linkedin.com/in/vassiliy-lakhonin/"
      ]
    }
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(url)}">
  <meta property="og:type" content="profile">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(url)}">
  <link rel="ai-catalog" href="/.well-known/ai-catalog.json">
  <script type="application/ld+json">${JSON.stringify(identity).replace(/</g, "\\u003c")}</script>
  <style>
    :root { color-scheme: light; color: #17202b; background: #f3f5f9; font: 100%/1.62 system-ui, sans-serif; }
    * { box-sizing: border-box; }
    body { margin: 0; }
    header, main, footer { max-width: 51rem; margin: auto; padding-inline: clamp(1rem, 4vw, 2rem); }
    header, footer { padding-block: 1rem; }
    a { color: #165584; text-underline-offset: .17em; }
    a:focus-visible { outline: .15rem solid #165584; outline-offset: .2rem; }
    h1,h2,h3 { line-height: 1.2; }
    h1 { font-size: clamp(2rem, 5vw, 3rem); margin: .2em 0; }
    h2 { margin-top: 1.6em; }
    h3 { margin: 0 0 .35em; }
    p, ul { margin: .65em 0; }
    .lead { font-size: 1.18rem; max-width: 40rem; }
    .card { margin: .8rem 0; padding: clamp(.95rem, 3vw, 1.4rem); background: white; border: 1px solid #dfe6ee; border-radius: .65rem; overflow-wrap: anywhere; }
    .location { color: #47586a; }
    .cta { display: inline-block; padding: .55rem .85rem; background: #173f5f; color: #fff; border-radius: .4rem; }
  </style>
</head>
<body>
<header><nav aria-label="Site"><a href="/">Agenda Intelligence</a> · <a href="/project-directory">All projects</a> · <a href="#central-asia-research">Central Asia research desk</a> · <a data-portfolio-action="contact_section" href="#contact">Contact</a></nav></header>
<main>
  <p class="location">Independent researcher and tool builder · Almaty, Kazakhstan</p>
  <h1>Vassiliy Lakhonin</h1>
  <p class="lead">I build tools to check AI outputs against their sources, review permissions before AI agents act, and prepare policy and transport evidence for human review.</p>
  <p><a class="cta" data-portfolio-action="email_research" href="mailto:${escapeHtml(contactEmail)}?subject=Project%20inquiry%20%7C%20Agenda%20Intelligence">Discuss a research or implementation project</a></p>
  <section class="card" aria-labelledby="central-asia-research">
    <h2 id="central-asia-research">Central Asia Research Desk</h2>
    <p>Independent research from Almaty for one decision at a time: Middle Corridor shipments and infrastructure, market entry in Kazakhstan and Central Asia, or sanctions-exposure evidence for a qualified reviewer. Start with a question, not an upload.</p>
    <p><strong>For AI agents:</strong> use the <a data-portfolio-action="corridor_demo" href="https://corridor-sanctions-assistant.agendamcp.dpdns.org/?source=research-desk&amp;example=1#worked-example">free question router and saved example</a> or read its <a data-portfolio-action="corridor_card" href="https://corridor-sanctions-assistant.agendamcp.dpdns.org/.well-known/agent-card.json">A2A Agent Card</a> first. It returns a suggested specialist, missing inputs, and a draft request. It does not submit the request, commission a memo, give clearance or authorize a paid evaluation.</p>
    <p><strong>For a researched memo:</strong> share the decision, geography, deadline, and public sources or a redacted description of the evidence. A scoped memo can compare options, cite dated sources, record open questions, and say what evidence could change the judgment. Scope and fees are agreed with a human before work begins. This is not legal advice or sanctions clearance.</p>
    <p><a data-portfolio-action="aktau_case" href="/research/aktau-port-financing">Read a public Aktau financing case</a> · <a data-portfolio-action="contact_section" href="#contact">Discuss a research assignment</a></p>
  </section>
  <section class="card" aria-labelledby="freight-handoff-review">
    <h2 id="freight-handoff-review">Freight document handoff review</h2>
    <p><strong>For logistics and integration teams:</strong> I compare one anonymized before-and-after pair of freight documents to check whether agreed information survived a system handoff.</p>
    <ul>
      <li><strong>To scope it:</strong> tell me the source and destination formats or versions, what changed systems, and which fields matter. Start with a redacted summary, without attachments.</li>
      <li><strong>What you receive:</strong> a discrepancy table with the field or line, the before-and-after values, and a short explanation of what changed or could not be verified.</li>
    </ul>
    <p>This is a paid, independent review. We agree on scope, fee, and a secure transfer method before you send files. It is not a certificate of compliance or operator compatibility.</p>
    <p><a data-portfolio-action="ecmr_case" href="/research/ecmr-d25a-handoff">Road example: eCMR D25A</a> · <a data-portfolio-action="cim_smgs_case" href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/tree/main/examples/cim-smgs-handoff">Rail example: CIM/SMGS</a></p>
    <p><a class="cta" data-portfolio-action="email_freight" href="mailto:${escapeHtml(contactEmail)}?subject=Freight%20document%20handoff%20review">Ask about a one-pair review</a></p>
  </section>
  <h2>Projects and research</h2>
  <section class="card" aria-labelledby="evidence">
    <h3 id="evidence">AI citation checks and evidence review</h3>
    <p>Agenda Intelligence MD checks whether claims refer to supplied sources, whether quoted text appears in those sources, and whether figures lack support. It helps a reviewer spot what to check before publishing an AI report or relying on an answer from a retrieval-augmented generation (RAG) workflow.</p>
    <p><a href="https://output-verification.agendamcp.dpdns.org/">Try the AI citation checker</a> · <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md">Read the open-source code and examples</a></p>
    <p>These checks do not establish factual truth or authenticate sources.</p>
    <p><a href="${COPPER_CASE_PATH}">Copper shipment evidence: a buyer-side teaching case</a></p>
  </section>
  <section class="card" aria-labelledby="agents">
    <h3 id="agents">AI agent authorization and human oversight</h3>
    <p>Vizier evaluates proposed tool actions against permissions and policy before execution. A useful pilot starts with one action and a few clear acceptance cases for allowing, blocking, or asking for review. The integrating application still has to enforce the decision.</p>
    <p><a href="https://github.com/vassiliylakhonin/vizier">Inspect Vizier and its pilot guide</a></p>
  </section>
  <section class="card" aria-labelledby="corridor">
    <h3 id="corridor">Middle Corridor and Central Asia research</h3>
    <p>I study trade connectivity, transport infrastructure and investment evidence along the Trans-Caspian Middle Corridor. A narrowly scoped review can record which leg, container size, currency, date and services a published freight rate covers, and flag the unknowns that require an operator quote.</p>
    <p><a data-portfolio-action="carec_case" href="/research/kazakhstan-china-border-crossing-times#route-brief">Route Brief: Dostyk or Altynkol?</a> Compare the two rail gateways, see the CAREC baseline, and know what to ask before booking.</p>
    <p><a data-portfolio-action="aktau_case" href="/research/aktau-port-financing">Read the Aktau Port financing case</a>: public EBRD records, conditional funding arithmetic and a due-diligence checklist.</p>
    <p><a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill">Explore the Central Asia and Caspian research toolkit</a> · <a href="https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/">See a shipment evidence review</a></p>
  </section>
  <h2 id="contact">Work with me</h2>
  <p>For a research commission, short consulting assignment or implementation pilot, send the decision you need to make, the output you want, and your timeline. Start with a redacted summary; agree on a secure transfer method before sharing confidential files. Scope and fees are agreed separately.</p>
  <ul>
    <li><a data-portfolio-action="email_contact" href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a></li>
    <li><a href="https://github.com/vassiliylakhonin">GitHub portfolio</a></li>
    <li><a href="https://www.linkedin.com/in/vassiliy-lakhonin/">LinkedIn profile</a></li>
  </ul>
  <h2>For AI agent developers</h2>
  <p>Discover capabilities and input contracts before connecting to the remote MCP server. Discovery does not run a tool or authorize a paid operation.</p>
  <p><a href="/.well-known/mcp/server-card.json">MCP server card</a> · <a href="/.well-known/ai-catalog.json">AI catalog</a> · <a href="/llms.txt">Integration guide</a></p>
</main>
<footer><a href="/trust">Trust and limitations</a> · <a href="/privacy">Privacy</a></footer>
<script src="${PORTFOLIO_SCRIPT}" defer></script>
</body>
</html>`;
}
