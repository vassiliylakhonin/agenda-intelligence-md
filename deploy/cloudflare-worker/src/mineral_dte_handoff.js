// A deliberately small 0.8 DTE projection: one departure, one earlier load, one batch.
function utcSecond(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(s)) return null;
  if (s.startsWith('0000-')) return null;
  const d = new Date(s);
  return Number.isFinite(d.getTime()) && d.toISOString() === s.replace('Z', '.000Z') ? s : null;
}

export function resolveMineralContainer(shipment, handoff, eligible, add) {
  const id = shipment.lot_id;
  const fail = code => { add(code, id); return null; };
  const events = handoff.departure.credentialSubject;
  const [departure] = events;
  if (events.length !== 1 || departure.type !== 'ObjectEvent' || departure.action !== 'OBSERVE'
    || !['shipping', 'departing'].includes(departure.bizStep)
    || departure.epcList?.length !== 1 || departure.epcList[0] !== id) {
    return fail('container_departure_not_matched');
  }
  if (!handoff.loading) return fail('container_loading_record_missing');
  if (!eligible.has(handoff.loading.source_ref) || handoff.loading.source_ref === shipment.source_ref) {
    return fail('container_loading_source_not_reviewable');
  }
  const loaded = handoff.loading.credential.credentialSubject;
  const [loading] = loaded;
  if (loaded.length !== 1 || loading.type !== 'AggregationEvent' || loading.action !== 'ADD'
    || loading.bizStep !== (departure.bizStep === 'shipping' ? 'packing' : 'loading')) {
    return fail('container_loading_event_unsupported');
  }
  if (loading.parentID !== id) return fail('container_loading_wrong_container');
  const depTime = utcSecond(departure.eventTime), loadTime = utcSecond(loading.eventTime);
  if (!depTime || !loadTime || loadTime >= depTime) return fail('container_loading_time_not_established');
  if (!departure.readPoint?.id || loading.readPoint?.id !== departure.readPoint.id) {
    return fail('container_loading_site_not_matched');
  }
  const children = loading.childQuantityList ?? [];
  if (children.length !== 1 || loading.childEPCs?.length || !Number.isFinite(children[0].quantity)
    || children[0].quantity <= 0 || children[0].epcClass === id) {
    return fail('container_batch_ambiguous');
  }
  return children[0].epcClass;
}
