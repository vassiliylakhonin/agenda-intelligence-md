import { REPORT_RECONCILIATION_PUBLIC_HTML, REPORT_RECONCILIATION_OFFLINE_HTML, REPORT_RECONCILIATION_SCRIPT_HASH } from './report-reconciliation-generated.js';

export const REPORT_RECONCILIATION_PATH='/report-evidence-reconciliation';
export const REPORT_RECONCILIATION_DOWNLOAD_PATH=REPORT_RECONCILIATION_PATH+'.html';
const description='Free browser-local comparison of explicit report metrics and supplied source records. Produces a CSV/JSON repair queue with differences and source references. Not a hosted evaluation, factuality check, source authentication or authorization.';
const headers={
  'content-type':'text/html; charset=utf-8',
  'cache-control':'no-store',
  'x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer',
  'content-security-policy':"default-src 'none'; script-src 'sha256-"+REPORT_RECONCILIATION_SCRIPT_HASH+"'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'permissions-policy':'camera=(), microphone=(), geolocation=()'
};

export function handleReportReconciliation(request) {
  const url=new URL(request.url);
  if (!['GET','HEAD'].includes(request.method)) {
    return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
  }
  if (url.pathname===REPORT_RECONCILIATION_PATH+'/') {
    return Response.redirect(url.origin+REPORT_RECONCILIATION_PATH+url.search,308);
  }
  const offline=url.pathname===REPORT_RECONCILIATION_DOWNLOAD_PATH;
  return new Response(request.method==='HEAD'?null:offline?REPORT_RECONCILIATION_OFFLINE_HTML:REPORT_RECONCILIATION_PUBLIC_HTML,{
    status:200,
    headers:{...headers,...(offline?{'content-disposition':'attachment; filename="report-evidence-reconciliation.html"','x-robots-tag':'noindex'}:{})}
  });
}

export function reportReconciliationCatalog(origin,host) {
  return [
    {identifier:'urn:air:'+host+':resource:report-evidence-reconciliation',displayName:'Report evidence reconciliation (local browser tool)',type:'text/html',
      url:origin+REPORT_RECONCILIATION_PATH,description,capabilities:['local-supplied-record-comparison'],
      tags:['report-reconciliation','csv','local-only','human-review'],
      representativeQueries:['compare report figures with a source ledger','export a report repair queue with source references','reconcile metrics before submitting a client report']},
    {identifier:'urn:air:'+host+':artifact:report-evidence-reconciliation-offline',displayName:'Download standalone report reconciliation tool',type:'text/html',
      url:origin+REPORT_RECONCILIATION_DOWNLOAD_PATH,description:description+' Download and open offline. No wallet, hosted quota or payment.',
      capabilities:['download-local-tool'],tags:['offline','csv','human-review']}
  ];
}
export function reportReconciliationGuide(origin) {
  return '\n\n## Report evidence reconciliation (free, local)\n- [Compare report and source CSV records]('+origin+REPORT_RECONCILIATION_PATH+') — exact metric/period/scope/unit comparison, with conditional suggestions, references and downloadable CSV/JSON review queue. No upload, hosted call, wallet, payment, source authentication or automatic correction. [Download standalone file]('+origin+REPORT_RECONCILIATION_DOWNLOAD_PATH+'). Includes a fictional five-row example. Human review required.\n';
}
