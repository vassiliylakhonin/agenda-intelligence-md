"""Resolve one caller-supplied container loading link, without authenticating either record."""

import re
from datetime import datetime


def _utc_second(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", value):
        return None
    try:
        datetime.fromisoformat(value[:-1] + "+00:00")
    except ValueError:
        return None
    return value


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
    departure_time = _utc_second(departure.get("eventTime"))
    loading_time = _utc_second(loading.get("eventTime"))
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
