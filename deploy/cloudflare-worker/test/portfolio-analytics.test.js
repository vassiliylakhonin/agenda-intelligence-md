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

test('copper example records its view and download click separately; no events when opted out',()=>{
  const run=(gpc=false)=>{
    const sent=[], listens={};
    vm.runInNewContext(portfolioScript,{
      URL,URLSearchParams,navigator:{globalPrivacyControl:gpc},window:{},location:{hash:'',search:'?src=github&phone=not-recorded'},
      document:{body:{dataset:{portfolioPage:'copper'}},referrer:'',visibilityState:'visible',addEventListener:(k,f)=>{listens[k]=f;}},
      fetch:(url,init)=>{sent.push(JSON.parse(init.body)); return Promise.resolve();}
    });
    const click=()=>listens.click?.({isTrusted:true,target:{closest:()=>({dataset:{portfolioAction:'copper_download_click'}})}});
    click();click();
    return sent;
  };
  assert.deepEqual(run(),[
    {action:'copper_case_view',source:'github',entry:'copper'},{action:'copper_download_click',source:'github',entry:'copper'}]);
  assert.deepEqual(run(true),[]);
});

test('copper sample serves one download and links the public case; telemetry routes remain first-party', async()=>{
  const {COPPER_CASE_PATH,COPPER_DOSSIER_PATH,copperCaseHtml}=await import('../src/copper-evidence-case.js');
  const page=await handleRequest(new Request(origin+COPPER_CASE_PATH));
  const html=await page.text();
  assert.equal(page.status,200);
  const portfolio=await handleRequest(new Request(origin+'/work-with-vassiliy'));
  assert.ok((await portfolio.text()).includes('href="'+COPPER_CASE_PATH+'"'));
  assert.equal((html.match(/data-portfolio-action="copper_download_click"/g)||[]).length,1);
  assert.match(html,/Neither dossier authorizes a purchase or a shipment/);
  assert.match(html,/one hour after departure/);
  assert.match(html,/Correction:/);
  assert.doesNotMatch(copperCaseHtml({origin,escapeHtml:x=>x,telemetry:false}),/analytics\.js/);
  const dl=await handleRequest(new Request(origin+COPPER_DOSSIER_PATH));
  assert.match(dl.headers.get('content-disposition'),/^attachment/);
  assert.equal(dl.headers.get('x-robots-tag'),'noindex');
  assert.deepEqual((await dl.json()).cases.map(x=>[x.schema,x.decision,x.authorization_granted]),
    [['pass','require_approval',false],['pass','request_evidence',false]]);
  const count=[];
  for(const action of ['copper_case_view','copper_download_click']){
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({action,source:'github',entry:'copper'})),origin,x=>count.push(x))).status,204);
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({action,source:'github',entry:'page'})),origin,()=>assert.fail())).status,400);
  }
  assert.equal(count.length,2);
});


test('the public copper HTML is discoverable without indexing the dossier download', async()=>{
  const {COPPER_CASE_PATH,COPPER_DOSSIER_PATH}=await import('../src/copper-evidence-case.js');
  const get=(path,method='GET')=>handleRequest(new Request(origin+path,{method}));
  for(const method of ['GET','HEAD']){
    const page=await get(COPPER_CASE_PATH,method);
    assert.equal(page.status,200);
    assert.doesNotMatch(page.headers.get('x-robots-tag')??'',/noindex/i);
    const download=await get(COPPER_DOSSIER_PATH,method);
    assert.equal(download.headers.get('x-robots-tag'),'noindex');
  }
  const [directory,guide,sitemap]=await Promise.all(['/project-directory','/llms.txt','/sitemap.xml']
    .map(async path=>{const response=await get(path);assert.equal(response.status,200);return response.text();}));
  assert.ok(directory.includes('href="'+COPPER_CASE_PATH+'"'));
  assert.ok(guide.includes(']('+origin+COPPER_CASE_PATH+')'));
  assert.ok(sitemap.includes('<loc>'+origin+COPPER_CASE_PATH+'</loc>'));
  for(const text of [directory,guide,sitemap]) assert.ok(!text.includes(COPPER_DOSSIER_PATH));
});

