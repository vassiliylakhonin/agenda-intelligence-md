import { hostedAccess } from './hosted-access.js';
import { pricingHtml } from './commercial-catalog.js';
import { SUPPORT_CONTACT_EMAIL, TIER_PRO_USDC_AMOUNT } from './profiles.js';

const updated = '4 December 2026';
const root = 'https://agendamcp.dpdns.org';
const titles = {
  '/trust': 'Trust and limitations',
  '/privacy': 'Privacy and data handling',
  '/terms': 'Evaluation and service terms'
};

function trustContent(profile, research) {
  return `<section aria-labelledby="scope">
    <h2 id="scope">What each service checks</h2>
    ${['agenda', 'corridor_sanctions_assistant'].includes(profile)
      ? '<p>Question routing suggests a specialist and the evidence to prepare. The recommendation is based on the question you supply. Use the specialist’s input guide to continue.</p>'
      : '<p>This specialist reviews supplied evidence against its published checks. The response identifies what was checked, what is missing and where a person should review the result.</p>'}
    <p>Agenda’s evidence reviews support a named person’s decision. Check the original sources, their dates and applicability before relying on the result. A format check or a matching quotation establishes only what the response says it checked.</p>
    ${research ? `<p><a href="/research">Corridor Research</a> is an experimental mode that retrieves selected sources and uses a model to draft findings. Its reference checks help trace the draft. A person reviews semantic support, facts and current applicability.</p>` : ''}
  </section>
  <section aria-labelledby="integration">
    <h2 id="integration">Integrating before production use</h2>
    <p>Keep authorization on the execution path. Load policy from a trusted server-side source, bind decisions to the exact action, principal and expiry, and handle replay and concurrent requests. Stop when a review is required, evidence is missing or the service fails.</p>
    <p>Review the <a href="/health/dependencies">dependency status</a> and the provenance in each result. A configured provider can be unavailable, and a reachable source can contain outdated evidence. Agree any data processing, support and availability commitments in writing. Independent security audits and institutional certification require separate evidence.</p>
  </section>
  <section aria-labelledby="access">
    <h2 id="access">Access and limits</h2>
    <p>See the <a href="/terms#access">current trial and evaluation terms</a>, the <a href="/privacy">data handling policy</a> and the <a href="/api/openapi.json">API contract</a> for this host.</p>
    <p id="task-access">For an A2A integration, read <a href="/terms#task-access">task access and recovery</a> before storing or forwarding continuation tokens.</p>
  </section>
  <section aria-labelledby="security">
    <h2 id="security">Security and source code</h2>
    <p><a href="/.well-known/security.txt">Report a vulnerability</a> · <a href="https://github.com/vassiliylakhonin/agenda-intelligence-md">Inspect the source code</a></p>
  </section>`;
}

