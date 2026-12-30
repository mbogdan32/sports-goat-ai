#!/usr/bin/env python3
"""Add a daily NHL HTML report to the Sports GOAT ai site.

Usage:
  python3 scripts/add_report.py /path/to/report.html 2026-12-30
  python3 scripts/add_report.py /path/to/report.html 2026-12-30 --title "NHL Picks — Wed Dec 30, 2026"
  python3 scripts/add_report.py /path/to/report.html 2026-12-30 --games 5

The script copies the HTML to reports/nhl/<date>.html, injects a small
back-to-home bar that stays hidden inside the in-app viewer, and updates
reports/nhl/index.json. Re-running the same date replaces that day's file
and index entry.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NHL_DIR = ROOT / "reports" / "nhl"
INDEX_PATH = NHL_DIR / "index.json"
CHROME_MARK = "<!-- goat-app-chrome -->"
CHROME_HTML = """<!-- goat-app-chrome -->
<style id="goat-app-chrome-css">
#goat-app-bar{position:sticky;top:0;z-index:90;display:flex;align-items:center;gap:10px;
padding:8px 12px;background:#050706;color:#f3f7f4;font:700 14px/1.2 system-ui,sans-serif}
#goat-app-bar a{color:#041006;background:#5cff4a;text-decoration:none;border-radius:10px;
padding:8px 12px;min-height:40px;display:inline-flex;align-items:center}
#goat-app-bar span{opacity:.85;font-weight:600}
html.goat-in-viewer #goat-app-bar{display:none}
</style>
<div id="goat-app-bar"><a href="../../index.html">← Home</a><span>Sports GOAT ai</span></div>
<script>
if (window.self !== window.top) document.documentElement.classList.add("goat-in-viewer");
</script>
"""


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Add a daily NHL report to Sports GOAT ai")
    p.add_argument("html", help="Path to the self-contained report HTML file")
    p.add_argument("date", help="Report date as YYYY-MM-DD")
    p.add_argument("--title", help="Title stored in index.json (defaults to the HTML <title>)")
    p.add_argument("--games", type=int, help="Optional game count shown on the home screen")
    return p.parse_args()


def valid_date(value: str) -> str:
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError as exc:
        raise SystemExit(f"Date must be YYYY-MM-DD, got {value!r}") from exc
    return value


def extract_title(html: str, fallback: str) -> str:
    m = re.search(r"<title>(.*?)</title>", html, re.I | re.S)
    if not m:
        return fallback
    title = re.sub(r"\s+", " ", m.group(1)).strip()
    title = re.sub(r"\s+[—-]\s+Shaded Report$", "", title)
    return title or fallback


def extract_games(html: str) -> int | None:
    m = re.search(r"(\d+)\s+Games", html)
    return int(m.group(1)) if m else None


def inject_chrome(html: str) -> str:
    html = re.sub(
        r"<!-- goat-app-chrome -->.*?</script>\s*",
        "",
        html,
        count=1,
        flags=re.S,
    )
    if re.search(r"<body[^>]*>", html, re.I):
        return re.sub(r"(<body[^>]*>)", r"\1\n" + CHROME_HTML, html, count=1, flags=re.I)
    return CHROME_HTML + html


def load_index() -> dict:
    if not INDEX_PATH.exists():
        return {"sport": "nhl", "reports": []}
    return json.loads(INDEX_PATH.read_text(encoding="utf-8"))


def save_index(index: dict) -> None:
    reports = index.get("reports") or []
    reports.sort(key=lambda r: r.get("date", ""), reverse=True)
    ordered = {
        "sport": "nhl",
        "updated": reports[0]["date"] if reports else None,
        "reports": reports,
    }
    INDEX_PATH.write_text(json.dumps(ordered, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    args = parse_args()
    date = valid_date(args.date)
    src = Path(args.html).expanduser().resolve()
    if not src.is_file():
        raise SystemExit(f"Report HTML not found: {src}")

    NHL_DIR.mkdir(parents=True, exist_ok=True)
    raw = src.read_text(encoding="utf-8")
    dest = NHL_DIR / f"{date}.html"
    dest.write_text(inject_chrome(raw), encoding="utf-8")

    title = args.title or extract_title(raw, f"NHL report {date}")
    games = args.games if args.games is not None else extract_games(raw)
    entry = {"date": date, "title": title, "file": dest.name}
    if games:
        entry["games"] = games

    index = load_index()
    reports = [r for r in index.get("reports", []) if r.get("date") != date]
    reports.append(entry)
    index["reports"] = reports
    save_index(index)

    print(f"Wrote {dest.relative_to(ROOT)}")
    print(f"Updated {INDEX_PATH.relative_to(ROOT)} ({len(index['reports'])} reports)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