test('Mointy case counts visible views and trusted contact clicks without counting portfolio actions', async () => {
  const {MOINTY_CASE_PATH} = await import('../src/mointy-rail-case.js');
  const response = await handleRequest(new Request(origin+MOINTY_CASE_PATH+'?src=linkedin'));
  assert.equal(response.status,200);
  const html = await response.text();
  assert.match(html,/<body data-portfolio-page="mointy">/);
  assert.match(html,/<script src="\/work-with-vassiliy\/analytics.js" defer>/);
  assert.match(html,/<a data-portfolio-action="mointy_contact_click" href="\/work-with-vassiliy#contact">/);
  const sent=[], listeners={};
  const document={body:{dataset:{portfolioPage:'mointy'}},referrer:'',visibilityState:'hidden',
    addEventListener:(name,listener)=>{listeners[name]=listener;}};
  vm.runInNewContext(portfolioScript,{
    URL, URLSearchParams, navigator:{}, window:{}, location:{search:'?src=linkedin&private=ignored',hash:''}, document,
    fetch:(url,init)=>{assert.equal(url,PORTFOLIO_EVENT); sent.push(JSON.parse(init.body)); return Promise.resolve();}
  });
  assert.deepEqual(sent,[]);
  document.visibilityState='visible';
  listeners.visibilitychange();
  listeners.visibilitychange();
  const click=(type,action,isTrusted,button=0)=>listeners[type]({type,isTrusted,button,target:{closest:()=>({dataset:{portfolioAction:action}})}});
  click('click','mointy_contact_click',false);
  click('click','email_contact',true);
  click('auxclick','mointy_contact_click',true,2);
  assert.deepEqual(sent,[{action:'mointy_case_view',source:'linkedin',entry:'mointy'}]);
  click('auxclick','mointy_contact_click',true,1);
  click('click','mointy_contact_click',true);
  assert.deepEqual(sent,[
    {action:'mointy_case_view',source:'linkedin',entry:'mointy'},
    {action:'mointy_contact_click',source:'linkedin',entry:'mointy'}
  ]);

  const rows=[];
  for (const data of sent) {
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(data)),origin,x=>rows.push(x))).status,204);
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({...data,entry:'page'})),origin,()=>assert.fail())).status,400);
  }
  assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({action:'mointy_case',source:'linkedin',entry:'mointy'})),origin,()=>assert.fail())).status,400);
  assert.equal(rows.length,2);
});

for (const [entry, path, destination, links] of [
  ['ecmr','/research/ecmr-d25a-handoff','/work-with-vassiliy#freight-handoff-review',2],
  ['aktau','/research/aktau-port-financing','mailto:',1],
]) {
  test(entry + ' measures its existing contact route; smoke tests stay out of visitor counts', async () => {
    const url = origin + path + '?owner_test=1&src=linkedin&private=not-recorded';
    const response = await handleRequest(new Request(url));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes('<body data-portfolio-page="'+entry+'">'));
    assert.ok(html.includes('<script src="'+PORTFOLIO_SCRIPT+'" defer></script>'));
    assert.equal(html.split('data-portfolio-action="'+entry+'_contact_click" href="'+destination).length-1, links);
    const script = await (await handleRequest(new Request(origin + PORTFOLIO_SCRIPT))).text();
    const run = search => {
      const sent=[], listens={};
      vm.runInNewContext(script, {
        URL, URLSearchParams, navigator:{}, window:{}, location:{search,hash:''},
        document:{body:{dataset:{portfolioPage:entry}}, visibilityState:'visible', referrer:'',
          addEventListener:(name,listener)=>{listens[name]=listener;}},
        fetch:(url,init)=>{assert.equal(url,PORTFOLIO_EVENT);sent.push(init.body);return Promise.resolve();}
      });
      for (const action of ['email_contact',entry+'_contact_click',entry+'_contact_click']) {
        listens.click({type:'click',isTrusted:true,target:{closest:()=>({dataset:{portfolioAction:action}})}});
      }
      return sent;
    };
    for (const [search,source,event] of [
      ['?src=linkedin','linkedin','agenda_portfolio_engagement'],
      [new URL(url).search,'owner_test','agenda_portfolio_engagement_test'],
      ['?src=owner_test','unknown','agenda_portfolio_engagement']
    ]) {
      const bodies=run(search), rows=[];
      assert.equal(bodies.length, 2);
      for (const body of bodies) {
        assert.equal((await recordPortfolioEvent(invoke(body),origin,e=>rows.push(e))).status,204);
      }
      assert.deepEqual(rows, [entry+'_case_view',entry+'_contact_click'].map(action=>({event,event_version:1,action,source,entry})));
    }
    for (const [action,wrongEntry] of [[entry+'_contact_click','page'],[entry+'_case_view','mointy'],['page_view',entry]]) {
      const req=invoke(JSON.stringify({action,source:'owner_test',entry:wrongEntry}));
      assert.equal((await recordPortfolioEvent(req,origin,()=>assert.fail())).status,400);
    }
  });
}

