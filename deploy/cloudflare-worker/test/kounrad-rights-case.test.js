import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleRequest} from '../src/index.js';
import {KOUNRAD_PATH} from '../src/kounrad-rights-case.js';
const origin='https://agendamcp.dpdns.org';
const get=(path,method='GET')=>handleRequest(new Request(origin+path,{method}),{AGENT_PROFILE:'agenda'});
test('Kounrad check is publicly readable and distinguishes rights and operating roles',async()=>{
 const response=await get(KOUNRAD_PATH); assert.equal(response.status,200);
 const html=await response.text();
 for(const term of ['Sary Kazna LLP','Central Asia Metals plc','Kounrad Copper Company LLP','contract No. 2447','historical Kounrad mine dumps','30001161/View','not a legal title opinion','Do not send confidential documents','mailto:','Kounrad%20asset%20evidence%20review%20%7C%20Agenda','/research/copper-shipment-evidence']) assert.ok(html.includes(term),term);
 const head=await get(KOUNRAD_PATH,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');
 const post=await get(KOUNRAD_PATH,'POST');assert.equal(post.status,405);
 assert.equal((await get(KOUNRAD_PATH+'/')).headers.get('location'),origin+KOUNRAD_PATH);
 const specialist=await handleRequest(new Request('https://critical-minerals-due-diligence.agendamcp.dpdns.org'+KOUNRAD_PATH),{AGENT_PROFILE:'critical_minerals_due_diligence'});
 assert.equal(specialist.status,404);
});
test('portfolio, published directory, sitemap and copper shipment case each link to Kounrad',async()=>{
  for(const path of ['/work-with-vassiliy','/project-directory','/sitemap.xml','/research/copper-shipment-evidence']){
    const response=await get(path);assert.equal(response.status,200,path);assert.ok((await response.text()).includes(KOUNRAD_PATH),path);
  }
});
