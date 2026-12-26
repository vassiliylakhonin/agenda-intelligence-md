// Public browser access is a separate opt-in from marketplace discovery.
// A new Bazaar listing must never implicitly acquire a CORS policy.
import { publicRestProfile, isPublicRestPath } from './canonical-bazaar.js';
import { productionAuthKey } from './hosted-access.js';
import { x402Enabled } from './x402-v2.js';

export function isPublicPaidRest(request, profile, env) {
  if (!['POST', 'OPTIONS'].includes(request.method) ||
      env.BILLING_MODE !== 'pay_per_call' || !x402Enabled(env) || productionAuthKey(profile, env)) return false;
  return Boolean(profile) && publicRestProfile(request.url) === profile;
}

export function paidRestCors(request, response) {
  // Never reflect an origin or enable credentials. Keep legacy recovery and
  // other transports on their existing paths, outside the new response policy.
  if (!request.headers.has('origin') || response.headers.has('set-cookie') ||
      [...request.headers.keys()].some(name => /authorization|cookie|api-key|production-key|token|^x-payment(-tx|-signature)?$/i.test(name))) {
    return response;
  }
  const headers = new Headers(response.headers);
  if (request.method === 'OPTIONS') {
    // Leave pre-existing Pro and legacy preflights alone.
    const allowed = ['content-type', 'payment-signature', 'x-payment-trace-id'];
    const requested = request.headers.get('access-control-request-headers') || '';
    if (request.headers.get('access-control-request-method') !== 'POST' ||
        requested.split(',').some(h => h.trim() && !allowed.includes(h.trim().toLowerCase()))) return response;
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', allowed.join(', '));
  } else if (!(response.status === 402 && headers.has('payment-required')) &&
             !([200, 402, 503].includes(response.status) && headers.has('payment-response'))) {
    return response;
  }
  headers.set('Access-Control-Allow-Origin', '*');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function describePayment(post, path) {
  if (!isPublicRestPath(path)) return;
  const header = description => ({description, schema: {type: 'string'}});
  const trace = {
    'X-Payment-Trace-Id': header('Keep this correlation ID for identical retries.'),
    'X-Payment-Attempt-Id': header('Identifies one HTTP attempt.'),
  };
  const receipt = header('Base64 JSON x402 settlement status. Check success and the receipt before accepting delivery.');
  post.parameters = [
    {name: 'PAYMENT-SIGNATURE', in: 'header', required: false, schema: {type: 'string'},
      description: 'Only after explicit approval of the current PAYMENT-REQUIRED quote. Reuse the same proof for recovery.'},
    {name: 'X-Payment-Trace-Id', in: 'header', required: false, schema: {type: 'string', format: 'uuid'},
      description: 'Echo the original trace ID on the paid retry and recovery.'},
  ];
  post.responses[200].headers = {
    ...trace, 'PAYMENT-RESPONSE': receipt,
    'X-Payment-Replayed': header('1 for a cached delivery, 0 for the initial delivery.'),
  };
  post.responses[402] = {
    description: 'Payment required on the canonical paid host. Inspect the x402 v2 quote for this exact POST before approval. A rejected proof returns payment_not_verified with PAYMENT-RESPONSE instead of a new quote. Never automatically transfer funds.',
    headers: {...trace, 'PAYMENT-RESPONSE': receipt, 'PAYMENT-REQUIRED': header('Base64 JSON x402 v2 requirements for this URL.')},
    content: {'application/json': {schema: {type: 'object', properties: {
      code: {type: 'string'}, x402Version: {type: 'integer', const: 2}, quote_only: {type: 'boolean'}, x402: {type: 'object'},
    }}}},
  };
  post.responses[503] = {
    description: 'Payment or evaluation unavailable. For pending or uncertain settlement retry only the identical URL, body and authorization. Do not sign or pay again. An explicitly expired unsettled authorization requires separate review.',
    headers: {...trace, 'PAYMENT-RESPONSE': receipt},
    content: {'application/json': {schema: {type: 'object', properties: {
      code: {type: 'string'}, instruction: {type: 'string'}, transaction: {type: ['string', 'null']},
    }}}},
  };
}