test('eCMR saved replay distinguishes activation from disclosure and keeps owner tests separate', async () => {
  const path = '/research/ecmr-d25a-handoff';
  const response = await handleRequest(new Request(origin + path + '?owner_test=1'));
  const html = await response.text();
  assert.ok(html.includes('<link rel="canonical" href="' + origin + path + '">'));
  const replayHtml = html.match(/<details class="panel replay" id="ecmr-synthetic-replay">([\s\S]*?)<\/details>/)?.[1];
  assert.ok(replayHtml);
  assert.match(replayHtml, /<summary>See what XML validation misses<\/summary>/);
  assert.match(replayHtml, /does not rerun XSD validation/);
  assert.match(replayHtml, /DEMO-ROW-1.*DEMO-ROW-2/);
  assert.match(replayHtml, /Discuss one real exchange/);
  assert.doesNotMatch(replayHtml, /<(form|input|script)\b/i);

  const sent = [], listeners = {};
  let toggle;
  const replay = {open:false, addEventListener:(name,fn) => { assert.equal(name,'toggle'); toggle=fn; }};
  const summary = {parentElement:replay};
  const document = {body:{dataset:{portfolioPage:'ecmr'}}, visibilityState:'visible', referrer:'',
    addEventListener:(name,fn) => {listeners[name]=fn;},
    getElementById:id => id === 'ecmr-synthetic-replay' ? replay : null};
  vm.runInNewContext(portfolioScript,{
    URL, URLSearchParams, navigator:{}, window:{}, location:{hash:'',search:'?owner_test=1'}, document,
    fetch:(url,init)=>{ assert.equal(url,PORTFOLIO_EVENT); sent.push(init.body); return Promise.resolve(); }
  });
  const click = isTrusted => listeners.click({type:'click',isTrusted,target:{closest:selector=>selector==='summary' ? summary : null}});
  click(false);
  replay.open = true; toggle();
  replay.open = false; toggle();
  assert.equal(sent.length,1);
  click(true);
  assert.deepEqual(sent.map(x=>JSON.parse(x).action),['ecmr_case_view','ecmr_replay_open_click']);
  replay.open = true; toggle(); toggle();
  const rows=[];
  for (const body of sent) {
    const data = JSON.parse(body);
    assert.equal((await recordPortfolioEvent(invoke(body),origin,x=>rows.push(x))).status,204);
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({...data,entry:'page'})),origin,()=>assert.fail())).status,400);
  }
  assert.deepEqual(rows.map(({action,event})=>[action,event]),[
    ['ecmr_case_view','agenda_portfolio_engagement_test'],
    ['ecmr_replay_open_click','agenda_portfolio_engagement_test'],
    ['ecmr_replay_result_displayed','agenda_portfolio_engagement_test'],
  ]);
});

