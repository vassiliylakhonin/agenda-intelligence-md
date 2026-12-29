import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {handleResearch} from '../src/research-http.js';

const origin='https://agendamcp.dpdns.org';
const insecure='http://agendamcp.dpdns.org';
const env={AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'1'};
const research=(url,method='GET',options={},config=env)=>handleResearch(new Request(url,{method,...options}),config);
const request=(url,method='GET',config=env,headers={})=>handleRequest(new Request(url,{method,headers}),config);

test('main public research handler redirects only HTTP GET/HEAD once, preserving encoded query',async()=>{
  const query='?source=search&ref=a%2Fb%2Fc&lang=en';
  for(const method of ['GET','HEAD']){
    const response=await research(insecure+'/research'+query,method);
    assert.equal(response.status,308,method);assert.equal(response.headers.get('location'),origin+'/research'+query);
    const follow=await research(response.headers.get('location'),method);
    assert.equal(follow.status,200,method);assert.equal(follow.headers.get('location'),null);
    if(method==='HEAD')assert.equal(await follow.text(),'');
    else assert.match(await follow.text(),/<link rel="canonical" href="https:\/\/agendamcp\.dpdns\.org\/research">/);
  }
});

test('research redirect preserves local development, research assets, methods, MCP and disabled/cross-origin controls',async()=>{
  for(const base of ['http://localhost:8787','http://127.0.0.1:8787','https://preview.example']){
    const r=await research(base+'/research');
    assert.equal(r.status,200);assert.equal(r.headers.get('location'),null);
  }
  for(const method of ['GET','HEAD']){
    const client=await research(insecure+'/research-client.js',method);
    assert.equal(client.status,200);assert.equal(client.headers.get('location'),null);
    assert.match(client.headers.get('content-type'),/^text\/javascript/);
    const discovery=await research(insecure+'/mcp/research',method);
    assert.equal(discovery.status,200);assert.equal(discovery.headers.get('location'),null);
    assert.match(discovery.headers.get('content-type'),/^application\/json/);
  }
  const mcp=await research(insecure+'/mcp/research','POST',{headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});
  assert.equal(mcp.status,200);assert.equal((await mcp.json()).result.tools.length,2);
  const options=await research(insecure+'/research','OPTIONS');
  assert.equal(options.status,204);assert.equal(options.headers.get('allow'),'GET, HEAD, POST, OPTIONS');
  const post=await research(insecure+'/research','POST');
  assert.equal(post.status,405);assert.equal((await post.json()).code,'method_not_allowed');
  const disabled=await research(insecure+'/research','GET',{}, {RESEARCH_ENABLED:'0'});
  assert.equal(disabled.status,503);assert.equal((await disabled.json()).code,'research_not_enabled');
  const cross=await research(insecure+'/research','GET',{headers:{origin:'https://preview.example'}});
  assert.equal(cross.status,403);assert.equal((await cross.json()).code,'cross_origin_research_not_allowed');
});