function privacyContent(research) {
  return `<section aria-labelledby="evaluation-data">
    <h2 id="evaluation-data">Standard evaluations and operational data</h2>
    <p>Use synthetic or redacted evidence in public evaluations. Keep credentials, private keys, bank details and unredacted confidential files out of requests. Standard routing and specialist evaluations process input in memory. Selected profiles can send the information required for a check to configured providers, including Vizier. Check the profile documentation and response provenance for the checks that ran.</p>
    <p>Cloudflare hosts the service. Operational logs can include the route and time, response status, user-agent, coarse origin or referrer, request identifiers and a network-derived hash. Referral labels such as Agenda or Agenstry are self-declared and describe the link used. Browser example telemetry records actions and trace identifiers; it omits submitted evidence and result text. These identifiers can link related activity. Some operational records are copied to a private archive, which has its own retention.</p>
    <p>Trial reservations retain a hashed network key, a time and a product to enforce the shared allowance. The decision journal retains decision metadata and input hashes for 30 days in its operational store. Optional feedback sends fixed choices with ordinary request metadata. Trial feedback links to a completed check on the same network and product within seven days. Diagnostic events for malformed requests omit request bodies and raw parser messages.</p>
  </section>
  ${research ? `<section aria-labelledby="portfolio-metrics">
    <h2 id="portfolio-metrics">Portfolio visits and link counts</h2>
    <p>The portfolio and selected case pages send fixed labels for the source, page or landing section, and selected link when the page is viewed or a link is clicked. Links work without analytics. These events use no cookies or visitor identifiers and contain no raw referrer URL, email contents or submitted documents. Cloudflare operational logs are described above. The click count does not indicate that an email was sent. The script respects Global Privacy Control and Do Not Track where available.</p>
  </section>` : ''}
  <section aria-labelledby="local-workspaces">
    <h2 id="local-workspaces">Documents and quote drafts on your device</h2>
    <p>The <a href="${root}/document-archive">document archive</a> and <a href="${root}/supplier-desk">supplier workspace</a> process documents on your device. Explicit saves can retain originals in this browser profile at this site address. Anyone with access to that profile may be able to open saved copies. Use the remove-saved-copy control and manage any files or backups you exported separately.</p>
    <p>The <a href="${root}/supplier-review#supplier-quote">supplier quote form</a> builds the draft on your device. You decide whether to send it through your email provider. Agree a transfer channel before sharing documents. The separate archive feedback form sends fixed choices, without file names, excerpts or originals.</p>
  </section>
  ${research ? `<section aria-labelledby="research-data">
    <h2 id="research-data">Corridor Research jobs</h2>
    <p>The experimental Research workflow stores your question, decision context and any completed brief for up to 7 days. It temporarily stores fetched source text and raw model output with a 24-hour expiry for the working snapshot. Scheduled cleanup removes expired records. The final brief can contain source excerpts during its own retention period.</p>
    <p>Cloudflare Workers AI receives the question, decision context and selected source passages to generate the draft. Keep the private token created by your client to retrieve the job. Use redacted context. <a href="/.well-known/corridor-research.json">Research data and access contract</a></p>
  </section>` : ''}
  <section aria-labelledby="intake-data">
    <h2 id="intake-data">Intake, support and specialist requests</h2>
    <p>The <a href="/v1/request-capability">capability request inbox</a> stores submitted text, optional contact or callback details and related metadata in its operational store for 90 days. Validated requests are copied to the private operator archive. Ask the operator about retention or deletion of those copies.</p>
    <p>The CIS specialist intake has a separate 30-day operational storage period. It may send a notification with the request to the operator through the configured delivery service. Email and paid-service records are handled separately. Confirm the authorized transfer channel and retention for your assignment in writing.</p>
  </section>
  <section aria-labelledby="task-access">
    <h2 id="task-access">Task, recovery and payment records</h2>
    <p>A2A task records hold status and a hashed continuation token for 24 hours. Full inputs and artifacts are handled separately from those task records. Payment and entitlement records persist for replay protection and access. Public blockchain transfers cannot be erased by this service.</p>
    <p>Paid responses are encrypted for recovery for 24 hours. Optional trial recovery uses a private caller-generated <code>Idempotency-Key</code> to bind the encrypted result to the same network, product, tool and input for 24 hours. Recovery records can keep hashes and replay markers after results expire. Scheduled cleanup clears expired ciphertext. The recovery cache stores results and digests rather than full request inputs.</p>
  </section>
  <section aria-labelledby="access">
    <h2 id="access">Access and deletion requests</h2>
    <p>Contact <a href="mailto:${SUPPORT_CONTACT_EMAIL}">the operator</a> about access, correction, deletion or retention. Include the profile, approximate date and a non-secret reference. Keep your credentials and continuation tokens private.</p>
  </section>`;
}

