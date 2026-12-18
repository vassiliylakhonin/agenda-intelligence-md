import {reviewShipment} from '../../../examples/shipment-recovery/engine.mjs';
import fixture from '../../../examples/shipment-recovery/fixture.json' with {type:'json'};

export const SHIPMENT_RECOVERY_DEMO = 'shipment_recovery_demo';
export const SHIPMENT_RECOVERY_SPEC = {
  name: SHIPMENT_RECOVERY_DEMO,
  argKey: 'none',
  summary: 'Run the fixed fictional 40-foot container replacement-haulier scenario. Demonstrates screening for fresh carrier availability, scope and deadlines, all-in charges and empty return. Accepts no shipment data, finds no actual carriers, performs no booking, and grants no authorization. For real redacted offers run the local offline example in the linked documentation.',
  inputSchema: {type:'object', properties:{}, additionalProperties:false},
  outputSchema: {$schema:'https://json-schema.org/draft/2020-12/schema',type:'object', required:['synthetic', 'evaluation_performed', 'payment_required', 'attempt_consumed', 'human_review_required',
    'authorization_granted', 'review', 'documentation_url', 'contact_url'],
    properties:{
      synthetic:{const:true}, evaluation_performed:{const:true}, payment_required:{const:false}, attempt_consumed:{const:false},
      human_review_required:{const:true}, authorization_granted:{const:false},
      review:{type:'object', required:['status','offers','shortlist','authorization','evidence_authenticity']},
      documentation_url:{type:'string'}, contact_url:{type:'string'}
    }}
};

export function runShipmentRecoveryDemo() {
  return {synthetic:true, evaluation_performed:true, payment_required:false, attempt_consumed:false,
    human_review_required:true, authorization_granted:false,
    review:reviewShipment(fixture),
    documentation_url:'https://github.com/vassiliylakhonin/agenda-intelligence-md/tree/main/examples/shipment-recovery',
    contact_url:'https://agendamcp.dpdns.org/work-with-vassiliy'};
}
