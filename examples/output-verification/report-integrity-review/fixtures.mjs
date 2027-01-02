// Fictional, deterministic examples; no real school, person, data source or account.
export const R='@aggregate';
export const roster=['A','B','C','D','E','F'];
export const base=[18,21,15,22,17,19];
const follow=[29,33,24,36,28,37];
export const fixture=({altered=false,kind='independent',offset='10'}={})=>({
  roster:[...roster],roster_verified_by_reviewer:true,scope:'six-schools',period:'2026-Q4',
  disjoint_and_additive_declared:true,
  metrics:[{id:'participating',unit:'count',aggregation:'sum'},{id:'followup',unit:'count',aggregation:'none'}],
  relations:[{id:'rel',left:'participating',right:'followup',kind,offset}],
  rows:[...roster.map((s,i)=>({metric_id:'participating',subject_id:s,unit:'count',value:String(base[i]),period:'2026-Q4',scope:'six-schools',reference:'school-'+s})),
    {metric_id:'participating',subject_id:R,unit:'count',value:altered?'116':'112',period:'2026-Q4',scope:'six-schools',reference:'total'},
    ...roster.map((s,i)=>({metric_id:'followup',subject_id:s,unit:'count',value:String(altered?base[i]+10:follow[i]),period:'2026-Q4',scope:'six-schools',reference:'followup-'+s}))],
});
export const binary=()=>({roster:Array.from({length:100},(_,i)=>'S'+(i+1)),roster_verified_by_reviewer:true,scope:'portfolio',period:'2026',disjoint_and_additive_declared:true,metrics:[{id:'outcome',unit:'binary',aggregation:'binary'}],relations:[],rows:Array.from({length:80},(_,i)=>({metric_id:'outcome',subject_id:'S'+(i+1),scope:'portfolio',period:'2026',unit:'binary',value:i<64?'1':'0',reference:'source-'+(i+1)}))});
