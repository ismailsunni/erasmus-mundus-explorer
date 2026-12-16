"""Scrape the EACEA Erasmus Mundus catalogue, including facet values per programme."""
import hashlib
import html
import json
import re
import time
from pathlib import Path
from urllib.parse import quote

import requests

BASE = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36"
OUT = Path(__file__).resolve().parent.parent / "docs" / "data" / "catalogue.json"

FACETS = {
    "countries": "oe_project_locations_country",
    "duration": "open_vocabularies_ects_duration_duration_emjmd_node_oe_project_ewcms_vocabularies",
    "fields": "open_vocabularies_studies_for_emjmd_studies_for_emjmd_project_node_oe_project_ewcms_vocabularies",
    "years": "open_vocabularies_years_for_emjmd_selection_year_emjmd_node_oe_project_ewcms_vocabularies",
    "universities": "open_vocabularies_emjmd_universities_emjmd_universities_node_oe_project_ewcms_vocabularies",
}

session = requests.Session()
session.headers["User-Agent"] = UA

CARD = re.compile(
    r'<div class="ecl-content-block__title"><a\s+href="([^"]*)".*?class="ecl-link__label">(.*?)</span>'
    r'.*?<div class="ecl-content-block__description">(.*?)</div>',
    re.S,
)


CACHE = Path(__file__).resolve().parent / ".cache" / "catalogue"


def total(page):
    m = re.search(r"<span> \((\d+)\)</span>", page)
    return int(m.group(1)) if m else 0


def get(url, expect_total=None):
    f = CACHE / hashlib.sha1(url.encode()).hexdigest()
    if f.exists():
        return f.read_text()
    for attempt in range(20):
        try:
            r = session.get(url, timeout=60)
            if r.ok and "<title>Sorry" not in r.text and expect_total in (None, total(r.text)):
                CACHE.mkdir(parents=True, exist_ok=True)
                f.write_text(r.text)
                time.sleep(1.5)
                return r.text
        except requests.RequestException:
            pass
        time.sleep(30)
    raise RuntimeError(f"failed: {url}")


def parse_cards(page):
    cards = []
    for url, title, desc in CARD.findall(page):
        text = html.unescape(re.sub(r"<[^>]+>", " ", desc)).strip()
        acronym = re.split(r"\s+-\s+Project overview", text, flags=re.I)[0].strip()
        pid = re.search(r"details/(\d+)", desc)
        cards.append({
            "id": pid.group(1) if pid else acronym,
            "title": html.unescape(title).strip(),
            "acronym": acronym,
            "url": html.unescape(url).strip(),
            "project_url": f"https://erasmus-plus.ec.europa.eu/projects/search/details/{pid.group(1)}" if pid else None,
        })
    return cards


def list_all(query=""):
    first = get(f"{BASE}{query}")
    n, cards, page = total(first), parse_cards(first), 1
    while cards and len(cards) < n:
        sep = "&" if query else "?"
        cards += parse_cards(get(f"{BASE}{query}{sep}page={page}", expect_total=n))
        page += 1
    return cards


def url_key(name):
    return name.removeprefix("open_vocabularies_").removesuffix("_node_oe_project_ewcms_vocabularies")


def facet_options(page):
    opts = {}
    for key, name in FACETS.items():
        m = re.search(rf'<select[^>]*name="{re.escape(name)}\[\]"[^>]*>(.*?)</select>', page, re.S)
        opts[key] = [(v, html.unescape(l).strip()) for v, l in re.findall(r'<option[^>]*value="([^"]+)"[^>]*>([^<]*)', m.group(1))]
    return opts


def main():
    first = get(BASE)
    programmes = {c["id"]: c | {k: [] for k in FACETS} for c in list_all()}
    print(f"{len(programmes)} programmes")

    jobs = [(key, value, label) for key, options in facet_options(first).items() for value, label in options]

    def run(job):
        key, value, label = job
        q = "?f%5B0%5D=" + quote(f"{url_key(FACETS[key])}:{value}")
        ids = [c["id"] for c in list_all(q)]
        if len(ids) == len(programmes):
            raise RuntimeError(f"facet filter ignored: {key}={label}")
        return key, label, ids

    for i, (key, label, ids) in enumerate(map(run, jobs), 1):
        for pid in ids:
            if pid in programmes:
                programmes[pid][key].append(label)
        if i % 50 == 0 or i == len(jobs):
            OUT.write_text(json.dumps(list(programmes.values()), indent=1, ensure_ascii=False))
            print(f"{i}/{len(jobs)} facet values", flush=True)


if __name__ == "__main__":
    main()
