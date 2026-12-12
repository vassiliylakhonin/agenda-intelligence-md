"""Build two standalone, offline views of the same reviewed case."""

import argparse
import json
from html import escape
from pathlib import Path

from check_north_south_case import CASE_PATH, validate_case

NODE_LABELS = {
    "Zhanaozen": ("Zhanaozen", "Kazakhstan"),
    "Bereket": ("Bereket", "Turkmenistan"),
    "Incheh Borun": ("Incheh Borun", "Rail border crossing"),
    "Gorgan": ("Gorgan", "Iran"),
}
STATE_LABELS = {"not_confirmed": "Not confirmed", "confirmed": "Confirmed"}
CSS = """
*{box-sizing:border-box}body{margin:0;background:#eff4f2;color:#142f2c;font:16px/1.5 system-ui,sans-serif}
main{max-width:850px;margin:auto;padding:28px 17px 48px}header{background:#123631;color:#f7fbf9;padding:23px;
border-radius:15px}header p{margin:.45rem 0}h1{font-size:clamp(24px,5vw,40px);line-height:1.12;margin:.5rem 0}
.kicker{letter-spacing:.10em;font-size:12px;font-weight:750;color:#bae4d4}
h2{font-size:19px;margin:.9rem 0 .5rem}
section,details{background:#fff;border-radius:12px;padding:12px 16px;margin-top:10px}
ol{display:grid;gap:9px;padding-left:16px}li{padding:2px 4px}a{color:#075c50;text-underline-offset:3px}
.rail{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0;margin:8px 0}.rail li{flex:1 1 122px;
border-top:4px solid #267a66;background:#e8f5ef;padding:8px 10px;border-radius:4px}
.rail li.border{border-top-style:double;border-color:#825503}.rail span{font-size:13px;display:block}
.project{border-left:3px dashed #825503;padding-left:9px}small{color:#365651}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 6px;border-bottom:1px solid #d8e3de}
th{font-size:14px}td{vertical-align:top}summary{cursor:pointer;font-weight:700}dt{font-weight:750}dd{margin:0 0 7px}
:focus-visible{outline:3px solid #a55c13;outline-offset:2px}
@media(max-width:580px){
.rail{display:block;margin:10px 0 10px 8px;border-left:3px solid #267a66}
.rail li{position:relative;border:0;border-radius:0;background:none;padding:3px 0 3px 13px}
.rail li:before{position:absolute;content:"";width:9px;height:9px;left:-6px;top:11px;
background:#267a66;border:1px solid white;border-radius:50%}
.rail li.border:before{background:#825503;border-radius:1px}
.rail span{display:inline;margin-left:.5em}
}
@media(min-width:581px){.rail{position:relative}.rail li:not(:last-child):after{content:" →";color:#267a66}}
@media print{body{background:white}main{padding:0}header{padding:16px}
section,details{break-inside:avoid;margin-top:6px}}
"""


def source_card(case, key, excerpt, boundary):
    source = case["sources"][key]
    return (
        f'<p><a href="{escape(source["url"], quote=True)}">{escape(source["publisher"])}</a> · '
        f"{escape(source['published_on'] or 'publication date not established')} · {escape(source['locator'])}</p>"
        f"<dl><dt>Source excerpt</dt><dd>{escape(excerpt)}</dd>"
        f"<dt>What it establishes</dt><dd>{escape(boundary)}</dd></dl>"
    )


