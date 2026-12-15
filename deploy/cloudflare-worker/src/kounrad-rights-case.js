import { agendaEditorialCss, agendaNavCss, agendaNavHtml } from './site-nav.js';
import { SUPPORT_CONTACT_EMAIL } from './profiles.js';

export const KOUNRAD_PATH = '/research/kounrad-copper-rights';
export const KOUNRAD_TITLE = 'Who holds the Kounrad copper rights?';
export const KOUNRAD_DESCRIPTION = 'Compare the named holder of Kazakhstan subsoil contract 2447 with CAML’s group disclosure and the role of the cathode processor.';

export function kounradCaseHtml(origin, escapeHtml) {
  const url=escapeHtml(origin+KOUNRAD_PATH);
  const mail='mailto:'+escapeHtml(SUPPORT_CONTACT_EMAIL)+'?subject=Kounrad%20asset%20evidence%20review%20%7C%20Agenda';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(KOUNRAD_TITLE)} | Agenda Intelligence</title><meta name="description" content="${escapeHtml(KOUNRAD_DESCRIPTION)}"><link rel="canonical" href="${url}"><style>${agendaEditorialCss}${agendaNavCss}
  main{max-width:48rem;margin:2rem auto;padding:0 1.25rem}section{border-top:1px solid #d0d9d2;margin-top:1.75rem;padding-top:1rem}li{margin:.75rem 0}a{overflow-wrap:anywhere}blockquote{border-inline-start:.25rem solid #185743;margin:1rem 0;padding:.2rem 1rem}.cta{display:inline-block;padding:.75rem 1rem;background:#185743;color:white;border-radius:.3rem}</style></head>
  <body class="agenda-editorial">${agendaNavHtml()}<main id="main-content">
  <p>Worked example · Public records checked 15 December 2026</p><h1>${escapeHtml(KOUNRAD_TITLE)}</h1>
  <p>The answer depends on the role. <strong>Sary Kazna LLP</strong> is named in the register for contract 2447. <strong>Central Asia Metals plc (CAML)</strong> reports that it owns and operates the copper-recovery business. <strong>Kounrad Copper Company LLP</strong> is identified by Sary Kazna as the cathode processor.</p>
  <section><h2>What the records say</h2><ul>
  <li><a href="https://minerals.e-qazyna.kz/ru/guest/reestr/contract/list/30001161/View">Kazakhstan public register: contract No. 2447</a>. Signed 20 August 2007; listed end date 20 August 2034. The named subsoil user is Sary Kazna LLP (BIN 060240015312); the listed scope is copper in the historical Kounrad mine dumps. Its <a href="https://minerals.e-qazyna.kz/ru/guest/reestr/applicant/list/060240015312">register profile</a> shows the contract as active.</li>
  <li><a href="https://www.centralasiametals.com/our-portfolio/kounrad/">CAML: Kounrad operations</a>. The group says it completed the acquisition of the remaining 40% of the operation in May 2014 and describes its copper recovery from historical waste dumps.</li>
  <li><a href="https://www.sarykazna.kz/">Sary Kazna: company and production</a>. The company identifies CAML as parent and says it supplies copper-bearing solution to Kounrad Copper Company LLP for processing into cathodes.</li>
  </ul></section>
  <section><h2>Use this in an investment memo</h2><blockquote>CAML reports sole ownership and operation of the Kounrad copper-recovery business. The Kazakhstan register lists Sary Kazna LLP as the subsoil user under contract No. 2447 for copper in the historical Kounrad mine dumps.</blockquote>
  <p>Do not read this as a licence held by CAML in its own name or as a right over the entire former open pit. If a decision depends on a particular dump or parcel, request the current signed contract and amendments with the coordinate schedule. This public-record case is not a legal title opinion or a reserves assessment.</p></section>
  <section><h2>Check one claim about a Kazakhstan asset</h2><p>Start with the asset name, one claim and any public source link. Do not send confidential documents in the first message.</p><p><a class="cta" href="${mail}">Request a one-asset evidence review</a> <small>(opens email)</small></p><p>Looking at a shipment instead? <a href="/research/copper-shipment-evidence">See the copper shipment evidence case</a>.</p></section>
  </main></body></html>`;
}
