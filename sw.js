/* Sports GOAT ai service worker: cache the app shell and recent reports. */
var SHELL_CACHE = "goat-shell-v9";
var REPORT_CACHE = "goat-reports-v9";
var SHELL = [
  "./",
  "./index.html",
  "./viewer.html",
  "./archive.html",
  "./css/app.css",
  "./css/fonts.css",
  "./css/report-theme.css",
  "./js/pwa.js",
  "./js/app.js",
  "./js/viewer.js",
  "./fonts/inter.woff2",
  "./manifest.webmanifest",
  "./logo.jpg",
  "./logo-glass.png",
  "./assets/brand/logo.png",
  "./assets/brand/logo.svg",
  "./assets/brand/logo-48.png",
  "./assets/brand/logo-96.png",
  "./assets/brand/logo-144.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-192-maskable.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  "./reports/nhl/index.json",
  "./reports/nhl/2026-12-30.json",
  "./reports/nfl.html"
];

function isReportRequest(url) {
  return /\/reports\/.+\.(html|json)$/.test(url.pathname);
}

function cachePath(cache, path) {
  return fetch(path).then(function (res) {
    if (res.ok) return cache.put(path, res);
  }).catch(function () {});
}

function collectHeadshots(summary) {
  var paths = [];
  function add(item) {
    if (item && item.headshot) paths.push("./" + item.headshot.replace(/^\.\//, ""));
  }
  ["sog_1plus", "sog_2plus", "scorers"].forEach(function (key) {
    (summary[key] || []).forEach(add);
  });
  (summary.games || []).forEach(function (g) {
    (g.goalies || []).forEach(add);
  });
  return paths;
}

function cacheLatestReports(cache) {
  var teams = ["ANA","BOS","BUF","CGY","CAR","CHI","COL","CBJ","DAL","DET","EDM","FLA","LAK","MIN","MTL","NSH","NJD","NYI","NYR","OTT","PHI","PIT","SJS","SEA","STL","TBL","TOR","UTA","VAN","VGK","WSH","WPG"];
  var logoJobs = [];
  teams.forEach(function (team) {
    logoJobs.push(cachePath(cache, "./assets/logos/" + team + "_light.svg"));
    logoJobs.push(cachePath(cache, "./assets/logos/" + team + "_dark.svg"));
  });
  return Promise.all(logoJobs).then(function () {
    return fetch("./reports/nhl/index.json", { cache: "no-store" });
  }).then(function (res) { return res.ok ? res.json() : { reports: [] }; })
    .then(function (index) {
      var reports = (index.reports || []).slice().sort(function (a, b) {
        return a.date < b.date ? 1 : -1;
      }).slice(0, 7);
      return Promise.all(reports.map(function (r) {
        var summaryPath = "./reports/nhl/" + (r.summary || r.date + ".json");
        return cachePath(cache, "./reports/nhl/" + r.file).then(function () {
          return fetch(summaryPath).then(function (res) {
            if (!res.ok) return;
            return res.json().then(function (summary) {
              return cache.put(summaryPath, new Response(JSON.stringify(summary), { headers: { "Content-Type": "application/json" } })).then(function () {
                return Promise.all(collectHeadshots(summary).map(function (path) { return cachePath(cache, path); }));
              });
            });
          }).catch(function () {});
        });
      }));
    })
    .catch(function () {});
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== SHELL_CACHE && key !== REPORT_CACHE;
      }).map(function (key) { return caches.delete(key); }));
    }).then(function () {
      return caches.open(REPORT_CACHE).then(cacheLatestReports);
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.get("download") === "1") return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(SHELL_CACHE).then(function (cache) { cache.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("./index.html");
        });
      })
    );
    return;
  }

  if (isReportRequest(url)) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(REPORT_CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req);
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok) {
          var copy = res.clone();
          caches.open(SHELL_CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
