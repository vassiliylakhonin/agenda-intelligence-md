# Eastern North–South railway: evidence before a booking decision

Draft editorial case, not a new worker, live alert, carrier offer or compliance clearance.

Run from repository root:

    python scripts/check_north_south_case.py
    python -m pytest -q tests/test_north_south_rail_case.py

The June 17 ministry release reports 69% growth in bilateral Kazakhstan–Iran rail traffic in its 2025 discussion, and 12% for the corridor total it reports. The denominator for the 69% is not supplied there. A KTZ Express catalogue entry is not a dated offer for a shipment. The BOT announcement proves a construction agreement, not that the Kazakh terminal is handling cargo. No specific booking or cargo cover was established from these sources.

The checks compare a proposed structured display against editor-reviewed metadata. They do not fetch or authenticate sources, interpret arbitrary prose, or establish admissibility. A synthetic positive example in tests only shows the matching rules; it is not a real booking.

For an eventual comparison, give readers a table and a schematic based on the same case JSON. Without coaching, ask what 69% describes and whether a specific shipment is confirmed for booking and insurance. Record answers and time (target: 30 seconds). Don't publish the schematic if it adds false confirmations or doesn't help relative to the table.

Generate the two offline views with the checked-in renderer:

    python scripts/render_north_south_case.py /tmp/agenda-north-south-ab
    python -m pytest -q tests/test_north_south_rail_case.py tests/test_north_south_render.py

The schematic identifies the documented rail border but makes no claim that a particular cargo is transferred there. Its detached port marker represents the Kazakhstan terminal project, not an operating rail leg in the diagram.

Pilot: give each reader one randomly allocated format first on the same device, without the answer key. Start timing when the page is visible; stop when they submit answers to both questions in the preceding paragraph. Log format, seconds, correct metric scope, correct booking status and correct insurance status. False 'confirmed' is a blocking error irrespective of speed. Treat a small pilot as directional only; do not present automated rendering tests as user performance.
