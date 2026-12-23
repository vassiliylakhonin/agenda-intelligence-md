import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeCommercialFunnel} from '../scripts/commercial-funnel.js';

test('commercial rollup separates qualified evaluations, synthetic demos, provider reads and contact clicks',()=>{
  const funnel={event:'agenda_intelligence_a2a_funnel',agent_profile:'agenda',rpc_outcome:'success',caller_kind:'external',traffic_class:'machine_client'};
  const usage={event:'agenda_intelligence_a2a_usage',jsonrpc_method:'tools/call',agent_profile:'agent_output_verification',tool_name:'decision_check',usage_category:'domain',caller_kind:'unsigned_external',traffic_class:'machine_client',likely_probe:false,outcome:{decision:'needs_review',status:'completed'}};
  const portfolio={event:'agenda_portfolio_engagement',event_version:1,source:'mcp_provider',entry:'bank_review',action:'email_bank_review'};
  const rows=[
    {...funnel,step:'mcp_tools_list'},{...funnel,step:'mcp_resources_list',provider_listed:true},
    {...funnel,step:'mcp_provider_read',provider_read:true},
    {...funnel,step:'mcp_provider_read',provider_read:true,caller_kind:'owner_synthetic'},
    {...funnel,step:'mcp_provider_read',provider_read:true,rpc_outcome:'protocol_error'},
    {...funnel,step:'mcp_provider_read',provider_read:false},
    {...usage,caller_hash:'private-identifier',trace_id:'private-trace'}, {...usage,authentication_status:'deployment_key_validated'},
    {...usage,likely_probe:true},{...usage,caller_kind:'service_probe'}, {...usage,caller_kind:'owner_synthetic'},
    {...usage,usage_category:'catalog'}, {...usage,outcome:{status:'invalid_request',decision:'invalid_request'}},
    {...usage,outcome:{status:'completed',decision:'private-unknown-verdict'}},
    {...usage,agent_profile:'agenda',tool_name:'shipment_recovery_demo',likely_probe:true,probe_reason:'short_prompt',traffic_class:'machine_probe'},
    {...usage,agent_profile:'agenda',tool_name:'shipment_recovery_demo',caller_kind:'owner_synthetic',traffic_class:'owner_synthetic'},
    portfolio,{...portfolio,event:'agenda_portfolio_engagement_test',source:'owner_test'},
    {...portfolio,action:'page_view'}, {...portfolio,action:'ecmr_contact_click'}, {...portfolio,action:'private-action'},
    {event:'agenda_intelligence_payment',stage:'payment_rejected',status:402}
  ];
  const out=summarizeCommercialFunnel(rows);
  assert.equal(out.filter(r=>r.stage==='candidate_domain_completion').reduce((a,r)=>a+r.count,0),2);
  assert.equal(out.find(r=>r.stage==='provider_read'&&r.origin==='external_candidate').count,1);
  assert.equal(out.find(r=>r.stage==='provider_read'&&r.origin==='excluded_or_unknown').count,1);
  assert.equal(out.find(r=>r.stage==='synthetic_demo_completed'&&r.origin==='external_candidate').count,1);
  assert.equal(out.find(r=>r.stage==='email_link_click').count,1);
  assert.equal(out.find(r=>r.stage==='contact_page_link_click').count,1);
  assert.ok(!JSON.stringify(out).includes('private'));
});

test('portfolio rollup counts tagged view and quote-click categories independently and bounds unknown sources',()=>{
  const portfolio={event:'agenda_portfolio_engagement',event_version:1,entry:'mcp_review'};
  const rows=[
    {...portfolio,source:'npm_proxy',action:'page_view'},
    {...portfolio,source:'npm_proxy',action:'page_view'},
    {...portfolio,source:'npm_proxy',action:'email_mcp_review'},
    {...portfolio,source:'vizier_worker',action:'page_view'},
    {...portfolio,source:'vizier_worker',action:'email_mcp_review'},
    {...portfolio,source:'vizier_worker_private',action:'email_mcp_review'},
    {...portfolio,source:'owner_test',action:'page_view'},
    {...portfolio,source:'npm_proxy',event:'agenda_portfolio_engagement_test',action:'email_mcp_review'},
  ];
  assert.deepEqual(summarizeCommercialFunnel(rows),[
    {stage:'email_link_click',profile:'agenda',label:'email_mcp_review',origin:'npm_proxy',count:1},
    {stage:'email_link_click',profile:'agenda',label:'email_mcp_review',origin:'unknown',count:1},
    {stage:'email_link_click',profile:'agenda',label:'email_mcp_review',origin:'vizier_worker',count:1},
    {stage:'portfolio_page_view',profile:'agenda',label:'mcp_review',origin:'npm_proxy',count:2},
    {stage:'portfolio_page_view',profile:'agenda',label:'mcp_review',origin:'vizier_worker',count:1},
  ]);
});
