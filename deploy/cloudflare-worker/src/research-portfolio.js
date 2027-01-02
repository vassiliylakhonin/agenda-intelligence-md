import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { MOINTY_CASE_PATH } from './mointy-rail-case.js';
import { COPPER_CASE_PATH } from './copper-evidence-case.js';
import { PORTFOLIO_SCRIPT } from "./portfolio-analytics.js";
import { EFFECT_ACCEPTANCE_CASE_PATH } from './agent-effect-case.js';
import { DATA_CENTER_POWER_PATH } from './data-center-power-case.js';
import { AGENT_SECURITY_GATEWAY_CASE_PATH } from './agent-security-gateway-case.js';

export const RESEARCH_PORTFOLIO_PATH = "/work-with-vassiliy";
export const DONOR_REPORT_QA_ANCHOR = "donor-report-qa";

// Public records identifying the researcher; used consistently on both portfolio pages.
export const RESEARCH_AUTHOR_PROFILES = [
  ["ORCID research profile", "https://orcid.org/0000-0002-7967-8150"],
  ["OpenAlex author record", "https://openalex.org/A5032294413"],
  ["Google Scholar publication profile", "https://scholar.google.com/citations?user=lCHDLIgAAAAJ"],
  ["alphaXiv research profile", "https://www.alphaxiv.org/@vassiliy-lakhonin"],
  ["LinkedIn professional profile", "https://www.linkedin.com/in/vassiliy-lakhonin/"],
  ["GitHub open-source portfolio", "https://github.com/vassiliylakhonin"],
  ["Hugging Face profile", "https://huggingface.co/vassiliylakhonin"]
];

export function researchAuthorLinks(escapeHtml) {
  return RESEARCH_AUTHOR_PROFILES.map(([label, url]) =>
    `<a href="${escapeHtml(url)}" rel="me">${escapeHtml(label)}</a>`
  ).join("");
}

