(function () {
  "use strict";

  var TEAM = {
    ANA: "#F47A38", BOS: "#FFB81C", BUF: "#003087", CGY: "#C8102E", CAR: "#CC0000",
    CHI: "#CF0A2C", COL: "#6F263D", CBJ: "#002654", DAL: "#006847", DET: "#CE1126",
    EDM: "#FF4C00", FLA: "#C8102E", LAK: "#A2AAAD", MIN: "#154734", MTL: "#AF1E2D",
    NSH: "#FFB81C", NJD: "#CE1126", NYI: "#00539B", NYR: "#0038A8", OTT: "#C52032",
    PHI: "#F74902", PIT: "#FCB514", SJS: "#006D75", SEA: "#99D9D9", STL: "#002F87",
    TBL: "#002868", TOR: "#00205B", UTA: "#6CACE4", VAN: "#00205B", VGK: "#B4975A",
    WSH: "#C8102E", WPG: "#041E42"
  };
  var NAMES = {
    ANA: "Ducks", BOS: "Bruins", BUF: "Sabres", CGY: "Flames", CAR: "Hurricanes",
    CHI: "Blackhawks", COL: "Avalanche", CBJ: "Blue Jackets", DAL: "Stars", DET: "Red Wings",
    EDM: "Oilers", FLA: "Panthers", LAK: "Kings", MIN: "Wild", MTL: "Canadiens",
    NSH: "Predators", NJD: "Devils", NYI: "Islanders", NYR: "Rangers", OTT: "Senators",
    PHI: "Flyers", PIT: "Penguins", SJS: "Sharks", SEA: "Kraken", STL: "Blues",
    TBL: "Lightning", TOR: "Maple Leafs", UTA: "Mammoth", VAN: "Canucks", VGK: "Golden Knights",
    WSH: "Capitals", WPG: "Jets"
  };
  var ZONE_POS = {
    "Low Slot/Crease": 1, "High Slot": 1, "L Circle": 0, "R Circle": 2,
    "Point": 1, "Behind Net": 1, "Outside": 1
  };

  var state = {
    sport: "nhl", index: null, summary: null, open: {},
    pickLine: "2plus", pickGame: "all", goalGame: "all",
    gameTab: "overview", showAll: {}
  };
  var view = document.getElementById("view");

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function haptic() { try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {} }
  function theme() { return document.documentElement.getAttribute("data-theme") || "dark"; }
  function applyTheme(next) {
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("goat_theme", next); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#f4f6f8" : "#0b0f13");
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.textContent = next === "light" ? "Dark" : "Light";
  }
  function parseDate(iso) { return new Date(iso + "T12:00:00"); }
  function longDate(iso) {
    return parseDate(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  function viewerUrl(src, hash) {
    var url = "viewer.html?src=" + encodeURIComponent(src);
    if (hash) url += "#" + hash.replace(/^#/, "");
    return url;
  }
  function downloadName(src, date) {
    if (date) {
      var reports = (state.index && state.index.reports) || [];
      var hit = reports.filter(function (r) { return r.date === date && r.download; })[0];
      return hit ? hit.download : "NHL_report_" + date + ".html";
    }
    var file = String(src || "").split("/").pop() || "report.html";
    if (file === "nfl.html") return "NFL_report.html";
    return file;
  }
  function downloadLink(src, date) {
    var name = downloadName(src, date);
    return '<a class="download-btn" href="' + esc(src) + "?download=1" + '" download="' + esc(name) + '">Download</a>';
  }
  function logo(team) {
    if (!team) return "";
    var kind = theme() === "light" ? "light" : "dark";
    return '<img class="logo" src="assets/logos/' + esc(team) + "_" + kind + '.svg" alt="' + esc(team) + '">';
  }
  function initials(name) {
    var parts = String(name || "").replace(/\./g, "").split(/\s+/).filter(Boolean);
    return ((parts[0] || "?").charAt(0) + (parts[1] || "").charAt(0)).toUpperCase();
  }
  function avatar(p, large) {
    var cls = "avatar" + (large ? " lg" : "");
    if (p && p.headshot) return '<img class="' + cls + '" src="' + esc(p.headshot) + '" alt="" width="' + (large ? 68 : 48) + '" height="' + (large ? 68 : 48) + '">';
    return '<span class="' + cls + ' initials">' + esc(initials(p && (p.player || p.name))) + "</span>";
  }
  function teamLabel(team) {
    return logo(team) + "<span>" + esc(team) + "</span>";
  }
  function winFor(g, team) {
    if (!g.pick || !g.win_pct || g.pick !== team) return "";
    return g.win_pct;
  }
  function pctNum(v) {
    var n = parseFloat(String(v || "").replace("%", ""));
    return isNaN(n) ? null : n;
  }
  function bar(v) {
    var n = pctNum(v);
    if (n == null) return "";
    return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, n)) + '%"></i></div>';
  }
  function spark(log, key) {
    if (!log || !log.length) return "";
    var vals = log.map(function (g) { return parseFloat(g[key]); }).filter(function (n) { return !isNaN(n); });
    if (!vals.length) return "";
    var max = Math.max.apply(null, vals.concat([1]));
    return '<div class="spark" aria-hidden="true">' + vals.map(function (n) {
      return '<i style="height:' + Math.max(8, (n / max) * 100) + '%"></i>';
    }).join("") + "</div>";
  }
  function timeValue(label) {
    var m = String(label || "").match(/(\d{1,2}):(\d{2})\s*([AP]M)/i);
    if (!m) return 9999;
    var h = parseInt(m[1], 10) % 12;
    if (/pm/i.test(m[3])) h += 12;
    return h * 60 + parseInt(m[2], 10);
  }
  function sortedGames(games) {
    return (games || []).slice().sort(function (a, b) { return timeValue(a.time_ct) - timeValue(b.time_ct); });
  }
  function route() {
    var raw = decodeURIComponent((location.hash || "#home").slice(1));
    if (raw.indexOf("game/") === 0) {
      var parts = raw.slice(5).split("/");
      return { tab: "games", game: parts[0], gameTab: parts[1] || "overview" };
    }
    if (raw === "scorers") raw = "goals";
    if (raw === "picks") raw = "sog";
    return { tab: raw || "home" };
  }
  function setTabs(tab) {
    document.querySelectorAll(".tabs a").forEach(function (a) {
      if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function latestReport() {
    return ((state.index && state.index.reports) || []).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : -1;
    })[0] || null;
  }
  function sportsBar() {
    return '<div class="sports" role="tablist">' +
      [["nhl", "NHL"], ["nba", "NBA"], ["nfl", "NFL"]].map(function (s) {
        return '<button type="button" class="sport-btn" data-sport="' + s[0] + '" aria-selected="' + (state.sport === s[0]) + '">' + s[1] + "</button>";
      }).join("") + "</div>";
  }
  function teamLine(g, team, proj) {
    var win = winFor(g, team);
    return '<div class="team-line">' + logo(team) +
      '<div class="team-id"><b>' + esc(team) + "</b><span>" + esc(NAMES[team] || team) + "</span></div>" +
      (proj ? '<span class="score num">' + esc(proj) + "</span>" : "<span></span>") +
      '<span class="win num">' + esc(win) + "</span>" +
      "</div>";
  }

  function flagClass(tone) {
    if (tone === "caution") return "flag-caution";
    if (tone === "avoid") return "flag-avoid";
    if (tone === "good") return "flag-good";
    return "";
  }

  function flagPill(label, tone) {
    if (!label) return "";
    var cls = flagClass(tone);
    return '<span class="flag-pill' + (cls ? " " + cls : "") + '">' + esc(label) + "</span>";
  }

  function flagPills(items) {
    if (!items || !items.length) return "";
    return '<div class="flag-row">' + items.map(function (item) {
      return flagPill(item.label || item, item.tone);
    }).join("") + "</div>";
  }

  function flagKey() {
    return '<div class="flag-key" role="note"><span>Flag key</span>' +
      flagPill("Green = focus", "good") +
      flagPill("Yellow = caution", "caution") +
      flagPill("Red = avoid", "avoid") +
      "</div>";
  }

  function gameCards(games) {
    return sortedGames(games).map(function (g) {
      return '<a class="game-card press' + (g.green ? " green" : "") + '" href="#game/' + esc(g.id.replace(/^game-/, "")) +
        '" style="--wash-a:' + (TEAM[g.away] || "transparent") + ";--wash-b:" + (TEAM[g.home] || "transparent") + '">' +
        '<div class="game-top"><span class="num">' + esc(g.time_ct || "") + "</span><span>" + (g.green ? "Green Game" : "Scheduled") + "</span></div>" +
        teamLine(g, g.away, g.proj_away) +
        teamLine(g, g.home, g.proj_home) +
        flagPills(g.flag_items) +
        '<div class="game-foot"><span class="num">' + (g.proj_total ? "Total " + esc(g.proj_total) : "") +
        "</span>" + (g.green && !(g.flag_items && g.flag_items.length) ? '<span class="pill green">Green</span>' : "") + "</div></a>";
    }).join("");
  }

  function renderHome() {
    if (state.sport === "nba") return sportsBar() + '<div class="slate-head"><h1>NBA</h1><p class="slate-sub">Coming soon.</p></div>';
    if (state.sport === "nfl") {
      return sportsBar() + '<div class="slate-head"><h1>NFL archive</h1><p class="slate-sub">Week 12 Thursday Night.</p></div>' +
        '<a class="primary-btn" href="' + viewerUrl("reports/nfl.html") + '">Open NFL report</a>';
    }
    var latest = latestReport();
    var sum = state.summary;
    if (!latest) return sportsBar() + '<div class="empty">No NHL reports yet.</div>';
    var html = sportsBar() + '<div class="slate-head"><div class="slate-title-row"><h1>' + esc(longDate(latest.date)) + "</h1>";
    html += downloadLink("reports/nhl/" + latest.file, latest.date) + "</div>";
    html += '<p class="slate-sub">' + esc(latest.title || "NHL picks") + "</p></div>";
    if (sum && sum.games) html += gameCards(sum.games);
    html += '<div class="links"><a class="text-link" href="#sog">SOG <span>›</span></a>';
    html += '<a class="text-link" href="#goals">Goals <span>›</span></a>';
    html += '<a class="text-link" href="' + viewerUrl("reports/nhl/" + latest.file) + '">Full report <span>›</span></a>';
    html += '<a class="text-link" href="#archive">Archive <span>›</span></a></div>';
    html += '<p class="note">Model chances, not guarantees. 21+. Problem gambling help: 1-800-GAMBLER.</p>';
    return html;
  }

  function kv(pairs) {
    var items = pairs.filter(function (p) { return p[1]; });
    if (!items.length) return "";
    return '<div class="kv">' + items.map(function (p) {
      return "<div><span>" + esc(p[0]) + "</span><b>" + esc(p[1]) + "</b></div>";
    }).join("") + "</div>";
  }

  function fold(id, p, meta, rightTop, rightBot, body) {
    return '<article class="fold' + (state.open[id] ? " open" : "") + '">' +
      '<button type="button" class="fold-btn" data-open="' + esc(id) + '" aria-expanded="' + !!state.open[id] + '">' +
      avatar(p) +
      '<div><div class="fold-name">' + esc(p.player || p.name) + '</div><div class="fold-meta">' + meta + "</div>" + bar(rightTop) + "</div>" +
      '<div class="fold-right"><b>' + esc(rightTop || "") + "</b><span>" + esc(rightBot || "") + "</span></div>" +
      "</button><div class=\"fold-body\">" + body + "</div></article>";
  }

  function gameChips(kind) {
    var games = sortedGames((state.summary && state.summary.games) || []);
    var cur = kind === "picks" ? state.pickGame : state.goalGame;
    var html = '<div class="chips scroll"><button type="button" class="chip" data-' + kind + '-game="all" aria-selected="' + (cur === "all") + '">All games</button>';
    games.forEach(function (g) {
      var key = g.away + g.home;
      html += '<button type="button" class="chip" data-' + kind + '-game="' + esc(key) + '" aria-selected="' + (cur === key) + '">' + esc(g.away) + " @ " + esc(g.home) + "</button>";
    });
    return html + "</div>";
  }

  function inGame(item, key) {
    if (!key || key === "all") return true;
    return (item.team + item.opp) === key || (item.opp + item.team) === key;
  }

  function renderPicks() {
    var sum = state.summary;
    if (!sum) return '<div class="empty">SOG loads with the latest report.</div>';
    var html = '<div class="slate-head"><h1>SOG</h1><p class="slate-sub">SOG picks from tonight’s report.</p></div>';
    html += '<div class="chips"><button type="button" class="chip" data-pick-line="2plus" aria-selected="' + (state.pickLine === "2plus") + '">2+</button>';
    html += '<button type="button" class="chip" data-pick-line="1plus" aria-selected="' + (state.pickLine === "1plus") + '">1+</button></div>';
    html += gameChips("picks");
    var list = (state.pickLine === "1plus" ? sum.sog_1plus : sum.sog_2plus) || [];
    list = list.filter(function (p) { return inGame(p, state.pickGame); });
    if (!list.length) html += '<div class="empty">No picks in this filter.</div>';
    else {
      html += '<div class="stack">';
      list.forEach(function (p, i) {
        var id = "sog-" + state.pickLine + "-" + i;
        var meta = teamLabel(p.team) + "<span>vs</span>" + teamLabel(p.opp) + (p.line ? "<span>" + esc(p.line) + "</span>" : "") + flagPills(p.flag_items);
        var body = '<div class="expand-head">' + avatar(p, true) + "<b>" + esc(p.player) + "</b></div>";
        body += flagPills(p.flag_items);
        body += kv([["vs Opp", p.vs_opp], ["DvP", p.dvp], ["HOF grade", p.grade], ["L10", p.l10], ["Tier", p.tier], ["Fair", p.fair]]);
        body += spark(p.last10, "sog");
        if (p.why) body += '<div class="detail-block"><p>' + esc(p.why) + "</p></div>";
        html += fold(id, p, meta, p.model_pct, p.price, body);
      });
      html += "</div>";
    }
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "sec-sog-picks") + '">Full report</a>';
    return html;
  }

  function rink(zones) {
    if (!zones || !zones.length) return "";
    var order = ["L Circle", "High Slot", "R Circle", "Low Slot/Crease", "Point", "Behind Net", "Outside"];
    var map = {};
    zones.forEach(function (z) { map[z.spot] = z; });
    return '<div class="detail-block"><h3>Shot zones</h3><div class="rink">' + order.map(function (name) {
      var z = map[name];
      if (!z) return '<div class="zone"><b>' + esc(name) + "</b></div>";
      return '<div class="zone' + (z.overlap ? " hot" : "") + '"><b>' + esc(name) + "</b>" + esc(z.player) + "<br>Goalie " + esc(z.goalie) + "</div>";
    }).join("") + "</div></div>";
  }

  function bulletGroups(groups) {
    if (!groups || !groups.length) return "";
    return groups.map(function (group) {
      var html = '<div class="vg-block">';
      if (group.player) html += '<p class="vg-player">' + esc(group.player) + "</p>";
      html += '<ul class="vg-list">';
      (group.items || []).forEach(function (item) {
        html += '<li class="vg-item' + (item.overlap ? " vg-overlap" : "") + '">';
        if (item.label) html += "<b>" + esc(item.label) + ":</b> ";
        html += esc(item.text || "") + "</li>";
      });
      return html + "</ul></div>";
    }).join("");
  }

  function sectionHtml(sec) {
    var html = '<div class="detail-block"><h3>' + esc(sec.title) + "</h3>";
    if (sec.notes) sec.notes.forEach(function (n) { html += "<p>" + esc(n) + "</p>"; });
    if (sec.stats) html += kv(sec.stats.map(function (s) { return [s.label, s.value]; }));
    html += bulletGroups(sec.bullets);
    if (sec.lines) sec.lines.forEach(function (n) { html += "<p>" + esc(n) + "</p>"; });
    if (sec.pick) html += '<p class="why-pick"><b>Why pick</b></p><ul>' + sec.pick.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (sec.fade) html += '<p class="why-fade"><b>Why fade</b></p><ul>' + sec.fade.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    return html + "</div>";
  }

  function renderGoals() {
    var sum = state.summary;
    if (!sum || !sum.scorers) return '<div class="empty">No goal cards were parsed.</div>';
    var html = '<div class="slate-head"><h1>Goals</h1><p class="slate-sub">Scouting cards from tonight’s report.</p></div>';
    html += gameChips("goals");
    var list = sum.scorers.filter(function (p) { return inGame(p, state.goalGame); });
    html += '<div class="stack">';
    list.forEach(function (p, i) {
      var id = p.id || ("goal-" + i);
      var meta = teamLabel(p.team) + "<span>vs</span>" + teamLabel(p.opp) + (p.p1_pct ? "<span>1P " + esc(p.p1_pct) + "</span>" : "");
      var body = '<div class="expand-head">' + avatar(p, true) + "<b>" + esc(p.player) + "</b></div>";
      body += flagPills(p.flag_items && p.flag_items.length ? p.flag_items : (p.flags || []).map(function (label) { return { label: label }; }));
      body += kv([["Goal %", p.model_pct], ["1P %", p.p1_pct], ["Price", p.price], ["vs Opp", p.vs_opp], ["DvP", p.dvp], ["HOF", p.hof], ["L10", p.l10], ["SOG 2+", p.sog2]]);
      body += spark(p.last10, "g");
      body += rink(p.zones);
      if (p.why) body += '<div class="detail-block"><p>' + esc(p.why) + "</p></div>";
      if (p.sections) p.sections.forEach(function (sec) { body += sectionHtml(sec); });
      html += fold(id, p, meta, p.model_pct, p.price, body);
    });
    html += "</div>";
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "cat-goal-opps-players") + '">Full report</a>';
    return html;
  }

  function predictionRows(rows, kind) {
    if (!rows || !rows.length) return "";
    return '<div class="stack">' + rows.map(function (row) {
      var tone = kind === "total" ? row.total_status_tone : row.ml_tier_tone;
      var label = kind === "total" ? row.total_status : row.ml_tier;
      return '<article class="stat-card"><b>' + esc(row.pick || "") + "</b>" +
        '<div class="stat-line"><span>Game</span><em>' + esc(row.game || "") + "</em></div>" +
        '<div class="stat-line"><span>Chance</span><em>' + esc(row.model_pct || "") + "</em></div>" +
        (row.proj_goals ? '<div class="stat-line"><span>Proj. goals</span><em>' + esc(row.proj_goals) + "</em></div>" : "") +
        (label ? '<div class="flag-row">' + flagPill(label, tone) + "</div>" : "") +
        "</article>";
    }).join("") + "</div>";
  }

  function renderGames() {
    var sum = state.summary;
    if (!sum || !sum.games) return '<div class="empty">Games load with the latest report.</div>';
    var html = '<div class="slate-head"><h1>Games</h1><p class="slate-sub">Sorted by start time.</p></div>';
    html += flagKey();
    html += gameCards(sum.games);
    if (sum.best_bets && sum.best_bets.length) {
      html += '<div class="slate-head"><h2>Best predictions</h2></div>' + predictionRows(sum.best_bets, "winner");
    }
    if (sum.best_totals && sum.best_totals.length) {
      html += '<div class="slate-head"><h2>Total side</h2></div>' + predictionRows(sum.best_totals, "total");
    }
    return html;
  }

  function shortList(items, key, renderItem) {
    var all = !!state.showAll[key];
    var shown = all ? items : items.slice(0, 3);
    var html = shown.map(renderItem).join("");
    if (items.length > 3) html += '<button type="button" class="more" data-more="' + esc(key) + '">' + (all ? "Show less" : "Show all") + "</button>";
    return html;
  }

  function statCards(table) {
    if (!table || !table.rows || !table.rows.length) return "";
    var headers = table.headers || [];
    return table.rows.map(function (row) {
      var title = row[0] || row[1] || "Row";
      var html = '<article class="stat-card"><b>' + esc(title) + "</b>";
      row.forEach(function (cell, i) {
        if (i === 0 || !cell) return;
        html += '<div class="stat-line"><span>' + esc(headers[i] || "") + "</span><em>" + esc(cell) + "</em></div>";
      });
      return html + "</article>";
    }).join("");
  }

  function sectionBlock(sec, open) {
    var html = '<details class="game-sec"' + (open ? " open" : "") + '><summary>' + esc(sec.title) + "</summary><div class=\"game-sec-body\">";
    (sec.notes || []).forEach(function (n) { html += "<p>" + esc(n) + "</p>"; });
    html += bulletGroups(sec.bullets);
    (sec.tables || []).forEach(function (table) { html += statCards(table); });
    return html + "</div></details>";
  }

  function renderGame(key, tab) {
    var sum = state.summary || {};
    var g = (sum.games || []).filter(function (x) { return x.id === "game-" + key || x.id === key; })[0];
    if (!g) return '<div class="empty">That game is not on this slate.</div>';
    var tabs = [
      ["overview", "Overview"],
      ["period", "1st Period"],
      ["sog", "SOG"],
      ["goals", "Goals"],
      ["points", "Points"],
      ["goalies", "Goalies"],
      ["special", "Special Teams"],
      ["players", "Players vs Goalie"],
      ["defense", "Defense vs SOG"],
      ["scouting", "Scouting Cards"]
    ];
    state.gameTab = tab || "overview";
    if (!tabs.some(function (t) { return t[0] === state.gameTab; })) state.gameTab = "overview";
    var html = '<a class="ghost-btn" href="#games" style="display:inline-flex;align-items:center;text-decoration:none;margin-bottom:12px">Back to games</a>';
    html += flagKey();
    html += '<section class="panel"><div class="game-top"><span class="num">' + esc(g.time_ct || "") + "</span>" + (g.green ? '<span class="pill green">Green</span>' : "<span>Scheduled</span>") + "</div>";
    html += '<div class="scoreboard"><div>' + logo(g.away) + '<div class="team-name">' + esc(g.away) + " · " + esc(NAMES[g.away] || "") + '</div><div class="big num">' + esc(g.proj_away || "—") +
      '</div>' + (winFor(g, g.away) ? '<div class="win num">' + esc(winFor(g, g.away)) + "</div>" : "") +
      '</div><div class="slate-sub">proj</div><div>' +
      logo(g.home) + '<div class="team-name">' + esc(g.home) + " · " + esc(NAMES[g.home] || "") + '</div><div class="big num">' + esc(g.proj_home || "—") +
      "</div>" + (winFor(g, g.home) ? '<div class="win num">' + esc(winFor(g, g.home)) + "</div>" : "") + "</div></div>";
    if (g.pick && g.win_pct) html += '<p class="slate-sub">Pick ' + esc(g.pick) + " · " + esc(g.win_pct) + "</p>";
    if (g.proj_total) html += '<p class="slate-sub">Projected total ' + esc(g.proj_total) + "</p>";
    html += flagPills(g.flag_items);
    if (!g.flag_items || !g.flag_items.length) {
      if (g.green_tier) html += '<p class="pill green" style="margin-top:8px">' + esc(g.green_tier) + "</p>";
      if (g.green_label) html += '<p class="slate-sub">' + esc(g.green_label) + "</p>";
    }
    var totals = ((sum.best_totals || []).filter(function (row) {
      var game = (row.game || "").replace("@", " @ ");
      return game.indexOf(g.away) >= 0 && game.indexOf(g.home) >= 0;
    }));
    totals.forEach(function (row) {
      if (row.total_status) html += '<div class="flag-row">' + flagPill(row.pick + " · " + row.total_status, row.total_status_tone) + "</div>";
    });
    html += "</section>";
    html += '<div class="seg game-tabs">' + tabs.map(function (t) {
      return '<button type="button" data-game-tab="' + t[0] + '" data-game-key="' + esc(key) + '" aria-selected="' + (state.gameTab === t[0]) + '">' + t[1] + "</button>";
    }).join("") + "</div>";

    var sections = ((g.card && g.card.sections) || []).filter(function (sec) { return sec.id === state.gameTab; });
    if (state.gameTab === "overview") {
      html += '<section class="panel">';
      if (g.p1_o05) html += '<p class="slate-sub">1st period O0.5 ' + esc(g.p1_o05) + (g.p1_o15 ? " · O1.5 " + esc(g.p1_o15) : "") + "</p>";
      html += "</section>";
    }
    if (state.gameTab === "sog") {
      var picks = ((sum.sog_2plus || []).concat(sum.sog_1plus || [])).filter(function (p) { return p.team === g.away || p.team === g.home; });
      if (picks.length) {
        html += '<details class="game-sec" open><summary>SOG picks for this game</summary><div class="game-sec-body">';
        picks.forEach(function (p) {
          html += '<article class="stat-card"><b>' + esc(p.player) + "</b>" + flagPills(p.flag_items);
          [["Team", p.team], ["Opp", p.opp], ["Line", p.line], ["Model", p.model_pct], ["Price", p.price], ["vs Opp", p.vs_opp], ["L10", p.l10], ["HOF", p.grade], ["DvP", p.dvp]].forEach(function (pair) {
            if (pair[1]) html += '<div class="stat-line"><span>' + esc(pair[0]) + "</span><em>" + esc(pair[1]) + "</em></div>";
          });
          html += "</article>";
        });
        html += "</div></details>";
      }
    }
    if (state.gameTab === "goalies") {
      (g.goalies || []).forEach(function (gl) {
        html += '<article class="stat-card"><div class="expand-head">' + avatar(gl) + "<b>" + esc(gl.player) + "</b></div>";
        html += '<div class="flag-row">' + flagPill(gl.status, gl.status_tone) + flagPill(gl.tier, gl.tier_tone) + "</div>";
        [["Team", gl.team], ["Status", gl.status_tone ? "" : gl.status], ["Tier", gl.tier_tone ? "" : gl.tier], ["Stats", gl.stats], ["Weak spots", gl.weak]].forEach(function (pair) {
          if (pair[1]) html += '<div class="stat-line"><span>' + esc(pair[0]) + "</span><em>" + esc(pair[1]) + "</em></div>";
        });
        html += "</article>";
      });
    }
    if (state.gameTab === "scouting") {
      var ids = (g.card && g.card.scouting_ids) || [];
      var cards = (sum.scorers || []).filter(function (p) { return ids.indexOf(p.id) !== -1; });
      if (!cards.length) html += '<div class="empty">No scouting cards were parsed for this game.</div>';
      cards.forEach(function (p, i) {
        var id = p.id || ("goal-" + i);
        var body = '<div class="expand-head">' + avatar(p, true) + "<b>" + esc(p.player) + "</b></div>";
        body += flagPills(p.flag_items && p.flag_items.length ? p.flag_items : (p.flags || []).map(function (label) { return { label: label }; }));
        body += kv([["Goal %", p.model_pct], ["1P %", p.p1_pct], ["Price", p.price], ["vs Opp", p.vs_opp], ["DvP", p.dvp], ["HOF", p.hof], ["L10", p.l10], ["SOG 2+", p.sog2]]);
        body += spark(p.last10, "g");
        body += rink(p.zones);
        if (p.why) body += '<div class="detail-block"><p>' + esc(p.why) + "</p></div>";
        if (p.sections) p.sections.forEach(function (sec) { body += sectionHtml(sec); });
        html += fold(id, p, teamLabel(p.team) + "<span>vs</span>" + teamLabel(p.opp), p.model_pct, p.price, body);
      });
    } else if (state.gameTab !== "scouting") {
      if (!sections.length && state.gameTab !== "overview" && state.gameTab !== "goalies") {
        html += '<div class="empty">No ' + esc(state.gameTab) + " rows were parsed for this game.</div>";
      }
      sections.forEach(function (sec, i) { html += sectionBlock(sec, i === 0); });
    }
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, g.id) + '">Full game card</a>';
    return html;
  }

  function renderArchive() {
    var items = [];
    ((state.index && state.index.reports) || []).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : -1;
    }).forEach(function (r) {
      items.push({
        href: viewerUrl("reports/nhl/" + r.file),
        title: r.title || r.date,
        sub: r.date,
        file: "reports/nhl/" + r.file,
        date: r.date
      });
    });
    items = items.concat([
      { href: viewerUrl("reports/goals.html"), title: "Goal scorer picks", sub: "November NHL model page", file: "reports/goals.html" },
      { href: viewerUrl("reports/goals-record.html"), title: "Goal scorer record", sub: "Graded nights through Nov 24", file: "reports/goals-record.html" },
      { href: viewerUrl("reports/sog.html"), title: "Shots on goal", sub: "November NHL model page", file: "reports/sog.html" },
      { href: viewerUrl("reports/games.html"), title: "Game model", sub: "November NHL model page", file: "reports/games.html" },
      { href: viewerUrl("reports/record.html"), title: "Games record", sub: "NHL game predictor record", file: "reports/record.html" },
      { href: viewerUrl("reports/nfl.html"), title: "NFL Week 12 report", sub: "Thursday Night, Nov 26", file: "reports/nfl.html" },
      { href: "archive.html", title: "Daily model JSON", sub: "November data files" }
    ]);
    return '<div class="slate-head"><h1>Archive</h1></div><div class="list">' + items.map(function (item) {
      return '<div class="row"><a class="row-main" href="' + item.href + '"><b>' + esc(item.title) + "</b><span>" + esc(item.sub) + "</span></a>" +
        (item.file ? downloadLink(item.file, item.date) : '<span class="chev">›</span>') + "</div>";
    }).join("") + "</div>";
  }

  function render() {
    var rt = route();
    var tab = rt.tab;
    if (tab === "picks") tab = "sog";
    if (["home", "sog", "goals", "games", "archive"].indexOf(tab) < 0) tab = "home";
    setTabs(rt.game ? "games" : tab);
    var html = "";
    if (rt.game) html = renderGame(rt.game, rt.gameTab);
    else if (tab === "sog") html = renderPicks();
    else if (tab === "goals") html = renderGoals();
    else if (tab === "games") html = renderGames();
    else if (tab === "archive") html = renderArchive();
    else html = renderHome();
    view.innerHTML = html;
  }

  function load() {
    return fetch("reports/nhl/index.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("index"); return r.json(); })
      .then(function (index) {
        state.index = index;
        var latest = latestReport();
        if (!latest) { render(); return; }
        return fetch("reports/nhl/" + (latest.summary || latest.date + ".json"), { cache: "no-store" })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (sum) { state.summary = sum; render(); });
      })
      .catch(function () {
        view.innerHTML = '<div class="error">Could not load the NHL report list. Check your connection and refresh.</div>';
      });
  }

  document.getElementById("theme-toggle").addEventListener("click", function () {
    haptic();
    applyTheme(theme() === "light" ? "dark" : "light");
    render();
  });
  document.addEventListener("click", function (e) {
    var sport = e.target.closest("[data-sport]");
    if (sport) { haptic(); state.sport = sport.getAttribute("data-sport"); render(); return; }
    var line = e.target.closest("[data-pick-line]");
    if (line) { state.pickLine = line.getAttribute("data-pick-line"); render(); return; }
    var pg = e.target.closest("[data-picks-game]");
    if (pg) { state.pickGame = pg.getAttribute("data-picks-game"); render(); return; }
    var gg = e.target.closest("[data-goals-game]");
    if (gg) { state.goalGame = gg.getAttribute("data-goals-game"); render(); return; }
    var gt = e.target.closest("[data-game-tab]");
    if (gt) {
      location.hash = "#game/" + gt.getAttribute("data-game-key") + "/" + gt.getAttribute("data-game-tab");
      return;
    }
    var more = e.target.closest("[data-more]");
    if (more) { state.showAll[more.getAttribute("data-more")] = !state.showAll[more.getAttribute("data-more")]; render(); return; }
    var card = e.target.closest("[data-open]");
    if (card) {
      haptic();
      var id = card.getAttribute("data-open");
      state.open[id] = !state.open[id];
      var foldEl = card.closest(".fold");
      if (foldEl) {
        foldEl.classList.toggle("open", !!state.open[id]);
        card.setAttribute("aria-expanded", !!state.open[id]);
      }
    }
  });
  window.addEventListener("hashchange", function () { render(); window.scrollTo(0, 0); });

  var startY = 0, pulling = false;
  window.addEventListener("touchstart", function (e) {
    if (window.scrollY <= 0) { startY = e.touches[0].clientY; pulling = true; }
  }, { passive: true });
  window.addEventListener("touchmove", function (e) {
    if (pulling && e.touches[0].clientY - startY > 56) {
      var ptr = document.getElementById("ptr");
      if (ptr) ptr.hidden = false;
    }
  }, { passive: true });
  window.addEventListener("touchend", function () {
    var ptr = document.getElementById("ptr");
    if (ptr && !ptr.hidden) { ptr.hidden = true; load(); }
    pulling = false;
  });

  applyTheme(theme());
  load();
})();
