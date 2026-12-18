// Own-origin delivery: never fetch the Pages hostname in the request path.
export const SNAPSHOT_HOST = 'sanctions-index.agendamcp.dpdns.org';
export const SNAPSHOT_PATH = '/sanctions-name-index-compact.json';

const EU_PACKAGE_22_SOURCE = 'https://www.consilium.europa.eu/en/press/press-releases/2026/12/17/22nd-package-of-sanctions-eu-extends-sanctions-for-three-more-years-and-cuts-off-russia-s-financial-networks-revenue-streams-and-access-to-the-eu/';
export const EU_PACKAGE_22_COVERAGE_REASON =
  'EU consolidated list coverage of the Council’s 17 December 2026 sanctions package has not been verified; ' +
  'do not rely on a negative snapshot result. Official announcement: ' + EU_PACKAGE_22_SOURCE;

export function euPackage22CoverageHold(env) {
  return env.AGENT_PROFILE === 'cis_secondary_sanctions' &&
    env.SNAPSHOT_EU_PACKAGE_22_HOLD === '1';
}

export async function snapshotAssetResponse(request, env) {
  const url = new URL(request.url);
  if (url.hostname !== SNAPSHOT_HOST) return null;
  if (url.pathname !== SNAPSHOT_PATH) return new Response('Not found', { status: 404 });
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  if (env.AGENT_PROFILE !== 'cis_secondary_sanctions' || !env.SNAPSHOT_ASSETS?.fetch) {
    return new Response('Snapshot unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  try {
    const assetRequest = new Request('https://snapshot-assets.local' + SNAPSHOT_PATH, {
      method: request.method,
      headers: request.headers
    });
    const asset = await env.SNAPSHOT_ASSETS.fetch(assetRequest);
    if (![200, 304].includes(asset.status)) {
      return new Response('Snapshot unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
    }
    const headers = new Headers(asset.headers);
    headers.set('x-agenda-snapshot-origin', 'worker-static-assets');
    headers.set('x-content-type-options', 'nosniff');
    headers.set('access-control-allow-origin', '*');
    headers.set('cache-control', 'public, max-age=300, must-revalidate');
    // Keep exact asset bytes and success status available to the gated deploy
    // restore. These headers are an advisory for consumers of the raw file.
    if (euPackage22CoverageHold(env)) {
      headers.set('x-agenda-snapshot-coverage', 'eu_package_22_verification_pending');
      headers.append('link', `<${EU_PACKAGE_22_SOURCE}>; rel="related"`);
      headers.append('access-control-expose-headers', 'x-agenda-snapshot-coverage, link');
    }
    return new Response(asset.body, { status: asset.status, headers });
  } catch {
    return new Response('Snapshot unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
