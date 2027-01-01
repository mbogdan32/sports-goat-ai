"""Extract the full per-game card from a daily NHL report."""
from __future__ import annotations

import html as html_lib
import re


def strip_tags(value: str) -> str:
    text = re.sub(r"<[^>]+>", " ", value or "")
    text = html_lib.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def parse_table(table_html: str) -> dict | None:
    rows = []
    for tr in re.findall(r"<tr[^>]*>([\s\S]*?)</tr>", table_html):
        cells = [strip_tags(cell) for cell in re.findall(r"<t[hd][^>]*>([\s\S]*?)</t[hd]>", tr)]
        if any(cells):
            rows.append(cells)
    if len(rows) < 2:
        return None
    return {"headers": rows[0], "rows": rows[1:]}


def game_block(html: str, game_id: str) -> str:
    m = re.search(
        rf'<details\b[^>]*\bid="{re.escape(game_id)}"[^>]*>[\s\S]*?(?=<details\b[^>]*\bid="game-|<details\b[^>]*\bid="cat-1p")',
        html,
    )
    return m.group(0) if m else ""


def classify(title: str) -> str:
    t = title.lower()
    if "full game matchups" in t:
        return "overview"
    if "1st-period" in t or "1st period" in t or t.startswith("1p"):
        return "period"
    if "defence vs" in t or "defense vs" in t or "opposing defence" in t or "opposing defense" in t:
        return "defense"
    if "full stats" in t or "every player" in t or "skaters vs" in t or "shooters vs" in t or "shot profile" in t:
        return "players"
    if "vs " in t and ("goalie" in t or "shooter" in t):
        return "players"
    if "shots on goal" in t or "sog" in t:
        return "sog"
    if t.startswith("1. goals") or t == "goals" or "goal opportunities" in t:
        return "goals"
    if "points" in t:
        return "points"
    if "goalie" in t or "saves" in t:
        return "goalies"
    if "factor" in t or "agents" in t or t == "picks":
        return "overview"
    return "overview"


def extract_notes(chunk: str) -> list[str]:
    notes = []
    for pat in (
        r"<p[^>]*>([\s\S]*?)</p>",
        r"<li([^>]*)>([\s\S]*?)</li>",
        r'class="gs">([\s\S]*?)</div>',
        r'class="gw">([\s\S]*?)</div>',
        r'class="gc-stale">([\s\S]*?)</div>',
    ):
        for m in re.finditer(pat, chunk):
            if m.lastindex == 2:
                classes = m.group(1)
                if "vg-item" in classes or "vg-player" in classes:
                    continue
                raw = m.group(2)
            else:
                raw = m.group(1)
            text = strip_tags(raw)
            if text and text not in notes:
                notes.append(text)
    return notes


def parse_bullet_groups(chunk: str) -> list[dict]:
    """Keep vs-goalie categories as one bullet each, with weak-spot overlaps."""
    groups: list[dict] = []
    current: dict | None = None
    for m in re.finditer(r'<li class="([^"]*)">([\s\S]*?)</li>', chunk):
        classes = m.group(1).split()
        inner = m.group(2)
        if "vg-player" in classes:
            current = {"player": strip_tags(inner), "items": []}
            groups.append(current)
            continue
        if "vg-item" not in classes:
            continue
        label = ""
        text = strip_tags(inner)
        bold = re.search(r"<b>([\s\S]*?)</b>", inner)
        if bold:
            label = strip_tags(bold.group(1)).rstrip(":").strip()
            text = strip_tags(inner[bold.end():]).lstrip(": ").strip()
        if not label and not text:
            continue
        if current is None:
            current = {"items": []}
            groups.append(current)
        current["items"].append({
            "label": label,
            "text": text,
            "overlap": "vg-overlap" in classes,
        })
    return [g for g in groups if g.get("items")]


def walk_sections(block: str) -> list[dict]:
    body_m = re.search(r'<div class="game-body">([\s\S]*)', block)
    body = body_m.group(1) if body_m else block
    markers = []
    for m in re.finditer(r"<h4[^>]*>([\s\S]*?)</h4>|<summary[^>]*>([\s\S]*?)</summary>", body):
        title = strip_tags(m.group(1) or m.group(2) or "")
        if title:
            markers.append((m.start(), title))
    if not markers:
        markers = [(0, "Game card")]
    sections = []
    for i, (start, title) in enumerate(markers):
        end = markers[i + 1][0] if i + 1 < len(markers) else len(body)
        chunk = body[start:end]
        tables = []
        for table in re.findall(r"<table[\s\S]*?</table>", chunk):
            parsed = parse_table(table)
            if parsed:
                tables.append(parsed)
        notes = extract_notes(chunk)
        bullets = parse_bullet_groups(chunk)
        if not tables and not notes and not bullets:
            continue
        section = {
            "id": classify(title),
            "title": title,
            "notes": notes,
            "tables": tables,
        }
        if bullets:
            section["bullets"] = bullets
        sections.append(section)
    # Text that sits before the first heading, such as the goalie strip.
    if markers and markers[0][0] > 0:
        lead = body[: markers[0][0]]
        notes = extract_notes(lead)
        if notes:
            sections.insert(0, {"id": "goalies", "title": "Goalies", "notes": notes, "tables": []})
    return sections


def parse_special_teams(html: str, away: str, home: str) -> dict:
    start = html.find('id="cat-st"')
    if start < 0:
        return {}
    end = html.find('id="cat-', start + 10)
    chunk = html[start: end if end > start else None]
    tables = []
    for table in re.findall(r"<table[\s\S]*?</table>", chunk):
        parsed = parse_table(table)
        if parsed:
            tables.append(parsed)
    teams = {away, home}
    kept = []
    for table in tables:
        rows = []
        for row in table["rows"]:
            blob = " ".join(row)
            if any(re.search(rf"\b{re.escape(team)}\b", blob) for team in teams):
                rows.append(row)
        if rows:
            kept.append({"headers": table["headers"], "rows": rows})
    notes = []
    for m in re.finditer(r'class="gc-stale">([\s\S]*?)</div>', html):
        text = strip_tags(m.group(1))
        if text and text not in notes:
            notes.append(text)
    return {"tables": kept, "notes": notes[:1]}


def attach_game_cards(html: str, games: list[dict], scorers: list[dict]) -> None:
    for game in games:
        block = game_block(html, game.get("id", ""))
        if not block:
            continue
        sections = walk_sections(block)
        special = parse_special_teams(html, game.get("away", ""), game.get("home", ""))
        if special.get("tables") or special.get("notes"):
            sections.append({
                "id": "special",
                "title": "Special teams",
                "notes": special.get("notes") or [],
                "tables": special.get("tables") or [],
            })
        card_ids = []
        for scorer in scorers:
            if scorer.get("team") in (game.get("away"), game.get("home")) and scorer.get("id"):
                card_ids.append(scorer["id"])
        game["card"] = {
            "sections": sections,
            "scouting_ids": card_ids,
        }
