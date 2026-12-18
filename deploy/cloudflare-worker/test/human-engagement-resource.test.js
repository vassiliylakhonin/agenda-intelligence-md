import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.js';

const origin = 'https://agendamcp.dpdns.org';
const uri = 'agenda://provider/vassiliy-lakhonin';
const contact = origin + '/work-with-vassiliy#contact';
const env = {AGENT_PROFILE:'agenda', BILLING_MODE:'pay_per_call'};
const endpoint = origin + '/mcp/agent';

async function request(url, init, config=env) {
  return worker.fetch(new Request(url,init),config);
}
async function rpc(method, params={}, config=env, url=endpoint, modern=false) {
  const headers = {'Content-Type':'application/json', Accept:'application/json, text/event-stream'};
  if (modern) {
    headers['MCP-Protocol-Version'] = '2026-07-28';
    headers['Mcp-Method'] = method;
    if (method === 'resources/read') headers['Mcp-Name'] = params.uri;
    params = {...params, _meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28'}};
  }
  const response = await request(url,{
    method:'POST', headers, body:JSON.stringify({jsonrpc:'2.0', id:12, method, params})
  },config);
  assert.equal(response.status,200, method);
  return response.json();
}

test('Agenda Root offers a public provider resource through legacy and current MCP HTTP', async () => {
  for (const modern of [false, true]) {
    const handshake = modern ? 'server/discover' : 'initialize';
    const initial = await rpc(handshake, {}, env, endpoint, modern);
    assert.equal(initial.result.capabilities.resources.subscribe, false);
    assert.ok(initial.result.instructions.includes(uri));
    const resources = (await rpc('resources/list', {}, env, endpoint, modern)).result.resources;
    assert.ok(resources.some(resource => resource.uri === 'agenda://manifest'));
    assert.equal(resources.filter(resource => resource.uri === uri).length, 1);
    const advertised=resources.find(resource => resource.uri === uri);
    assert.equal(advertised.mimeType,'application/json');
    assert.match(advertised.name,/Vassiliy Lakhonin/);
    const answer=await rpc('resources/read',{uri},env,endpoint,modern);
    assert.equal(answer.result.contents.length,1);
    const info=answer.result.contents[0];
    assert.equal(info.uri,uri);
    assert.equal(info.mimeType,advertised.mimeType);
    assert.doesNotMatch(info.text,/mailto:/);
    assert.deepEqual([...info.text.matchAll(/https?:[^" ]+\?/g)].map(match=>match[0]), [origin+'/work-with-vassiliy?']);
    const service=JSON.parse(info.text);
    assert.equal(service.schema_version,'1.0');
    assert.equal(service.provider.name,'Vassiliy Lakhonin');
    assert.equal(service.provider.based_in,'Almaty, Kazakhstan');
    assert.equal(service.contact.url,contact);
    assert.equal(service.contact.referral_url,origin+'/work-with-vassiliy?src=mcp_provider#contact');
    assert.equal(service.contact.method,'email_via_public_profile');
    assert.match(service.contact.first_message,/No attachments/);
    assert.deepEqual([...new Set(service.engagements.map(e=>e.kind))],['paid_project','hiring','research_collaboration']);
    assert.ok(service.engagements.some(e=>e.area==='freight_document_review' && e.samples[0].basis.includes('Synthetic')));
    assert.match(service.pricing,/On request/);
    for (const [area, anchor] of [["mcp_a2a_integration_review","mcp-a2a-review"], ["recurring_central_asia_research","recurring-research-review"], ["bank_ai_agent_readiness_review","bank-agent-readiness"]]) {
      const offer=service.engagements.find(e=>e.area===area);
      assert.equal(offer.kind,"paid_project");
      assert.equal(offer.scope_url,origin+"/work-with-vassiliy#"+anchor);
    }
    const bank = service.engagements.find(e=>e.area==='bank_ai_agent_readiness_review');
    assert.equal(bank.samples[0].url,origin+"/work-with-vassiliy#bank-agent-case");
    assert.match(bank.samples[0].basis,/Synthetic/);
    assert.ok(bank.samples[1].url.endsWith('/examples/bank-agent-evidence'));
    assert.ok(service.engagements.every(e=>new URL(e.scope_url).origin===origin));
    assert.ok(service.boundaries.some(b=>b.includes('does not send email')));
  }
  const profile=await request(contact, {headers:{Accept:'text/html'}});
  assert.equal(profile.status,200);
  const html=await profile.text();
  for (const section of ['contact','programme-mel','freight-handoff-review','central-asia-research','donor-report-qa','review-packages','mcp-a2a-review','recurring-research-review','bank-agent-readiness','bank-agent-case'])
    assert.ok(html.includes('id="'+section+'"'),section);
  assert.match(html,/class="contact-address"[^>]*href="mailto:/);
});

test('tools-only and card clients get a direct contact pointer, not a new operation', async () => {
  const result=(await rpc('tools/list')).result.tools;
  const triage=result.find(tool=>tool.name==='strategic_risk_triage');
  assert.ok(triage.description.includes(contact));
  assert.match(triage.description,/explicitly requested human specialist/);
  assert.deepEqual(triage.inputSchema.required,['text']);
  assert.deepEqual(triage._meta['com.agenda/human-engagement'],{resource_uri:uri,contact_url:contact});
  assert.deepEqual(result.filter(tool=>tool.description.includes(contact)).map(tool=>tool.name), ['strategic_risk_triage']);
  assert.ok(result.every(tool=>!tool.name.includes('engagement')));
  const cardResponse=await request(origin+'/.well-known/mcp/server-card.json');
  assert.equal(cardResponse.status,200);
  const card=await cardResponse.json();
  assert.equal(card.capabilities.resources,true);
  assert.equal(card.related.human_engagement,contact);
});

test('specialized Workers do not advertise or read the provider resource', async () => {
  const vertical={AGENT_PROFILE:'gulf_maritime_exposure',BILLING_MODE:'pay_per_call'};
  const url='https://gulf-maritime-exposure.agendamcp.dpdns.org/mcp/agent';
  const listed=await rpc('resources/list',{},vertical,url);
  assert.ok(!listed.result.resources.some(resource=>resource.uri===uri));
  const explicit=await rpc('resources/read',{uri},vertical,url);
  assert.equal(explicit.error.code,-32602);
  const card=await (await request(new URL('/.well-known/mcp/server-card.json',url), undefined,vertical)).json();
  assert.equal(card.related.human_engagement,undefined);
  assert.equal(card.capabilities.resources,false);
});
