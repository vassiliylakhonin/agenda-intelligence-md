import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {handleRequest} from '../src/index.js';
import {PORTFOLIO_EVENT, PORTFOLIO_SCRIPT, portfolioScript, recordPortfolioEvent} from '../src/portfolio-analytics.js';

const origin = 'https://agendamcp.dpdns.org';
const data = {action:'email_freight',source:'linkedin',entry:'research'};
const headers = {origin,'sec-fetch-site':'same-origin','content-type':'application/json'};
const invoke = (body, overrides={}, changes={}) => new Request(origin + PORTFOLIO_EVENT,
  {method:'POST', headers:{...headers,...overrides},body,...changes});

test('fixed-category payload only, no identity metadata', async () => {
  const rows = [];
  const res = await recordPortfolioEvent(invoke(JSON.stringify(data), {
    'cf-connecting-ip':'10.1.1.1', 'user-agent':'private payload', referer:origin+'/secret?id=private'
  }), origin, e => rows.push(e));
  assert.equal(res.status,204);
  assert.deepEqual(rows,[{event:'agenda_portfolio_engagement',event_version:1,...data}]);
  assert.equal(res.headers.get('access-control-allow-origin'),null);
});
test('rejects cross-site, extra fields, malformed, oversized and GET; honors privacy signals', async () => {
  const fail = () => assert.fail('unexpected write');
  for (const [req, status] of [
    [invoke(JSON.stringify(data),{origin:'https://other.example'}),403],
    [invoke(JSON.stringify(data),{'sec-fetch-site':'cross-site'}),403],
    [invoke(JSON.stringify(data),{'sec-gpc':'1'}),204],
    [invoke(JSON.stringify(data),{dnt:'1'}),204],
    [invoke(JSON.stringify({...data,email:'private'})),400],
    [invoke(JSON.stringify({...data,source:'private'})),400],
    [invoke(JSON.stringify({...data,entry:'__proto__'})),400],
    [invoke(JSON.stringify({...data,action:'x'.repeat(232)})),400],
    [invoke('{'),400], [invoke('{}',{'content-type':'text/plain'}),415],
    [new Request(origin + PORTFOLIO_EVENT),405],
  ]) assert.equal((await recordPortfolioEvent(req,origin,fail)).status,status);
});
test('browser analytics honors tags, categorizes referrer, skips opt-out, does not intercept clicks', () => {
  const run = (referrer,search,navigator={}) => {
    const sent=[], listens={};
    vm.runInNewContext(portfolioScript,{
      URL,URLSearchParams,navigator,window:{},location:{hash:'#central-asia-research',search},
      document:{referrer,visibilityState:'visible',addEventListener:(k,f)=>{listens[k]=f;}},
      fetch:(url,init)=>{sent.push({url,...init});return Promise.resolve();}
    });
    const click = isTrusted => listens.click?.({isTrusted,target:{closest:()=>({dataset:{portfolioAction:'email_freight'}})}});
    click(false);click(true);click(true);
    return sent;
  };
  const a=run('https://www.linkedin.com/private?token=secret','?src=github&token=secret');
  assert.equal(a.length,2);
  assert.deepEqual(a.map(e=>JSON.parse(e.body)),[{action:'page_view',source:'github',entry:'research'}, {action:'email_freight',source:'github',entry:'research'}]);
  assert.ok(a.every(e=>e.credentials==='omit' && e.referrerPolicy==='origin' && e.url===PORTFOLIO_EVENT));
  assert.equal(JSON.parse(run('https://gemini.google.com/private','')[0].body).source,'gemini');
  assert.equal(JSON.parse(run('https://linkedin.com.other.example/path','')[0].body).source,'other');
  assert.equal(run('','',{globalPrivacyControl:true}).length,0);
});
test('one root portfolio loads a nonblocking script; specialist cannot emit portfolio data', async () => {
  const html=await (await handleRequest(new Request(origin + '/work-with-vassiliy?src=linkedin'))).text();
  assert.match(html,/data-portfolio-action="email_freight"/);
  assert.match(html,/<script src="\/work-with-vassiliy\/analytics.js" defer>/);
  assert.match(html,/<link rel="canonical" href="https:\/\/agendamcp.dpdns.org\/work-with-vassiliy">/);
  const script=await handleRequest(new Request(origin+PORTFOLIO_SCRIPT));
  assert.equal(script.status,200);
  assert.match(script.headers.get('content-type'),/javascript/);
  for(const path of [PORTFOLIO_SCRIPT,PORTFOLIO_EVENT]){
    const other=await handleRequest(new Request('https://output-verification.agendamcp.dpdns.org'+path),{AGENT_PROFILE:'agent_output_verification'});
    assert.equal(other.status,404);
  }
});
