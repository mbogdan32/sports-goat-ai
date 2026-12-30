/* Sports GOAT ai service worker: cache the app shell and recent reports. */
var SHELL_CACHE = "goat-shell-v1";
var REPORT_CACHE = "goat-reports-v1";
var SHELL = [
  "./",
  "./index.html",
  "./viewer.html",
  "./archive.html",
  "./css/app.css",
  "./js/pwa.js",
  "./js/home.js",
  "./js/viewer.js",
  "./manifest.webmanifest",
  "./logo.jpg",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-192-maskable.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  "./reports/nhl/index.json",
  "./reports/nfl.html"
];

function isReportRequest(url) {
  return /\/reports\/.+\.html$/.test(url.pathname) || /\/reports\/nhl\/index\.json$/.test(url.pathname);
}

function cacheLatestReports(cache) {
  return fetch("./reports/nhl/index.json", { cache: "no-store" })
    .then(function (res) { return res.ok ? res.json() : { reports: [] }; })
    .then(function (index) {
      var reports = (index.reports || []).slice().sort(function (a, b) {
        return a.date < b.date ? 1 : -1;
      }).slice(0, 7);
      return Promise.all(reports.map(function (r) {
        var path = "./reports/nhl/" + r.file;
        return fetch(path).then(function (res) {
          if (res.ok) return cache.put(path, res);
        }).catch(function () {});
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

  if (isReportRequest(url) || url.pathname.endsWith("/reports/nhl/index.json")) {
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
