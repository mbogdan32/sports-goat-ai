# Sports GOAT ai

Installable phone app for daily NHL model reports. Plain HTML, CSS, and JavaScript, served by GitHub Pages from `main`:

https://mbogdan32.github.io/sports-goat-ai/

## Use it on a Samsung phone

1. Open https://mbogdan32.github.io/sports-goat-ai/ in Chrome.
2. Tap **Install**, or open the Chrome menu and choose **Add to Home screen**.
3. The goat icon opens Sports GOAT ai full screen.

The home screen lists every game on today’s slate as a tappable card. Bottom tabs open SOG, Goals, Games, and Archive. SOG and Goals use compact rows that expand for the parsed details. A game card opens the full report sections for that matchup. **Full report** opens the original daily HTML in the themed viewer.

A Light / Dark toggle is in the top bar. Dark mode is the default.

## Add a daily NHL report

Save the day's self-contained HTML file, then run one command from the repo root:

```bash
python3 scripts/add_report.py /path/to/NHL_report_YYYY-MM-DD.html YYYY-MM-DD
```

Or:

```bash
scripts/add_report.sh /path/to/NHL_report_YYYY-MM-DD.html YYYY-MM-DD
```

That command:

1. Copies the HTML to `reports/nhl/YYYY-MM-DD.html`
2. Parses the report into `reports/nhl/YYYY-MM-DD.json` for the app screens
3. Matches players to NHL roster IDs by team and name, then caches headshots under `assets/headshots/YYYY-MM-DD/`
4. Updates `reports/nhl/index.json`, including the download filename `NHL_report_YYYY-MM-DD.html`

Team logos are self-hosted in `assets/logos/`. If a player cannot be matched on team plus name, the app shows an initials avatar. If a number cannot be parsed, the app hides that field. The script does not invent values.

Commit and push to `main`. GitHub Pages publishes the new day.

## Project layout

- `index.html` — app shell with home, picks, scorers, games, and archive
- `viewer.html` — themed full-report viewer
- `archive.html` — November model JSON
- `reports/nhl/` — daily HTML, parsed JSON, and `index.json`
- `reports/*.html` and `data/` — older reports kept in the archive
- `scripts/add_report.py` — daily upload helper

## Local preview

```bash
mkdir -p /tmp/goat-pages
ln -sfn "$PWD" /tmp/goat-pages/sports-goat-ai
python3 -m http.server 8080 --directory /tmp/goat-pages
```

Then open http://localhost:8080/sports-goat-ai/