function termsContent(profile, env, origin) {
  const access = hostedAccess(profile, env, origin);
  const trial = access.free_trial;
  return `<section aria-labelledby="scope">
    <h2 id="scope">Service scope</h2>
    <p>Hosted routing and evidence reviews support human decisions. Authorization stays with your operator. Confirm what checks and sources the service actually used. Human-delivered work and any availability commitments require a separate written agreement.</p>
  </section>
  <section aria-labelledby="access">
    <h2 id="access">Trial, access and prices</h2>
    ${pricingHtml(profile, access)}
    <p>Connecting, listing tools and opening saved examples are free. Check the <a href="/.well-known/x402">current operation prices</a> for the serving host before submitting an evaluation or signing a payment.</p>
    ${trial ? `<p>This profile offers ${trial.attempts_per_network} live trial attempts per shared network for this campaign, plus a separate fleet-wide daily capacity limit. HTTP, MCP and A2A share the campaign allowance. Campaign allowances do not reset daily. Check <a href="${trial.availability_endpoint}">trial availability</a>; admission is decided when you submit.</p>
    <p>Invalid input does not reserve an attempt. Technical evaluation or result-storage failures can return an attempt within the refund caps of 2 per network and product per campaign and 100 across the fleet per UTC day. Adverse findings and evidence gaps consume an admitted attempt.</p>`
      : '<p>Specialists publish their own trial terms. Campaign allowances do not reset daily.</p>'}
  </section>
  <section aria-labelledby="payments">
    <h2 id="payments">Payments and Pro access</h2>
    <p>An HTTP 402 response provides the serving operation’s payment challenge. Payment requires explicit authorization. Malformed input can return HTTP 400. One per-call payment covers the exact admitted request. Payment purchases that evaluation; the outcome depends on the evidence.</p>
    <dl>
      <dt>Standard x402 v2</dt><dd>Where enabled, use the current Base USDC challenge and send the authorization within its validity window. Retry the exact request with the original <code>PAYMENT-SIGNATURE</code> if settlement is uncertain.</dd>
      <dt>Legacy transaction claim</dt><dd>Submit the claim for a confirmed transfer within seven days, with the transaction reference and the funding wallet signature over the exact request. Keep the original <code>X-Payment-Signature</code> for retries.</dd>
      <dt>Pro access</dt><dd>Where offered, ${TIER_PRO_USDC_AMOUNT} USDC buys 30 days and 10,000 evaluation attempts. Validation failures can count toward this limit. Activate explicitly with the paying wallet’s signature. Renewal requires a new purchase.</dd>
    </dl>
  </section>
  <section aria-labelledby="task-access">
    <h2 id="task-access">Result recovery and A2A task access</h2>
    <p>Successful paid results can be recovered for 24 hours using the original request and signature. If payment was claimed and a result or key is missing, contact support with the transaction reference before making another payment.</p>
    <p>When issued, an A2A status record is available for 24 hours. Keep the private continuation token and send it as <code>X-Task-Token</code> for GetTask or continuation. A client label grants no task access. See <a href="/privacy#task-access">what gets stored</a>.</p>
  </section>
  <section aria-labelledby="human-services">
    <h2 id="human-services">Human-delivered services</h2>
    <p>Confirm scope, deliverables, fee, due date and the permitted transfer channel in a written quote before paying. Contact the operator about invoicing or refunds. <a href="${root}/supplier-review">Supplier review sample and scope</a> · <a href="${root}/archive-review">Archive review sample and scope</a></p>
  </section>`;
}

const pageDescriptions = {
  '/trust': 'What Agenda Intelligence checks, what it cannot verify, and where human review remains necessary.',
  '/privacy': 'How Agenda Intelligence handles supplied evidence, local workspaces, telemetry and payment records.',
  '/terms': 'Agenda Intelligence service conditions, evaluation access, payments, result recovery and human-delivered work.'
};
const headEscape = (value) => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function trustPage(path, profile = 'agenda', env = {}, origin = '') {
  const research = profile === 'agenda' && env.RESEARCH_ENABLED === '1';
  const content = path === '/privacy' ? privacyContent(research)
    : path === '/terms' ? termsContent(profile, env, origin)
    : trustContent(profile, research);
  const title = titles[path] || titles['/trust'];
  const nav = Object.entries(titles).map(([url, label]) =>
    `<a href="${url}"${url === path ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Agenda Intelligence</title>
    <meta name="description" content="${pageDescriptions[path] || pageDescriptions['/trust']}">
    <link rel="canonical" href="${headEscape((origin || root) + (titles[path] ? path : '/trust'))}">
    <style>
      body{font:17px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#17202b;background:#f3f5f9;margin:0}main,nav{max-width:760px;margin:auto;padding:20px 22px}main{padding-bottom:64px}nav{display:flex;flex-wrap:wrap;gap:8px 16px;border-bottom:1px solid #dfe6ee}a{color:#1e5b8c}a[aria-current=page]{font-weight:700}a:focus-visible{outline:3px solid #1e5b8c;outline-offset:3px}h1{line-height:1.2}h2{margin:28px 0 8px;font-size:1.2em}p,dl{margin:0 0 14px}dt{font-weight:700}dd{margin:0 0 14px}code{overflow-wrap:anywhere}.updated{font-size:15px;color:#536173}
    </style></head><body>
    <nav aria-label="Site"><a href="https://agendamcp.dpdns.org/overview">Agenda Intelligence</a><a href="${root}/project-directory">All projects</a>${nav}</nav>
    <main><h1>${title}</h1><p class="updated">Updated ${updated}. Operator: Vassiliy Lakhonin. <a href="mailto:${SUPPORT_CONTACT_EMAIL}">Contact</a>.</p>${content}</main>
    </body></html>`;
}
