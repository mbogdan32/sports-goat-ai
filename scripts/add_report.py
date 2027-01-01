#!/usr/bin/env python3
"""Add a daily NHL HTML report to the Sports GOAT ai site.

Usage:
  python3 scripts/add_report.py /path/to/report.html 2026-12-30
  python3 scripts/add_report.py /path/to/report.html 2026-12-30 --title "NHL Picks — Wed Dec 30, 2026"
  python3 scripts/add_report.py /path/to/report.html 2026-12-30 --games 5

One command:
  1. Copies the HTML to reports/nhl/<date>.html
  2. Injects a back-to-home bar for anyone who opens the file directly
  3. Parses the report into reports/nhl/<date>.json for the app screens
  4. Updates reports/nhl/index.json

If a value cannot be parsed, it is omitted. The script never invents numbers.
"""
from __future__ import annotations

import argparse
import html as html_lib
import json
import re
import sys
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from game_card import parse_bullet_groups

ROOT = Path(__file__).resolve().parents[1]
NHL_DIR = ROOT / "reports" / "nhl"
INDEX_PATH = NHL_DIR / "index.json"
CHROME_HTML = """<!-- goat-app-chrome -->
<link rel="stylesheet" href="../../css/fonts.css">
<style id="goat-app-chrome-css">
#goat-app-bar{position:sticky;top:0;z-index:90;display:flex;align-items:center;gap:10px;
padding:8px 12px;background:#101418;color:#eef2f5;font:500 15px/1.2 Inter,system-ui,sans-serif}
#goat-app-bar a{color:#0d140c;background:#7ea36a;text-decoration:none;border-radius:10px;
padding:8px 12px;min-height:44px;display:inline-flex;align-items:center}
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


def strip_tags(value: str) -> str:
    text = re.sub(r"<[^>]+>", " ", value or "")
    text = html_lib.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


FLAG_KEY_LABELS = {"Green = focus", "Yellow = caution", "Red = avoid"}
FLAG_TONES = {"good", "caution", "avoid"}


def extract_toned_flags(fragment: str) -> list[dict]:
    """Read badge and hot-tag spans that carry data-flag-tone."""
    items = []
    for m in re.finditer(r"<span\b([^>]*(?:badge|hot-tag)[^>]*)>([\s\S]*?)</span>", fragment or ""):
        attrs = m.group(1)
        tone_m = re.search(r'data-flag-tone="([^"]+)"', attrs)
        if not tone_m or tone_m.group(1) not in FLAG_TONES:
            continue
        label = strip_tags(m.group(2))
        if not label or label in FLAG_KEY_LABELS:
            continue
        items.append({"label": label, "tone": tone_m.group(1)})
    return items


def tone_from_attrs(attrs: str) -> str | None:
    tone_m = re.search(r'data-flag-tone="([^"]+)"', attrs or "")
    if tone_m and tone_m.group(1) in FLAG_TONES:
        return tone_m.group(1)
    return None


def extract_title(html: str, fallback: str) -> str:
    m = re.search(r"<title>(.*?)</title>", html, re.I | re.S)
    if not m:
        return fallback
    title = re.sub(r"\s+", " ", strip_tags(m.group(1))).strip()
    title = re.sub(r"\s+[—-]\s+Shaded Report$", "", title)
    return title or fallback


def extract_games_count(html: str) -> int | None:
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


def section_html(html: str, start_pat: str, end_pat: str | None = None) -> str:
    start = re.search(start_pat, html, re.I)
    if not start:
        return ""
    rest = html[start.start() :]
    if end_pat:
        end = re.search(end_pat, rest[1:], re.I)
        if end:
            return rest[: end.start() + 1]
    return rest


class TableParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None
        self._skip = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"script", "style"}:
            self._skip += 1
            return
        if self._skip:
            return
        if tag == "tr":
            self._row = []
        elif tag in {"td", "th"} and self._row is not None:
            self._cell = []
        elif tag == "br" and self._cell is not None:
            self._cell.append(" ")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style"} and self._skip:
            self._skip -= 1
            return
        if self._skip:
            return
        if tag in {"td", "th"} and self._cell is not None and self._row is not None:
            self._row.append(re.sub(r"\s+", " ", "".join(self._cell)).strip())
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if any(self._row):
                self.rows.append(self._row)
            self._row = None

    def handle_data(self, data: str) -> None:
        if self._skip or self._cell is None:
            return
        self._cell.append(data)


def parse_table(fragment: str) -> list[list[str]]:
    parser = TableParser()
    try:
        parser.feed(fragment)
    except Exception:
        return []
    return parser.rows


def first_table_after(html: str, marker: str) -> list[list[str]]:
    idx = html.find(marker)
    if idx < 0:
        return []
    chunk = html[idx:]
    m = re.search(r"<table[\s\S]*?</table>", chunk, re.I)
    return parse_table(m.group(0)) if m else []


def first_table_html_after(html: str, marker: str) -> str:
    idx = html.find(marker)
    if idx < 0:
        return ""
    m = re.search(r"<table[\s\S]*?</table>", html[idx:], re.I)
    return m.group(0) if m else ""


def raw_table_rows(table_html: str) -> list[list[str]]:
    rows = []
    for tr in re.findall(r"<tr[^>]*>([\s\S]*?)</tr>", table_html or ""):
        cells = re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", tr)
        if cells:
            rows.append(cells)
    return rows


def header_index(header: list[str], *names: str) -> int | None:
    lowered = [h.lower() for h in header]
    for name in names:
        for i, h in enumerate(lowered):
            if name in h:
                return i
    return None


def cell(row: list[str], idx: int | None) -> str | None:
    if idx is None or idx >= len(row):
        return None
    value = row[idx].strip()
    return value or None


def parse_sog_picks(html: str, section_id: str) -> list[dict]:
    block = section_html(html, rf'id="{section_id}"', r"</details>")
    rows = first_table_after(block, "<table")
    raw_rows = raw_table_rows(first_table_html_after(block, "<table"))
    if len(rows) < 2:
        return []
    header = rows[0]
    i_player = header_index(header, "player")
    i_team = header_index(header, "team")
    i_opp = header_index(header, "opp")
    i_ct = header_index(header, "ct")
    i_line = header_index(header, "line")
    i_price = header_index(header, "best price", "price")
    i_prob = header_index(header, "model prob", "chance")
    i_fair = header_index(header, "fair")
    i_tier = header_index(header, "tier")
    i_grade = header_index(header, "hof")
    i_dvp = header_index(header, "dvp")
    i_l10 = header_index(header, "l10")
    i_vs = header_index(header, "vs opp")
    i_why = header_index(header, "why")
    picks = []
    for row_i, row in enumerate(rows[1:], start=1):
        player = cell(row, i_player)
        prob = cell(row, i_prob)
        if not player or not prob:
            continue
        raw_player = ""
        if row_i < len(raw_rows) and i_player is not None and i_player < len(raw_rows[row_i]):
            raw_player = raw_rows[row_i][i_player]
        flag_items = extract_toned_flags(raw_player)
        if flag_items:
            player = strip_tags(re.sub(r"<span\b[^>]*>[\s\S]*?</span>", " ", raw_player)) or player
        item = {"player": player, "model_pct": prob}
        if flag_items:
            item["flag_items"] = flag_items
            item["flags"] = [flag["label"] for flag in flag_items]
        mapping = {
            "team": i_team,
            "opp": i_opp,
            "time_ct": i_ct,
            "line": i_line,
            "price": i_price,
            "fair": i_fair,
            "tier": i_tier,
            "grade": i_grade,
            "dvp": i_dvp,
            "l10": i_l10,
            "vs_opp": i_vs,
            "why": i_why,
        }
        for key, idx in mapping.items():
            value = cell(row, idx)
            if not value:
                continue
            if key == "vs_opp":
                value = re.sub(r"\s*PC\s+\d+%$", "", value).strip()
            if key == "price":
                value = re.sub(r"\s*\([^)]*\)\s*$", "", value).strip()
            item[key] = value
        picks.append(item)
    return picks


def parse_games(html: str) -> list[dict]:
    games = []
    for m in re.finditer(
        r'<details\b([^>]*\bid="(game-[^"]+)"[^>]*)>\s*<summary class="game-sum">([\s\S]*?)</summary>',
        html,
    ):
        attrs, game_id, summary = m.group(1), m.group(2), m.group(3)
        class_m = re.search(r'\bclass="([^"]*)"', attrs)
        classes = class_m.group(1) if class_m else ""
        title = strip_tags(re.search(r'class="g-title"[^>]*>([\s\S]*?)</span>\s*(?:<span class="hot-tag"|<span class="g-meta")', summary).group(1) if re.search(r'class="g-title"', summary) else "")
        title = re.sub(r"^Game\s+\d+\s*", "", title).strip()
        teams = re.split(r"\s+@\s+", title)
        meta = ""
        meta_m = re.search(r'class="g-meta"[^>]*>([\s\S]*?)</span>', summary)
        if meta_m:
            meta = strip_tags(meta_m.group(1))
        item: dict = {"id": game_id, "matchup": title}
        if "hot" in classes.split():
            item["green"] = True
        if len(teams) == 2:
            item["away"] = teams[0]
            item["home"] = teams[1]
        time_m = re.search(r"(\d{1,2}:\d{2}\s*[AP]M)\s*CT", meta)
        if time_m:
            item["time_ct"] = time_m.group(1) + " CT"
        proj_m = re.search(r"Proj\s+([0-9.]+)\s*[-–]\s*([0-9.]+)", meta)
        if proj_m:
            item["proj_away"] = proj_m.group(1)
            item["proj_home"] = proj_m.group(2)
        tot_m = re.search(r"Tot\s+([0-9.]+)", meta)
        if tot_m:
            item["proj_total"] = tot_m.group(1)
        pick_m = re.search(r"Pick:\s*([A-Z]{2,3})\s+(\d+%)", meta)
        if pick_m:
            item["pick"] = pick_m.group(1)
            item["win_pct"] = pick_m.group(2)
        p1_m = re.search(r"1P O0\.5\s+(\d+%)\s*/\s*O1\.5\s+(\d+%)", meta)
        if p1_m:
            item["p1_o05"] = p1_m.group(1)
            item["p1_o15"] = p1_m.group(2)
        hot_m = re.search(r'class="hot-tag"[^>]*>([\s\S]*?)</span>', summary)
        if hot_m:
            item["green_label"] = strip_tags(hot_m.group(1))
        tier_m = re.search(r'class="badge gg-[^"]*"[^>]*>([\s\S]*?)</span>', summary)
        if tier_m:
            item["green_tier"] = strip_tags(tier_m.group(1))
        flag_items = extract_toned_flags(summary)
        if flag_items:
            item["flag_items"] = flag_items
        games.append(item)
    attach_goalies(html, games)
    return games


def attach_goalies(html: str, games: list[dict]) -> None:
    for g in games:
        m = re.search(
            rf'id="{re.escape(g["id"])}"[\s\S]*?(?=<details\b[^>]*\bid="game-|<details\b[^>]*\bid="cat-1p")',
            html,
        )
        if not m:
            continue
        block = m.group(0)
        goalies = []
        for gm in re.finditer(
            r"<b>([A-Z]{2,3}) Goalie: ([^<]+)</b>([\s\S]*?)<div class=\"gs\">([\s\S]*?)</div>\s*<div class=\"gw\"><b>([^<]*)</b>\s*([^<]*)</div>",
            block,
        ):
            status = strip_tags(gm.group(3))
            item = {
                "team": gm.group(1),
                "player": strip_tags(gm.group(2)),
                "name": strip_tags(gm.group(2)),
            }
            toned = extract_toned_flags(gm.group(3))
            if toned:
                item["status"] = toned[0]["label"]
                item["status_tone"] = toned[0]["tone"]
                if len(toned) > 1:
                    item["tier"] = toned[1]["label"]
                    item["tier_tone"] = toned[1]["tone"]
            elif status:
                item["status"] = status
            stats = strip_tags(gm.group(4))
            weak = strip_tags(gm.group(6))
            if stats:
                item["stats"] = stats
            if weak:
                item["weak"] = weak
            if "tier" not in item:
                tier_m = re.search(r'class="badge[^"]*"[^>]*>([^<]+)', gm.group(3))
                if tier_m:
                    item["tier"] = strip_tags(tier_m.group(1))
                    tier_tone = None
                    badge_m = re.search(r'<span\b([^>]*class="badge[^"]*"[^>]*)>', gm.group(3))
                    if badge_m:
                        tier_tone = tone_from_attrs(badge_m.group(1))
                    if tier_tone:
                        item["tier_tone"] = tier_tone
            goalies.append(item)
        if goalies:
            g["goalies"] = goalies


def parse_goal_cards(html: str) -> list[dict]:
    cards = []
    for m in re.finditer(
        r'<article\b([^>]*\bid="(goal-card-[^"]+)"[^>]*)>([\s\S]*?)</article>',
        html,
    ):
        attrs, card_id, body = m.group(1), m.group(2), m.group(3)
        class_m = re.search(r'\bclass="([^"]*)"', attrs)
        classes = class_m.group(1) if class_m else ""
        name_m = re.search(r'class="gc-name">([^<]+)', body)
        meta_m = re.search(r'class="mut">\(([^)]+)\)', body)
        if not name_m:
            continue
        item: dict = {"id": card_id, "player": html_lib.unescape(name_m.group(1)).strip()}
        if "gc-elite" in classes:
            item["elite"] = True
        rank_m = re.search(r'class="gc-rk">#?(\d+)', body)
        if rank_m:
            item["rank"] = int(rank_m.group(1))
        if meta_m:
            meta = html_lib.unescape(meta_m.group(1)).strip()
            item["meta"] = meta
            mm = re.match(r"([A-Z]{2,3})\s+([FD])\s+vs\s+([A-Z]{2,3})", meta)
            if mm:
                item["team"] = mm.group(1)
                item["pos"] = mm.group(2)
                item["opp"] = mm.group(3)
        time_m = re.search(r"(\d{1,2}:\d{2}\s*[AP]M)\s*CT", body)
        if time_m:
            item["time_ct"] = time_m.group(1) + " CT"
        for label, key in (
            ("Goal 1+", "model_pct"),
            ("1P Goal", "p1_pct"),
            ("Price", "price"),
            ("Score", "score"),
        ):
            km = re.search(rf"<span>{re.escape(label)}</span><b>([\s\S]*?)</b>", body)
            if km:
                value = strip_tags(km.group(1))
                if key == "price":
                    value = re.sub(r"\s*\([^)]*\)\s*$", "", value).strip()
                item[key] = value
        dvp_m = re.search(r"DvP:\s*<b>([^<]+)</b>", body)
        if dvp_m:
            item["dvp"] = strip_tags(dvp_m.group(1))
        l10_m = re.search(r"L10:\s*<b>([^<]+)</b>", body)
        if l10_m:
            item["l10"] = strip_tags(l10_m.group(1))
        vs_m = re.search(r"vs Opp G1\+:\s*<b>([^<]+)</b>", body)
        if vs_m:
            item["vs_opp"] = strip_tags(vs_m.group(1))
        flags = [strip_tags(f) for f in re.findall(r'class="badge[^"]*"[^>]*>([^<]+)', body)]
        flags = [f for f in flags if f and f not in FLAG_KEY_LABELS]
        if flags:
            item["flags"] = flags
        flags_block = re.search(r'class="gc-flags">([\s\S]*?)</div>', body)
        flag_items = extract_toned_flags(flags_block.group(1) if flags_block else "")
        if flag_items:
            item["flag_items"] = flag_items
        reasons_m = re.search(r'class="gc-reasons">([\s\S]*?)</div>', body)
        if reasons_m:
            item["why"] = strip_tags(reasons_m.group(1))
        hof_m = re.search(r"HOF:[\s\S]*?>\s*([A-F][+-]?)\s*<", body)
        if hof_m:
            item["hof"] = hof_m.group(1)
        sog2_m = re.search(r"SOG 2\+:\s*<b>([^<]+)</b>", body)
        if sog2_m:
            item["sog2"] = strip_tags(sog2_m.group(1))
        sections = parse_card_sections(body)
        if sections:
            item["sections"] = sections
        last10 = parse_last10(body)
        if last10:
            item["last10"] = last10
        zones = parse_zones(body)
        if zones:
            item["zones"] = zones
        cards.append(item)
    return cards


def parse_last10(body: str) -> list[dict]:
    table = re.search(r'class="gc-tbl gc-log-tbl">([\s\S]*?)</table>', body)
    if not table:
        return []
    rows = []
    for m in re.finditer(
        r"<tr[^>]*>\s*<td>([^<]+)</td>\s*<td>([^<]+)</td>\s*<td>(?:<b>)?([^<]+)(?:</b>)?</td>\s*<td>([^<]+)</td>\s*<td>([^<]+)</td>",
        table.group(1),
    ):
        rows.append({
            "date": strip_tags(m.group(1)),
            "opp": strip_tags(m.group(2)),
            "g": strip_tags(m.group(3)),
            "a": strip_tags(m.group(4)),
            "sog": strip_tags(m.group(5)),
        })
    return rows


def parse_zones(body: str) -> list[dict]:
    marker = body.find("Shot Locations")
    if marker < 0:
        return []
    table = re.search(r"<table[\s\S]*?</table>", body[marker:])
    if not table:
        return []
    zones = []
    for m in re.finditer(
        r'<tr(?: class="gc-overlap")?>\s*<td>([^<]+)</td>\s*<td>([^<]+)</td>\s*<td>([^<]+)</td>',
        table.group(0),
    ):
        zones.append({
            "spot": strip_tags(m.group(1)),
            "player": strip_tags(m.group(2)),
            "goalie": strip_tags(m.group(3)),
            "overlap": 'class="gc-overlap"' in m.group(0),
        })
    return zones


def parse_card_sections(body: str) -> list[dict]:
    sections = []
    for m in re.finditer(r'<details class="gc-sec">([\s\S]*?)</details>', body):
        chunk = m.group(1)
        sm = re.search(r"<summary>([\s\S]*?)</summary>", chunk)
        title = strip_tags(sm.group(1)) if sm else ""
        if not title:
            continue
        section: dict = {"title": title}
        notes = [strip_tags(x) for x in re.findall(r'class="gc-mini-note">([\s\S]*?)</div>', chunk)]
        notes = [n for n in notes if n]
        if notes:
            section["notes"] = notes
        stats = []
        for st in re.finditer(r'class="gc-stat"><span>([\s\S]*?)</span><b>([\s\S]*?)</b>', chunk):
            label = strip_tags(st.group(1))
            value = strip_tags(st.group(2))
            if label and value:
                stats.append({"label": label, "value": value})
        if stats:
            section["stats"] = stats
        bullets = parse_bullet_groups(chunk)
        if bullets:
            section["bullets"] = bullets
        plain = re.sub(r'<ul class="vg-list">[\s\S]*?</ul>', "", chunk)
        kvs = [strip_tags(x) for x in re.findall(r"<div><b>([\s\S]*?)</div>", plain)]
        kvs = [k for k in kvs if k]
        if kvs:
            section["lines"] = kvs
        overlaps = []
        for row in re.finditer(
            r'<tr class="gc-overlap"><td>([^<]+)</td><td>([^<]+)</td><td>([^<]+)</td>',
            chunk,
        ):
            overlaps.append({
                "spot": strip_tags(row.group(1)),
                "player": strip_tags(row.group(2)),
                "goalie": strip_tags(row.group(3)),
            })
        if overlaps:
            section["overlaps"] = overlaps
        pick_block = re.search(r'gc-pick[\s\S]*?<ul class="gc-ul">([\s\S]*?)</ul>', chunk)
        fade_block = re.search(r'gc-fade[\s\S]*?<ul class="gc-ul">([\s\S]*?)</ul>', chunk)
        if pick_block:
            picks = [strip_tags(x) for x in re.findall(r"<li>([\s\S]*?)</li>", pick_block.group(1))]
            picks = [p for p in picks if p]
            if picks:
                section["pick"] = picks
        if fade_block:
            fades = [strip_tags(x) for x in re.findall(r"<li>([\s\S]*?)</li>", fade_block.group(1))]
            fades = [p for p in fades if p]
            if fades:
                section["fade"] = fades
        sections.append(section)
    return sections


def parse_winners(html: str) -> list[dict]:
    rows = first_table_after(html, "Most likely winners")
    raw_rows = raw_table_rows(first_table_html_after(html, "Most likely winners"))
    if len(rows) < 2:
        return []
    header = rows[0]
    i_pick = header_index(header, "pick")
    i_game = header_index(header, "game")
    i_chance = header_index(header, "chance")
    i_tier = header_index(header, "ml tier", "tier")
    i_conf = header_index(header, "conf")
    i_price = header_index(header, "price")
    out = []
    for row_i, row in enumerate(rows[1:], start=1):
        pick = cell(row, i_pick)
        chance = cell(row, i_chance)
        if not pick or not chance:
            continue
        item = {"pick": pick, "model_pct": chance}
        game = cell(row, i_game)
        conf = cell(row, i_conf)
        price = cell(row, i_price)
        tier = cell(row, i_tier)
        if game:
            item["game"] = game
        if conf:
            item["conf"] = conf
        if price:
            item["price"] = price
        if tier:
            item["ml_tier"] = tier
        if row_i < len(raw_rows) and i_tier is not None and i_tier < len(raw_rows[row_i]):
            toned = extract_toned_flags(raw_rows[row_i][i_tier])
            if toned:
                item["ml_tier"] = toned[0]["label"]
                item["ml_tier_tone"] = toned[0]["tone"]
        out.append(item)
    return out


def parse_totals(html: str) -> list[dict]:
    rows = first_table_after(html, "Most likely total side")
    raw_rows = raw_table_rows(first_table_html_after(html, "Most likely total side"))
    if len(rows) < 2:
        return []
    header = rows[0]
    i_pick = header_index(header, "pick")
    i_game = header_index(header, "game")
    i_chance = header_index(header, "chance")
    i_proj = header_index(header, "proj")
    i_status = header_index(header, "status")
    i_conf = header_index(header, "conf")
    i_price = header_index(header, "price")
    out = []
    for row_i, row in enumerate(rows[1:], start=1):
        pick = cell(row, i_pick)
        chance = cell(row, i_chance)
        if not pick or not chance:
            continue
        item = {"pick": pick, "model_pct": chance}
        for key, idx in (("game", i_game), ("proj_goals", i_proj), ("conf", i_conf), ("price", i_price)):
            value = cell(row, idx)
            if value:
                item[key] = value
        status = cell(row, i_status)
        if status:
            item["total_status"] = status
        if row_i < len(raw_rows) and i_status is not None and i_status < len(raw_rows[row_i]):
            toned = extract_toned_flags(raw_rows[row_i][i_status])
            if toned:
                item["total_status"] = toned[0]["label"]
                item["total_status_tone"] = toned[0]["tone"]
        out.append(item)
    return out


def parse_first_period(html: str) -> dict:
    block = section_html(html, r'id="cat-1p"', r'id="cat-sog"')
    teams = []
    rows = first_table_after(block, "Teams most likely to score in the 1st period")
    if len(rows) >= 2:
        header = rows[0]
        i_team = header_index(header, "team")
        i_pct = header_index(header, "1p goal")
        i_exp = header_index(header, "exp 1p")
        for row in rows[1:]:
            team = cell(row, i_team)
            pct = cell(row, i_pct)
            if not team or not pct:
                continue
            item = {"team": team, "model_pct": pct}
            exp = cell(row, i_exp)
            if exp:
                item["exp_goals"] = exp
            teams.append(item)
    games = []
    grows = first_table_after(block, "Both teams combined")
    # the game table is the second table; search explicitly
    game_table = None
    for m in re.finditer(r"<table[\s\S]*?</table>", block):
        parsed = parse_table(m.group(0))
        if parsed and parsed[0] and "game" in parsed[0][0].lower():
            game_table = parsed
            break
    if game_table and len(game_table) >= 2:
        header = game_table[0]
        i_game = header_index(header, "game")
        i_exp = header_index(header, "exp")
        i_o05 = header_index(header, "over 0.5")
        i_o15 = header_index(header, "over 1.5")
        for row in game_table[1:]:
            game = cell(row, i_game)
            if not game:
                continue
            item = {"game": game}
            for key, idx in (("exp_goals", i_exp), ("over_05", i_o05), ("over_15", i_o15)):
                value = cell(row, idx)
                if value:
                    item[key] = value
            games.append(item)
    result = {}
    if teams:
        result["teams"] = teams
    if games:
        result["games"] = games
    return result


def parse_green_teams(html: str) -> list[dict]:
    block = section_html(html, r'id="cat-goal-opps-teams"', r'id="cat-goal-opps-players"')
    rows = first_table_after(block, "<table")
    if len(rows) < 2:
        return []
    header = rows[0]
    i_team = header_index(header, "team matchup", "team")
    i_score = header_index(header, "score")
    i_proj = header_index(header, "proj")
    i_tier = header_index(header, "green")
    i_flags = header_index(header, "flags")
    out = []
    for row in rows[1:]:
        team = cell(row, i_team)
        tier = cell(row, i_tier)
        if not team:
            continue
        if not tier or tier in {"—", "-", "–"}:
            continue
        item = {"team": team, "tier": tier}
        score = cell(row, i_score)
        proj = cell(row, i_proj)
        flags = cell(row, i_flags)
        if score:
            item["score"] = score
        if proj:
            item["proj_g"] = proj
        if flags:
            item["flags"] = flags
        out.append(item)
    return out


def parse_report(html: str, date: str, title: str) -> dict:
    games = parse_games(html)
    sog2 = parse_sog_picks(html, "sec-sog-2plus")
    sog1 = parse_sog_picks(html, "sec-sog-1plus")
    scorers = parse_goal_cards(html)
    winners = parse_winners(html)
    totals = parse_totals(html)
    first_period = parse_first_period(html)
    green_teams = parse_green_teams(html)
    green_games = [g for g in games if g.get("green")]

    summary: dict = {
        "date": date,
        "title": title,
        "file": f"{date}.html",
    }
    count = extract_games_count(html)
    if count is not None:
        summary["games_count"] = count
    elif games:
        summary["games_count"] = len(games)
    if games:
        summary["games"] = games
    if green_games:
        summary["green_games"] = green_games
    if green_teams:
        summary["green_teams"] = green_teams
    if sog1:
        summary["sog_1plus"] = sog1
    if sog2:
        summary["sog_2plus"] = sog2
    if scorers:
        summary["scorers"] = scorers
        logs = {(s.get("player"), s.get("team")): s.get("last10") for s in scorers if s.get("last10")}
        for pick in (sog1 or []) + (sog2 or []):
            log = logs.get((pick.get("player"), pick.get("team")))
            if log:
                pick["last10"] = log
    if games:
        from game_card import attach_game_cards
        attach_game_cards(html, games, scorers or [])
    if winners:
        summary["best_bets"] = winners
    if totals:
        summary["best_totals"] = totals
    if first_period:
        summary["first_period"] = first_period

    counts = {}
    if sog1:
        counts["sog_1plus"] = len(sog1)
    elif re.search(r'id="sec-sog-1plus"', html):
        counts["sog_1plus"] = 0
    if sog2:
        counts["sog_2plus"] = len(sog2)
    if scorers:
        counts["scorers"] = len(scorers)
    if first_period.get("teams"):
        counts["first_period"] = len(first_period["teams"])
    if green_games:
        counts["green_games"] = len(green_games)
    elif green_teams:
        counts["green_games"] = len(green_teams)
    if winners:
        counts["best_bets"] = len(winners)
    if counts:
        summary["counts"] = counts
    return summary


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
    summary = parse_report(raw, date, title)
    try:
        from nhl_assets import attach_players
        summary = attach_players(summary, date)
    except Exception as exc:
        print(f"Player asset lookup skipped: {exc}")
    json_path = NHL_DIR / f"{date}.json"
    json_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")

    games = args.games if args.games is not None else summary.get("games_count")
    entry = {
        "date": date,
        "title": title,
        "file": dest.name,
        "summary": json_path.name,
        "download": "NHL_report_" + date + ".html",
    }
    if games:
        entry["games"] = games

    index = load_index()
    reports = [r for r in index.get("reports", []) if r.get("date") != date]
    reports.append(entry)
    index["reports"] = reports
    save_index(index)

    print(f"Wrote {dest.relative_to(ROOT)}")
    print(f"Wrote {json_path.relative_to(ROOT)}")
    print(f"Updated {INDEX_PATH.relative_to(ROOT)} ({len(index['reports'])} reports)")
    counts = summary.get("counts") or {}
    if counts:
        print("Parsed counts:", ", ".join(f"{k}={v}" for k, v in counts.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
