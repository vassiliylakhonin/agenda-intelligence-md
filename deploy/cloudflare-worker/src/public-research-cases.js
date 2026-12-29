import { TRIPP_PATH, TRIPP_DATA_PATH, TRIPP_TITLE, TRIPP_DESCRIPTION } from './tripp-readiness-case.js';
import { CORRIDOR_EXPOSURE_PATH, CORRIDOR_EXPOSURE_TITLE, CORRIDOR_EXPOSURE_DESCRIPTION } from './central-asia-corridor-exposure-case.js';
import { COPPER_CASE_PATH, COPPER_CASE_TITLE, COPPER_CASE_DESCRIPTION } from './copper-evidence-case.js';
import { NORTH_SOUTH_CASE_PATH, NORTH_SOUTH_CASE_TITLE, NORTH_SOUTH_CASE_DESCRIPTION } from './north-south-rail-case.js';
import { DATA_CENTER_POWER_PATH, DATA_CENTER_POWER_TITLE, DATA_CENTER_POWER_DESCRIPTION } from './data-center-power-case.js';
import { KOUNRAD_PATH, KOUNRAD_TITLE, KOUNRAD_DESCRIPTION } from './kounrad-rights-case.js';
import { MOINTY_CASE_PATH, MOINTY_CASE_TITLE, MOINTY_CASE_DESCRIPTION } from './mointy-rail-case.js';

import { KURYK_DELAY_PATH, KURYK_DELAY_TITLE, KURYK_DELAY_DESCRIPTION } from './kuryk-alat-delay-case.js';

import { SHIPMENT_CARD_PATH, SHIPMENT_CARD_TITLE, SHIPMENT_CARD_DESCRIPTION } from './shipment-decision-card.js';

