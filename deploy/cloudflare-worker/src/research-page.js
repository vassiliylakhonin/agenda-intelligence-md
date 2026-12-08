import { agendaNavCss, agendaNavHtml } from './site-nav.js';
import { publishedCaseListHtml } from './public-research-cases.js';

const escapeCaseHtml = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const RESEARCH_HTML=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Central Asia Corridor Research Desk</title>
<meta name="description" content="Research on selected Central Asian transport segments, with source-linked drafts and examples on freight routes, Aktau port project stages, cargo volumes and evidence gaps."><link rel="canonical" href="https://agendamcp.dpdns.org/research">
<style>body{font:17px/1.6 system-ui;max-width:850px;margin:0 auto;padding:0 20px;color:#192722;background:#faf9f5}textarea,input,select,button{font:inherit;padding:10px}textarea{width:95%;min-height:110px}button{cursor:pointer;background:#17543f;color:white;border:0;border-radius:6px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f8;padding:20px}small{color:#465567}label{display:block;margin:15px 0}a{color:#185743}${agendaNavCss}</style></head><body>${agendaNavHtml('projects', true)}
<h1>Central Asia Corridor Research Desk</h1><p>Ask one research question; put separate parts on separate lines. Receive a dated draft with sources, checked numeric records, calculations and explicit evidence gaps. Completion is separate from quality acceptance.</p>
<section aria-labelledby="published-cases"><h2 id="published-cases">Start with a published case</h2><p>Read these case studies and their sources without submitting a research job.</p><ul>${publishedCaseListHtml(escapeCaseHtml)}</ul></section>
<h2>Run an experimental research brief</h2>
<p><a href="https://carecprogram.org/?page_id=20">All six CAREC corridors</a> are a reference map, not monitoring coverage. For research, name a supported segment: Trans-Caspian, Torugart or Irkeshtam, the China–Kyrgyzstan–Uzbekistan railway, or M41 in Surkhandarya.</p>
<p><small>Experimental public-source research. Cloudflare processes the question and stores the private job for seven days. Working source text expires after 24 hours. Five evaluation jobs per day are shared globally; two per private browser token. Human review is required.</small></p>
<details><summary>Three examples and what a useful brief checks</summary><ul>
<li><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/research/corridor-demo-route.md">Route coordination</a>: what changed, and is the impact measured?</li>
<li><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/research/corridor-demo-project-stage.md">Aktau hub project stage</a>: opening, trial operation and capacity.</li>
<li><a href="https://github.com/vassiliylakhonin/agenda-intelligence-md/blob/main/docs/research/corridor-demo-indicators.md">Cargo versus containers</a>: compare units, periods and scope.</li>
</ul><small>Reviewer-authored source-based examples, not hosted-model results. The service selects up to four official sources; PDF/DOCX extraction is partial and tables require review.</small></details>
<form id="research"><label>Research question<textarea id="question" required maxlength="2000" placeholder="What changed on the Aktau–Alat–Poti route in the last 30 days, and which constraints matter for a logistics project?"></textarea></label>
<label>Output language <select id="language"><option value="en">English</option><option value="ru">Русский</option></select></label><button id="submit">Prepare research brief</button> <button id="refresh" type="button">Check last job</button> <button id="new-run" type="button">Start a fresh run</button><p><small>Retrying unchanged input reuses its job. Start a fresh run collects again and consumes one daily allowance.</small></p></form>
<p id="status" role="status"></p><pre id="output" hidden></pre><p><a href="/.well-known/corridor-research.json">Sources and interface</a> · <a href="/v1/research/mcp">MCP connection</a></p><script src="/research-client.js" defer></script></body></html>`;

export const RESEARCH_CLIENT=String.raw`const form=document.querySelector('#research'),status=document.querySelector('#status'),output=document.querySelector('#output'),button=document.querySelector('#submit');
const memory=new Map();
function saved(key){try{return sessionStorage.getItem(key)??memory.get(key)??null;}catch{return memory.get(key)??null;}}
function save(key,value){memory.set(key,value);try{sessionStorage.setItem(key,value);}catch{status.textContent='Private token is in memory only; keep this tab open to retain access.';}}
function forget(key){memory.delete(key);try{sessionStorage.removeItem(key);}catch{}}
let token=saved('agenda-research-token');
if(!token){token=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');save('agenda-research-token',token);}
let job=saved('agenda-research-job'),polling=false;
async function call(path,body){const response=await fetch(path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok)throw new Error(data.code||'research_unavailable');return data;}
function show(data){status.textContent='Research '+data.research_id+': '+data.status+(data.error_code?' ('+data.error_code+')':'')+(data.result?.quality?' — quality: '+data.result.quality.status:'');if(data.result){output.hidden=false;output.textContent=data.result.markdown+'\n\nLimitations:\n'+data.result.limitations.join('\n');}else if(data.status==='failed'){output.hidden=false;output.textContent='Research could not be completed.\n'+(data.retrieval_failures||[]).map(x=>x.source+': '+x.code+' — '+x.url).join('\n');}return data.status==='completed'||data.status==='failed';}
async function poll(){if(polling||!job)return;polling=true;try{for(let count=0;count<60;count++){const data=await call('/v1/research/'+job);if(show(data))return;await new Promise(resolve=>setTimeout(resolve,3000));}status.textContent+=' — still running; use Check last job later.';}catch(error){status.textContent=error.message;}finally{polling=false;button.disabled=false;}}
form.addEventListener('submit',async event=>{event.preventDefault();button.disabled=true;output.hidden=true;status.textContent='Creating private research job…';let pending=null;try{pending=JSON.parse(saved('agenda-research-pending')||'null');}catch{}const input={question:document.querySelector('#question').value,language:document.querySelector('#language').value,lookback_days:30};if(!pending||JSON.stringify(pending.input)!==JSON.stringify(input)){pending={input,request_id:crypto.randomUUID()};save('agenda-research-pending',JSON.stringify(pending));}try{const data=await call('/v1/research',{...input,request_id:pending.request_id});job=data.research_id;save('agenda-research-job',job);show(data);await poll();}catch(error){status.textContent=error.message;button.disabled=false;}});
document.querySelector('#refresh').addEventListener('click',poll);
document.querySelector('#new-run').addEventListener('click',()=>{if(button.disabled||polling)return;forget('agenda-research-pending');form.requestSubmit();});
`;
