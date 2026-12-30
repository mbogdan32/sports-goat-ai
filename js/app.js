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
  var DARK_TEXT = { BOS: 1, NSH: 1, PIT: 1, LAK: 1, SEA: 1, UTA: 1, VGK: 1 };

  var state = {
    sport: "nhl",
    index: null,
    summary: null,
    sogLine: "2plus",
    open: {}
  };

  var view = document.getElementById("view");

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function haptic() {
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
  }

  function theme() {
    return document.documentElement.getAttribute("data-theme") || "dark";
  }

  function applyTheme(next) {
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("goat_theme", next); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#eef2f5" : "#07090c");
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.textContent = next === "light" ? "Dark" : "Light";
  }

  function parseDate(iso) { return new Date(iso + "T12:00:00"); }
  function longDate(iso) {
    return parseDate(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  function shortMonth(iso) { return parseDate(iso).toLocaleDateString(undefined, { month: "short" }); }
  function dayNum(iso) { return String(parseDate(iso).getDate()); }

  function viewerUrl(src, hash) {
    var url = "viewer.html?src=" + encodeURIComponent(src);
    if (hash) url += "#" + hash.replace(/^#/, "");
    return url;
  }

  function abbr(team) {
    if (!team) return "";
    var bg = TEAM[team] || "#334155";
    var color = DARK_TEXT[team] ? "#111" : "#fff";
    return '<span class="abbr" style="background:' + bg + ";color:" + color + '">' + esc(team) + "</span>";
  }

  function route() {
    var raw = decodeURIComponent((location.hash || "#home").slice(1));
    if (raw.indexOf("game/") === 0) return { tab: "games", game: raw.slice(5) };
    if (raw === "best" || raw === "green" || raw === "period") return { tab: "games", extra: raw };
    var tab = raw || "home";
    return { tab: tab };
  }

  function setTabs(tab) {
    document.querySelectorAll(".tabs a").forEach(function (a) {
      if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function latestReport() {
    var reports = ((state.index && state.index.reports) || []).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : -1;
    });
    return reports[0] || null;
  }

  function sportsBar() {
    var sports = [
      { id: "nhl", label: "NHL" },
      { id: "nba", label: "NBA" },
      { id: "nfl", label: "NFL" }
    ];
    return '<div class="sports" role="tablist" aria-label="Sport">' + sports.map(function (s) {
      return '<button type="button" class="sport-btn" role="tab" data-sport="' + s.id + '" aria-selected="' +
        (state.sport === s.id) + '">' + s.label + "</button>";
    }).join("") + "</div>";
  }

  function gameStrip(games) {
    if (!games || !games.length) return "";
    return '<div class="section-h"><h2>Tonight</h2><a href="#games">All games</a></div><div class="strip">' +
      games.map(function (g) {
        return '<a class="game-chip' + (g.green ? " green" : "") + '" href="#game/' + esc(g.id.replace(/^game-/, "")) + '">' +
          '<div class="when">' + esc(g.time_ct || "") + (g.green ? " · Green" : "") + "</div>" +
          '<div class="teams">' + abbr(g.away) + '<span class="vs">@</span>' + abbr(g.home) + "</div>" +
          (g.proj_away && g.proj_home ? '<div class="proj">' + esc(g.proj_away) + "–" + esc(g.proj_home) + "</div>" : "") +
          (g.pick && g.win_pct ? '<div class="pick">' + esc(g.pick) + " " + esc(g.win_pct) + "</div>" : "") +
          "</a>";
      }).join("") + "</div>";
  }

  function tiles(sum) {
    var c = (sum && sum.counts) || {};
    var items = [];
    if (c.sog_2plus != null || c.sog_1plus != null) {
      var sog = (c.sog_2plus || 0) + (c.sog_1plus || 0);
      items.push({ href: "#picks", n: sog, label: "SOG Picks", sub: (c.sog_2plus != null ? c.sog_2plus + " at 2+" : "") });
    }
    if (c.scorers != null) items.push({ href: "#scorers", n: c.scorers, label: "Goal Scorers", sub: "Scouting cards" });
    if (c.first_period != null) items.push({ href: "#period", n: c.first_period, label: "1st Period", sub: "Team leaders" });
    if (c.green_games != null) items.push({ href: "#green", n: c.green_games, label: "Green Games", sub: "3.45+ G and 60%+" });
    if (c.best_bets != null) items.push({ href: "#best", n: c.best_bets, label: "Best Bets", sub: "Most likely winners" });
    if (!items.length) return "";
    return '<div class="section-h"><h2>Boards</h2></div><div class="tiles">' + items.map(function (t) {
      return '<a class="tile tap" href="' + t.href + '"><b>' + esc(t.n) + "</b><span>" + esc(t.label) +
        "</span><small>" + esc(t.sub) + "</small></a>";
    }).join("") + "</div>";
  }

  function renderHome() {
    if (state.sport === "nba") {
      return sportsBar() +
        '<section class="hero"><div class="kicker">NBA</div><h1>Coming soon</h1>' +
        '<p class="hero-sub">The sport switch is ready. NHL is live today.</p></section>';
    }
    if (state.sport === "nfl") {
      return sportsBar() +
        '<section class="hero"><div class="kicker">NFL archive</div><h1>Week 12</h1>' +
        '<p class="hero-sub">Thursday Night report from Nov 26 stays available.</p>' +
        '<a class="primary-btn" href="' + viewerUrl("reports/nfl.html") + '">Open NFL report</a></section>';
    }
    var latest = latestReport();
    var sum = state.summary;
    if (!latest) return sportsBar() + '<div class="empty">No NHL reports yet.</div>';
    var green = (sum && sum.green_games && sum.green_games[0]) || null;
    var html = sportsBar();
    html += '<section class="hero"><div class="kicker">Today’s slate</div>';
    html += "<h1>" + esc(longDate(latest.date)) + "</h1>";
    html += '<p class="hero-sub">' + esc(latest.title || "NHL picks") + "</p>";
    html += '<div class="hero-meta">';
    if (sum && sum.games_count != null) html += '<span class="pill">' + esc(sum.games_count) + " games</span>";
    else if (latest.games) html += '<span class="pill">' + esc(latest.games) + " games</span>";
    if (green && green.green_label) html += '<span class="pill green">' + esc(green.green_label) + "</span>";
    else if (green && green.matchup) html += '<span class="pill green">Green Game · ' + esc(green.matchup) + "</span>";
    html += "</div>";
    html += '<a class="primary-btn" href="#picks">Open picks</a>';
    html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file) + '">Full report</a>';
    html += "</section>";
    if (sum) {
      html += gameStrip(sum.games);
      html += tiles(sum);
    }
    var reports = (state.index.reports || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    html += '<div class="section-h"><h2>Past reports</h2></div><div class="list">';
    html += reports.map(function (r, i) {
      return '<a class="row" href="' + viewerUrl("reports/nhl/" + r.file) + '"><div class="row-main"><b>' +
        esc(r.title || r.date) + "</b><span>" + esc(r.date) + (r.games ? " · " + r.games + " games" : "") +
        "</span></div>" + (i === 0 ? '<span class="pill green">Latest</span>' : '<span class="chev">›</span>') + "</a>";
    }).join("");
    html += "</div>";
    html += '<p class="note">Model chances, not guarantees. 21+. Problem gambling help: 1-800-GAMBLER.</p>';
    return html;
  }

  function cardDetails(item, extra) {
    var bits = [];
    if (item.why) bits.push(esc(item.why));
    if (item.fair) bits.push("Fair " + esc(item.fair));
    if (item.grade) bits.push("HOF " + esc(item.grade));
    if (item.l10) bits.push("L10 " + esc(item.l10));
    if (item.score) bits.push("Score " + esc(item.score));
    if (item.p1_pct) bits.push("1P " + esc(item.p1_pct));
    if (extra) bits.push(extra);
    return bits.join("<br>");
  }

  function renderPicks() {
    var sum = state.summary;
    if (!sum) return '<div class="empty">Picks load with the latest report.</div>';
    var line = state.sogLine;
    var list = line === "1plus" ? (sum.sog_1plus || []) : (sum.sog_2plus || []);
    var html = '<div class="kicker">SOG board</div><h1 class="page-title">Picks</h1>';
    html += '<p class="page-sub">Swipe the cards. Tap one to open the details.</p>';
    html += '<div class="seg"><button type="button" data-sog="2plus" aria-selected="' + (line === "2plus") +
      '">2+ SOG</button><button type="button" data-sog="1plus" aria-selected="' + (line === "1plus") + '">1+ SOG</button></div>';
    if (!list.length) {
      html += '<div class="empty">' + (line === "1plus"
        ? "No 1+ SOG picks met the report’s −100 to −600 band on this slate."
        : "No 2+ SOG picks were parsed from this report.") + "</div>";
    } else {
      html += '<div class="deck">';
      list.forEach(function (p, i) {
        var id = "sog-" + line + "-" + i;
        html += '<article class="pick-card tap' + (p.tier === "Elite" ? " elite" : "") + (state.open[id] ? " open" : "") +
          '" data-open="' + id + '"><div class="card-top"><div><div class="rank">#' + (i + 1) +
          (p.tier ? " · " + esc(p.tier) : "") + '</div><div class="player">' + esc(p.player) +
          '</div><div class="meta-line">' + abbr(p.team) + " vs " + abbr(p.opp) +
          (p.time_ct ? " · " + esc(p.time_ct) + " CT" : "") + "</div></div>" +
          '<div class="prob">' + esc(p.model_pct) + "</div></div>" +
          '<div class="stat-grid"><div class="stat"><span>Price</span><b>' + esc(p.price || "—") +
          '</b></div><div class="stat"><span>vs Opp</span><b>' + esc(p.vs_opp || "—") +
          '</b></div><div class="stat"><span>DvP</span><b>' + esc(p.dvp || "—") + "</b></div></div>" +
          '<div class="details">' + cardDetails(p, p.line ? "Line " + esc(p.line) : "") + "</div></article>";
      });
      html += "</div>";
    }
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "sec-sog-picks") + '">Full report</a>';
    return html;
  }

  function renderScorers() {
    var sum = state.summary;
    if (!sum || !sum.scorers || !sum.scorers.length) return '<div class="empty">No scouting cards were parsed from this report.</div>';
    var html = '<div class="kicker">Goal opportunities</div><h1 class="page-title">Scorers</h1>';
    html += '<p class="page-sub">Top ' + sum.scorers.length + " skaters from the scouting cards.</p><div class=\"deck\">";
    sum.scorers.forEach(function (p, i) {
      var id = p.id || ("scorer-" + i);
      html += '<article class="scorer-card tap' + (p.elite ? " elite" : "") + (state.open[id] ? " open" : "") +
        '" data-open="' + esc(id) + '"><div class="card-top"><div><div class="rank">#' + esc(p.rank || (i + 1)) +
        '</div><div class="player">' + esc(p.player) + '</div><div class="meta-line">' +
        abbr(p.team) + " vs " + abbr(p.opp) + (p.time_ct ? " · " + esc(p.time_ct) : "") +
        "</div></div><div class=\"prob\">" + esc(p.model_pct || "") + "</div></div>" +
        '<div class="stat-grid"><div class="stat"><span>Price</span><b>' + esc(p.price || "—") +
        '</b></div><div class="stat"><span>vs Opp</span><b>' + esc(p.vs_opp || "—") +
        '</b></div><div class="stat"><span>DvP</span><b>' + esc(p.dvp || "—") + "</b></div></div>";
      if (p.flags && p.flags.length) {
        html += '<div class="flags">' + p.flags.slice(0, 4).map(function (f) {
          return '<span class="flag">' + esc(f) + "</span>";
        }).join("") + "</div>";
      }
      html += '<div class="details">' + cardDetails(p) + "</div></article>";
    });
    html += "</div>";
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "cat-goal-opps-players") + '">Full report</a>';
    return html;
  }

  function renderGames(extra) {
    var sum = state.summary;
    if (!sum) return '<div class="empty">Games load with the latest report.</div>';
    if (extra === "best" && sum.best_bets) {
      return '<div class="kicker">Most likely winners</div><h1 class="page-title">Best bets</h1><div class="list">' +
        sum.best_bets.map(function (b) {
          return '<div class="row"><div class="row-main"><b>' + esc(b.pick) + " " + esc(b.model_pct) +
            "</b><span>" + esc(b.game || "") + (b.price ? " · " + esc(b.price) : "") +
            (b.conf ? " · " + esc(b.conf) : "") + "</span></div></div>";
        }).join("") + "</div>";
    }
    if (extra === "green") {
      var greens = sum.green_games || [];
      var teams = sum.green_teams || [];
      var html = '<div class="kicker">Green games</div><h1 class="page-title">Green</h1>';
      if (greens.length) html += gameStrip(greens);
      if (teams.length) {
        html += '<div class="list">' + teams.map(function (t) {
          return '<div class="row"><div class="row-main"><b>' + esc(t.team) + "</b><span>" +
            esc(t.tier) + (t.proj_g ? " · " + esc(t.proj_g) + " G" : "") + "</span></div></div>";
        }).join("") + "</div>";
      }
      if (!greens.length && !teams.length) html += '<div class="empty">No green games were parsed from this report.</div>';
      return html;
    }
    if (extra === "period" && sum.first_period) {
      var fp = sum.first_period;
      var html = '<div class="kicker">First period</div><h1 class="page-title">1st period</h1>';
      if (fp.games) {
        html += '<div class="list">' + fp.games.map(function (g) {
          return '<div class="row"><div class="row-main"><b>' + esc(g.game) + "</b><span>" +
            (g.over_05 ? "O0.5 " + esc(g.over_05) : "") + (g.over_15 ? " · O1.5 " + esc(g.over_15) : "") +
            (g.exp_goals ? " · exp " + esc(g.exp_goals) : "") + "</span></div></div>";
        }).join("") + "</div>";
      }
      if (fp.teams) {
        html += '<div class="section-h"><h2>Teams</h2></div><div class="list">' + fp.teams.map(function (t) {
          return '<div class="row"><div class="row-main"><b>' + esc(t.team) + "</b><span>" +
            esc(t.model_pct) + (t.exp_goals ? " · exp " + esc(t.exp_goals) : "") + "</span></div></div>";
        }).join("") + "</div>";
      }
      return html;
    }
    var games = sum.games || [];
    var html = '<div class="kicker">Slate</div><h1 class="page-title">Games</h1>';
    html += gameStrip(games);
    html += '<div class="list">' + games.map(function (g) {
      return '<a class="row" href="#game/' + esc(g.id.replace(/^game-/, "")) + '"><div class="row-main"><b>' +
        esc(g.matchup) + "</b><span>" + esc(g.time_ct || "") +
        (g.pick && g.win_pct ? " · " + esc(g.pick) + " " + esc(g.win_pct) : "") +
        "</span></div><span class=\"chev\">›</span></a>";
    }).join("") + "</div>";
    return html;
  }

  function renderGame(key) {
    var sum = state.summary;
    var games = (sum && sum.games) || [];
    var g = games.filter(function (x) { return x.id === "game-" + key || x.id === key; })[0];
    if (!g) return '<div class="empty">That game is not on this slate.</div><a class="full-btn secondary" href="#games">Back to games</a>';
    var html = '<a class="ghost-btn" href="#games" style="display:inline-flex;align-items:center;text-decoration:none;margin-bottom:10px">← Games</a>';
    html += '<section class="game-hero' + (g.green ? " green" : "") + '">';
    html += '<div class="kicker">' + esc(g.time_ct || "Tonight") + (g.green ? " · Green Game" : "") + "</div>";
    html += '<div class="scoreboard"><div>' + abbr(g.away) + '<div class="big">' + esc(g.proj_away || "—") +
      '</div></div><div class="vs">PROJ</div><div>' + abbr(g.home) + '<div class="big">' + esc(g.proj_home || "—") +
      "</div></div></div>";
    if (g.pick && g.win_pct) html += '<p class="hero-sub">Pick ' + esc(g.pick) + " · " + esc(g.win_pct) + " win</p>";
    if (g.proj_total) html += '<p class="hero-sub">Projected total ' + esc(g.proj_total) + "</p>";
    if (g.p1_o05) html += '<p class="hero-sub">1st period O0.5 ' + esc(g.p1_o05) + (g.p1_o15 ? " · O1.5 " + esc(g.p1_o15) : "") + "</p>";
    if (g.green_tier) html += '<p class="pill green" style="margin-top:10px">' + esc(g.green_tier) + "</p>";
    html += "</section>";
    var latest = latestReport();
    if (latest) html += '<a class="primary-btn" href="' + viewerUrl("reports/nhl/" + latest.file, g.id) + '">Full game card</a>';
    return html;
  }

  function renderArchive() {
    var items = [
      { href: viewerUrl("reports/goals.html"), title: "Goal scorer picks", sub: "November NHL model page" },
      { href: viewerUrl("reports/goals-record.html"), title: "Goal scorer record", sub: "Graded nights through Nov 24" },
      { href: viewerUrl("reports/sog.html"), title: "Shots on goal", sub: "November NHL model page" },
      { href: viewerUrl("reports/games.html"), title: "Game model", sub: "November NHL model page" },
      { href: viewerUrl("reports/record.html"), title: "Games record", sub: "NHL game predictor record" },
      { href: viewerUrl("reports/nfl.html"), title: "NFL Week 12 report", sub: "Thursday Night, Nov 26" },
      { href: "archive.html", title: "Daily model JSON", sub: "November data files" }
    ];
    return '<div class="kicker">Archive</div><h1 class="page-title">Older reports</h1><div class="list">' +
      items.map(function (item) {
        return '<a class="row" href="' + item.href + '"><div class="row-main"><b>' + esc(item.title) +
          "</b><span>" + esc(item.sub) + '</span></div><span class="chev">›</span></a>';
      }).join("") + "</div>";
  }

  function render() {
    var rt = route();
    setTabs(rt.tab === "home" || rt.tab === "picks" || rt.tab === "scorers" || rt.tab === "games" || rt.tab === "archive" ? rt.tab : "home");
    var html = "";
    if (rt.game) html = renderGame(rt.game);
    else if (rt.tab === "picks") html = renderPicks();
    else if (rt.tab === "scorers") html = renderScorers();
    else if (rt.tab === "games") html = renderGames(rt.extra);
    else if (rt.tab === "archive") html = renderArchive();
    else html = renderHome();
    view.innerHTML = '<div class="view-enter">' + html + "</div>";
  }

  function load() {
    return fetch("reports/nhl/index.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("index"); return r.json(); })
      .then(function (index) {
        state.index = index;
        var latest = latestReport();
        if (!latest) { render(); return; }
        var summaryName = latest.summary || (latest.date + ".json");
        return fetch("reports/nhl/" + summaryName, { cache: "no-store" })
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
  });

  document.addEventListener("click", function (e) {
    var sport = e.target.closest("[data-sport]");
    if (sport) { haptic(); state.sport = sport.getAttribute("data-sport"); render(); return; }
    var sog = e.target.closest("[data-sog]");
    if (sog) { haptic(); state.sogLine = sog.getAttribute("data-sog"); render(); return; }
    var card = e.target.closest("[data-open]");
    if (card) {
      haptic();
      var id = card.getAttribute("data-open");
      state.open[id] = !state.open[id];
      card.classList.toggle("open", !!state.open[id]);
    }
  });

  window.addEventListener("hashchange", function () { render(); window.scrollTo(0, 0); });

  var startY = 0;
  var pulling = false;
  window.addEventListener("touchstart", function (e) {
    if (window.scrollY <= 0) { startY = e.touches[0].clientY; pulling = true; }
  }, { passive: true });
  window.addEventListener("touchmove", function (e) {
    if (!pulling) return;
    var dy = e.touches[0].clientY - startY;
    var ptr = document.getElementById("ptr");
    if (dy > 56 && ptr) ptr.hidden = false;
  }, { passive: true });
  window.addEventListener("touchend", function () {
    var ptr = document.getElementById("ptr");
    if (ptr && !ptr.hidden) { ptr.hidden = true; load(); }
    pulling = false;
  });

  applyTheme(theme());
  load();
})();