// Published, read-only work samples. These are not callable A2A or MCP skills.
export const PUBLIC_RESEARCH_CASES = Object.freeze([
  {
    id:'tripp-commercial-readiness', title:TRIPP_TITLE, path:TRIPP_PATH,
    description:TRIPP_DESCRIPTION, dataPath:TRIPP_DATA_PATH,
    dataLabel:'Get the seven-condition evidence packet (JSON)',
    dataDescription:'Dated TRIPP evidence matrix, volume and published tariff boundaries; no shipment evaluation.',
    dataQueries:['TRIPP Kazakhstan commercial readiness evidence data', 'TRIPP freight commitments capacity through rate checklist JSON'],
    queries:['TRIPP Kazakhstan freight commitments 11 million tonnes', 'Trump Route commercial readiness Middle Corridor tariff and data requirements']
  },
  {
    id: 'central-asia-corridor-exposure-2027',
    title: CORRIDOR_EXPOSURE_TITLE,
    path: CORRIDOR_EXPOSURE_PATH,
    description: CORRIDOR_EXPOSURE_DESCRIPTION,
    queries: ['Uzbekistan Iran transit trade 2025 5.221 billion', 'China Kyrgyzstan Uzbekistan railway Kazakhstan transit competition 2027', 'Central Asia corridor exposure evidence review'],
  },
  {
    id: 'data-center-power-readiness-kazakhstan-memphis',
    title: DATA_CENTER_POWER_TITLE,
    path: DATA_CENTER_POWER_PATH,
    description: DATA_CENTER_POWER_DESCRIPTION,
    queries: ['Kazakhstan AI data center power readiness gas allocation JMOT04', 'Memphis Colossus data center 150 MW utility power evidence versus planned generation'],
  },
  {
    id: 'kazakhstan-china-crossing-times',
    title: 'Kazakhstan–China border crossing times: CAREC data',
    path: '/research/kazakhstan-china-border-crossing-times',
    description: 'Compare historical CAREC road figures for Nur Zholy and Horgos and rail figures for Dostyk and Altynkol. These are not current waits.',
    queries: ['Kazakhstan China border crossing times Nur Zholy Horgos Altynkol', 'CAREC CPMM road versus rail border crossing Kazakhstan China'],
    dataPath: '/research/kazakhstan-china-border-crossing-times.json',
  },
  {
    id: 'ecmr-d25a-handoff',
    title: 'eCMR D25A XML validation: what a freight handoff can lose',
    path: '/research/ecmr-d25a-handoff',
    description: 'See how carrier and goods-line differences can survive UN/CEFACT D25A schema validation, with 20 synthetic electronic consignment note pairs.',
    queries: ['UNECE UN CEFACT eCMR D25A XML handoff example', 'how to compare sender and receiver eCMR freight data'],
  },
  {
    id: 'shipment-decision-card',
    title: SHIPMENT_CARD_TITLE,
    path: SHIPMENT_CARD_PATH,
    description: SHIPMENT_CARD_DESCRIPTION,
    queries: ['compare freight rates terminal to warehouse on same scope', '中欧物流 两份报价 送仓费用 预约收货'],
  },
  {
    id: 'kuryk-alat-departure-evidence',
    title: KURYK_DELAY_TITLE,
    path: KURYK_DELAY_PATH,
    description: KURYK_DELAY_DESCRIPTION,
    queries: ['Kuryk Alat ferry departure delay evidence', 'booked versus actual ferry departure with operator notice'],
  },
  {
    id: 'north-south-rail-evidence',
    title: NORTH_SOUTH_CASE_TITLE,
    path: NORTH_SOUTH_CASE_PATH,
    description: NORTH_SOUTH_CASE_DESCRIPTION,
    queries: ['Kazakhstan Turkmenistan Iran North South rail corridor evidence', 'North South corridor freight reported 2025 growth and infrastructure'],
  },
  {
    id: 'copper-shipment-evidence',
    title: COPPER_CASE_TITLE,
    path: COPPER_CASE_PATH,
    description: COPPER_CASE_DESCRIPTION,
    queries: ['UNTP copper shipment evidence loading departure timestamp comparison', 'copper shipment traceability documentary evidence training example'],
  },
  {
    id: 'kounrad-copper-rights',
    title: KOUNRAD_TITLE,
    path: KOUNRAD_PATH,
    description: KOUNRAD_DESCRIPTION,
    queries: ['Kounrad copper subsoil contract 2447 Sary Kazna CAML', 'who holds the Kounrad copper rights'],
  },
  {
    id: 'aktau-port-financing',
    title: 'Aktau Port financing: what the public figures show',
    path: '/research/aktau-port-financing',
    description: 'Compare published project costs with the EBRD and EU financing disclosures. The figures have different scopes and do not establish a funding gap.',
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
  return PUBLIC_RESEARCH_CASES.map(({path,title,description,dataPath,dataLabel}) =>
    `<li><h3><a href="${escapeHtml(path)}">${escapeHtml(title)}</a></h3><p>${escapeHtml(description)}${dataPath ? ` <a href="${escapeHtml(dataPath)}">${escapeHtml(dataLabel || 'Get the crossing-time data (JSON)')}</a>` : ''}</p></li>`
  ).join('');
}

export function publishedCaseGuide(origin, includeResearchInterface = false) {
  const items = PUBLIC_RESEARCH_CASES.map(({path,title,description,dataPath}) =>
    `- [${title}](${origin}${path}) — ${description}${dataPath ? ` [Companion data (JSON)](${origin}${dataPath}).` : ''}`
  );
  return '\n\n## Published Central Asia case studies (read only)\n' + items.join('\n') +
    (includeResearchInterface ? `\n\n## Experimental research interface\n- [Research MCP contract](${origin}${RESEARCH_INTERFACE_PATH}) — starts private research jobs for supported segments; not a lookup service for the case studies above. Shared limits and review apply.\n` : '\n');
}

export function publishedCaseCatalog(origin, host, caseId = null) {
  return PUBLIC_RESEARCH_CASES.filter(({id}) => !caseId || id === caseId).flatMap(({id,path,title,description,queries,dataPath,dataDescription,dataQueries}) => {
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
      description: dataDescription || 'Public JSON companion to the crossing-time case, including its sources and limits. Read-only; no agent call required.',
      capabilities: ['read-public-data'],
      tags: ['central-asia','public-data','read-only'],
      representativeQueries: dataQueries || ['download Kazakhstan China CAREC border crossing time data JSON'],
    }] : [item];
  });
}
