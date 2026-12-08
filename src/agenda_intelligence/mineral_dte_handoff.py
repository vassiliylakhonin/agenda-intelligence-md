"""Resolve one caller-supplied container loading link, without authenticating either record."""

import re
from datetime import datetime

_OFFSET = re.compile(r"[+-](?:(?:0[0-9]|1[0-3]):[0-5][0-9]|14:00)")
_TIMESTAMP = re.compile(
    r"([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(?:\.([0-9]{1,18}))?(Z|[+-][0-9]{2}:[0-9]{2})"
)
_EPOCH = datetime(1970, 1, 1)


def _offset_minutes(zone):
    if zone == "Z":
        return 0
    if not isinstance(zone, str) or not _OFFSET.fullmatch(zone) or zone == "-00:00":
        return None
    return (-1 if zone[0] == "-" else 1) * (int(zone[1:3]) * 60 + int(zone[4:6]))


def _event_instant(event):
    value = event.get("eventTime")
    match = _TIMESTAMP.fullmatch(value) if isinstance(value, str) else None
    if match is None:
        return None
    local, fraction, zone = match.groups()
    encoded = _offset_minutes(zone)
    if encoded is None:
        return None
    if "eventTimeZoneOffset" in event:
        declared = event["eventTimeZoneOffset"]
        site_offset = None if declared == "Z" else _offset_minutes(declared)
        if site_offset is None or (encoded != 0 and encoded != site_offset):
            return None
    try:
        delta = datetime.fromisoformat(local) - _EPOCH
    except ValueError:
        return None
    return delta.days * 86400 + delta.seconds - encoded * 60, (fraction or "").ljust(18, "0")


def resolve_mineral_container(shipment, handoff, eligible, add):
    container = shipment["lot_id"]

    def fail(code):
        add(code, container)

    departures = handoff["departure"]["credentialSubject"]
    departure = departures[0] if len(departures) == 1 else {}
    step = departure.get("bizStep")
    if (
        departure.get("type") != "ObjectEvent"
        or departure.get("action") != "OBSERVE"
        or step not in ("shipping", "departing")
        or departure.get("epcList") != [container]
    ):
        return fail("container_departure_not_matched")
    loading_ref = handoff.get("loading")
    if loading_ref is None:
        return fail("container_loading_record_missing")
    if loading_ref["source_ref"] not in eligible or loading_ref["source_ref"] == shipment["source_ref"]:
        return fail("container_loading_source_not_reviewable")
    loadings = loading_ref["credential"]["credentialSubject"]
    loading = loadings[0] if len(loadings) == 1 else {}
    if (
        loading.get("type") != "AggregationEvent"
        or loading.get("action") != "ADD"
        or loading.get("bizStep") != ("packing" if step == "shipping" else "loading")
    ):
        return fail("container_loading_event_unsupported")
    if loading.get("parentID") != container:
        return fail("container_loading_wrong_container")
    departure_time = _event_instant(departure)
    loading_time = _event_instant(loading)
    if not departure_time or not loading_time or loading_time >= departure_time:
        return fail("container_loading_time_not_established")
    site = departure.get("readPoint", {}).get("id")
    if not site or loading.get("readPoint", {}).get("id") != site:
        return fail("container_loading_site_not_matched")
    children = loading.get("childQuantityList", [])
    if (
        len(children) != 1
        or loading.get("childEPCs")
        or not 0 < children[0]["quantity"] < float("inf")
        or children[0]["epcClass"] == container
    ):
        return fail("container_batch_ambiguous")
    return children[0]["epcClass"]
