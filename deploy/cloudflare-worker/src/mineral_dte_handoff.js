// A deliberately small 0.8 DTE projection: one departure, one earlier load, one batch.
const offsetPattern = /^[+-](?:(?:0[0-9]|1[0-3]):[0-5][0-9]|14:00)$/u;
const timestampPattern = /^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(?:\.([0-9]{1,18}))?(Z|[+-][0-9]{2}:[0-9]{2})$/u;

function offsetMinutes(zone) {
  if (zone === 'Z') return 0;
  if (typeof zone !== 'string' || zone.length !== 6 || !offsetPattern.test(zone) || zone === '-00:00') return null;
  return (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6)));
}

function eventInstant(event) {
  const match = typeof event.eventTime === 'string' && timestampPattern.exec(event.eventTime);
  if (!match || match[0] !== event.eventTime) return null;
  const [, local, fraction = '', zone] = match;
  const encoded = offsetMinutes(zone);
  if (encoded === null || local.startsWith('0000-')) return null;
  if (Object.hasOwn(event, 'eventTimeZoneOffset')) {
    const declared = event.eventTimeZoneOffset;
    const siteOffset = declared === 'Z' ? null : offsetMinutes(declared);
    // A UTC serialization may legitimately carry a different local-site offset.
    // If the timestamp itself is expressed in non-UTC local time, do not
    // guess which offset to trust when the two disagree.
    if (siteOffset === null || (encoded !== 0 && encoded !== siteOffset)) return null;
  }
  const wallTime = new Date(local + 'Z');
  if (!Number.isFinite(wallTime.getTime()) || wallTime.toISOString() !== local + '.000Z') return null;
  return { seconds: wallTime.getTime() / 1000 - encoded * 60, fraction: fraction.padEnd(18, '0') };
}

function precedes(first, second) {
  return first.seconds < second.seconds || (first.seconds === second.seconds && first.fraction < second.fraction);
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
  const depTime = eventInstant(departure), loadTime = eventInstant(loading);
  if (!depTime || !loadTime || !precedes(loadTime, depTime)) return fail('container_loading_time_not_established');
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
