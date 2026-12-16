"""Extract structured details from fetched programme websites with Claude (headless `claude -p`)."""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITES = ROOT / ".cache" / "sites"
CACHE = ROOT / ".cache" / "details"
CATALOGUE = ROOT.parent / "docs" / "data" / "catalogue.json"
OUT = ROOT.parent / "docs" / "data" / "programmes.json"
MODEL = "haiku"

S = {"type": ["string", "null"]}
N = {"type": ["number", "null"]}
SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string", "description": "2-3 sentence plain description of the programme"},
        "degree": {**S, "description": "e.g. 'Joint degree', 'Double degree', 'Multiple degrees'"},
        "intake": {**S, "description": "Next intake / programme start, e.g. 'September 2027'"},
        "application_opens": {**S, "description": "ISO date YYYY-MM-DD the next application round opens"},
        "deadline_scholarship": {**S, "description": "ISO date of the application deadline for Erasmus Mundus scholarship applicants"},
        "deadline_self_funded": {**S, "description": "ISO date of the deadline for self-funded applicants"},
        "deadline_note": {**S, "description": "Deadline info as stated, incl. year, if no exact date"},
        "scholarship_available": {"type": ["boolean", "null"]},
        "scholarship_monthly_eur": {**N, "description": "Monthly scholarship allowance in EUR (Erasmus Mundus standard is 1400)"},
        "scholarship_note": {**S, "description": "Short note on scholarship number/amount/coverage"},
        "tuition_eu_eur_year": {**N, "description": "Tuition per year for EU/programme-country students, EUR"},
        "tuition_non_eu_eur_year": {**N, "description": "Tuition per year for non-EU/partner-country students, EUR"},
        "tuition_note": {**S},
        "application_fee_eur": N,
        "languages": {"type": "array", "items": {"type": "string"}, "description": "Languages of instruction"},
        "english_requirement": {**S, "description": "e.g. 'IELTS 6.5 / TOEFL iBT 90'"},
        "entry_requirements": {**S, "description": "Required prior degree / background, short"},
        "mobility": {"type": "array", "items": {"type": "string"}, "description": "Study locations as 'City (Country)' in mobility order"},
        "specialisations": {"type": "array", "items": {"type": "string"}},
        "contact_email": S,
        "apply_url": S,
    },
    "required": ["summary", "deadline_scholarship", "scholarship_available", "languages", "mobility"],
}

PROMPT = """Today is {today}. Below is text scraped from the website of the Erasmus Mundus master programme "{title}" ({acronym}).
Extract the details for the NEXT / most recent upcoming intake. Use only information present in the text; use null (or [])
when not stated. Tuition fields are per year in EUR: divide a total programme fee by the programme length in years; if one fee
applies to all students, put it in both tuition fields; 0 means explicitly free. Mobility entries are cities, not university names.
Dates must be ISO YYYY-MM-DD.

{pages}"""


def extract(prog):
    out = CACHE / f"{prog['id']}.json"
    site = SITES / f"{prog['id']}.json"
    if out.exists() or not site.exists():
        return
    pages = json.loads(site.read_text())["pages"]
    if not pages:
        return
    text = "\n\n".join(f"=== PAGE {p['url']} ===\n{p['text']}" for p in pages)[:80000]
    prompt = PROMPT.format(today=date.today(), title=prog["title"], acronym=prog["acronym"], pages=text)
    r = subprocess.run(
        ["claude", "-p", "--model", MODEL, "--output-format", "json", "--json-schema", json.dumps(SCHEMA),
         "--tools", "", "--no-session-persistence"],
        input=prompt, capture_output=True, text=True, timeout=300,
    )
    try:
        res = json.loads(r.stdout)
        data = res.get("structured_output") or json.loads(res["result"])
    except (json.JSONDecodeError, KeyError, TypeError):
        print(f"FAIL {prog['acronym']}: {r.stdout[:300]} {r.stderr[:300]}", flush=True)
        return
    out.write_text(json.dumps(data, ensure_ascii=False))
    print(f"ok {prog['acronym']}", flush=True)


def merge(progs):
    for p in progs:
        d = CACHE / f"{p['id']}.json"
        site = SITES / f"{p['id']}.json"
        p["details"] = json.loads(d.read_text()) if d.exists() else None
        p["site_reachable"] = bool(site.exists() and json.loads(site.read_text())["pages"])
    OUT.write_text(json.dumps({"generated": str(date.today()), "programmes": progs}, ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {OUT}: {sum(1 for p in progs if p['details'])}/{len(progs)} with details")


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    progs = json.loads(CATALOGUE.read_text())
    todo = [p for p in progs if len(sys.argv) < 2 or p["id"] in sys.argv[1:] or p["acronym"] in sys.argv[1:]]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(extract, todo))
    merge(progs)


if __name__ == "__main__":
    main()
