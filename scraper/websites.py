"""Fetch each programme website (home page + the most relevant sub-pages) as plain text."""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin, urldefrag, urlparse

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache" / "sites"
CATALOGUE = ROOT.parent / "docs" / "data" / "catalogue.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36"

KEYWORDS = {
    "scholarship": 5, "funding": 4, "fee": 4, "tuition": 4, "cost": 3, "deadline": 5, "admission": 5,
    "apply": 5, "application": 5, "how-to": 2, "eligib": 4, "requirement": 4, "faq": 3, "calendar": 3,
    "structure": 3, "programme": 2, "program": 2, "curriculum": 2, "mobility": 3, "partner": 2,
    "consortium": 2, "language": 2, "candidate": 3, "prospective": 3, "students": 1, "about": 1,
}
SKIP = re.compile(r"\.(pdf|jpe?g|png|gif|zip|docx?|xlsx?|pptx?|mp4|svg)$|mailto:|tel:|login|wp-admin|/news/|/event", re.I)
MAX_PAGES = 7
MAX_CHARS = 12000


def chrome(url):
    try:
        r = subprocess.run(["google-chrome", "--headless=new", "--disable-gpu", "--virtual-time-budget=8000",
                            f"--user-agent={UA}", "--dump-dom", url], capture_output=True, text=True, timeout=60)
        return (url, r.stdout) if len(r.stdout) > 500 else (None, None)
    except subprocess.TimeoutExpired:
        return None, None


def fetch(url):
    try:
        r = requests.get(url, headers={"User-Agent": UA}, timeout=25)
        if r.ok and "html" in r.headers.get("content-type", ""):
            if len(BeautifulSoup(r.text, "html.parser").get_text(strip=True)) > 1500:
                return r.url, r.text
            rendered = chrome(r.url)
            return rendered if rendered[0] else (r.url, r.text)
    except requests.RequestException:
        pass
    return chrome(url)


def to_text(soup):
    for tag in soup(["script", "style", "noscript", "svg", "header", "footer", "nav", "form"]):
        tag.decompose()
    text = soup.get_text("\n")
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines()]
    return "\n".join(l for l in lines if l)[:MAX_CHARS]


def score(link_url, label):
    hay = (link_url + " " + label).lower()
    return sum(w for k, w in KEYWORDS.items() if k in hay)


def crawl(prog):
    out = CACHE / f"{prog['id']}.json"
    if out.exists():
        return
    final, page = fetch(prog["url"])
    if not page and not prog["url"].startswith("https"):
        final, page = fetch(prog["url"].replace("http://", "https://", 1))
    pages = []
    if page:
        soup = BeautifulSoup(page, "html.parser")
        host = urlparse(final).netloc.removeprefix("www.")
        links = {}
        for a in soup.find_all("a", href=True):
            href = urldefrag(urljoin(final, a["href"]))[0].rstrip("/")
            if urlparse(href).netloc.removeprefix("www.") != host or SKIP.search(href) or href == final.rstrip("/"):
                continue
            s = score(href, a.get_text(" ", strip=True))
            if s and s > links.get(href, 0):
                links[href] = s
        pages.append({"url": final, "text": to_text(soup)})
        for href in sorted(links, key=links.get, reverse=True)[:MAX_PAGES]:
            u, sub = fetch(href)
            if sub:
                pages.append({"url": u, "text": to_text(BeautifulSoup(sub, "html.parser"))})
    out.write_text(json.dumps({"id": prog["id"], "url": prog["url"], "final_url": final, "pages": pages}, ensure_ascii=False))
    print(f"{prog['acronym']}: {len(pages)} pages", flush=True)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    progs = json.loads(CATALOGUE.read_text())
    if len(sys.argv) > 1:
        progs = [p for p in progs if p["id"] in sys.argv[1:] or p["acronym"] in sys.argv[1:]]
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(crawl, progs))


if __name__ == "__main__":
    main()