test('only canonical main sitemap advertises both English and translated Chinese shipment card URLs',async()=>{
  const en=origin+'/research/shipment-decision-card', zh=en+'?lang=zh-Hans';
  const xml=await (await request(origin+'/sitemap.xml')).text();
  for(const url of [en,zh])assert.equal(xml.split(`<loc>${url}</loc>`).length,2,url);
  for(const host of ['https://agenda-intelligence-a2a.vassiliy-lakhonin.workers.dev','https://output-verification.agendamcp.dpdns.org']){
    const config=host.includes('output-verification')?{AGENT_PROFILE:'agent_output_verification'}:{AGENT_PROFILE:'agenda'};
    const other=await (await request(host+'/sitemap.xml','GET',config)).text();
    assert.doesNotMatch(other,/shipment-decision-card\?lang=zh-Hans/);
  }
  for(const [url,language] of [[en,'en'],[zh,'zh-Hans']]){
    const response=await request(url);assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(html.includes(`<html lang="${language}">`));
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(m=>m[1]),[url]);
    assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="${en}">`));
    assert.ok(html.includes(`<link rel="alternate" hreflang="zh-Hans" href="${zh}">`));
    assert.doesNotMatch(html,/<meta[^>]+content="[^"]*noindex/i);
  }
  const redirect=await request(insecure+'/research/shipment-decision-card?lang=zh-Hans');
  assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),zh);
});

test('directory links directly to the localized card and enabled research hub without changing existing nav or disabled routes',async()=>{
  const html=await (await request(origin+'/project-directory')).text();
  assert.match(html,/href="\/research\/shipment-decision-card">Compare freight quotes from China to Kazakhstan/);
  assert.match(html,/href="\/research\/shipment-decision-card\?lang=zh-Hans" hreflang="zh-Hans" lang="zh-Hans">中国到阿拉木图：货运报价对比（中文）/);
  assert.match(html,/href="\/research">Explore the Central Asia Corridor Research Desk and its published case studies/);
  assert.match(html,/href="\/project-directory" aria-current="page"/);
  const disabled=await (await request(origin+'/project-directory','GET',{AGENT_PROFILE:'agenda',RESEARCH_ENABLED:'0'})).text();
  assert.doesNotMatch(disabled,/href="\/research">/);
  for(const path of ['/research/data-center-power-readiness-kazakhstan-memphis','/research/ai-agent-security-gateway'])assert.ok(html.includes(`href="${path}"`),path);
});

test('North–South case description is factual and bankability keeps the existing heading as one H1',async()=>{
  const rail=await (await request(origin+'/research/north-south-rail-evidence')).text();
  assert.equal((rail.match(/<meta name="description"/g)||[]).length,1);
  assert.match(rail,/name="description" content="Evidence review of the Kazakhstan–Turkmenistan–Iran rail corridor: infrastructure, reported 2025 freight growth and unconfirmed shipment arrangements\."/);
  assert.match(rail,/Not a live schedule/);
  const screener=await (await request(origin+'/corridor-bankability-screener')).text();
  assert.deepEqual([...screener.matchAll(/<h1(?:\s[^>]*)?>([^<]+)<\/h1>/g)].map(m=>m[1]),['Trans-Caspian Corridor Financing Scenario Demo']);
  assert.match(screener,/does not forecast cash flows, verify inputs, or assess lender readiness/);
});

test('all canonical main sitemap entries stay unique, routable and indexable including recent cases',async()=>{
  const xml=await (await request(origin+'/sitemap.xml')).text();
  const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
  assert.equal(urls.length,33);assert.equal(new Set(urls).size,33);
  for(const path of ['/find-capability','/report-evidence-reconciliation','/research','/research/central-asia-corridor-exposure-2027','/research/tripp-commercial-readiness','/research/data-center-power-readiness-kazakhstan-memphis','/research/ai-agent-security-gateway','/research/donor-report-evidence-check','/research/x402-payment-recovery-evidence','/selected-work','/research/shipment-decision-card?lang=zh-Hans'])assert.ok(urls.includes(origin+path),path);
  for(const url of urls){
    const isResearch=new URL(url).pathname==='/research';
    const response=await (isResearch?research(url):request(url));
    assert.equal(response.status,200,url);
    const html=await response.text();
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(m=>m[1]),[url],url);
    assert.doesNotMatch(html,/<meta[^>]+content="[^"]*noindex/i,url);
    assert.doesNotMatch(response.headers.get('x-robots-tag')??'',/noindex/i,url);
    assert.equal((html.match(/<title>/gi)||[]).length,1,url);
    assert.equal((html.match(/<meta\s+name="description"/gi)||[]).length,1,url);
    assert.equal((html.match(/<h1(?:\s[^>]*)?>/gi)||[]).length,1,url);
    const head=await (isResearch?research(url,'HEAD'):request(url,'HEAD'));
    assert.equal(head.status,200,url);assert.equal(await head.text(),'',url);
    for(const header of ['content-type','cache-control','content-security-policy','referrer-policy','permissions-policy','x-content-type-options','access-control-allow-origin','content-length']){
      assert.equal(head.headers.get(header),response.headers.get(header),url+' HEAD '+header);
    }
    const http=url.replace('https:','http:');
    const redirect=await (isResearch?research(http):request(http));
    assert.equal(redirect.status,308,http);
    assert.equal(redirect.headers.get('location'),url,http);
    const headRedirect=await (isResearch?research(http,'HEAD'):request(http,'HEAD'));
    assert.equal(headRedirect.status,308,http);assert.equal(headRedirect.headers.get('location'),url,http);
  }
  for(const accept of ['*/*','application/json']){
    const root=await request(origin+'/','GET',env,{accept});
    assert.equal(root.status,200);assert.match(root.headers.get('content-type'),/^application\/json/);
  }
});

test('HEAD parity is scoped to public canonical HTML pages, not assets, specialist profiles or write methods',async()=>{
  const pages=['/corridor-bankability-screener','/trust','/privacy','/terms','/sample-dossier.html','/supplier-desk'];
  for(const page of pages){
    const r=await request(origin+page,'POST');
    assert.ok([404,405].includes(r.status),page+' POST refused: '+r.status);
  }
  const supplierAsset=await request(origin+'/supplier-desk.js','HEAD');
  assert.equal(supplierAsset.status,405);assert.equal(supplierAsset.headers.get('allow'),'GET');
  const specialist='https://output-verification.agendamcp.dpdns.org';
  const profile={AGENT_PROFILE:'agent_output_verification'};
  for(const page of pages){
    const r=await request(specialist+page,'HEAD',profile);
    assert.ok([404,405].includes(r.status),page+' specialist HEAD unchanged: '+r.status);
  }
  const mdGet=await request(origin+'/sample-dossier.html?format=md');
  const mdHead=await request(origin+'/sample-dossier.html?format=md','HEAD');
  assert.equal(mdHead.status,200);assert.equal(await mdHead.text(),'');
  assert.match(mdGet.headers.get('content-type'),/^text\/markdown/);
  assert.equal(mdHead.headers.get('content-type'),mdGet.headers.get('content-type'));
  assert.equal(mdHead.headers.get('cache-control'),mdGet.headers.get('cache-control'));
});
