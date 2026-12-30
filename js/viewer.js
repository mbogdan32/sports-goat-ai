(function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  var src = params.get("src") || "";
  var hash = (location.hash || "").replace(/^#/, "");
  var frame = document.getElementById("report-frame");
  var status = document.getElementById("viewer-status");
  var heading = document.getElementById("viewer-heading");
  var sub = document.getElementById("viewer-sub");

  function theme() {
    return document.documentElement.getAttribute("data-theme") || localStorage.getItem("goat_theme") || "dark";
  }

  function applyTheme(next) {
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("goat_theme", next); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#f5f6f8" : "#101418");
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.textContent = next === "light" ? "Dark" : "Light";
    paintReport();
  }

  function paintReport() {
    try {
      var doc = frame.contentDocument;
      if (!doc) return;
      doc.documentElement.setAttribute("data-goat-theme", theme());
      if (!doc.getElementById("goat-report-theme")) {
        var link = doc.createElement("link");
        link.id = "goat-report-theme";
        link.rel = "stylesheet";
        link.href = new URL("css/report-theme.css", location.href).href;
        doc.head.appendChild(link);
        var fonts = doc.createElement("link");
        fonts.rel = "stylesheet";
        fonts.href = new URL("css/fonts.css", location.href).href;
        doc.head.appendChild(fonts);
      }
    } catch (err) {}
  }

  function allowed(path) {
    if (!path || path.indexOf("://") !== -1 || path.charAt(0) === "/" || path.indexOf("..") !== -1) return false;
    return /^reports\/[A-Za-z0-9._\/-]+\.html$/.test(path);
  }

  function fail(msg) {
    status.hidden = false;
    status.textContent = msg;
    frame.hidden = true;
  }

  if (!allowed(src)) {
    fail("That report link is not valid.");
    return;
  }

  heading.textContent = src.split("/").pop().replace(/\.html$/, "");
  sub.textContent = src.indexOf("/nhl/") !== -1 ? "Full NHL report" : "Archive report";
  var download = document.getElementById("download-report");
  if (download) {
    var nhlDate = src.match(/reports\/nhl\/(\d{4}-\d{2}-\d{2})\.html$/);
    var file = src.split("/").pop();
    download.href = src + "?download=1";
    download.setAttribute("download", nhlDate ? "NHL_report_" + nhlDate[1] + ".html" : (file === "nfl.html" ? "NFL_report.html" : file));
    download.hidden = false;
  }

  frame.addEventListener("load", function () {
    status.hidden = true;
    frame.hidden = false;
    try {
      var doc = frame.contentDocument;
      paintReport();
      if (doc && doc.title) heading.textContent = doc.title.replace(/\s+[—-]\s+Shaded Report$/, "");
      if (doc) {
        doc.querySelectorAll('a[href="../index.html"], a[href="../../index.html"], a[href="./"], a[href="../"]').forEach(function (a) {
          a.setAttribute("target", "_parent");
        });
      }
      if (hash && doc) {
        var target = doc.getElementById(hash);
        if (target) {
          var cur = target;
          while (cur) {
            if (cur.tagName === "DETAILS") cur.open = true;
            cur = cur.parentElement;
          }
          target.scrollIntoView({ block: "start" });
        }
      }
    } catch (err) {}
  });

  var toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      applyTheme(theme() === "light" ? "dark" : "light");
    });
  }
  applyTheme(theme());
  frame.src = src + (hash ? "#" + hash : "");
})();