for (const [entry,path,linkCount] of [
  ['ecmr','/research/ecmr-d25a-handoff',2],
  ['aktau','/research/aktau-port-financing',1],
  ['copper','/research/copper-shipment-evidence',1],
]) test(entry + ' contact exposure is thresholded, deduplicated and excluded for owner tests', async () => {
  const action=entry+'_contact_click';
  const html=await (await handleRequest(new Request(origin+path))).text();
  assert.equal(html.split('data-portfolio-action="'+action+'"').length-1,linkCount);
  const exercise=(search,referrer='')=>{
    const sent=[], listeners={}, observers=[];
    const links=Array.from({length:linkCount},()=>({dataset:{portfolioAction:action}}));
    const document={body:{dataset:{portfolioPage:entry}},referrer,visibilityState:'hidden',
      addEventListener:(type,fn)=>{listeners[type]=fn;},
      querySelectorAll:selector=>{assert.equal(selector,'a[data-portfolio-action="'+action+'"]');return links;}};
    class Observer {
      constructor(callback,options) {assert.equal(options.threshold,0.5);this.callback=callback;this.links=[];observers.push(this);}
      observe(link){this.links.push(link);}
      disconnect(){this.disconnected=true;}
      report(ratio,width=10) {this.callback([{isIntersecting:true,intersectionRatio:ratio,intersectionRect:{width,height:10}}]);}
    }
    vm.runInNewContext(portfolioScript,{
      URL,URLSearchParams,navigator:{},window:{},location:{search,hash:''},document,IntersectionObserver:Observer,
      fetch:(url,init)=>{sent.push(JSON.parse(init.body));return Promise.resolve();}
    });
    assert.deepEqual(sent,[]);assert.equal(observers.length,0);
    document.visibilityState='visible';listeners.visibilitychange();
    assert.deepEqual(observers[0].links,links);
    observers[0].report(0.49);observers[0].report(0.5,0);
    document.visibilityState='hidden';listeners.visibilitychange();
    observers[0].report(0.9);
    assert.equal(sent.length,1);
    document.visibilityState='visible';listeners.visibilitychange();
    observers[0].report(0.9);assert.equal(sent.length,1);
    observers[1].report(0.5);observers[1].report(1);
    for(const isTrusted of [false,true,true]) listeners.click({type:'click',isTrusted,target:{closest:()=>links[0]}});
    return sent;
  };
  for(const [search,referrer,source] of [
    ['?owner_test=1&src=youtube','','owner_test'],
    ['?utm_source=youtube','https://www.linkedin.com/','youtube'],
    ['?src=linkedin&utm_source=youtube','','linkedin'],
    ['','https://www.youtube.com/watch?v=ignored','youtube']
  ]) {
    const rows=[], sent=exercise(search,referrer);
    assert.deepEqual(sent,[entry+'_case_view',entry+'_contact_visible',action].map(action=>({action,entry,source})));
    for(const row of sent){
      const req=invoke(JSON.stringify(row));
      assert.equal((await recordPortfolioEvent(req,origin,e=>rows.push(e))).status,204);
    }
    assert.ok(rows.every(row=>row.event===(source==='owner_test'?'agenda_portfolio_engagement_test':'agenda_portfolio_engagement')));
  }
});

test('shipment test-mode language switches preserve only the explicit owner marker', () => {
  const links=[
    {href:origin+'/research/shipment-decision-card?lang=zh-Hans'},
    {href:origin+'/research/shipment-decision-card'},
    {href:'https://example.com/'},
  ];
  vm.runInNewContext(portfolioScript,{
    URL,URLSearchParams,navigator:{},window:{},location:{origin,hash:'',search:'?owner_test=1&private=not-forwarded'},
    document:{body:{dataset:{portfolioPage:'shipment'}},visibilityState:'visible',referrer:'',
      querySelectorAll:()=>links,addEventListener:()=>{}},
    fetch:()=>Promise.resolve()
  });
  assert.deepEqual(links.map(x=>x.href), [
    origin+'/research/shipment-decision-card?lang=zh-Hans&owner_test=1',
    origin+'/research/shipment-decision-card?owner_test=1',
    'https://example.com/'
  ]);
});

