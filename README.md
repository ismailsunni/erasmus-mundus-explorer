# Erasmus Mundus Explorer

A faster, filterable explorer for the [EACEA Erasmus Mundus catalogue](https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en),
enriched with details pulled from each programme's own website (deadlines, scholarship, tuition, languages, mobility path, entry requirements…).

**Live:** https://ismailsunni.github.io/erasmus-mundus-explorer/

- Full-text search across titles, summaries, universities, cities and specialisations
- Filters with live counts: field, duration, country (any / all), university, teaching language, selection year,
  upcoming deadline, deadline before a date, max non-EU tuition, scholarship
- Sort by soonest deadline, tuition, newest, number of universities
- Card and table views, detail panel, shortlist (saved in your browser), CSV export, shareable URLs

Details are extracted automatically and can be wrong or outdated: always check the programme website.

## Refreshing the data

```sh
pip install requests beautifulsoup4
python3 scraper/catalogue.py   # catalogue + facets (fields, countries, universities, duration, years)
python3 scraper/websites.py    # fetch each programme website (home + most relevant sub-pages)
python3 scraper/extract.py     # structured extraction with Claude Code (`claude -p`, Haiku)
```

Each step caches in `scraper/.cache/`; delete a file there to refetch it. Pass acronyms or project ids to
`websites.py` / `extract.py` to redo only those programmes. Output: `docs/data/programmes.json`.

The site is static (`docs/`), served by GitHub Pages. Preview locally with `python3 -m http.server -d docs`.
