import { MOINTY_CASE_PATH, MOINTY_CASE_TITLE, MOINTY_CASE_DESCRIPTION } from './mointy-rail-case.js';

// Published, read-only work samples. These are not callable A2A or MCP skills.
export const PUBLIC_RESEARCH_CASES = Object.freeze([
  {
    id: 'kazakhstan-china-crossing-times',
    title: 'Kazakhstan–China border crossing times',
    path: '/research/kazakhstan-china-border-crossing-times',
    description: 'Compare road wait times at Nur Zholy and Horgos with rail figures at Altynkol using published CAREC and KTZ records. Check the scope before combining figures.',
    queries: ['Kazakhstan China border crossing times Nur Zholy Horgos Altynkol', 'CAREC CPMM road versus rail border crossing Kazakhstan China'],
    dataPath: '/research/kazakhstan-china-border-crossing-times.json',
  },
  {
    id: 'ecmr-d25a-handoff',
    title: 'What can valid eCMR D25A XML lose in a handoff?',
    path: '/research/ecmr-d25a-handoff',
    description: 'An independent synthetic road-freight example: compare sender and receiver XML after UNECE UN/CEFACT schema validation. Not a field pilot or certification.',
    queries: ['UNECE UN CEFACT eCMR D25A XML handoff example', 'how to compare sender and receiver eCMR freight data'],
  },
  {
    id: 'aktau-port-financing',
    title: 'Aktau Port financing: what the public figures show',
    path: '/research/aktau-port-financing',
    description: 'Reconcile the EBRD loan and grant ceilings with disclosed Aktau terminal costs. A difference is not by itself a funding gap.',
    queries: ['EBRD Aktau Port Modernisation loan grant financing', 'Middle Corridor Aktau container terminal announced financing'],
  },
  {
    id: 'mointy-kyzylzhar-railway',
    title: MOINTY_CASE_TITLE,
    path: MOINTY_CASE_PATH,
    description: MOINTY_CASE_DESCRIPTION,
    queries: ['Mointy Kyzylzhar railway length 322.3 366 km', 'Moiynty Kyzylzhar Middle Corridor rail opening freight capacity financing'],
  },
]);

export const RESEARCH_INTERFACE_PATH = '/.well-known/corridor-research.json';

export function publishedCaseListHtml(escapeHtml) {
  return PUBLIC_RESEARCH_CASES.map(({path,title,description,dataPath}) =>
    `<li><h3><a href="${escapeHtml(path)}">${escapeHtml(title)}</a></h3><p>${escapeHtml(description)}${dataPath ? ` <a href="${escapeHtml(dataPath)}">Get the crossing-time data (JSON)</a>` : ''}</p></li>`
  ).join('');
}

export function publishedCaseGuide(origin, includeResearchInterface = false) {
  const items = PUBLIC_RESEARCH_CASES.map(({path,title,description,dataPath}) =>
    `- [${title}](${origin}${path}) — ${description}${dataPath ? ` [Companion data (JSON)](${origin}${dataPath}).` : ''}`
  );
  return '\n\n## Published Central Asia case studies (read only)\n' + items.join('\n') +
    (includeResearchInterface ? `\n\n## Experimental research interface\n- [Research MCP contract](${origin}${RESEARCH_INTERFACE_PATH}) — starts private research jobs for supported segments; not a lookup service for the case studies above. Shared limits and review apply.\n` : '\n');
}

export function publishedCaseCatalog(origin, host) {
  return PUBLIC_RESEARCH_CASES.flatMap(({id,path,title,description,queries,dataPath}) => {
    const item = {
      identifier: `urn:air:${host}:artifact:${id}`,
      displayName: title,
      type: 'text/html',
      url: origin + path,
      description,
      capabilities: ['read-public-case'],
      tags: ['central-asia','published-case','read-only'],
      representativeQueries: queries,
    };
    return dataPath ? [item, {
      identifier: `urn:air:${host}:artifact:${id}-data`,
      displayName: title + ' (reproducibility data)',
      type: 'application/json',
      url: origin + dataPath,
      description: 'Public JSON companion to the crossing-time case, including its sources and limits. Read-only; no agent call required.',
      capabilities: ['read-public-data'],
      tags: ['central-asia','public-data','read-only'],
      representativeQueries: ['download Kazakhstan China CAREC border crossing time data JSON'],
    }] : [item];
  });
}