def build(case, variant):
    validate_case(case)
    route = case["route"]
    border_source = route["border_source_id"]
    cards = [
        (
            "rail",
            "Railway line",
            source_card(
                case,
                "rail-corridor",
                "“Uzen – Bereket (Turkmenistan) – Gorgan (Iran)” (translated)",
                "Documents the line, not service frequency or a current through service.",
            ),
        ),
        (
            "border",
            "Border crossing",
            source_card(
                case,
                border_source,
                "“Incheh Borun which is on the KTI corridor”",
                "Identifies the border crossing, not a transfer arrangement for a particular shipment.",
            ),
        ),
        (
            "catalogue",
            "Carrier catalogue",
            source_card(
                case,
                "ktz-catalogue",
                "“Eastern branch of the North–South corridor” (translated)",
                "The carrier lists the route. That does not confirm space for a given departure date.",
            ),
        ),
        (
            "project",
            "Shahid Rajaee terminal project",
            source_card(
                case,
                "port-bot",
                "“Signing of a BOT agreement … for construction” (translated)",
                "A construction agreement was signed. It does not show that the terminal is in operation.",
            ),
        ),
        (
            "metrics",
            "Freight growth",
            source_card(
                case,
                "ministry-2026",
                "“In 2025, freight volumes along the North–South corridor increased by 12% … "
                "Rail freight between the two countries grew by 69%” (translated)",
                "The 69% figure is bilateral, not corridor-wide. Past growth does not show current availability.",
            ),
        ),
    ]
    status = case["shipment"]["checks"]
    labels = {
        "kazakhstan_iran_bilateral_rail": "Kazakhstan–Iran rail freight",
        "north_south_reported_corridor_total": "North–South corridor total reported by the ministry",
    }
    rows = [(labels[m["scope"]], f"+{m['value']}% · {m['period']}", "metrics") for m in case["display_metrics"]] + [
        ("Infrastructure", "Railway line documented", "rail"),
        ("KTZ Express catalogue", "Eastern branch listed", "catalogue"),
        ("Booking for a specific shipment", STATE_LABELS[status["booking"]["status"]], None),
        ("Insurance for a specific shipment", STATE_LABELS[status["insurance"]["status"]], None),
        ("Kazakh terminal project", "Construction agreement signed", "project"),
    ]
    if variant in ("map", "public"):
        nodes = "".join(
            f'<li class="{("border" if node == route["border_node"] else "node")}">'
            f'<a href="#{("border" if node == route["border_node"] else "rail")}">{NODE_LABELS[node][0]}</a>'
            f"<span>{NODE_LABELS[node][1]}</span></li>"
            for node in route["nodes"]
        )
        routing = (
            '<ol class="rail" aria-label="Rail route schematic">' + nodes + "</ol>"
            '<p class="project"><a href="#project">Shahid Rajaee: planned Kazakh terminal</a>. '
            "Shown separately. The schematic does not show a rail leg to the port.</p>"
        )
        data = (
            "<ol>"
            + "".join(
                f"<li><b>{name}:</b> {value}" + (f' · <a href="#{link}">Source</a>' if link else "") + "</li>"
                for name, value, link in rows
            )
            + "</ol>"
        )
    if variant != "map":
        if variant != "public":
            routing = " → ".join(
                f'<a href="#{("border" if node == route["border_node"] else "rail")}">{NODE_LABELS[node][0]}</a>'
                for node in route["nodes"]
            )
        data = (
            '<table><thead><tr><th scope="col">Check</th><th scope="col">What the evidence shows</th></tr></thead>'
            "<tbody>"
            + "".join(
                f'<tr><th scope="row">{name}</th><td>{value}'
                + (f' · <a href="#{link}">Source</a>' if link else "")
                + "</td></tr>"
                for name, value, link in rows
            )
            + "</tbody></table>"
        )
    cards_html = "".join(f'<section id="{key}"><h2>{title}</h2>{body}</section>' for key, title, body in cards)
    status_label = "EVIDENCE REVIEW" if variant == "public" else "DRAFT"
    route_block = (
        f"<section><h2>Route nodes</h2>{routing}"
        "<p><small>Not to scale. A border crossing does not confirm cargo transfer.</small></p></section>"
    )
    decision_block = f"<section><h2>What the evidence supports</h2>{data}</section>"
    content = decision_block + route_block if variant == "public" else route_block + decision_block
    contact = (
        "<section><h2>Before committing a shipment</h2>"
        "<p>Get dated confirmations from the carrier and insurer. "
        "This case is not a freight offer or a sanctions clearance.</p>"
        '<p><a href="/work-with-vassiliy#contact">Discuss an independent route review</a></p></section>'
        if variant == "public"
        else ""
    )
    return f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Agenda · Eastern North–South rail corridor</title><style>{CSS}</style><main>
<header><p class="kicker">AGENDA INTELLIGENCE · {status_label}</p><h1>Eastern North–South rail corridor</h1>
<p>Kazakhstan → Turkmenistan → Iran</p><p>Evidence checked {escape(case["as_of"])} · Not a live schedule</p></header>
{content}
{cards_html}{contact}</main></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--case", type=Path, default=CASE_PATH)
    args = parser.parse_args()
    case = json.loads(args.case.read_text(encoding="utf-8"))
    args.out.mkdir(parents=True, exist_ok=True)
    for variant in ("map", "table"):
        (args.out / f"agenda-north-south-{variant}.html").write_text(build(case, variant), encoding="utf-8")


if __name__ == "__main__":
    main()
