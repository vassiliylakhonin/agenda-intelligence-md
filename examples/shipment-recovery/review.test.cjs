"use strict";
// Run with node --test examples/shipment-recovery/review.test.cjs.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { reviewShipment } = require("./review.cjs");
const fixture = require("./fixture.json");
const fresh = () => JSON.parse(JSON.stringify(fixture));
const only = change => {
  const p = fresh();
  p.offers = [p.offers[1]];
  change(p.offers[0],p);
  return reviewShipment(p);
};
test("shortlists only scope-complete candidates, ordered by total", () => {
  const r = reviewShipment(fresh());
  assert.deepEqual(r.shortlist, ["B","E"]);
  assert.deepEqual(r.offers[0].issues, ["carrier_availability_unconfirmed_or_stale"]);
  assert.deepEqual(r.offers[2].issues, ["unpriced_exclusions_unresolved"]);
  assert.deepEqual(r.offers[3].issues, ["delivery_window_not_met"]);
  assert.equal(r.authorization, "not_granted");
  assert.equal(r.evidence_authenticity, "not_assessed");
});
const blocked = (name, change, issue) => test(name, () => {
  const r = only(change);
  assert.equal(r.status, "NO_CONFIRMED_CANDIDATE");
  assert.deepEqual(r.shortlist, []);
  assert.ok(r.offers[0].issues.includes(issue));
});
blocked("expired quote", o => o.valid_until="2027-01-06T09:59:00Z", "offer_expired_or_invalid");
blocked("stale availability", o => o.availability.observed_at="2027-01-06T08:59:00Z", "carrier_availability_unconfirmed_or_stale");
blocked("future timestamp is not evidence", o => o.availability.observed_at="2027-01-06T10:01:00Z", "carrier_availability_unconfirmed_or_stale");
blocked("no terminal appointment", o => delete o.checks.terminal_slot, "terminal_slot_not_confirmed");
blocked("missing insurance evidence", o => delete o.checks.insurance.reference, "insurance_not_confirmed");
blocked("different equipment", o => o.equipment="20ft", "scope_mismatch_equipment");
blocked("different destination", o => o.destination="other warehouse", "scope_mismatch_destination");
blocked("weight mismatch", o => o.max_gross_kg=21000, "gross_weight_not_supported");
blocked("different currency", o => o.currency="EUR", "scope_mismatch_currency");
blocked("missing wait charge", o => delete o.charges_minor.waiting, "price_breakdown_incomplete_or_inconsistent");
blocked("undeclared surcharge", o => o.charges_minor.surcharge=5, "price_breakdown_incomplete_or_inconsistent");
blocked("total mismatch", o => o.total_minor++, "price_breakdown_incomplete_or_inconsistent");
blocked("negative charges", o => o.charges_minor.waiting=-1000, "price_breakdown_incomplete_or_inconsistent");
blocked("missed return", o => o.empty_return_at="2027-01-08T13:00:00Z", "empty_return_window_not_met");
blocked("bad date normalisation", o => o.pickup_at="2027-02-30T08:00:00Z", "pickup_window_not_met");
test("missing release blocks whole shipment", () => {
  const r = only((o,p) => delete p.shipment.release);
  assert.equal(r.status,"SHIPMENT_REVIEW_REQUIRED");
  assert.ok(r.request_issues.includes("release_not_confirmed"));
  assert.deepEqual(r.shortlist,[]);
});
test("duplicate candidates block ranking", () => {
  const p = fresh(); p.offers[0].id=p.offers[1].id;
  assert.ok(reviewShipment(p).request_issues.includes("missing_or_duplicate_offer_id"));
});
test("no supplied carriers is not availability", () => {
  const p=fresh(); p.offers=[];
  assert.equal(reviewShipment(p).status,"NO_CONFIRMED_CANDIDATE");
});
test("additional specified charge must be itemized", () => {
  const r = only((o,p) => p.shipment.required_extra_charges=["ferry"]);
  assert.ok(r.offers[0].issues.includes("price_breakdown_incomplete_or_inconsistent"));
});
