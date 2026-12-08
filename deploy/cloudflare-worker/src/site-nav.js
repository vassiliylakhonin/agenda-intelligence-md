// Navigation for Agenda's public editorial pages. Specialized Workers keep their own controls.
const items = [
  ['projects', '/project-directory', 'Projects &amp; cases'],
  ['services', '/work-with-vassiliy', 'Work with Vassiliy'],
];

export const agendaNavCss = `
.agenda-masthead {
  box-sizing:border-box; width:100%; max-width:none; margin:0;
  padding:0; border:0; border-bottom:1px solid #cbd6ce;
  background:#faf9f5; color:#192722; font:400 1rem/1.35 system-ui,sans-serif;
}
.agenda-masthead .agenda-nav {
  display:flex; align-items:center; flex-wrap:wrap; gap:.25rem clamp(.5rem,2vw,1.35rem);
  box-sizing:border-box; max-width:68rem; margin:auto; padding:.5rem clamp(1rem,4vw,2.25rem);
}
.agenda-masthead .agenda-nav a {
  box-sizing:border-box; display:inline-flex; align-items:center; min-height:2.75rem;
  padding:.15rem .15rem 0; border-bottom:2px solid transparent;
  color:#174a39; font-size:.9rem; font-weight:500; text-decoration:none;
}
.agenda-masthead .agenda-nav .agenda-brand {margin-inline-end:auto;font-weight:750;letter-spacing:-.02em}
.agenda-masthead .agenda-nav a:hover {text-decoration:underline;text-underline-offset:.23em}
.agenda-masthead .agenda-nav a[aria-current] {border-color:#174a39;color:#192722;font-weight:700}
.agenda-masthead .agenda-nav a:focus-visible {outline:2px solid #174a39;outline-offset:2px}
@media (max-width:30rem) {
  .agenda-masthead .agenda-nav {gap:.1rem .65rem;padding-top:.25rem}
  .agenda-masthead .agenda-nav .agenda-brand {flex-basis:100%}
}
`;

export function agendaNavHtml(active, section = false) {
  return `<header class="agenda-masthead"><nav class="agenda-nav" aria-label="Site"><a class="agenda-brand" href="/"${active === 'home' ? ' aria-current="page"' : ''}>Agenda Intelligence</a>${
    items.map(([key, href, label]) => `<a href="${href}"${active === key ? ` aria-current="${section ? 'location' : 'page'}"` : ''}>${label}</a>`).join('')
  }</nav></header>`;
}
