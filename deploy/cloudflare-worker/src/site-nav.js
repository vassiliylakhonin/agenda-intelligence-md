// Navigation for Agenda's public editorial pages. Specialized Workers keep their own controls.
const items = [
  ['projects', '/project-directory', 'Projects &amp; cases'],
  ['services', '/work-with-vassiliy', 'Work with Vassiliy'],
];

// Shared editorial palette, layout and heading scale. Specialist consoles keep their own theme.
export const agendaEditorialCss = `
.agenda-editorial {
  --agenda-paper:#faf9f5; --agenda-surface:#fffefa;
  --agenda-ink:#192722; --agenda-muted:#43534a; --agenda-line:#cbd6ce;
  --agenda-link:#174a39; --agenda-link-hover:#12382b; --agenda-soft:#eef3ee;
  --agenda-width:68rem; --agenda-gutter:clamp(1rem,4vw,2.25rem);
  --agenda-serif:Georgia,serif; --agenda-sans:system-ui,sans-serif;
  margin:0; background:var(--agenda-paper); color:var(--agenda-ink);
  font:1rem/1.65 var(--agenda-sans);
}
.agenda-editorial > main {
  box-sizing:border-box; width:100%; max-width:var(--agenda-width);
  margin:auto; padding:1.25rem var(--agenda-gutter) 3rem;
}
.agenda-editorial > main > h1,
.agenda-editorial > main > .hero > h1 {
  font:700 clamp(2.15rem,6vw,4rem)/1.12 var(--agenda-serif);
  letter-spacing:-.025em; max-width:23ch; margin:.7rem 0 1rem;
}
.agenda-editorial > main a {text-underline-offset:.2em}
.agenda-editorial > main a:focus-visible {outline:2px solid var(--agenda-link);outline-offset:3px}
.agenda-editorial > main > .agenda-kicker,
.agenda-editorial > main > .hero > .agenda-kicker {margin:0;font-size:.9rem;font-weight:650;color:var(--agenda-muted)}
`;

export const agendaNavCss = `
.agenda-masthead {
  box-sizing:border-box; width:100%; max-width:none; margin:0;
  padding:0; border:0; border-bottom:1px solid #cbd6ce;
  background:#faf9f5; color:#192722; font:400 1rem/1.35 system-ui,sans-serif;
}
.agenda-masthead .agenda-nav {
  display:flex; align-items:center; flex-wrap:wrap; gap:.25rem clamp(.5rem,2vw,1.35rem);
  box-sizing:border-box; max-width:var(--agenda-width,68rem); margin:auto; padding:.5rem var(--agenda-gutter,clamp(1rem,4vw,2.25rem));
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
  .agenda-masthead .agenda-nav {display:grid;grid-template-columns:max-content minmax(0,1fr);gap:.1rem .65rem;padding-top:.25rem}
  .agenda-masthead .agenda-nav a {justify-self:start}
  .agenda-masthead .agenda-nav .agenda-brand {grid-column:1/-1}
}
`;

export function agendaNavHtml(active, section = false, homePath = "/overview") {
  return `<header class="agenda-masthead"><nav class="agenda-nav" aria-label="Site"><a class="agenda-brand" href="${homePath}"${active === 'home' ? ' aria-current="page"' : ''}>Agenda Intelligence</a>${
    items.map(([key, href, label]) => `<a href="${href}"${active === key ? ` aria-current="${section ? 'location' : 'page'}"` : ''}>${label}</a>`).join('')
  }</nav></header>`;
}
