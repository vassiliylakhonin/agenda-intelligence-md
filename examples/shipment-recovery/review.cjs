/** Offline evidence triage; never contacts, books or authenticates a carrier. */
"use strict";
const nonempty = v => typeof v === "string" && v.trim().length > 0;
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
const timestamp = v => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v)) return NaN;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString().replace(".000Z", "Z") === v ? ms : NaN;
};
const positive = v => Number.isSafeInteger(v) && v > 0;
const money = v => Number.isSafeInteger(v) && v >= 0;
const unique = arr => new Set(arr).size === arr.length;
const CHARGES = ["haulage", "terminal", "waiting", "empty_return", "tax", "other"];
const CHECKS = ["carrier_eligibility", "insurance", "cargo_compatibility", "terminal_slot", "return_arrangement"];
const evidence = (v, now, maxAge) => record(v) && v.confirmed === true &&
  nonempty(v.reference) && Number.isFinite(timestamp(v.observed_at)) &&
  timestamp(v.observed_at) <= now && now - timestamp(v.observed_at) <= maxAge;

function reviewShipment(packet) {
  if (!record(packet) || !record(packet.shipment) || !Array.isArray(packet.offers))
    throw new TypeError("Expected shipment and offers array");
  const s = packet.shipment;
  const now = timestamp(packet.as_of);
  const pickup = timestamp(s.pickup_by);
  const deliver = timestamp(s.deliver_by);
  const requestErrors = [];
  if (!Number.isFinite(now)) requestErrors.push("invalid_as_of");
  if (!Number.isFinite(pickup) || pickup <= now) requestErrors.push("invalid_or_missed_pickup_deadline");
  if (!Number.isFinite(deliver) || deliver < pickup) requestErrors.push("invalid_delivery_deadline");
  for (const field of ["origin", "destination", "equipment", "empty_return_location"]) {
    if (!nonempty(s[field])) requestErrors.push("missing_shipment_" + field);
  }
  if (!positive(s.gross_kg)) requestErrors.push("invalid_gross_kg");
  if (typeof s.currency !== "string" || !/^[A-Z]{3}$/.test(s.currency)) requestErrors.push("invalid_currency");
  const returnBy = timestamp(s.empty_return_by);
  if (!Number.isFinite(returnBy) || returnBy < deliver) requestErrors.push("invalid_empty_return_deadline");
  // Caller chooses the evidence age threshold based on actual operational context.
  if (!positive(packet.max_confirmation_age_minutes) || packet.max_confirmation_age_minutes > 1440)
    requestErrors.push("invalid_confirmation_age");
  const maxAge = packet.max_confirmation_age_minutes * 60000;
  if (!evidence(s.release, now, maxAge)) requestErrors.push("release_not_confirmed");
  if (!Array.isArray(s.required_extra_charges) || !s.required_extra_charges.every(nonempty) ||
      !unique([...CHARGES, ...s.required_extra_charges])) requestErrors.push("invalid_extra_charge_categories");
  const ids = packet.offers.map(o => record(o) ? o.id : undefined);
  if (!ids.every(nonempty) || !unique(ids)) requestErrors.push("missing_or_duplicate_offer_id");
  if (requestErrors.length) return {
    status: "SHIPMENT_REVIEW_REQUIRED", request_issues: requestErrors, offers: [], shortlist: [],
    authorization: "not_granted", evidence_authenticity: "not_assessed"
  };
  const categories = [...CHARGES, ...s.required_extra_charges];
  const offers = packet.offers.map(o => {
    const issues = [];
    for (const field of ["origin", "destination", "equipment", "empty_return_location", "currency"]) {
      if (o[field] !== s[field]) issues.push("scope_mismatch_" + field);
    }
    if (!positive(o.max_gross_kg) || o.max_gross_kg < s.gross_kg) issues.push("gross_weight_not_supported");
    if (!evidence(o.availability, now, maxAge)) issues.push("carrier_availability_unconfirmed_or_stale");
    const validUntil = timestamp(o.valid_until);
    if (!Number.isFinite(validUntil) || validUntil <= now) issues.push("offer_expired_or_invalid");
    const p = timestamp(o.pickup_at);
    const d = timestamp(o.delivery_at);
    const r = timestamp(o.empty_return_at);
    if (!Number.isFinite(p) || p < now || p > pickup) issues.push("pickup_window_not_met");
    if (!Number.isFinite(d) || !Number.isFinite(p) || d < p || d > deliver) issues.push("delivery_window_not_met");
    if (!Number.isFinite(r) || !Number.isFinite(d) || r < d || r > returnBy) issues.push("empty_return_window_not_met");
    for (const check of CHECKS) {
      if (!evidence(record(o.checks) ? o.checks[check] : null, now, maxAge))
        issues.push(check + "_not_confirmed");
    }
    if (!evidence(o.price_confirmation, now, maxAge)) issues.push("price_not_confirmed");
    let total = null;
    if (record(o.charges_minor) && Object.keys(o.charges_minor).length === categories.length &&
        categories.every(c => Object.prototype.hasOwnProperty.call(o.charges_minor, c) && money(o.charges_minor[c]))) {
      const sum = categories.reduce((n,c) => n + o.charges_minor[c], 0);
      if (money(sum)) total = sum;
    }
    if (total === null || !money(o.total_minor) || total !== o.total_minor)
      issues.push("price_breakdown_incomplete_or_inconsistent");
    if (o.no_unpriced_exclusions !== true) issues.push("unpriced_exclusions_unresolved");
    return {
      id: o.id, status: issues.length ? "REVIEW_REQUIRED" : "CANDIDATE_FOR_HUMAN_REVIEW",
      issues, total_minor: total, currency: s.currency,
      pickup_at: Number.isFinite(p) ? o.pickup_at : null,
      delivery_at: Number.isFinite(d) ? o.delivery_at : null
    };
  });
  const shortlist = offers.filter(o => !o.issues.length)
    .sort((a,b) => a.total_minor - b.total_minor || timestamp(a.delivery_at) - timestamp(b.delivery_at) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(o => o.id);
  return {
    status: shortlist.length ? "SHORTLIST_FOR_HUMAN_REVIEW" : "NO_CONFIRMED_CANDIDATE",
    request_issues: [], offers, shortlist, authorization: "not_granted", evidence_authenticity: "not_assessed"
  };
}
module.exports = { reviewShipment };
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node review.cjs packet.json");
    const packet = JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8"));
    const result = reviewShipment(packet);
    console.log(JSON.stringify(result, null, 2));
    if (!result.shortlist.length) process.exitCode = 2;
  } catch (err) {
    console.error("Invalid input: " + err.message);
    process.exitCode = 1;
  }
}
