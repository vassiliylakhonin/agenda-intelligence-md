import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


class Targets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "a" and "href" in attrs:
            self.links.append(attrs["href"])


@pytest.fixture
def views(tmp_path):
    subprocess.run([sys.executable, str(ROOT / "scripts/render_north_south_case.py"), str(tmp_path)], check=True)
    return [
        (tmp_path / f"agenda-north-south-{variant}.html").read_text(encoding="utf-8") for variant in ("map", "table")
    ]


def test_same_decision_facts_in_both_views(views):
    for html in views:
        assert '<html lang="en">' in html
        assert not re.search(r"[А-Яа-яЁё]", html)
        assert "Kazakhstan–Iran rail freight" in html
        assert "+69% · 2025" in html
        assert "+12% · 2025" in html
        assert html.count("Not confirmed") == 2
        assert "Construction agreement signed" in html
        assert "Incheh Borun" in html


def test_all_citation_jumps_resolve_and_external_sources_match(views):
    external = []
    for html in views:
        parser = Targets()
        parser.feed(html)
        assert len(set(parser.ids)) == len(parser.ids)
        assert all(link[1:] in parser.ids for link in parser.links if link.startswith("#"))
        external.append({link for link in parser.links if link.startswith("https://")})
    assert len(external[0]) == 5
    assert external[0] == external[1]


def test_map_and_table_are_distinct_presentations(views):
    assert 'class="rail"' in views[0]
    assert "<table>" not in views[0]
    assert "<table>" in views[1]
    assert 'class="rail"' not in views[1]


def test_worker_page_is_generated_from_reviewed_case():
    subprocess.run([sys.executable, str(ROOT / "scripts/generate_north_south_worker_page.py"), "--check"], check=True)
