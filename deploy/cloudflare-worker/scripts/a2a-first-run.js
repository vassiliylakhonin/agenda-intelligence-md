// Minimal Node client for the public first-run plan. It never pays.
const DIRECTORY = 'https://agendamcp.dpdns.org/.well-known/fleet.json';

function checkedUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash ||
      !(url.hostname === 'agendamcp.dpdns.org' || url.hostname.endsWith('.agendamcp.dpdns.org'))) {
    throw new Error('Not a canonical Agenda HTTPS URL');
  }
  return url;
}

export async function firstRun({
  intent, draftQuote, sourceExcerpt, allowFreeAttempt = false, clientId, journeyId,
  transport = fetch,
} = {}) {
  const expected = intent === 'verify_quote' ? ['requirements', 'free_status', 'free_evaluate']
    : intent === 'route_corridor_sanctions' ? ['requirements'] : null;
  if (!expected) return { state: 'ask_for_intent' };
  const headers = {Accept: 'application/json'};
  if (clientId) headers['X-Client-Id'] = clientId;
  if (journeyId) headers['X-Agenda-Journey-Id'] = journeyId;
  const load = async (url, init) => {
    checkedUrl(url);
    const r = await transport(url, {...init, redirect: 'error', headers: {...headers, ...init?.headers}});
    if (r.status !== 200 || r.headers.has('payment-required') || r.headers.has('payment-response')) {
      throw new Error('First run stopped: HTTP ' + r.status);
    }
    const result = await r.json();
    if (result.error) throw new Error('First run stopped: JSON-RPC error ' + result.error.code);
    return result;
  };
  const fleet = await load(DIRECTORY);
  const manifest = fleet.a2a_first_run;
  const plan = manifest?.intents?.[intent];
  if (manifest?.version !== 1 || manifest.payment_fallback !== false || manifest.evaluation_retry !== false ||
      !Array.isArray(plan?.steps) || JSON.stringify(plan.steps.map(s => s.id)) !== JSON.stringify(expected)) {
    throw new Error('Invalid first-run plan');
  }
  const candidates = fleet.gates.filter(g => g.profile === plan.profile);
  if (candidates.length !== 1) throw new Error('First-run profile is not unique');
  const gate = candidates[0];
  const site = checkedUrl(gate.canonical_endpoint).origin;
  if (gate.onboarding_card !== site+'/.well-known/agent-card.json' ||
      gate.a2a_endpoint !== site+'/message/send') throw new Error('Invalid fleet card or endpoint');
  const card = await load(gate.onboarding_card);
  const send = async (step, payload) => {
    const extension = card.capabilities.extensions.find(e => e.uri === step.extension_uri);
    const req = step.path.reduce((obj, key) => obj?.[key], extension?.params);
    if (req?.url !== gate.a2a_endpoint || req.method !== 'POST') throw new Error('Invalid wire template');
    const body = JSON.parse(req.body);
    const msg = body.params?.message;
    const operation = msg?.metadata?.['com.agenda/free-trial']?.operation;
    if (body.method !== 'SendMessage' || msg?.role !== 'ROLE_USER' ||
        (step.id === 'requirements' && (Object.keys(msg.metadata ?? {}).length ||
          msg.parts?.length !== 1 || msg.parts[0]?.text !== 'Show input requirements')) ||
        (step.id === 'free_status' && operation !== 'status') ||
        (step.id === 'free_evaluate' && operation !== 'evaluate')) throw new Error('Unexpected wire operation');
    if (body.params.configuration && Object.keys(body.params.configuration).length) throw new Error('Unexpected configuration');
    // Copy only the native RPC envelope and known free operation, never admission headers or arbitrary metadata.
    const safeMessage = {role: 'ROLE_USER', messageId: crypto.randomUUID(),
      parts: payload ? [{data: payload, mediaType: 'application/json'}] :
        [{text: step.id === 'requirements' ? msg.parts[0].text : 'Check free trial availability'}]};
    if (operation) safeMessage.metadata = {'com.agenda/free-trial': {operation}};
    const reply = await load(req.url,{method:'POST',
      headers:{'Content-Type':'application/json','A2A-Version':'1.0'},
      body: JSON.stringify({jsonrpc: '2.0', id: crypto.randomUUID(), method: 'SendMessage',
        params: {message: safeMessage}})});
    const task = reply.result?.task;
    if (task?.status?.state !== 'TASK_STATE_COMPLETED') throw new Error('No completed A2A response');
    return task;
  };

  const setup = await send(plan.steps[0]);
  if (setup.metadata?.operation !== 'catalog_input_requirements' || setup.metadata?.attempt_consumed !== false ||
      setup.metadata?.evaluation_performed !== false) throw new Error('Unexpected requirements response');
  const result = {profile: gate.profile, onboardingCard: gate.onboarding_card, requirements: setup};
  if (intent !== 'verify_quote') return {...result,state:'orientation_only'};
  if (!card.capabilities.extensions.some(e=>e.uri===plan.steps[1].extension_uri)) {
    return {...result,state:'trial_unavailable'};
  }
  const status = await send(plan.steps[1]);
  const availability = status.metadata?.trial_status?.availability;
  if (availability?.attempt_consumed !== false || availability.status !== 'available' ||
      !Number.isInteger(availability.remaining_attempts) || availability.remaining_attempts < 1) {
    return {...result,state:'trial_unavailable',availability};
  }
  if (allowFreeAttempt !== true) return {...result,state:'ready_for_opt_in',availability};
  if (typeof draftQuote !== 'string' || typeof sourceExcerpt !== 'string' ||
      !draftQuote.trim() || !sourceExcerpt.trim()) throw new Error('Supply the draft quote and source excerpt');
  const payload = {claims: [{claim_id:'draft-quote',claim:draftQuote,support_level:'direct',evidence_ids:['supplied-source'],
    supporting_quotes:[{evidence_id:'supplied-source',quote:draftQuote}]}],
    evidence:[{evidence_id:'supplied-source',name:'Caller-supplied excerpt',source_type:'illustrative_placeholder',content:sourceExcerpt}]};
  const evaluation = await send(plan.steps[2], payload);
  if (evaluation.metadata?.trial?.payment_required !== false ||
      evaluation.metadata?.trial?.completion_recorded !== true) throw new Error('First run did not record a free evaluation');
  const structured = evaluation.artifacts?.flatMap(a => a.parts ?? []).find(p => p.data)?.data;
  const check = (structured?.evaluation ?? structured)?.checks?.find(c => c.id === 'quote.matched_excerpt');
  return {...result,state:'evaluated',availability,evaluation,
    quoteCheck:{status:check?.reason_code === 'QUOTE_MISMATCH' ? 'mismatch' : check?.reason_code === 'MATCHED_EXCERPT' ? 'matched' : 'unassessed',
      draftQuote,sourceExcerpt}};
}
