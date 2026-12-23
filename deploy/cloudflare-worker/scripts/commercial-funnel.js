// Private read-only rollup of independent event populations. No raw data,
// caller identifiers, user agents, prompts, contact details or IDs are printed.
import { pathToFileURL } from 'node:url';
import { normalizePortfolioSource } from '../src/portfolio-analytics.js';
const EVENTS = ['agenda_intelligence_a2a_funnel','agenda_intelligence_a2a_usage','agenda_portfolio_engagement'];
const EXTERNAL = new Set(['external','unsigned_external']);
const EXCLUDED_TRAFFIC = new Set(['self_test','owner_synthetic','benchmark_probe','verification_probe','machine_probe']);
const SUCCESS = new Set([
  'allow','review','block','pass','fail','verified','needs_review','completed','ready','not_ready',
  'ready_with_conditions','go','no_go','conditional_go','supported','unsupported','partially_supported',
  'request_evidence','insufficient_evidence','safe','unsafe','hold','accept','reject','approve','deny',
  'settle','refund','escalate','escalate_before_offtake','escalate_before_signature','block_until_verified',
  'stop','allow_low_risk','escalate_before_fixture','escalate_before_onboarding','proceed_to_validation',
  'verify_before_relay','block_unsafe_claims','not_decision_ready'
]);
const EMAIL_ACTIONS = new Set(['email_research','email_freight','email_contact','email_mcp_review',
  'email_recurring_review','email_programme_mel','email_donor_review','email_sanctions_review',
  'email_bank_review','copper_review_email_click','ecmr_review_email_click','shipment_review_email_click',
  'aktau_contact_click']); // the Aktau case goes directly to mailto
const normalizeLabel = value => typeof value==='string'&&/^[a-z][a-z0-9_-]{0,63}$/i.test(value) ? value : 'unknown';
const candidate = row => EXTERNAL.has(row.caller_kind) && !EXCLUDED_TRAFFIC.has(row.traffic_class) && row.likely_probe!==true;
const success = row => SUCCESS.has(row.outcome?.status) && SUCCESS.has(row.outcome?.decision);
export function summarizeCommercialFunnel(rows) {
  const counts = new Map();
  const increment = (stage, profile='agenda', label='all', origin='all') => {
    const key=[stage,normalizeLabel(profile),normalizeLabel(label),normalizeLabel(origin)].join('\t');
    counts.set(key,(counts.get(key)??0)+1);
  };
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    if (row.event === EVENTS[0] && row.rpc_outcome==='success') {
      const origin = candidate(row) ? 'external_candidate' : EXTERNAL.has(row.caller_kind) ? 'excluded_probe' : 'excluded_or_unknown';
      if (row.step==='mcp_tools_list') increment('mcp_tools_list',row.agent_profile,'all',origin);
      if (row.step==='mcp_resources_list' && row.provider_listed===true) increment('provider_listed','agenda','all',origin);
      if (row.step==='mcp_provider_read' && row.agent_profile==='agenda' && row.provider_read===true) increment('provider_read','agenda','all',origin);
    }
    // One observed usage event, not a unique session or a payment.
    // A synthetic exercise is never included in domain completions.
    if (row.event===EVENTS[1] && row.jsonrpc_method==='tools/call' && success(row)) {
      if (row.tool_name==='shipment_recovery_demo') {
        const maybeExternal=EXTERNAL.has(row.caller_kind) && (!row.likely_probe || row.probe_reason==='short_prompt') &&
          !['self_test','owner_synthetic','benchmark_probe','verification_probe'].includes(row.traffic_class);
        increment('synthetic_demo_completed',row.agent_profile,row.tool_name,maybeExternal?'external_candidate':'excluded_or_unknown');
      } else if (row.usage_category==='domain' && candidate(row)) {
        increment('candidate_domain_completion',row.agent_profile,row.tool_name ?? 'unknown',row.authentication_status==='deployment_key_validated'?'key_validated':'unverified');
      }
    }
    if (row.event===EVENTS[2] && row.event_version===1 && row.source!=='owner_test') {
      // A source label is an explicit/referrer category, not a verified installation or lead.
      const origin = normalizePortfolioSource(row.source, row.entry);
      if (row.action==='page_view') increment('portfolio_page_view','agenda',row.entry,origin);
      if (EMAIL_ACTIONS.has(row.action)) increment('email_link_click','agenda',row.action,origin);
      if (['ecmr_contact_click','copper_contact_click','mointy_contact_click','contact_section'].includes(row.action)) increment('contact_page_link_click','agenda',row.action,origin);
    }
  }
  return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([key,count])=>({stage:key.split('\t')[0],profile:key.split('\t')[1],label:key.split('\t')[2],origin:key.split('\t')[3],count}));
}

const MAX_ROWS=1000;
async function query(id,token,event,from,to,fetchImpl=fetch) {
  const response=await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${id}/workers/observability/telemetry/query`,{
    method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
    body:JSON.stringify({queryId:'commercial-funnel-v1',timeframe:{from,to},limit:MAX_ROWS,view:'events',
      parameters:{datasets:['cloudflare-workers'],filters:[{key:'event',operation:'eq',type:'string',value:event}]}})
  });
  const payload=await response.json();
  if(!response.ok||!payload.success)throw new Error(`Observability query failed (HTTP ${response.status}).`);
  const box=payload.result?.events;
  const rows=Array.isArray(box)?box:box?.events;
  if(!Array.isArray(rows))throw new Error('Observability query did not return rows.');
  const level=Number(payload.result?.statistics?.abr_level ?? NaN);
  const limited=rows.length>=MAX_ROWS || level>1;
  if(limited && to-from>60000){
    const mid=Math.floor((from+to)/2);
    const a=await query(id,token,event,from,mid,fetchImpl);
    const b=await query(id,token,event,mid+1,to,fetchImpl);
    return {rows:[...a.rows,...b.rows],incomplete:a.incomplete||b.incomplete};
  }
  return {rows:rows.map(row=>row.source).filter(row=>row?.event===event),incomplete:limited||!Number.isFinite(level)||level<1};
}

async function main() {
  const id=process.env.CF_ACCOUNT_ID, token=process.env.AGENDA_OBSERVABILITY_TOKEN;
  const hours=Number(process.argv[2]??24);
  if(!/^[a-f0-9]{32}$/i.test(id??'')||!token||!Number.isInteger(hours)||hours<1||hours>72)
    throw new Error('Set CF_ACCOUNT_ID and read-only AGENDA_OBSERVABILITY_TOKEN; pass 1–72 hours.');
  const end=Date.now(),start=end-hours*3600000;
  const rows=[],coverage={};
  for(const event of EVENTS){
    let incomplete=false;
    for(let from=start;from<end;from+=21600000){
      const result=await query(id,token,event,from,Math.min(end,from+21600000)-1);
      rows.push(...result.rows);
      incomplete||=result.incomplete;
    }
    coverage[event]=incomplete?'sampled_capped_or_unknown':'observed_uncapped';
  }
  console.log(JSON.stringify({window:{from:new Date(start).toISOString(),to_exclusive:new Date(end).toISOString()},
    coverage,counts:summarizeCommercialFunnel(rows),warning:'Independent event populations; no conversion attribution, historical instrumentation backfill, unique people, paid completions or revenue. Missing rows are not proof of zero activity.'},null,2));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
}