test('case review links open distinct email drafts and measure genuine click intent, not submissions', async () => {
  for (const [entry, path, subject] of [
    ['ecmr','/research/ecmr-d25a-handoff','eCMR handoff review | Agenda'],
    ['copper','/research/copper-shipment-evidence','Copper lot evidence review | Agenda'],
    ['shipment','/research/shipment-decision-card','Shipment quote review | Agenda'],
    ['shipment','/research/shipment-decision-card?lang=zh-Hans','Shipment quote review | Agenda'],
  ]) {
    const page = await handleRequest(new Request(origin + path));
    assert.equal(page.status, 200);
    const html = await page.text();
    const action = entry + '_review_email_click';
    const href = html.match(new RegExp('data-portfolio-action="' + action + '" href="(mailto:[^"]+)"'))?.[1];
    assert.ok(href);
    assert.equal(new URL(href).searchParams.get('subject'),subject);
    const run = search => {
      const sent=[], listeners={};
      vm.runInNewContext(portfolioScript,{
        URL,URLSearchParams,navigator:{},window:{},location:{hash:'',search},
        document:{body:{dataset:{portfolioPage:entry}},visibilityState:'visible',referrer:'',
          addEventListener:(name,fn)=>{listeners[name]=fn;}},
        fetch:(url,init)=>{sent.push(JSON.parse(init.body));return Promise.resolve();}
      });
      const click = isTrusted => listeners.click({isTrusted,target:{closest:()=>({dataset:{portfolioAction:action}})}});
      click(false);click(true);click(true);
      return sent;
    };
    const query='?utm_source=linkedin&utm_medium=social&utm_campaign=ecmr_review_2026_12&private=not-recorded';
    const source=entry==='ecmr'?'linkedin_ecmr_review':'linkedin';
    assert.deepEqual(run(query),[entry+'_case_view',action].map(action=>({action,source,entry})));
    const tests=run(query+'&owner_test=1');
    assert.equal(tests.length,2);
    for (const event of tests) {
      assert.equal(event.source,'owner_test');
      assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(event)),origin,row=>{
        assert.equal(row.event,'agenda_portfolio_engagement_test');
        assert.equal(row.action,event.action);
      })).status,204);
    }
    const result=await recordPortfolioEvent(invoke(JSON.stringify({action,entry,source})),origin,()=>{});
    assert.equal(result.status,204);
  }
  const mismatched={action:'copper_review_email_click',entry:'copper',source:'linkedin_ecmr_review'};
  assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(mismatched)),origin,()=>assert.fail())).status,400);
});

test('quote clicks count anonymized categories without email content', async () => {
  for (const [action, entry] of [['email_mcp_review','mcp_review'],['email_recurring_review','recurring_review']]) {
    const rows=[], body={action,source:'github',entry};
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(body)),origin,e=>rows.push(e))).status,204);
    assert.deepEqual(rows,[{event:'agenda_portfolio_engagement',event_version:1,...body}]);
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify({...body,message:'confidential'})),origin,()=>assert.fail())).status,400);
  }
});


