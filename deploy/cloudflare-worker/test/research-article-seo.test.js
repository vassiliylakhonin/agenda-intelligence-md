import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';

const host = 'https://agendamcp.dpdns.org';
const request = (path,method='GET') => handleRequest(new Request(host+path,{method,headers:{accept:'text/html','user-agent':'Googlebot'}}),{AGENT_PROFILE:'agenda'});
const cases = [
  ['/research/kuryk-alat-departure-evidence','en','Kuryk–Alat ferry delay','Synthetic records only',['/research/shipment-decision-card#delay-cost','/research/kazakhstan-china-border-crossing-times#route-brief']],
  ['/research/shipment-decision-card','en','China to Kazakhstan freight quotes','Synthetic shipment',['/research/kazakhstan-china-border-crossing-times#route-brief','/research/kuryk-alat-departure-evidence']],
  ['/research/shipment-decision-card?lang=zh-Hans','zh-Hans','中国发哈萨克斯坦','虚构货运数据',['/research/kazakhstan-china-border-crossing-times#route-brief','/research/kuryk-alat-departure-evidence']],
  ['/research/ai-agent-security-gateway','en','action authorization and independent effect verification','Recorded test replay, not a live gateway',['/research/agent-effect-acceptance','/work-with-vassiliy#donor-report-qa']],
  ['/research/ecmr-d25a-handoff','en','eCMR D25A XML validation','Synthetic Kazakhstan–Uzbekistan example',['/research/shipment-decision-card','/research/kuryk-alat-departure-evidence']],
  ['/research/aktau-port-financing','en','Aktau Port Modernisation','not a client deliverable',['/research/data-center-power-readiness-kazakhstan-memphis']]
];
for (const [path,lang,topic,limit,related] of cases) {
  test('Authorship, canonical article metadata and related evidence links: '+path, async()=>{
    const response = await request(path);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-type'),/^text\/html/);
    assert.doesNotMatch(response.headers.get('x-robots-tag')??'',/noindex/i);
    const html=await response.text();
    assert.ok(html.includes('<html lang="'+lang+'">'));
    assert.equal((html.match(/<link rel="canonical"/g)||[]).length,1);
    assert.ok(html.includes('rel="canonical" href="'+host+path+'"'));
    assert.match(html, /rel="author" href="\/work-with-vassiliy"(?: lang="en" hreflang="en")?>Vassiliy Lakhonin<\/a>/);
    const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length,1);
    const article=JSON.parse(blocks[0][1]);
    assert.equal(article['@type'],'Article');
    assert.equal(article.url,host+path);
    assert.equal(article.mainEntityOfPage,host+path);
    assert.equal(article.inLanguage,lang);
    assert.deepEqual(article.author,{'@type':'Person',name:'Vassiliy Lakhonin',url:host+'/work-with-vassiliy'});
    const dateModified = path.includes('shipment-decision-card') ? '2026-12-23' : '2026-12-22';
    assert.equal(article.dateModified,dateModified);
    assert.equal(article.datePublished,undefined);
    assert.ok(html.includes('<time datetime="'+dateModified+'">'));
    assert.equal(article.headline,html.match(/<h1>([^<]+)<\/h1>/)[1].replace(/&amp;/g,'&'));
    assert.ok(article.headline.includes(topic),article.headline);
    assert.ok(html.includes(limit),limit);
    for(const href of related){
      assert.ok(html.includes('href="'+href+'"'),href);
      const [route,anchor]=href.split('#');
      const target=await request(route);
      assert.equal(target.status,200,href);
      if(anchor) assert.ok((await target.text()).includes('id="'+anchor+'"'),href);
    }
    const head=await request(path,'HEAD');
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
    if(path.includes('shipment-decision-card')){
      assert.ok(html.includes('rel="alternate" hreflang="en" href="'+host+'/research/shipment-decision-card"'));
      assert.ok(html.includes('rel="alternate" hreflang="zh-Hans" href="'+host+'/research/shipment-decision-card?lang=zh-Hans"'));
    }
  });
}

test('previously underlinked research cases have specific titles and truthful article metadata', async () => {
  const destinations = [
    ['/research/north-south-rail-evidence', 'Eastern North–South rail corridor: Kazakhstan–Turkmenistan–Iran', 'Not a live schedule', 'This case is not a freight offer or a sanctions clearance.'],
    ['/research/copper-shipment-evidence', 'Copper shipment traceability: why matching container IDs are not enough', 'Teaching example', 'Neither dossier authorizes a purchase or a shipment.'],
  ];
  for (const [path, title, boundary, caveat] of destinations) {
    const url = host + path;
    const response = await request(path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.ok(html.includes('<h1>'+title+'</h1>'), path);
    assert.ok(html.includes('<title>'+title+' | Agenda Intelligence</title>'), path);
    assert.ok(html.includes('rel="canonical" href="'+url+'"'), path);
    assert.ok(html.includes('property="og:url" content="'+url+'"'), path);
    assert.ok(html.includes(boundary),path);
    assert.ok(html.includes(caveat),path);
    assert.ok(html.includes('href="/project-directory#featured-cases"'),path);
    const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length,1,path);
    const article=JSON.parse(blocks[0][1]);
    assert.equal(article['@type'],'Article');
    assert.equal(article.headline,title);
    assert.equal(article.url,url);
    assert.equal(article.mainEntityOfPage,url);
    assert.ok(article.description);
    assert.equal(article.datePublished,undefined,'source check is not publication date');
    assert.equal(article.dateModified,undefined,'no publication date invented');
    const head=await request(path,'HEAD');
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
  }
});
