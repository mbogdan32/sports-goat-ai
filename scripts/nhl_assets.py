"""Resolve NHL player IDs and cache headshots for a daily report."""
from __future__ import annotations

import json
import re
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HEADSHOT_DIR = ROOT / "assets" / "headshots"
UA = "SportsGOATai/1.0 (static site asset cache)"


def norm(value: str) -> str:
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def parse_report_name(name: str) -> tuple[str, str] | None:
    m = re.match(r"\s*([A-Za-z])\.\s+(.+?)\s*$", name or "")
    if not m:
        return None
    return m.group(1).lower(), norm(m.group(2))


def season_for(date: str) -> str:
    year = int(date[:4])
    month = int(date[5:7])
    start = year if month >= 9 else year - 1
    return f"{start}{start + 1}"


def fetch_json(url: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            return json.loads(res.read().decode("utf-8"))
    except Exception:
        return None


def roster_players(team: str, season: str) -> list[dict]:
    data = fetch_json(f"https://api-web.nhle.com/v1/roster/{team}/{season}")
    if not data:
        data = fetch_json(f"https://api-web.nhle.com/v1/roster/{team}/current")
    if not data:
        return []
    players = []
    for group in ("forwards", "defensemen", "goalies"):
        for p in data.get(group) or []:
            first = ((p.get("firstName") or {}).get("default") or "").strip()
            last = ((p.get("lastName") or {}).get("default") or "").strip()
            if not first or not last or not p.get("id"):
                continue
            players.append({
                "id": int(p["id"]),
                "first": first,
                "last": last,
                "first_initial": first[0].lower(),
                "last_norm": norm(last),
                "headshot": p.get("headshot") or "",
                "team": team,
            })
    return players


def match_player(name: str, team: str, roster: list[dict]) -> dict | None:
    parsed = parse_report_name(name)
    if not parsed or not team:
        return None
    initial, last = parsed
    hits = [
        p for p in roster
        if p["team"] == team and p["last_norm"] == last and p["first_initial"] == initial
    ]
    if len(hits) == 1:
        return hits[0]
    return None


def cache_headshot(player_id: int, url: str, date: str) -> str | None:
    if not url:
        return None
    dest_dir = HEADSHOT_DIR / date
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{player_id}.png"
    if dest.exists() and dest.stat().st_size > 0:
        return f"assets/headshots/{date}/{player_id}.png"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            dest.write_bytes(res.read())
        return f"assets/headshots/{date}/{player_id}.png"
    except Exception:
        return None


def attach_players(summary: dict, date: str) -> dict:
    teams = set()
    for g in summary.get("games") or []:
        if g.get("away"):
            teams.add(g["away"])
        if g.get("home"):
            teams.add(g["home"])
    season = season_for(date)
    rosters: list[dict] = []
    for team in sorted(teams):
        rosters.extend(roster_players(team, season))

    def enrich(item: dict, team_key: str = "team") -> None:
        team = item.get(team_key)
        name = item.get("player") or item.get("name")
        hit = match_player(name, team, rosters) if name and team else None
        if not hit:
            return
        item["player_id"] = hit["id"]
        cached = cache_headshot(hit["id"], hit["headshot"], date)
        if cached:
            item["headshot"] = cached
        elif hit["headshot"]:
            item["headshot_src"] = hit["headshot"]

    for key in ("sog_1plus", "sog_2plus", "scorers"):
        for item in summary.get(key) or []:
            enrich(item)
    for game in summary.get("games") or []:
        for goalie in game.get("goalies") or []:
            enrich(goalie, "team")
    return summary
