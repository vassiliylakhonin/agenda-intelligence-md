import {readBoundedJson} from './request-body.js';
import {PRODUCT_WORKFLOWS} from './product-workflows.js';
import {agendaEditorialCss, agendaNavCss, agendaNavHtml} from './site-nav.js';
import {AGENDA_PUBLIC_ORIGIN, webPageHead} from './web-discovery.js';

export const CAPABILITY_FINDER_PATH = '/find-capability';
export const CAPABILITY_FINDER_API = '/find-capability.json';
export const CAPABILITY_FINDER_SCRIPT = '/find-capability.js';
const INTAKE_PATH = '/v1/request-capability';
const describe = 'Find an existing Agenda evidence-review operation or explicitly submit a missing capability for the operator to consider. No evaluation, payment or action authorization.';
const noExecution = {evaluation_performed:false, attempt_consumed:false, payment_required:false, authorization_granted:false, demand_stored:false};

function primaryChoice(gate) {
  const workflow = PRODUCT_WORKFLOWS[gate.profile] || {};
  return {
    operation: gate.tool_name,
    task: workflow.task || gate.tool_name,
    result: workflow.get || gate.description,
    prepare: workflow.bring || gate.when_to_call,
    service_url: gate.canonical_endpoint,
    input_schema_url: gate.input_schema_url,
    example_url: gate.example_url,
    contract_url: gate.machine_contract_url,
    pricing: gate.pricing
  };
}

function contract(directory) {
  return {
    schema_version:'agenda-capability-finder.v1',
    ...noExecution,
    scope:'Exact operation names from the published fleet directory, not natural-language search, live availability or third-party service selection.',
    directory_url: AGENDA_PUBLIC_ORIGIN + '/.well-known/fleet.json',
    endpoint: AGENDA_PUBLIC_ORIGIN + CAPABILITY_FINDER_API,
    method:'POST',
    input:{operation:'exact published operation name'},
    input_schema:{type:'object',required:['operation'],additionalProperties:false,properties:{operation:{type:'string',pattern:'^[a-z0-9_]{1,100}$'}}},
    max_body_bytes:512,
    example_request:{operation:'agent_output_verification'},
    choices:directory.gates.map(primaryChoice),
    missing_capability:{
      contract_url:AGENDA_PUBLIC_ORIGIN+INTAKE_PATH, method:'POST', price:'free',
      instruction:'If no suitable operation exists after checking the directory, submit a separate request voluntarily. Include only a missing capability and optional non-sensitive description of the intended output. No personal data, secrets, wallet or payment material. Requests are stored privately for up to 90 days; review or delivery is not guaranteed.'
    }
  };
}

function matchOperation(directory, operation) {
  const primary = directory.gates.find(gate => gate.tool_name === operation);
  if (primary) return {...noExecution, status:'matched', match:primaryChoice(primary), next:'Inspect the serving host contract and current pricing before any separately admitted evaluation. The example is synthetic.'};
  const secondary = directory.gates.filter(gate => gate.tool_names?.includes(operation));
  if (secondary.length) return {...noExecution,status:'contract_link',matches:secondary.map(gate=>({
    operation,service_url:gate.canonical_endpoint,contract_url:gate.machine_contract_url,
    example_url:gate.canonical_endpoint+'/.well-known/examples/tools/'+operation+'.json',
    pricing_confirmation_url:gate.pricing.confirmation_url
  })),next:'The fleet directory names this operation. Confirm its availability, input and price in the serving host contract; no quote or evaluation was made.'};
  return {...noExecution,status:'no_match',next:'No exact operation matched the published fleet directory. Check the available choices or voluntarily submit a non-sensitive missing-capability request.',missing_capability:contract(directory).missing_capability};
}

export function capabilityFinderCatalog(host, version, updatedAt) {
  return [
    {identifier:`urn:air:${host}:resource:capability-finder`,displayName:'Find an Agenda evidence-review capability',type:'text/html',
      url:AGENDA_PUBLIC_ORIGIN+CAPABILITY_FINDER_PATH,description:describe,
      capabilities:['find-existing-capability'],tags:['discovery','evidence-review','operation-matching'],
      representativeQueries:['find an existing tool and example for checking an AI answer','find a review for my evidence workflow','where can I request a missing Agenda capability'],version,updatedAt},
    {identifier:`urn:air:${host}:resource:capability-finder-json`,displayName:'Agenda exact-operation finder contract',type:'application/json',
      url:AGENDA_PUBLIC_ORIGIN+CAPABILITY_FINDER_API,description:'Free exact operation matching against the published primary and secondary fleet operation names. Returns contract links, not an evaluation or demand record.',
      capabilities:['find-existing-capability'],tags:['discovery','json','operation-matching'],
      representativeQueries:['match an exact tool name against the Agenda fleet directory','find tool input and pricing contracts without running a tool'],version,updatedAt},
    {identifier:`urn:air:${host}:resource:capability-request-contract`,displayName:'Agenda missing-capability request contract',type:'application/json',
      url:AGENDA_PUBLIC_ORIGIN+INTAKE_PATH,description:'GET the free intake contract. POST only an explicit, voluntary unmet-capability request; no evaluation, guaranteed delivery or payment.',
      capabilities:['request-missing-capability'],tags:['feedback','unmet-capability','discovery'],
      representativeQueries:['request a missing tool or integration','submit a non-sensitive missing workflow request'],version,updatedAt}
  ];
}

