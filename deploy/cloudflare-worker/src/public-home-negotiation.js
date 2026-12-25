// Prefer a public HTML document when a browser/search reader sends only a
// broad or missing Accept header. Generic API clients retain the historical
// JSON default, and an explicit JSON request stays JSON. This only selects
// the representation of an existing public GET/HEAD page, not access rights.
// Google documents the InspectionTool and Googlebot User-Agent forms at:
// https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
export const PUBLIC_HOME_VARY = "Accept, User-Agent, Sec-Fetch-Dest";

export function wantsPublicHomeHtml(request) {
  const accept = request.headers.get("accept")?.trim() || "*/*";
  const ranges = accept.split(",").map(range => {
    const [mime, ...parameters] = range.trim().toLowerCase().split(";");
    const q = parameters.find(parameter => /^\s*q\s*=/.test(parameter));
    const quality = q === undefined ? 1 : Number(q.split("=")[1]);
    return { mime: mime.trim(), accepted: quality > 0 && quality <= 1 };
  });

  const explicitHtml = ranges.filter(range => range.mime === "text/html");
  if (explicitHtml.length) return explicitHtml.some(range => range.accepted);
  if (ranges.some(range => range.mime === "application/json" && range.accepted)) return false;
  if (!ranges.some(range => ["*/*", "text/*"].includes(range.mime) && range.accepted)) return false;

  const ua = request.headers.get("user-agent") || "";
  const searchReader = /(?:^|[\s;(])(?:Googlebot|Google-InspectionTool|bingbot|BingPreview|DuckDuckBot|YandexBot|Baiduspider|OAI-SearchBot|Claude-SearchBot|PerplexityBot)(?:[/\s;)]|$)/i.test(ua);
  if (searchReader) return true;

  // Keep XHR/fetch requests with broad Accept on the JSON representation.
  // The normal browser document request is HTML regardless of its UA.
  const dest = request.headers.get("sec-fetch-dest")?.toLowerCase();
  if (dest) return ["document", "iframe", "frame"].includes(dest);
  return /^Mozilla\/5\.0.*(?:AppleWebKit\/|Gecko\/|Firefox\/|Chrome\/)/i.test(ua);
}
