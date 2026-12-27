// Offline deterministic report-to-source cross-check. Never infer identities,
// unit conversions, semantic support, authorization, or source authenticity.
export const columns = Object.freeze(['metric_id','period','scope','unit','value','reference']);
export function parseCsv(text) {
  if(typeof text!=='string'||text.length>500000) throw Error('CSV exceeds 500,000 characters');
  text=text.replace(/^\uFEFF/,''); const rows=[]; let row=[], field='', mode='plain';
  const push=()=>{row.push(field);field='';mode='plain'};
  const finish=()=>{push();if(row.some(v=>v!==''))rows.push(row);row=[];if(rows.length>501)throw Error('Maximum 500 data rows');};
  for(let i=0;i<text.length;i++){const c=text[i];
    if(mode==='quoted'){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else mode='closed';}else field+=c;continue;}
    if(c===','){push();continue;} if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finish();continue;}
    if(mode==='closed')throw Error('Unexpected character after closing quote');
    if(c==='"'){if(field.length)throw Error('Unexpected quote in unquoted field');mode='quoted';}else field+=c;
  }
  if(mode==='quoted')throw Error('Unclosed quoted field'); if(field||row.length||mode==='closed')finish();
  if(!rows.length||rows[0].length!==columns.length||!columns.every((k,i)=>rows[0][i]===k))throw Error('Expected header: '+columns.join(','));
  return rows.slice(1).map((r,i)=>{if(r.length!==columns.length)throw Error('Wrong field count at CSV record '+(i+2));let obj=Object.fromEntries(columns.map((k,j)=>[k,r[j].trim()]));if(columns.some(k=>!obj[k]||obj[k].length>1000))throw Error('Missing or oversized field at record '+(i+2));return {...obj,record:i+2};});
}
function amount(s){if(!/^[+-]?\d{1,15}(?:\.\d{1,9})?$/.test(s))throw Error('Use an ungrouped decimal with max 9 decimal places');let sign=s.startsWith('-')?-1n:1n;let [i,f='']=s.replace(/^[+-]/,'').split('.');return sign*(BigInt(i)*1000000000n+BigInt(f.padEnd(9,'0')));}
function display(x){const sign=x<0n?'-':'';const a=x<0n?-x:x;let f=(a%1000000000n).toString().padStart(9,'0').replace(/0+$/,'');return sign+(a/1000000000n).toString()+(f?'.'+f:'');}
const key=r=>JSON.stringify([r.metric_id,r.period,r.scope]); const index=rows=>{const m=new Map();for(const row of rows){const k=key(row);m.set(k,[...(m.get(k)||[]),row])}return m;};
export function reconcile(draftCsv,sourceCsv){const draft=parseCsv(draftCsv),source=parseCsv(sourceCsv);if(!draft.length)throw Error('At least one draft record is required');const a=index(draft),b=index(source);for(const r of [...draft,...source])amount(r.value);let issues=[];
for(const d of draft){let matches=b.get(key(d))||[];let r={metric_id:d.metric_id,period:d.period,scope:d.scope,report_unit:d.unit,reported:d.value,draft_reference:d.reference,draft_record:d.record,source_reference:'',source_record:'',source_unit:'',source_value:'',delta:'',status:'',review_action:'',suggested_value:''};
if(a.get(key(d)).length!==1){r.status='duplicate_draft';r.review_action='Resolve duplicate draft rows; do not auto-correct.';}
else if(!matches.length){r.status='missing_source';r.review_action='Request the exact source record for metric, period and scope.';}
else if(matches.length!==1){r.status='ambiguous_source';r.review_action='Resolve multiple source records before comparison.';r.source_reference=matches.map(m=>m.reference).join(' | ');r.source_record=matches.map(m=>m.record).join(' | ');}
else{const s=matches[0];Object.assign(r,{source_reference:s.reference,source_record:s.record,source_unit:s.unit,source_value:s.value});if(s.unit!==d.unit){r.status='unit_mismatch';r.review_action='Confirm unit, scale or currency; no conversion performed.';}else{const delta=amount(d.value)-amount(s.value);r.delta=display(delta);r.status=delta===0n?'match':'value_discrepancy';r.review_action=delta===0n?'Exact supplied numbers match; human confirms meaning and authenticity.':'Check source and scope, then reconcile draft; proposed value is not an automatic correction.';if(delta!==0n)r.suggested_value=s.value;}}
issues.push(r);}
const counts={};for(const r of issues)counts[r.status]=(counts[r.status]||0)+1;return {version:'report-evidence-reconciliation.prototype.v1',summary:{draft_rows:draft.length,source_rows:source.length,rows_requiring_review:issues.filter(r=>r.status!=='match').length,status_counts:counts,source_only_rows:source.filter(r=>!a.has(key(r))).length,authorization_granted:false,source_authenticity:'not_assessed',human_review_required:true},rows:issues,source_only:source.filter(r=>!a.has(key(r))).map(r=>({...r}))};}
export function toCsv(result){const keys=['metric_id','period','scope','report_unit','reported','draft_reference','draft_record','source_reference','source_record','source_unit','source_value','delta','status','review_action','suggested_value'];const cell=x=>{let s=String(x??'');if(/^[\s\u0000-\u001F]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return [keys.join(','),...result.rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n')+'\r\n';}