export function researchPortfolioHtml({ origin, escapeHtml, contactEmail }) {
  const url = origin + RESEARCH_PORTFOLIO_PATH;
  const title = "Vassiliy Lakhonin | Central Asia Research & Programme Management";
  const description = "Vassiliy Lakhonin, independent Central Asia researcher and programme management specialist in Almaty, Kazakhstan. Kazakhstan market entry due diligence research, Middle Corridor logistics, donor report evidence review, and monitoring, evaluation and learning.";
  const identity = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    name: title,
    url,
    description,
    mainEntity: {
      "@type": "Person",
      "@id": url + "#person",
      name: "Vassiliy Lakhonin",
      jobTitle: "Independent researcher and programme management specialist",
      knowsAbout: ["International development", "Central Asia programme delivery", "Monitoring, evaluation and learning (MEL)", "Central Asia trade and transport research", "eCMR freight data exchange", "AI evidence verification"],
      url,
      sameAs: RESEARCH_AUTHOR_PROFILES.map(([, url]) => url)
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
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; }
    footer { box-sizing:border-box; width:100%; max-width:var(--agenda-width); margin-inline:auto; padding-inline:var(--agenda-gutter); }
    a { color: #185743; text-underline-offset: .22em; }
    a:hover { color: #123c2f; }
    a:focus-visible { outline: .15rem solid #185743; outline-offset: .2rem; }
    .skip { position: absolute; left: 1rem; top: 1rem; background: #fff; padding: .5rem 1rem; transform: translateY(-200%); }
    .skip:focus { transform: none; }
    .links { display: flex; flex-wrap: wrap; gap: .35rem 1.2rem; align-items: center; }
    .links a { display: inline-flex; align-items: center; min-height: 2.75rem; }
    p { margin: .6rem 0 1rem; }
    h1,h2,h3 { line-height: 1.12; margin: 0 0 .7em; }
    h2 { font: 700 clamp(1.5rem, 3vw, 2.2rem)/1.16 var(--agenda-serif); letter-spacing: -.025em; }
    h3 { font-size: 1.17rem; }
    .hero { padding-block: 0 clamp(1.5rem, 4vw, 2.75rem); }
    .lead { font-size: clamp(1rem, 2.25vw, 1.25rem); max-width: 54ch; }
    .location, .fine { color: #45544c; }
    .fine { font-size: .91rem; }
    .section { border-top: 1px solid #cbd1c7; padding-block: clamp(1.8rem, 5vw, 3.5rem); }
    .split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr); gap: 1rem clamp(2rem, 7vw, 6rem); }
    .split p:first-child { margin-top: 0; }
    .split p { max-width: 63ch; }
    .row + .row { border-top: 1px solid #dbe0d8; padding-top: 1.3rem; margin-top: 1.3rem; }
    .links { margin: .3rem 0; }
    .cta { display: inline-flex; align-items: center; padding: .65rem 1rem; min-height: 2.75rem; background: #17543f; color: #fff; font-weight: 650; border-radius: .2rem; text-decoration: none; }
    .cta:hover { background: #123b2e; color: #fff; }
    .contact-address { overflow-wrap: anywhere; }
    .bank-case { margin: 1.5rem 0; padding: 1.2rem; border: 1px solid #b9c9bd; background: #f2f6f2; border-radius: .35rem; }
    .bank-case h3 { font: 700 1.35rem/1.25 var(--agenda-serif); }
    .bank-case figure { margin: 1.15rem 0; }
    .bank-flow { list-style: decimal; padding-left: 1.4rem; margin: .75rem 0; }
    .bank-flow li { padding: .45rem .65rem; border-left: 3px solid #44765f; background: #fff; margin-block: .35rem; }
    .bank-results { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .65rem; margin: .85rem 0; }
    .bank-result { padding: .8rem; background: #fff; border-top: 3px solid #44765f; min-width: 0; }
    .bank-result.review { border-color: #966326; }
    .bank-result p { margin: .3rem 0; }
    .bank-result code { overflow-wrap: anywhere; font-size: .86rem; }
    footer { border-top: 1px solid #cbd1c7; padding-block: .5rem 1.5rem; }
    @media (max-width: 44rem) {
      .split { grid-template-columns: minmax(0, 1fr); gap: .2rem; }
      h2 { margin-bottom: .55em; }
    }
    @media (max-width: 31rem) {
      .links { column-gap: 1rem; }
    }
  ${agendaEditorialCss}
  ${agendaNavCss}</style>
</head>
<body class="agenda-editorial agenda-portfolio">
<a class="skip" href="#main-content">Skip to content</a>
${agendaNavHtml('services')}
<main id="main-content">
  <div class="hero">
    <p class="agenda-kicker">Independent research by Vassiliy Lakhonin · <a href="https://orcid.org/0000-0002-7967-8150" rel="me" aria-label="Vassiliy Lakhonin on ORCID">ORCID</a></p>
    <h1>Vassiliy Lakhonin — Central Asia Research &amp; Programme Management</h1>
    <p class="lead">I work with development programmes and research teams across Central Asia. My focus is Kazakhstan trade and logistics research, programme delivery and monitoring, and evidence review of donor reports, freight handoffs and AI outputs.</p>
    <p class="location">Based in Almaty, Kazakhstan · Open to remote roles and contracts</p>
    <div class="links">
      <a class="cta" href="#programme-mel">Hire for programme delivery or MEL</a>
      <a class="cta" href="#freight-handoff-review">Request an eCMR review</a>
      <a href="#${DONOR_REPORT_QA_ANCHOR}">Check figures in a donor report</a>
      <a href="#mcp-a2a-review">Check an AI agent before go-live</a>
      <a data-portfolio-action="email_research" href="mailto:${escapeHtml(contactEmail)}?subject=Project%20inquiry%20%7C%20Agenda%20Intelligence">Email about a research project</a>
      <a data-portfolio-action="aktau_case" href="/research/aktau-port-financing">See the Aktau port case</a>
      <a href="#review-packages">Compare review packages</a>
      <a href="#kazakhstan-market-entry-due-diligence">Kazakhstan market entry research</a>
      <a href="#evidence">AI report evidence checks</a>
      <a href="#agents">AI agent authorization checks</a>
    </div>
    <nav class="links" aria-label="On this page"><a href="#research-background">Research background</a><a href="#central-asia-research">Research services</a><a href="#freight-handoff-review">Freight</a><a data-portfolio-action="contact_section" href="#contact">Contact</a></nav>
  </div>

  <section class="section split" aria-labelledby="programme-mel">
    <h2 id="programme-mel">Central Asia programme management &amp; MEL</h2>
    <div>
      <p>I’m open to remote roles and contracts in programme management, implementation and monitoring, evaluation and learning (MEL). I work from Almaty, Kazakhstan.</p>
      <p>On USAID’s Competitiveness, Trade and Jobs project, I coordinated training and project activities with Making Cents International, a DAI subcontractor. At DAI on USAID’s Resilient Communities Activity (2023–2025), I coordinated project delivery across five Central Asian countries as Project Management Specialist, then led regional monitoring and evaluation across four countries as Regional Monitoring and Evaluation Manager. I trained more than 15 local NGO partners on reporting and evidence quality, served on a grant selection committee, and conducted site checks.</p>
      <p>I can help a donor-funded team align workplans and indicators, check what partners have delivered, and resolve gaps before reporting.</p>
      <div class="links"><a data-portfolio-action="email_programme_mel" href="mailto:${escapeHtml(contactEmail)}?subject=Programme%20management%20or%20MEL%20opportunity&amp;body=Role%20or%20contract%3A%0AProgramme%20and%20geography%3A%0AExpected%20start%3A%0A">Email about a role or MEL contract</a><a href="https://www.linkedin.com/in/vassiliy-lakhonin/">Professional profile on LinkedIn</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="research-background">
    <h2 id="research-background">Professional and research background</h2>
    <div>
      <p>Vassiliy Lakhonin is an independent researcher and programme management specialist based in Almaty, Kazakhstan. His work connects development programme delivery and evaluation with Central Asian trade, transport and evidence verification.</p>
      <ul>
        <li><strong>2026:</strong> Independent Central Asia transport research and open-source AI evidence verification and agent authorization tools.</li>
        <li><strong>2023–2025:</strong> Project Management Specialist (April 2023), then Regional Monitoring and Evaluation Manager (title change dated 29 May 2024), at DAI on USAID’s Resilient Communities Activity; the contract ended in April 2025.</li>
        <li><strong>2021–2023:</strong> Independent technical assistance and research assignments.</li>
        <li><strong>2019–2021:</strong> Training coordination and project management on USAID’s <a href="https://makingcents.com/project/competitiveness-trade-and-jobs-ctj/">Competitiveness, Trade and Jobs project</a> with Making Cents International, a DAI subcontractor.</li>
        <li><strong>2015–2016:</strong> Visiting Research Fellow (2015), then research consultant (2016), at the Norwegian Institute of International Affairs (NUPI).</li>
        <li><strong>2013:</strong> OSCE Academy research on rural aid recipients in Kyrgyzstan (<a href="https://mt.osce-academy.kg/handle/123456789/326">thesis repository record</a>).</li>
      </ul>
      <h3>Selected academic publications</h3>
      <ul>
        <li>Vassiliy Lakhonin (2016). <em>Listening to aid recipients in ‘aid-development’ debate: findings from ‘The Listening Project’ and Jerge-Tal village in Kyrgyzstan.</em> Journal of Developing Areas, 50(4), 67–80. Sole-authored study of aid recipients’ experiences. <a href="https://www.nupi.no/admin/publikasjoner/cristin-pub/listening-to-aid-recipients-in-aid-development-debate-findings-from-the-listing-project-and-jerge-tal-village-in-kyrgyzstan">NUPI publication record</a> · <a href="https://doi.org/10.1353/jda.2016.0153">DOI</a> · <a href="https://www.jstor.org/stable/26415516">JSTOR</a>.</li>
        <li>Anel A. Kireyeva, Vassiliy Lakhonin and Zhanna Kalymbekova (2019). <em>Digital Transformations to Improve the Work and Distribution of the State Scholarships Programs.</em> Journal of Distribution Science, 17(3), 41–47. Co-authored research on digital public service delivery. <a href="https://doi.org/10.15722/jds.17.03.201903.41">DOI</a> · <a href="https://osce-academy.net/alumni/publications-by-alumni/alumni-publications-in-2019/">OSCE Academy alumni publication record</a>.</li>
      </ul>
      <p class="fine">The 2016 article lists NUPI and the 2019 article lists the Applied Research Institute at Narxoz University as historical author affiliations. Neither is presented as a current employer.</p>
      <h3>Recent independent research and open-source cases</h3>
      <ul>
        <li><a href="${MOINTY_CASE_PATH}">Mointy–Kyzylzhar railway evidence review</a>: reconcile different reported route lengths and project milestones.</li>
        <li><a href="${DATA_CENTER_POWER_PATH}">Data center power readiness: Kazakhstan and Memphis</a>: distinguish announced capacity from documented power readiness.</li>
        <li><a href="${AGENT_SECURITY_GATEWAY_CASE_PATH}">AI agent security gateway</a>: synthetic demonstration of authorization, evidence and human oversight, not a security certification.</li>
      </ul>
      <div class="links">${researchAuthorLinks(escapeHtml)}</div>
    </div>
  </section>

  <section class="section split" aria-labelledby="review-packages">
    <h2 id="review-packages">Review packages</h2>
    <div>
      <p>Start with a defined deliverable, not a subscription or a software purchase. Pricing is on request for every package; I confirm scope, fee and timing before any work begins.</p>
      <div class="row"><h3>One case or document review</h3><p>One matched freight exchange, one pair of freight offers or agreed claims in one donor report. Receive a comparison with source references, gaps and next questions.</p><div class="links"><a href="#freight-handoff-review">Freight exchange</a><a href="#donor-report-qa">Donor report</a><a href="#central-asia-research">Freight offers or research</a></div></div>
      <div class="row"><h3>MCP/A2A integration review</h3><p>One agreed test endpoint and a written integration-readiness review.</p><div class="links"><a href="#mcp-a2a-review">See scope and request a quote</a></div></div>
      <div class="row"><h3>Sanctions Feed Assurance</h3><p>Check whether one official change made it from the source to the screening system that handles your requests.</p><div class="links"><a href="#sanctions-feed-assurance">See the CIS case and review scope</a></div></div>
      <div class="row"><h3>Bank AI Agent Readiness Review</h3><p>One planned banking workflow: check who can approve an action, how it is stopped, and what evidence an auditor could reconstruct.</p><div class="links"><a href="#bank-agent-readiness">See the banking review scope</a><a href="#bank-agent-case">See the lost-acknowledgement case</a></div></div>
      <div class="row"><h3>Ongoing Central Asia research support</h3><p>An agreed recurring brief, source updates and evidence gaps for one decision area.</p><div class="links"><a href="#recurring-research-review">Scope a recurring assignment</a></div></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="freight-handoff-review">
    <h2 id="freight-handoff-review">eCMR exchange acceptance review</h2>
    <div>
      <p>For fleet, TMS and integration teams preparing a new partner or route for go-live. A file can pass schema validation while a carrier field disappears or a manifest row can no longer be traced to its source.</p>
      <p><strong>Start with one exchange.</strong> Agree the sending and receiving formats and which fields must survive. I compare one anonymized matched exchange against those rules and your existing checks. You get a discrepancy table with source references, unmatched lines and unresolved items, plus proposed acceptance checks the team can repeat.</p>
      <p><a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/blob/e53c2a7bd4be2bcca3e5ba29880c0c3db01267a3/examples/ecmr-d25a-handoff/ACCEPTANCE.md">See the staged handoff acceptance checklist (synthetic)</a>: separate field preservation, onward transfer and authority response; a matching segment alone is not end-to-end acceptance.</p>
      <p><strong>Before sending files:</strong> describe one route or handoff, the two formats, the existing check and the acceptance date. No attachments in the first email. We agree on scope, fee and a secure transfer method first. This is independent QA, not a platform, regulatory certificate or claim of compatibility.</p>
      <div class="links"><a data-portfolio-action="email_freight" href="mailto:${escapeHtml(contactEmail)}?subject=eCMR%20exchange%20acceptance%20review&amp;body=Route%20or%20handoff%3A%0ASender%20and%20receiver%20formats%3A%0ACheck%20already%20in%20place%3A%0AAcceptance%20date%3A%0A">Request a scoped quote</a></div>
      <div class="links"><a data-portfolio-action="ecmr_case" href="/research/ecmr-d25a-handoff#carrier-evidence">See how an eCMR XML handoff lost the carrier</a><a data-portfolio-action="cim_smgs_case" href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill/tree/main/examples/cim-smgs-handoff">Rail example: CIM/SMGS</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="${DONOR_REPORT_QA_ANCHOR}">
    <h2 id="${DONOR_REPORT_QA_ANCHOR}">Evidence review for one donor report</h2>
    <div>
      <p>For monitoring, evaluation and programme teams checking a draft before submission. I review one draft of a quarterly report, comparing 10–20 agreed figures or claims with the redacted source material and indicator definitions you can share. Once the scope and secure transfer method are agreed, provide the selected draft passages, source table or extracts, and the reporting period, indicator definition and counting rules.</p>
      <p><strong>You receive a discrepancy table:</strong> claim in the draft, exact source reference, what differs or is missing, and the next question for your team. This is a human review of supplied records, not automated fact-checking or source certification. Your team owns the final report.</p>
      <div class="links"><a href="#donor-report-quote">Go directly to the written quote request</a></div>
      <div class="row" id="donor-report-fictional-example">
        <h3>Fictional example: draft 120 participants, source 102</h3>
        <p>A draft reports <strong>120 participants</strong>, but the supplied source excerpt says <strong>102</strong>. If both refer to the same workshop, period and definition, revise the draft to 102; otherwise hold the claim and request the dated source supporting 120. This is an illustrative demonstration, not an actual client record.</p>
        <p><a href="https://output-verification.agendamcp.dpdns.org/#one-claim-review">See the saved fictional example in Output Verification</a> (no payment or trial needed to read the example).</p>
      </div>
      <p><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/d5fd62d0583c3a46c719f1d75a2012916ad63695/examples/output-verification/scope-decoy-audit/README.md">Reproduce the scope-decoy audit</a>: a source can contain the right number for the wrong period or population. In fixed synthetic cases, text review flagged 5 of 10 unsupported claims; manually mapped structured reconciliation flagged all 10 and matched both controls. All remained subject to human review.</p>
      <div class="row" id="donor-report-sample">
        <h3>Sample finding: two published values, one indicator</h3>
        <p>The <a href="https://assets.mcc.gov/content/uploads/mongolia-water-compact-kpi-q12.pdf#page=1">MCC quarterly PDF</a> lists <strong>2,058 people</strong> in cumulative temporary employment. The <a href="https://catalog.data.gov/dataset/mcc-program-data-fy24q2">MCC results CSV</a> lists <strong>1,763</strong>. These are two publications from the same donor, not independent confirmation or proof of a revision.</p>
        <p><strong>Before submission:</strong> hold the figure until the approved March 2024 indicator row is matched to the export version and any approved revision is checked. This is a public-data example, not a client audit.</p>
      </div>
      <p id="donor-report-quote"><strong>Pricing on request.</strong> In the first email, send only the report type, deadline, and a non-confidential summary of the claims you want checked. No upload or attachments, confidential records, or personal data in the first email. Email is sufficient to agree scope, fee, timing and a secure way to share redacted records; no introductory call is required.</p>
      <div class="links"><a data-portfolio-action="email_donor_review" href="mailto:${escapeHtml(contactEmail)}?subject=Donor%20report%20evidence%20review&amp;body=Report%20type%3A%0ADeadline%3A%0ANon-confidential%20summary%20of%20claims%20to%20check%3A%0A">Request a quote for one donor report</a></div>

    </div>
  </section>

  <section class="section split" aria-labelledby="central-asia-research">
    <h2 id="central-asia-research">Central Asia Research Desk</h2>
    <div>
      <p>For project teams assessing a transport route, infrastructure investment, or market entry in Kazakhstan or Central Asia. I compare the options, cite dated public sources, and show what could change the conclusion. I can also organize sanctions-exposure evidence for a qualified reviewer. This is not legal advice or sanctions clearance.</p>
      <div class="links"><a href="/research/shipment-decision-card">Compare two freight quotes in English or Chinese</a><a href="/research/kuryk-alat-departure-evidence">See a synthetic ferry delay review</a></div>
      <div class="row" id="kazakhstan-market-entry-due-diligence">
        <h3>Kazakhstan market entry due diligence &amp; source-backed research</h3>
        <p>For foreign companies, investment, export or business development teams considering a Kazakhstan distributor, supplier or project: <strong>what evidence is needed before the next commercial commitment?</strong> Based in Almaty, I can prepare a written decision brief covering the named partner or supplier, commercial objective, dated public-source records, unresolved assumptions and the next questions for local legal, tax, customs and operational specialists. For a supplier file, the <a href="/supplier-review#supplier-sample">saved document review example</a> shows how conflicting claims and missing documents are recorded; it does not establish vendor reliability.</p>
        <p><strong>Fictional pre-signature case:</strong> an EV distributor entry file contains only a dated partner background note. The existing readiness example returns <code>pause_for_evidence</code> and <code>concept_ready</code>, not permission to proceed. Ask the project lead for the company profile and defined commercial objective; ask local counsel to confirm the legal entity, who can sign and the applicable legal structure. A current registry extract is one piece of evidence, not a substitute for the remaining review.</p>
        <p><strong>Deliverable:</strong> a brief with the decision question, dated source references, what the records establish, unanswered questions, proposed owners and the next review milestone. Not an investment recommendation, partner certification, legal or tax advice, or a guarantee of market readiness.</p>
        <p><a href="https://kazakhstan-market-entry-readiness.agendamcp.dpdns.org/?example=1#worked-example">Read the saved synthetic partner due diligence example</a> · <a href="/research/aktau-port-financing">Read a public-source Kazakhstan investment evidence case</a>.</p>
        <p>Both examples are free to read, with no account or payment. To commission a scoped review, describe the sector, type of partner, decision and deadline, without confidential files. Scope and fee agreed in writing first.</p>
        <div class="links"><a data-portfolio-action="email_research" href="mailto:${escapeHtml(contactEmail)}?subject=Kazakhstan%20market%20entry%20research%20inquiry">Request a written scope and quote</a></div>
      </div>
      <div class="row"><h3>Middle Corridor route and shipment risk research</h3><p><a href="/project-directory#middle-corridor-shipping-risk">Compare published crossing-time data, synthetic ferry departure evidence and dated infrastructure disclosures</a> before deciding which specific route assumptions need validation. A quote, available sailing or current queue must be obtained separately.</p></div>
      <p>Start with the decision, geography, and deadline. We agree on the scope and fee before work begins.</p>
      <div class="links"><a data-portfolio-action="carec_case" href="/research/kazakhstan-china-border-crossing-times#route-brief">Route brief: Dostyk or Altynkol?</a><a data-portfolio-action="mointy_case" href="${MOINTY_CASE_PATH}">Railway case: 322.3 km or 366 km?</a><a href="/research/north-south-rail-evidence">North–South rail: what is actually confirmed?</a><a data-portfolio-action="contact_section" href="#contact">Discuss a research assignment</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="mcp-a2a-review">
    <h2 id="mcp-a2a-review">MCP/A2A integration review</h2>
    <div>
      <p>For teams exposing an MCP server or A2A agent to other tools and clients. I review one agreed endpoint or a local test setup against its published interface: discovery, schemas, representative read-only calls, error responses, and documented access and authorization boundaries.</p>
      <p><strong>Before an AI agent goes live:</strong> agree one non-production workflow, the allowed action and target, who approves it, and the separate record that should show the effect. Use synthetic or authorized redacted inputs. A signed permission is not proof the action completed.</p>
      <p><strong>You receive:</strong> an evidence-backed findings table, reproducible observations, prioritized fixes and a retest plan. I exercise only agreed, non-destructive operations. This is integration QA, not penetration testing, a security certification, or a guarantee of safety.</p>
      <p><strong>Pricing on request.</strong> Send the protocol, public or test endpoint (if safe to share), intended client and the question you want resolved. Do not send credentials, secret keys, private logs or production data in the first email. Scope, permissions, fee and timing are agreed before testing.</p>
      <div class="links"><a data-portfolio-action="email_mcp_review" href="mailto:${escapeHtml(contactEmail)}?subject=MCP%2FA2A%20integration%20review&amp;body=Protocol%20and%20test%20setup%3A%0AIntended%20client%3A%0AQuestion%20or%20known%20issue%3A%0ATiming%3A%0A">Request an integration review quote</a><a href="https://mcpcheckup.com/check/vassiliylakhonin/agenda-intelligence-md">Independent Agenda protocol checks</a><a href="https://github.com/vassiliylakhonin/vizier">Vizier permission examples</a></div>
      <div class="row" id="agent-workflow-sample">
        <h3>Sample result: action blocked, completion claim held</h3>
        <p>In a recorded synthetic test, a missing signed grant stopped dispatch. In another case, the agent received a success acknowledgement but the mock system of record had no expected write; the result required human review. These are reproducible examples, not an assessment of a customer's live system.</p>
        <p><a href="${AGENT_SECURITY_GATEWAY_CASE_PATH}#scenario-replay">Compare the recorded baseline and guarded outcomes</a> (20 synthetic test cases; no execution, account or payment to read them).</p>
      </div>
    </div>
  </section>

  <section class="section split" aria-labelledby="sanctions-feed-assurance">
    <h2 id="sanctions-feed-assurance">Sanctions Feed Assurance</h2>
    <div>
      <p>A recent feed build and a working API do not show that a new designation is reflected in the screening system. I trace one official change across three records: the applicable source and required scope, the vendor feed's source timestamp and build digest, and a separately obtained receipt of what the screening system actually tested and ran.</p>
      <article class="bank-case" aria-labelledby="sanctions-feed-case">
        <h3 id="sanctions-feed-case">The API worked. The sanctions snapshot stayed on hold.</h3>
        <p>On 17 December 2026 the <a href="https://www.consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package-of-sanctions-eu-extends-sanctions-for-three-more-years-and-cuts-off-russia-s-financial-networks-revenue-streams-and-access-to-the-eu/">Council of the EU announced its 22nd package</a>, including 163 listings, and confirmed publication of the legal acts in the Official Journal. We did not reconcile the legal scope against the consolidated feed.</p>
        <p>The existing compact index (16 December, 15:16:50 UTC; 89,470 names from four sources) predated the change. The <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/50276022307">refresh workflow</a> could not retrieve the expected EU source. No replacement was published in that run. The <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/50295378331">CIS deployment placed snapshot screening on hold</a>; the later <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/actions/runs/50302346337">live monitor confirmed</a> that all 14 MCP client checks passed while CIS data readiness failed. That is an availability result, not a sanctions assessment.</p>
      </article>
      <p><strong>What you receive:</strong> a one-page evidence report for one event, one feed build and one screening environment: what matched, what is missing, and which record a reviewer should obtain next. Missing or mismatched evidence is blocked for review. No clearance, certification or legal advice.</p>
      <p>The <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/sanctions-feed-assurance">offline replay</a> uses only synthetic records. It shows a version mismatch, missing coverage and a missing screening receipt, plus a passing fixture limited to the supplied test. It does not authenticate a source or verify a real screening system.</p>
      <p><strong>Quote on request.</strong> In the first email, share only the jurisdiction, the type of change and the screening environment. No customer names, transaction data or screening exports.</p>
      <div class="links"><a data-portfolio-action="email_sanctions_review" href="mailto:${escapeHtml(contactEmail)}?subject=Sanctions%20Feed%20Assurance">Request a feed assurance quote</a><a href="#contact">Other ways to get in touch</a></div>
    </div>
  </section>
  <section class="section split" aria-labelledby="bank-agent-readiness">
    <h2 id="bank-agent-readiness">Bank AI Agent Readiness Review</h2>
    <div>
      <p>For a Kazakhstan bank or fintech team piloting an AI agent. Start with one proposed workflow, such as drafting and routing a payment instruction for staff approval. We use a synthetic or bank-approved redacted scenario, not live transactions.</p>
      <p><strong>You receive:</strong> a control map against the ARDFM consultation, a set of test scenarios and expected evidence, and a prioritized gap list showing what the bank still needs to implement or validate. The review covers human approval, least privilege, software enforcement, safe stop and reconciliation with the system of record.</p>
      <p>Long-term log retention, the AI inventory, model validation and customer review channels depend on the bank's systems and responsibilities. The <a href="https://www.gov.kz/org/ardfm/documents/details/1111926?lang=ru">ARDFM document</a> is a consultation, not an enacted requirement. This review is not legal advice, an audit opinion, or a compliance certification.</p>
      <article class="bank-case" aria-labelledby="bank-agent-case">
        <p class="fine">Synthetic offline case · 18 December 2026</p>
        <h3 id="bank-agent-case">The acknowledgement is lost. Should the agent retry?</h3>
        <p>A fictional internal review ticket is approved. The mock executor writes one record to a local SQLite ledger, but its acknowledgement is lost. Retrying blindly could repeat an action; treating approval as proof of completion is equally unsafe.</p>
        <figure aria-label="Synthetic approval and reconciliation sequence">
          <ol class="bank-flow">
            <li><strong>Approve:</strong> Vizier checks the request against the synthetic approval.</li>
            <li><strong>Execute once:</strong> the test harness writes the mock record; the acknowledgement is lost.</li>
            <li><strong>Block reuse:</strong> the consumed claim cannot authorize another action.</li>
            <li><strong>Reconcile:</strong> Agenda compares the trace with the separately supplied mock ledger row.</li>
          </ol>
          <figcaption class="fine">Two inputs matter: authorization evidence and a system-of-record observation. The claim itself records <code>not_performed</code>.</figcaption>
        </figure>
        <div class="bank-results">
          <div class="bank-result"><strong>Matching ledger row</strong><p><code>synthetic_posting_correlated</code></p><p>One synthetic record was observed in the rehearsal; no fixture discrepancy detected.</p></div>
          <div class="bank-result review"><strong>Ledger row removed</strong><p><code>review_required</code></p><p>Finding: <code>vizier_ledger_missing</code>. Do not infer completion or authorize a retry from this evidence.</p></div>
        </div>
        <p>The same cross-repo replay flagged all three planted defects: missing ledger, mismatched review ID and missing approval. It does not authenticate the trace or ledger, revalidate signatures, or establish factual truth. Both outputs retain <code>factuality: not_assessed</code>.</p>
        <p class="fine">No bank, customer, live transaction or independent audit was involved. This is an acceptance-test example, not evidence of production readiness or regulatory compliance.</p>
        <div class="links"><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/bank-agent-evidence">Reproduce the two-repository demo</a><a href="https://github.com/vassiliylakhonin/vizier/pull/192">Inspect the synthetic Vizier test</a></div>
      </article>
      <p>For a separate CI check after execution, <a href="${EFFECT_ACCEPTANCE_CASE_PATH}">see how to verify the recorded effect of one workflow</a>.</p>
      <p><a href="${AGENT_SECURITY_GATEWAY_CASE_PATH}">Explore all 20 synthetic AI Agent Security Gateway benchmark scenarios</a>: admission, replay and independently observed effects.</p>
      <p><strong>Pricing on request.</strong> Send a non-confidential description of the workflow, actions the agent could propose, who approves them, and the pilot date. No customer records, credentials, transaction logs or attachments in the first email.</p>
      <div class="links"><a data-portfolio-action="email_bank_review" href="mailto:${escapeHtml(contactEmail)}?subject=Bank%20AI%20Agent%20Readiness%20Review&amp;body=Workflow%3A%0AProposed%20agent%20actions%3A%0AApprover%3A%0APilot%20date%3A%0A">Request a bank readiness review quote</a><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/bank-agent-evidence">See the synthetic bank evidence replay</a><a href="https://github.com/vassiliylakhonin/vizier/pull/192">See the synthetic authorization rehearsal</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="recurring-research-review">
    <h2 id="recurring-research-review">Ongoing Central Asia research support</h2>
    <div>
      <p>For teams following a Central Asian route, market, investment or programme. Agree one decision area, cadence and source coverage; I prepare dated brief updates, flag evidence changes and open questions, and discuss the implications for your team.</p>
      <p><strong>Pricing on request.</strong> The scope and frequency are agreed first. This is independent analytical support, not live tracking, investment advice, or regulatory clearance.</p>
      <div class="links"><a data-portfolio-action="email_recurring_review" href="mailto:${escapeHtml(contactEmail)}?subject=Recurring%20Central%20Asia%20research%20support&amp;body=Decision%20area%3A%0AGeographies%3A%0ADesired%20cadence%3A%0ADeadline%20or%20start%3A%0A">Request a recurring research quote</a><a href="/research/aktau-port-financing">See a source-linked research example</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="open-work">
    <h2 id="open-work">Open work</h2>
    <div>
      <div class="row">
        <h3 id="corridor">Middle Corridor and Central Asia research</h3>
        <p>In the Aktau Port case, I distinguish what published financing records say from what they cannot establish. The research toolkit covers the wider Central Asia and Caspian region.</p>
        <div class="links"><a data-portfolio-action="aktau_case" href="/research/aktau-port-financing">Read the Aktau financing case</a><a href="https://github.com/vassiliylakhonin/central-asia-caspian-hybrid-intelligence-skill">Central Asia–Caspian Hybrid Intelligence Skill</a><a href="https://middle-corridor-deal-risk-gate.agendamcp.dpdns.org/">Middle Corridor Deal Risk Gate: shipment evidence review</a></div>
      </div>
      <div class="row">
        <h3 id="evidence">AI citation checks and evidence review</h3>
        <p>Before sending a client or donor an AI-generated report, Agenda Intelligence MD’s Agent Output Verification helps reviewers spot missing references, check quoted passages against supplied text, and flag figures that need a closer look. The saved fictional report claims 120 participants while its supplied source says 102: hold for repair, and after correction still hold for human review. Browser and MCP checks do not establish factual truth, semantic entailment or source authenticity.</p>
        <div class="links"><a href="https://output-verification.agendamcp.dpdns.org/">Agent Output Verification citation checker</a><a href="https://output-verification.agendamcp.dpdns.org/#one-claim-review">Read the free saved example</a><a href="#donor-report-qa">Request a written scope for a human report review</a><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md">Agenda Intelligence MD source code</a><a href="${COPPER_CASE_PATH}">Copper shipment teaching case</a><a href="/research/kounrad-copper-rights">Kounrad copper rights evidence check</a></div>
      </div>
      <div class="row">
        <h3 id="agents">AI agent authorization and human oversight</h3>
        <p>Vizier is an open-source AI agent action authorization project. It checks a proposed tool call against policy and a signed delegation grant before execution. The free fictional missing-grant example returns BLOCK without executing a purchase; a real gateway must enforce the result, and direct tool access can bypass it.</p>
        <div class="links"><a href="https://github.com/vassiliylakhonin/vizier">Vizier source code and pilot guide</a><a href="https://vizier.agendamcp.dpdns.org/playground#missing-grant">Vizier authorization playground (saved example)</a><a href="https://github.com/vassiliylakhonin/vizier#enforce-authorization-on-your-own-mcp-tools">MCP enforcement proxy setup</a><a href="https://vizier.agendamcp.dpdns.org/playground#guard-one-release">Scope one assisted deployment integration</a></div>
      </div>
    </div>
  </section>

  <section class="section split" aria-labelledby="contact">
    <h2 id="contact">Work with me</h2>
    <div>
      <p>Tell me what decision or handoff you are working on, what you need back, and by when. Please leave out confidential files until we agree how to share them.</p>
      <div class="links"><a class="contact-address" data-portfolio-action="email_contact" href="mailto:${escapeHtml(contactEmail)}">${escapeHtml(contactEmail)}</a><a href="https://www.linkedin.com/in/vassiliy-lakhonin/">LinkedIn</a><a href="https://github.com/vassiliylakhonin">GitHub</a></div>
    </div>
  </section>

  <section class="section split" aria-labelledby="agent-developers">
    <h2 id="agent-developers">For agent developers</h2>
    <div>
      <p>Start with the free research router. It suggests a specialist, flags missing inputs, and drafts a request. It does not send the request, commission work, or authorize payment.</p>
      <div class="links"><a data-portfolio-action="corridor_demo" href="https://corridor-sanctions-assistant.agendamcp.dpdns.org/?source=research-desk&amp;example=1#worked-example">Router example</a><a data-portfolio-action="corridor_card" href="https://corridor-sanctions-assistant.agendamcp.dpdns.org/.well-known/agent-card.json">A2A Agent Card</a><a href="/.well-known/mcp/server-card.json">MCP server card</a><a href="/.well-known/ai-catalog.json">AI catalog</a><a href="/llms.txt">Integration guide</a></div>
    </div>
  </section>
</main>
<footer class="links"><a href="/trust">Trust and limitations</a><a href="/privacy">Privacy</a></footer>
<script src="${PORTFOLIO_SCRIPT}" defer></script>
</body>
</html>`;
}
