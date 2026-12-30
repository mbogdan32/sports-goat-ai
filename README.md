# Sports GOAT ai

Installable phone app for daily NHL model reports. The site is plain HTML, CSS, and JavaScript and is served by GitHub Pages from `main` at:

https://mbogdan32.github.io/sports-goat-ai/

## Use it on a Samsung phone

1. Open https://mbogdan32.github.io/sports-goat-ai/ in Chrome.
2. Tap **Install app**, or open the Chrome menu and choose **Add to Home screen**.
3. The goat icon opens Sports GOAT ai full screen.

The home screen shows the latest NHL report date, a large button to open it, past reports newest first, a sport switch (NHL now, NFL archive, NBA later), and links to older reports.

## Add a daily NHL report

Save the day's self-contained HTML file, then run one command from the repo root:

```bash
python3 scripts/add_report.py /path/to/NHL_report_YYYY-MM-DD.html YYYY-MM-DD
```

Or:

```bash
scripts/add_report.sh /path/to/NHL_report_YYYY-MM-DD.html YYYY-MM-DD
```

Optional flags:

```bash
python3 scripts/add_report.py report.html 2026-12-31 --title "NHL Picks — Thu Dec 31, 2026" --games 8
```

That command:

1. Copies the HTML to `reports/nhl/YYYY-MM-DD.html`
2. Adds a back-to-home bar for anyone who opens the file directly
3. Updates `reports/nhl/index.json` (newest date first)

Commit and push to `main`. GitHub Pages publishes the new report. The home screen reads the JSON index, so no other code change is required.

## Project layout

- `index.html` — mobile home screen
- `viewer.html` — full-width report viewer with a Home button
- `archive.html` — older November NHL pages, records, and model JSON
- `manifest.webmanifest` / `sw.js` — installable PWA shell and offline cache
- `reports/nhl/` — daily NHL HTML reports plus `index.json`
- `reports/*.html` and `data/` — previous site reports kept in the archive
- `scripts/add_report.py` — daily upload helper

## Local preview

GitHub Pages serves this repo at `/sports-goat-ai/`. To match that path locally:

```bash
mkdir -p /tmp/goat-pages
ln -sfn "$PWD" /tmp/goat-pages/sports-goat-ai
python3 -m http.server 8080 --directory /tmp/goat-pages
```

Then open http://localhost:8080/sports-goat-ai/
