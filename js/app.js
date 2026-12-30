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

  var state = { sport: "nhl", index: null, summary: null, open: {} };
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
    if (meta) meta.setAttribute("content", next === "light" ? "#f5f6f8" : "#101418");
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
  function abbr(team) {
    if (!team) return "";
    var bg = TEAM[team] || "#334155";
    var color = DARK_TEXT[team] ? "#111" : "#fff";
    return '<span class="abbr" style="background:' + bg + ";color:" + color + ";border-bottom-color:" + bg + '">' + esc(team) + "</span>";
  }
  function route() {
    var raw = decodeURIComponent((location.hash || "#home").slice(1));
    if (raw.indexOf("game/") === 0) return { tab: "games", game: raw.slice(5) };
    if (raw === "scorers") raw = "goals";
    return { tab: raw || "home" };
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
    return '<div class="sports" role="tablist" aria-label="Sport">' +
      [["nhl", "NHL"], ["nba", "NBA"], ["nfl", "NFL"]].map(function (s) {
        return '<button type="button" class="sport-btn" role="tab" data-sport="' + s[0] + '" aria-selected="' +
          (state.sport === s[0]) + '">' + s[1] + "</button>";
      }).join("") + "</div>";
  }

  function gameCards(games) {
    if (!games || !games.length) return "";
    return games.map(function (g) {
      return '<a class="game-card' + (g.green ? " green" : "") + '" href="#game/' + esc(g.id.replace(/^game-/, "")) + '">' +
        '<div class="game-top"><span>' + esc(g.time_ct || "") + "</span>" +
        (g.green ? '<span class="pill green">Green</span>' : "") + "</div>" +
        '<div class="game-row"><div class="side">' + abbr(g.away) +
        (g.proj_away ? '<span class="score">' + esc(g.proj_away) + "</span>" : "") +
        '</div><span class="at">at</span><div class="side home">' +
        (g.proj_home ? '<span class="score">' + esc(g.proj_home) + "</span>" : "") + abbr(g.home) +
        "</div></div>" +
        '<div class="game-foot"><span>' +
        (g.pick && g.win_pct ? esc(g.pick) + " " + esc(g.win_pct) : "") +
        "</span><span>" + (g.proj_total ? "Total " + esc(g.proj_total) : "") + "</span></div></a>";
    }).join("");
  }

  function renderHome() {
    if (state.sport === "nba") {
      return sportsBar() + '<div class="slate-head"><h1>NBA</h1><p class="slate-sub">Coming soon. NHL is live today.</p></div>';
    }
    if (state.sport === "nfl") {
      return sportsBar() + '<div class="slate-head"><h1>NFL archive</h1><p class="slate-sub">Week 12 Thursday Night report.</p></div>' +
        '<a class="primary-btn" href="' + viewerUrl("reports/nfl.html") + '">Open NFL report</a>';
    }
    var latest = latestReport();
    var sum = state.summary;
    if (!latest) return sportsBar() + '<div class="empty">No NHL reports yet.</div>';
    var html = sportsBar();
    html += '<div class="slate-head"><h1>' + esc(longDate(latest.date)) + "</h1>";
    html += '<p class="slate-sub">' + esc(latest.title || "NHL picks") + "</p><div class=\"slate-meta\">";
    if (sum && sum.games_count != null) html += '<span class="pill">' + esc(sum.games_count) + " games</span>";
    else if (latest.games) html += '<span class="pill">' + esc(latest.games) + " games</span>";
    html += "</div></div>";
    if (sum && sum.games) html += gameCards(sum.games);
    html += '<div class="links">';
    html += '<a class="text-link" href="#picks">Picks <span>›</span></a>';
    html += '<a class="text-link" href="#goals">Goals <span>›</span></a>';
    html += '<a class="text-link" href="' + viewerUrl("reports/nhl/" + latest.file) + '">Full report <span>›</span></a>';
    html += '<a class="text-link" href="#archive">Archive <span>›</span></a>';
    html += "</div>";
    var reports = (state.index.reports || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (reports.length > 1) {
      html += '<div class="section-h"><h2>Past reports</h2></div><div class="list">';
      html += reports.map(function (r) {
        return '<a class="row" href="' + viewerUrl("reports/nhl/" + r.file) + '"><div class="row-main"><b>' +
          esc(r.title || r.date) + "</b><span>" + esc(r.date) + "</span></div><span class=\"chev\">›</span></a>";
      }).join("") + "</div>";
    }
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

  function fold(id, name, meta, rightTop, rightBot, body) {
    return '<article class="fold' + (state.open[id] ? " open" : "") + '">' +
      '<button type="button" class="fold-btn" data-open="' + esc(id) + '" aria-expanded="' + !!state.open[id] + '">' +
      '<div><div class="fold-name">' + esc(name) + '</div><div class="fold-meta">' + meta + "</div></div>" +
      '<div class="fold-right"><b>' + esc(rightTop || "") + "</b><span>" + esc(rightBot || "") + "</span></div>" +
      "</button><div class=\"fold-body\">" + body + "</div></article>";
  }

  function renderPicks() {
    var sum = state.summary;
    if (!sum) return '<div class="empty">Picks load with the latest report.</div>';
    var html = '<div class="slate-head"><h1>Picks</h1><p class="slate-sub">SOG 2+ and 1+ from tonight’s report.</p></div>';
    function group(title, line, list) {
      var block = '<div class="section-h"><h2>' + title + "</h2></div>";
      if (!list || !list.length) {
        return block + '<div class="empty">No ' + title + " picks were listed for this slate.</div>";
      }
      block += '<div class="stack">';
      list.forEach(function (p, i) {
        var id = "sog-" + line + "-" + i;
        var meta = abbr(p.team) + " vs " + abbr(p.opp) + (p.line ? " · " + esc(p.line) : "");
        var body = kv([
          ["vs Opp", p.vs_opp],
          ["DvP", p.dvp],
          ["HOF grade", p.grade],
          ["L10", p.l10],
          ["Tier", p.tier],
          ["Fair", p.fair],
          ["Time", p.time_ct ? p.time_ct + " CT" : ""]
        ]);
        if (p.why) body += '<div class="detail-block"><p>' + esc(p.why) + "</p></div>";
        block += fold(id, p.player, meta, p.model_pct, p.price, body);
      });
      return block + "</div>";
    }
    html += group("2+ SOG", "2plus", sum.sog_2plus || []);
    html += group("1+ SOG", "1plus", sum.sog_1plus || []);
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "sec-sog-picks") + '">Full report</a>';
    return html;
  }

  function sectionHtml(sec) {
    var html = '<div class="detail-block"><h3>' + esc(sec.title) + "</h3>";
    if (sec.notes) sec.notes.forEach(function (n) { html += "<p>" + esc(n) + "</p>"; });
    if (sec.stats) html += kv(sec.stats.map(function (s) { return [s.label, s.value]; }));
    if (sec.lines) sec.lines.forEach(function (n) { html += "<p>" + esc(n) + "</p>"; });
    if (sec.overlaps) {
      sec.overlaps.forEach(function (o) {
        html += '<div class="overlap"><b>' + esc(o.spot) + "</b> · " + esc(o.player) + " · goalie " + esc(o.goalie) + "</div>";
      });
    }
    if (sec.pick) {
      html += '<p class="why-pick"><b>Why pick</b></p><ul>' + sec.pick.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    }
    if (sec.fade) {
      html += '<p class="why-fade"><b>Why fade</b></p><ul>' + sec.fade.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    }
    return html + "</div>";
  }

  function renderGoals() {
    var sum = state.summary;
    if (!sum || !sum.scorers || !sum.scorers.length) return '<div class="empty">No goal cards were parsed from this report.</div>';
    var html = '<div class="slate-head"><h1>Goals</h1><p class="slate-sub">Scouting cards from tonight’s report.</p></div><div class="stack">';
    sum.scorers.forEach(function (p, i) {
      var id = p.id || ("goal-" + i);
      var meta = abbr(p.team) + " vs " + abbr(p.opp) + (p.p1_pct ? " · 1P " + esc(p.p1_pct) : "");
      var body = kv([
        ["Goal %", p.model_pct],
        ["1P %", p.p1_pct],
        ["Price", p.price],
        ["vs Opp", p.vs_opp],
        ["DvP", p.dvp],
        ["HOF", p.hof],
        ["L10", p.l10],
        ["SOG 2+", p.sog2],
        ["Score", p.score]
      ]);
      if (p.why) body += '<div class="detail-block"><p>' + esc(p.why) + "</p></div>";
      if (p.sections) p.sections.forEach(function (sec) { body += sectionHtml(sec); });
      html += fold(id, p.player, meta, p.model_pct, p.price, body);
    });
    html += "</div>";
    var latest = latestReport();
    if (latest) html += '<a class="full-btn secondary" href="' + viewerUrl("reports/nhl/" + latest.file, "cat-goal-opps-players") + '">Full report</a>';
    return html;
  }

  function renderGames() {
    var sum = state.summary;
    if (!sum || !sum.games) return '<div class="empty">Games load with the latest report.</div>';
    return '<div class="slate-head"><h1>Games</h1><p class="slate-sub">Tonight’s slate.</p></div>' + gameCards(sum.games);
  }

  function renderGame(key) {
    var games = (state.summary && state.summary.games) || [];
    var g = games.filter(function (x) { return x.id === "game-" + key || x.id === key; })[0];
    if (!g) return '<div class="empty">That game is not on this slate.</div>';
    var html = '<a class="ghost-btn" href="#games" style="display:inline-flex;align-items:center;text-decoration:none;margin-bottom:12px">Back to games</a>';
    html += '<section class="game-hero"><div class="slate-sub">' + esc(g.time_ct || "") + (g.green ? " · Green" : "") + "</div>";
    html += '<div class="scoreboard"><div>' + abbr(g.away) + '<div class="big">' + esc(g.proj_away || "—") +
      '</div></div><div class="vs">proj</div><div>' + abbr(g.home) + '<div class="big">' + esc(g.proj_home || "—") +
      "</div></div></div>";
    if (g.pick && g.win_pct) html += '<p class="slate-sub">Pick ' + esc(g.pick) + " · " + esc(g.win_pct) + "</p>";
    if (g.proj_total) html += '<p class="slate-sub">Projected total ' + esc(g.proj_total) + "</p>";
    if (g.p1_o05) html += '<p class="slate-sub">1st period O0.5 ' + esc(g.p1_o05) + (g.p1_o15 ? " · O1.5 " + esc(g.p1_o15) : "") + "</p>";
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
    return '<div class="slate-head"><h1>Archive</h1><p class="slate-sub">Older reports stay available here.</p></div><div class="list">' +
      items.map(function (item) {
        return '<a class="row" href="' + item.href + '"><div class="row-main"><b>' + esc(item.title) +
          "</b><span>" + esc(item.sub) + '</span></div><span class="chev">›</span></a>';
      }).join("") + "</div>";
  }

  function render() {
    var rt = route();
    var tab = rt.tab;
    if (tab !== "home" && tab !== "picks" && tab !== "goals" && tab !== "games" && tab !== "archive") tab = "home";
    setTabs(rt.game ? "games" : tab);
    var html = "";
    if (rt.game) html = renderGame(rt.game);
    else if (tab === "picks") html = renderPicks();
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
    if (!pulling) return;
    if (e.touches[0].clientY - startY > 56) {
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
