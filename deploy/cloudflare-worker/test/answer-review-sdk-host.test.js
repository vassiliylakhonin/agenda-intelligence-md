import test from 'node:test';
import assert from 'node:assert/strict';
import {App} from '@modelcontextprotocol/ext-apps';
import {mountAnswerReview} from '../apps/answer-review/controller.js';
import {reviewAnswer} from '../src/answer-review.js';

// The SDK uses its real JSON-RPC implementation over a synthetic in-memory
// host. Browser auto-resize is outside the Node harness; no network or data.
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.value='';this.textContent='';this.hidden=true;}
  append(...values){for(const v of values){v.parent=this;this.children.push(v);}}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
  replaceChildren(){this.children=[];}
  querySelector(tag){for(const c of this.children){if(c.tag===tag)return c;const n=c.querySelector(tag);if(n)return n;}return null;}
}
test('official MCP Apps SDK completes host handshake, explicit review, and duplicate prevention',async()=>{
  const elements=Object.fromEntries(['review-form','answer','sources','status','result','raw-result','review',
    'allowance','add-source','demo-before','demo-after','demo-result','numeric-smoke'].map(id=>[id,new Element(id)]));
  const doc={getElementById:id=>elements[id],createElement:tag=>new Element(tag)};
  const transcript=[];
  const input={answer:'"three warehouses" [s1]',sources:[{source_id:'s1',text:'three warehouses'}]};
  const host={async start(){},async close(){},async send(m){
    transcript.push({method:m.method,id:m.id,tool:m.params?.name});
    if(m.id===undefined)return;
    let result;
    if(m.method==='ui/initialize') result={protocolVersion:m.params.protocolVersion,
      hostInfo:{name:'Synthetic isolated host',version:'1.0'},hostCapabilities:{serverTools:{}},hostContext:{}};
    else if(m.method==='tools/call'&&m.params.name==='review_answer') result={
      content:[{type:'text',text:'Synthetic result'}],
      structuredContent:{evaluation:reviewAnswer(m.params.arguments),trial:{attempt_consumed:true}}};
    else throw Error('Unexpected transport call '+m.method);
    queueMicrotask(()=>this.onmessage({jsonrpc:'2.0',id:m.id,result}));
  }};
  const app=new App({name:'Agenda Answer Review',version:'1.0.0'},{},{autoResize:false});
  const realConnect=app.connect.bind(app);app.connect=()=>realConnect(host);
  try{
    await mountAnswerReview(app,doc);
    assert.match(elements.status.textContent,/Ready/);
    assert.deepEqual(transcript.map(x=>x.method),['ui/initialize','ui/notifications/initialized']);
    host.onmessage({jsonrpc:'2.0',method:'ui/notifications/tool-input',params:{arguments:input}});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(elements.answer.value,input.answer);
    await elements.review.onclick({preventDefault(){}});
    assert.match(elements.result.textContent,/HUMAN REVIEW/);
    assert.deepEqual(transcript.filter(x=>x.method==='tools/call').map(x=>x.tool),['review_answer']);
    await elements.review.onclick({preventDefault(){}});
    assert.equal(transcript.filter(x=>x.method==='tools/call').length,1);
  }finally{await app.close();}
});