const pageHeaders = {
  'cache-control':'no-store',
  'x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer',
  'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'permissions-policy':'camera=(), microphone=(), geolocation=()'
};

function html(directory, e, ownerTest) {
  const cards = directory.gates.map(gate => {
    const c = primaryChoice(gate), price = c.pricing.evaluation_price_usdc;
    return `<article class="choice" data-operation="${e(c.operation)}"><h2>${e(c.task)}</h2><code>${e(c.operation)}</code><p><b>Get:</b> ${e(c.result)}</p><p><b>Bring:</b> ${e(c.prepare)}</p><p>Published standard price: ${e(price)} USDC. Confirm access, current price and allowance with the serving host.</p><p><a href="${e(c.service_url)}">Open service</a> · <a href="${e(c.example_url)}">Synthetic example</a> · <a href="${e(c.input_schema_url)}">Input schema</a> · <a href="${e(c.contract_url)}">Machine contract</a> · <a href="${e(c.pricing.confirmation_url)}">Current terms</a></p></article>`;
  }).join('');
  const options = directory.gates.map(gate=>`<option value="${e(gate.tool_name)}">${e(primaryChoice(gate).task)}</option>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${webPageHead({title:'Find an evidence-review capability | Agenda Intelligence',description:describe,url:AGENDA_PUBLIC_ORIGIN+CAPABILITY_FINDER_PATH,escapeHtml:e})}
<link rel="ai-catalog" href="/.well-known/ai-catalog.json"><script src="${CAPABILITY_FINDER_SCRIPT}" defer></script>
<style>${agendaEditorialCss}${agendaNavCss}main{max-width:68rem}a{color:#174a39}label{display:block;font-weight:650;margin:.6rem 0 .2rem}select,textarea{box-sizing:border-box;width:100%;max-width:48rem;font:inherit;padding:.65rem;border:1px solid #718578;background:#fffefa;color:#192722;border-radius:.35rem}button{font:inherit;background:#174a39;color:white;border:0;border-radius:.35rem;padding:.65rem 1rem;margin-top:1rem}button:disabled{opacity:.55}input[type=checkbox]{width:1.15rem;height:1.15rem;vertical-align:middle}.choice{border:1px solid #cbd6ce;background:#fffefa;border-radius:.6rem;padding:1rem;margin:1rem 0}.choice h2{font:650 1.25rem/1.3 system-ui;margin:.2rem 0}.choice p{margin:.5rem 0}code{overflow-wrap:anywhere}#missing-panel{padding:1rem;border:1px solid #cbd6ce;border-radius:.6rem;background:#eef3ee;margin-top:1.5rem}.muted{color:#43534a}[hidden]{display:none!important}</style>
</head><body class="agenda-editorial">${agendaNavHtml('projects')}<main><p class="agenda-kicker">Free operation discovery · no evaluation or wallet needed</p><h1>Find the review that fits your task</h1>
<p>Choose the result you need, inspect the existing example and required input, then decide separately whether to run a review. This is evidence-review discovery, not an authorization or execution service.</p>
${ownerTest?'<p role="status">Owner test mode: capability submissions are validated without storing demand.</p>':''}
<label for="operation">What would you like to do?</label><select id="operation"><option value="">Browse all published primary operations</option>${options}<option value="missing">None of these fit my task</option></select>
<p id="selection-status" role="status">Browse the review contracts below. <a href="${CAPABILITY_FINDER_API}">Agent-readable lookup contract</a>.</p><div id="choices">${cards}</div>
<section id="missing-panel"><h2>Missing a capability?</h2><p>Select “None of these fit my task” above if the existing operations do not solve your workflow, then describe the missing result. This is a request for the operator to consider, not an order or promise to build it. No personal data, company secrets, documents, wallet addresses or payment material.</p>
<form id="missing-form"><label for="missing-capability">What output or operation is missing? (required)</label><textarea id="missing-capability" rows="2" minlength="3" maxlength="240" required placeholder="A comparison of two reports that returns a row-level repair queue"></textarea>
<label for="missing-details">Optional: input format, expected result, frequency or indicative budget range</label><textarea id="missing-details" rows="3" maxlength="900" placeholder="CSV input, structured JSON output; weekly; indicative range only"></textarea>
<label><input type="checkbox" id="missing-consent" required> I choose to submit an unmet-capability request. The request and existing technical intake metadata will be stored privately for up to 90 days; no response or delivery is guaranteed.</label>
<button id="missing-submit" disabled type="submit">Submit missing capability (free)</button><p id="missing-status" role="status" aria-live="polite"></p></form><noscript><p>The form requires JavaScript. <a href="${INTAKE_PATH}">Read the free intake contract</a> and explicitly POST a request only if you choose to submit it.</p></noscript>
<p class="muted"><a href="${INTAKE_PATH}">Machine intake contract</a> · <a href="/privacy">Privacy and retention</a>. A request is an unverified signal of interest, not a sale or payment commitment.</p></section></main></body></html>`;
}

// Static browser code. No network call on page load or operation selection.
// Only a checked, deliberately submitted missing request reaches the existing intake.
const client = `const sel=document.getElementById('operation'),cards=[...document.querySelectorAll('[data-operation]')],status=document.getElementById('selection-status'),form=document.getElementById('missing-form'),cap=document.getElementById('missing-capability'),details=document.getElementById('missing-details'),consent=document.getElementById('missing-consent'),button=document.getElementById('missing-submit'),feedback=document.getElementById('missing-status');let busy=false;
function choose(){const op=sel.value;for(const card of cards)card.hidden=op!==''&&card.dataset.operation!==op;status.textContent=op==='missing'?'No chosen operation. Submit a missing-capability request only if you want to.':op?'Selected a published operation; no evaluation performed.':'Browsing all published primary operations.';update();}
function update(){button.disabled=busy||sel.value!=='missing'||!consent.checked||cap.value.trim().length<3;}
sel.addEventListener('change',choose);for(const element of [cap,consent])element.addEventListener('input',update);
form.addEventListener('submit',async event=>{event.preventDefault();if(busy||sel.value!=='missing'||!consent.checked||cap.value.trim().length<3)return;busy=true;update();feedback.textContent='Submitting your explicit request…';try{const payload={capability:cap.value.trim()};if(details.value.trim())payload.details=details.value.trim();const owner=new URLSearchParams(location.search).get('owner_test')==='1';const response=await fetch('${INTAKE_PATH}'+(owner?'?owner_test=1':''),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),credentials:'omit'});const result=await response.json();if(response.ok&&result.stored===true){feedback.textContent='Request recorded. This does not create an order or guarantee a response.';form.reset();}else if(response.ok&&result.classification==='owner_synthetic'){feedback.textContent='Owner test validated; demand was not stored.';form.reset();}else{feedback.textContent='Request was not confirmed as recorded. Please review your input and try again later if needed.';}}catch{feedback.textContent='Request status is unknown; do not assume it was recorded.';}finally{busy=false;update();}});update();`;

export async function handleCapabilityFinder(request, directory, escapeHtml) {
  const url = new URL(request.url), method = request.method;
  const api = url.pathname === CAPABILITY_FINDER_API;
  const reply = (body,status=200) => new Response(method==='HEAD'?null:JSON.stringify(body,null,2),{status,headers:{...pageHeaders,'content-type':'application/json; charset=utf-8'}});
  if (['x-payment','x-payment-tx','x-payment-signature','payment-signature'].some(name=>request.headers.has(name))) return reply({...noExecution,code:'payment_not_applicable'},400);
  if (!api || method==='GET' || method==='HEAD') {
    if (!['GET','HEAD'].includes(method)) return new Response(null,{status:405,headers:{...pageHeaders,allow:'GET, HEAD'}});
    if (api) return reply(contract(directory));
    const script = url.pathname === CAPABILITY_FINDER_SCRIPT;
    return new Response(method==='HEAD'?null:script?client:html(directory,escapeHtml,url.searchParams.get('owner_test')==='1'),{status:200,headers:{...pageHeaders,'content-type':script?'text/javascript; charset=utf-8':'text/html; charset=utf-8'}});
  }
  if (method!=='POST') return new Response(null,{status:405,headers:{...pageHeaders,allow:'GET, HEAD, POST'}});
  let input;
  try {input=await readBoundedJson(request,512);} catch(error) {return reply({...noExecution,code:error.status===413?'input_too_large':'invalid_json'},error.status===413?413:400);}
  if (!input || typeof input!=='object' || Array.isArray(input) || Object.keys(input).length!==1 || typeof input.operation!=='string' || !/^[a-z0-9_]{1,100}$/.test(input.operation)) return reply({...noExecution,code:'invalid_operation',instruction:'Send only an exact operation identifier, not task details or personal data.'},422);
  return reply(matchOperation(directory,input.operation));
}
