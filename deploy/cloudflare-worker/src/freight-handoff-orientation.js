// Static, person-led referral only. Do not append the caller's question to the URL.
export const FREIGHT_REVIEW_URL =
  "https://agendamcp.dpdns.org/work-with-vassiliy#freight-handoff-review";

const DOCUMENT = /(?:e[\s-]?cmr|\bcmr\b|cim\s*[/–-]\s*smgs|\bsmgs\b|freight documents?|consignment notes?|waybills?|bill of lading|накладн|грузов\S* документ)/iu;
const HANDOFF_CHECK = /(?:compar\w*|reconcil\w*|\bdiff\b|discrepanc\w*|before\s+and\s+after|before\s*\/\s*after|two versions|lost field|свер|сравн|расхожден|две версии|до\s+и\s+после|потер\S* пол)/iu;
const SPECIALIST_REQUEST = /(?:sanction|\bofac\b|dual[ -]use|export control|\bhs\s*(?:code\s*)?\d|sanctions screening|bank review|letter of credit|insurance|санкц|двойн\S* назначен|экспортн\S* контрол|лицензи|страхован)/iu;

export function freightHandoffIntent(text) {
  return DOCUMENT.test(text) && HANDOFF_CHECK.test(text);
}

export function isFreightHandoffOnly(text) {
  return freightHandoffIntent(text) && !SPECIALIST_REQUEST.test(text);
}

export const FREIGHT_HANDOFF_REFERRAL = Object.freeze({
  mode: "person_led_referral",
  service_url: FREIGHT_REVIEW_URL,
  offer: "Paid, independent review of one anonymized before-and-after freight document pair.",
  next_step: "Start with a redacted summary: give the source and destination formats and the fields to check. Do not paste documents or send attachments before agreeing a secure transfer method.",
  accepts_files: false,
  performs_comparison: false
});
