/* Sports GOAT ai service worker: cache the app shell and recent reports. */
var SHELL_CACHE = "goat-shell-v2";
var REPORT_CACHE = "goat-reports-v2";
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
  "./fonts/barlow-condensed-600.woff2",
  "./fonts/barlow-condensed-700.woff2",
  "./fonts/barlow-condensed-800.woff2",
  "./fonts/manrope.woff2",
  "./manifest.webmanifest",
  "./logo.jpg",
  "./logo-mark.png",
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

function cacheLatestReports(cache) {
  return fetch("./reports/nhl/index.json", { cache: "no-store" })
    .then(function (res) { return res.ok ? res.json() : { reports: [] }; })
    .then(function (index) {
      var reports = (index.reports || []).slice().sort(function (a, b) {
        return a.date < b.date ? 1 : -1;
      }).slice(0, 7);
      return Promise.all(reports.map(function (r) {
        var jobs = ["./reports/nhl/" + r.file];
        if (r.summary) jobs.push("./reports/nhl/" + r.summary);
        else jobs.push("./reports/nhl/" + r.date + ".json");
        return Promise.all(jobs.map(function (path) {
          return fetch(path).then(function (res) {
            if (res.ok) return cache.put(path, res);
          }).catch(function () {});
        }));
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
