const DAY = 86400000;
const FIELDS = ['instrument_id','holder_bin','right_kind','end_on'];
const textMatch = (a,b) => a.trim().toUpperCase() === b.trim().toUpperCase();
function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === value ? ms : null;
}
export function subsoilDateErrors(input) {
  const checks = [[input?.as_of,'as_of'],[input?.claim?.end_on,'claim.end_on']];
  if (input?.record) checks.push([input.record.end_on,'record.end_on'],[input.record.checked_on,'record.checked_on']);
  return checks.filter(([value]) => day(value) === null).map(([,k])=>`subsoil_right_check.${k} must be a real calendar date`);
}
export function reviewSubsoilRight(input) {
  const boundary = 'Compares supplied excerpts only. Does not verify the record, title, boundaries, extraction rights outside the named instrument, or ownership of the holder.';
  const result = (status, issues, next_action) => ({status,issues,next_action,equity_status:'not_assessed',boundary});
  if (!input.record) return result('needs_evidence',['missing_record'],'Obtain the registry entry or signed instrument for the named right.');
  const asOf=day(input.as_of), checked=day(input.record.checked_on), end=day(input.record.end_on);
  if ([asOf,checked,end,day(input.claim.end_on)].includes(null) || checked>asOf) return result('needs_evidence',['unusable_record_date'],'Supply valid record and assessment dates in chronological order.');
  if (asOf-checked>90*DAY) return result('needs_evidence',['record_check_older_than_90_days'],'Refresh the registry excerpt; the old check does not establish current status.');
  const issues=FIELDS.filter(k=>!textMatch(input.claim[k],input.record[k])).map(k=>'mismatch_'+k);
  if (end<asOf) issues.push('record_end_before_assessment');
  if (issues.length) return result('needs_review',issues,'Reconcile the claim against the current instrument and amendments; confirm equity separately if relevant.');
  return result('matches_supplied_record',[],'Have a reviewer authenticate the record and check any scope or equity needed for the decision.');
}
