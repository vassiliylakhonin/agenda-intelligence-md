// Read aggregated portfolio counts, never print raw events. Private operator CLI.
// CF_ACCOUNT_ID and AGENDA_OBSERVABILITY_TOKEN must be set to a read-only token.
const id=process.env.CF_ACCOUNT_ID;
const token=process.env.AGENDA_OBSERVABILITY_TOKEN;
const usage = 'Set CF_ACCOUNT_ID and the read-only AGENDA_OBSERVABILITY_TOKEN; pass 1–72 hours or --week YYYY-MM-DD (Monday, Almaty).';
if (!/^[a-f0-9]{32}$/i.test(id ?? '') || !token) throw new Error(usage);
const week = process.argv[2] === '--week';
let end = Date.now(), start;
if (week) {
  const day = process.argv[3] ?? '';
  const midnight = new Date(day + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+midnight)
    || midnight.toISOString().slice(0,10) !== day || midnight.getUTCDay() !== 1) throw new Error(usage);
  start = +midnight - 5*3600000;
  end = start + 7*86400000;
  if (end > Date.now()) throw new Error('Choose a completed Almaty week.');
} else {
  const hours = Number(process.argv[2] ?? 24);
  if (!Number.isInteger(hours) || hours<1 || hours>72) throw new Error(usage);
  start = end-hours*3600000;
}
const counts=new Map();
const warnings=[];
for(let from=start;from<end;from+=21600000){
  const to=Math.min(end,from+21600000)-1;
  const res=await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/workers/observability/telemetry/query`,{
    method:'POST',headers:{Authorization:`Bearer ${token}`,'content-type':'application/json'},
    body:JSON.stringify({queryId:'portfolio-engagement-v1',timeframe:{from,to},limit:1000,view:'events',
      parameters:{datasets:['cloudflare-workers'],filters:[{key:'event',operation:'eq',type:'string',value:'agenda_portfolio_engagement'}]}})
  });
  const j=await res.json();
  if(!res.ok || !j.success) throw new Error(`Workers Logs query failed (HTTP ${res.status}).`);
  const box=j.result?.events;
  const rows=Array.isArray(box) ? box : box?.events;
  if(!Array.isArray(rows)) throw new Error('Workers Logs did not return an event array.');
  if(rows.length>=1000 || Number(j.result?.statistics?.abr_level ?? 1)>1){
    warnings.push('A window was capped or sampled. Counts are incomplete; use a smaller requested range.');
  }
  for(const {source:row} of rows){
    if(row?.event !== 'agenda_portfolio_engagement' || row?.event_version !== 1) continue;
    if([row.source,row.entry,row.action].some(v=>typeof v!=='string'||!/^([a-z_]+)$/.test(v))) continue;
    const key=[row.source,row.entry,row.action].join('\t');
    counts.set(key,(counts.get(key)??0)+1);
  }
}
console.log(`Observed events only: ${new Date(start).toISOString()} up to (exclusive) ${new Date(end).toISOString()}`);
console.log('source\tentry\taction\tcount');
for(const [k,n] of [...counts].sort(([a],[b])=>a.localeCompare(b))) console.log(`${k}\t${n}`);
if (week) {
  console.log('\nObserved events by case and source (not linked visits)');
  console.log('entry\tsource\tcase_view\tcontact_visible\tcontact_click');
  for (const entry of ['ecmr','aktau','copper']) {
    const sources = new Set([...counts.keys()].map(k=>k.split('\t')).filter(([,e])=>e===entry).map(([source])=>source));
    for (const source of [...sources].sort()) {
      const n = action => counts.get([source,entry,entry+'_'+action].join('\t'))??0;
      console.log([entry,source,n('case_view'),n('contact_visible'),n('contact_click')].join('\t'));
    }
  }
}
for(const w of new Set(warnings)) console.warn(w);
