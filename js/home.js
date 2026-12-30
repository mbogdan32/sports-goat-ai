(function () {
  "use strict";

  var state = {
    sport: "nhl",
    nhl: null
  };

  var els = {
    sports: document.getElementById("sports"),
    hero: document.getElementById("hero"),
    past: document.getElementById("past-list"),
    archive: document.getElementById("archive-list"),
    status: document.getElementById("status")
  };

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function parseDate(iso) {
    return new Date(iso + "T12:00:00");
  }

  function longDate(iso) {
    return parseDate(iso).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  function shortMonth(iso) {
    return parseDate(iso).toLocaleDateString(undefined, { month: "short" });
  }

  function dayNum(iso) {
    return String(parseDate(iso).getDate());
  }

  function viewerUrl(src, hash) {
    var url = "viewer.html?src=" + encodeURIComponent(src);
    if (hash) url += "#" + hash.replace(/^#/, "");
    return url;
  }

  function sortedReports(index) {
    return (index.reports || []).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    });
  }

  function renderSports() {
    var sports = [
      { id: "nhl", label: "NHL", ready: true },
      { id: "nba", label: "NBA", ready: false },
      { id: "nfl", label: "NFL", ready: true }
    ];
    els.sports.innerHTML = sports.map(function (s) {
      return '<button type="button" class="sport-btn" role="tab" data-sport="' + s.id + '" aria-selected="' +
        (state.sport === s.id) + '"' + (s.ready ? "" : ' title="Coming soon"') + ">" + s.label + "</button>";
    }).join("");
  }

  function renderNhl() {
    var reports = sortedReports(state.nhl || { reports: [] });
    if (!reports.length) {
      els.hero.innerHTML = '<div class="empty">No NHL reports yet. Drop a daily HTML file in with the add-report script.</div>';
      els.past.innerHTML = "";
      return;
    }
    var latest = reports[0];
    var src = "reports/nhl/" + latest.file;
    els.hero.innerHTML =
      '<div class="hero-kicker">Latest NHL report</div>' +
      "<h1>" + esc(longDate(latest.date)) + "</h1>" +
      '<p class="hero-sub">' + esc(latest.title || "NHL picks") +
      (latest.games ? " · " + esc(latest.games) + " games" : "") + "</p>" +
      '<a class="primary-btn" href="' + viewerUrl(src) + '">Open report</a>' +
      '<div class="quick">' +
      '<a class="chip" href="' + viewerUrl(src, "sec-sog-picks") + '">SOG picks</a>' +
      '<a class="chip" href="' + viewerUrl(src, "sec-goal-opps") + '">Goal opportunities</a>' +
      '<a class="chip" href="' + viewerUrl(src, "sec-games") + '">Game cards</a>' +
      '<a class="chip" href="' + viewerUrl(src, "cat-1p") + '">1st period</a>' +
      "</div>";

    els.past.innerHTML = reports.map(function (r, i) {
      return '<a class="row-link" href="' + viewerUrl("reports/nhl/" + r.file) + '">' +
        '<div class="row-date"><b>' + esc(dayNum(r.date)) + "</b><span>" + esc(shortMonth(r.date)) + "</span></div>" +
        '<div class="row-main"><b>' + esc(r.title || ("NHL report " + r.date)) + "</b><span>" + esc(r.date) +
        (r.games ? " · " + esc(r.games) + " games" : "") + "</span></div>" +
        (i === 0 ? '<span class="badge">Latest</span>' : '<span class="chev" aria-hidden="true">›</span>') +
        "</a>";
    }).join("");
  }

  function renderNfl() {
    els.hero.innerHTML =
      '<div class="hero-kicker">NFL archive</div>' +
      "<h1>Week 12 Thursday Night</h1>" +
      '<p class="hero-sub">The existing NFL model report stays available while daily NFL uploads are added later.</p>' +
      '<a class="primary-btn" href="' + viewerUrl("reports/nfl.html") + '">Open NFL report</a>';
    els.past.innerHTML =
      '<a class="row-link" href="' + viewerUrl("reports/nfl.html") + '">' +
      '<div class="row-date"><b>26</b><span>Nov</span></div>' +
      '<div class="row-main"><b>NFL Week 12 Thursday Night</b><span>2026-11-26</span></div>' +
      '<span class="chev" aria-hidden="true">›</span></a>';
  }

  function renderNba() {
    els.hero.innerHTML =
      '<div class="hero-kicker">NBA</div>' +
      "<h1>Coming soon</h1>" +
      '<p class="hero-sub">The sport switch is ready for NBA reports. NHL is live today.</p>' +
      '<div class="soon">NBA daily reports will land here the same way as NHL: one HTML file plus one index entry.</div>';
    els.past.innerHTML = "";
  }

  function renderArchive() {
    var items = [
      { href: "reports/goals.html", title: "Goal scorer picks", sub: "November NHL model page" },
      { href: "reports/goals-record.html", title: "Goal scorer record", sub: "Graded nights through Nov 24" },
      { href: "reports/sog.html", title: "Shots on goal", sub: "November NHL model page" },
      { href: "reports/games.html", title: "Game model", sub: "November NHL model page" },
      { href: "reports/record.html", title: "Games record", sub: "NHL game predictor record" },
      { href: "reports/nfl.html", title: "NFL Week 12 report", sub: "Thursday Night, Nov 26" },
      { href: "archive.html", title: "Full archive", sub: "Old reports and model data" }
    ];
    els.archive.innerHTML = items.map(function (item) {
      var href = item.href === "archive.html" ? item.href : viewerUrl(item.href);
      return '<a class="row-link" href="' + href + '">' +
        '<div class="row-main"><b>' + esc(item.title) + "</b><span>" + esc(item.sub) + "</span></div>" +
        '<span class="chev" aria-hidden="true">›</span></a>';
    }).join("");
  }

  function render() {
    renderSports();
    if (state.sport === "nfl") renderNfl();
    else if (state.sport === "nba") renderNba();
    else renderNhl();
    renderArchive();
  }

  els.sports.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-sport]");
    if (!btn) return;
    state.sport = btn.getAttribute("data-sport");
    render();
  });

  fetch("reports/nhl/index.json", { cache: "no-store" })
    .then(function (r) {
      if (!r.ok) throw new Error("index " + r.status);
      return r.json();
    })
    .then(function (data) {
      state.nhl = data;
      if (els.status) els.status.hidden = true;
      render();
    })
    .catch(function () {
      if (els.status) {
        els.status.hidden = false;
        els.status.textContent = "Could not load the NHL report list. Check your connection and refresh.";
      }
      renderSports();
      renderArchive();
    });
})();
