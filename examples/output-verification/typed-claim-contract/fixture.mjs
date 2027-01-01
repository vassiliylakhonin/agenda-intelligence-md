import { CONTRACT } from './review.mjs';
const common={assertion_id:'reported-workshops',entity_id:'fictional-project',scope:'north-region',
  period_start:'2026-01-01',period_end:'2026-06-30',relationship:'descriptive',polarity:'positive',
  metric_id:'workshops',unit:'count',value:'8.0'};
const source={source_id:'synthetic-ledger',revision_id:'2026-Q2',locator:'sheet 1 row 7'};
export const packet={contract:CONTRACT,
  claims:[{claim_id:'report-1',evidence_id:'approved-row',draft_locator:'draft p.4',source:{...source},
    as_of:'2026-07-15',modality:'qualified',...common}],
  evidence:[{evidence_id:'approved-row',source:{...source},review_status:'reviewed',
    published_on:'2026-07-03',valid_from:'2026-07-03',valid_through:'2026-09-30',
    allowed_modalities:['qualified','possible'],...common,value:'8'}]};


// Hand-mapped fictional GTTA source-backed notice and Vizier4Dev partner
// return. These are examples of a port, not parsers of either product.
export const gttaPacket=structuredClone(packet);
for (const row of [...gttaPacket.claims,...gttaPacket.evidence]) {
  Object.assign(row,{assertion_id:'pilot-eligibility',entity_id:'fictional-terminal',
    scope:'limited-regional-pilot',relationship:'conditional-eligibility',
    metric_id:null,unit:null,value:null,
    source:{source_id:'notice',revision_id:'edition-2',locator:'paragraph 4'}});
}
gttaPacket.claims[0].claim_id='c1';
gttaPacket.claims[0].draft_locator='memo paragraph 2';
gttaPacket.claims[0].modality='possible';
gttaPacket.evidence[0].allowed_modalities=['possible'];

export const vizier4devPacket=structuredClone(packet);
for (const row of [...vizier4devPacket.claims,...vizier4devPacket.evidence]) {
  Object.assign(row,{assertion_id:'points-commissioned',entity_id:'fictional-programme',
    scope:'partner-OV-only',period_start:'2026-04-01',period_end:'2026-06-30',
    metric_id:'W1',unit:'points',value:'41',source:{source_id:'partner-return',revision_id:'round-1',locator:'W1 Points commissioned'}});
}
vizier4devPacket.claims[0].claim_id='W1-report';
vizier4devPacket.claims[0].draft_locator='consolidation W1';