test('all new service contact links can be counted by their bounded offer and MCP source',async()=>{
  const html=await (await handleRequest(new Request(origin+'/work-with-vassiliy?src=mcp_provider#contact'))).text();
  const actions=['email_programme_mel','email_donor_review','email_sanctions_review','email_bank_review'];
  assert.equal((html.match(/data-portfolio-action="email_[a-z_]+" href="mailto:/g)||[]).length,
    (html.match(/href="mailto:/g)||[]).length);
  for(const action of actions) assert.ok(html.includes('data-portfolio-action="'+action+'" href="mailto:'), action);
  const sent=[],listeners={};
  vm.runInNewContext(portfolioScript,{
    URL,URLSearchParams,navigator:{},window:{},location:{search:'?src=mcp_provider&private=ignored',hash:'#bank-agent-readiness'},
    document:{referrer:'',visibilityState:'visible',addEventListener:(k,f)=>{listeners[k]=f;}},
    fetch:(url,init)=>{sent.push(JSON.parse(init.body));return Promise.resolve();}
  });
  for(const action of actions) {
    listeners.click({isTrusted:true,target:{closest:()=>({dataset:{portfolioAction:action}})}});
    listeners.click({isTrusted:true,target:{closest:()=>({dataset:{portfolioAction:action}})}});
  }
  assert.deepEqual(sent.map(e=>e.action),['page_view',...actions]);
  assert.ok(sent.every(e=>e.source==='mcp_provider'&&e.entry==='bank_review'));
  const rows=[];
  for(const payload of sent) assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(payload)),origin,e=>rows.push(e))).status,204);
  assert.equal(rows.length,5);
  assert.ok(!JSON.stringify(rows).includes('private'));
});

test('npm Proxy and Vizier worker referrals are explicit bounded tags, not caller identities', async () => {
  const run = (search, referrer = '', navigator = {}, window = {}) => {
    const sent = [], listeners = {};
    vm.runInNewContext(portfolioScript, {
      URL, URLSearchParams, navigator, window, location:{search,hash:'#mcp-a2a-review'},
      document:{referrer, visibilityState:'visible',addEventListener:(name,fn)=>{listeners[name]=fn;}},
      fetch:(url,init)=>{sent.push({url,...init});return Promise.resolve();}
    });
    const click = isTrusted => listeners.click?.({type:'click',isTrusted,
      target:{closest:()=>({dataset:{portfolioAction:'email_mcp_review'}})}});
    click(false); click(true); click(true);
    assert.ok(sent.every(event=>event.url===PORTFOLIO_EVENT && event.credentials==='omit' && event.referrerPolicy==='origin'));
    return sent.map(event=>JSON.parse(event.body));
  };

  const expectations = [
    ['?src=npm_proxy&private=discarded','https://github.com/private','npm_proxy'],
    ['?utm_source=vizier_worker&private=discarded','','vizier_worker'],
    ['?src=npm_proxy&utm_source=vizier_worker','','npm_proxy'],
    ['?src=npm_proxy_private','','unknown'],
    ['', 'https://vizier.agendamcp.dpdns.org/private','agenda'],
    ['?src=vizier_worker&owner_test=1','','owner_test'],
  ];
  for (const [search,referrer,source] of expectations) {
    const sent = run(search,referrer);
    assert.deepEqual(sent,['page_view','email_mcp_review'].map(action=>({action,source,entry:'mcp_review'})));
    const rows = [];
    for (const body of sent) {
      assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(body)),origin,row=>rows.push(row))).status,204);
    }
    const event = source==='owner_test' ? 'agenda_portfolio_engagement_test' : 'agenda_portfolio_engagement';
    assert.deepEqual(rows,sent.map(body=>({event,event_version:1,...body})));
  }
  for (const [navigator,window] of [[{globalPrivacyControl:true},{}],[{doNotTrack:'1'},{}],[{}, {doNotTrack:'1'}],[{webdriver:true},{}]]) {
    assert.deepEqual(run('?src=npm_proxy','',navigator,window),[]);
  }
  const payload={action:'email_mcp_review',source:'vizier_worker',entry:'mcp_review'};
  for (const body of [{...payload,source:'vizier_worker_private'}, {...payload,identifier:'discarded'}]) {
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(body)),origin,()=>assert.fail())).status,400);
  }
  for (const header of [{'sec-gpc':'1'},{dnt:'1'}]) {
    assert.equal((await recordPortfolioEvent(invoke(JSON.stringify(payload),header),origin,()=>assert.fail())).status,204);
  }
  const html = await (await handleRequest(new Request(origin+'/work-with-vassiliy?src=npm_proxy#mcp-a2a-review'))).text();
  assert.match(html,/id="mcp-a2a-review"/);
  assert.match(html,/data-portfolio-action="email_mcp_review" href="mailto:/);
  assert.match(html,/<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/work-with-vassiliy">/);
});
