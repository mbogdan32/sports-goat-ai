(function () {
  "use strict";

  var params = new URLSearchParams(location.search);
  var src = params.get("src") || "";
  var hash = (location.hash || "").replace(/^#/, "");
  var frame = document.getElementById("report-frame");
  var status = document.getElementById("viewer-status");
  var heading = document.getElementById("viewer-heading");
  var sub = document.getElementById("viewer-sub");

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
  sub.textContent = src.indexOf("/nhl/") !== -1 ? "NHL report" : "Archive report";

  frame.addEventListener("load", function () {
    status.hidden = true;
    frame.hidden = false;
    try {
      var doc = frame.contentDocument;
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

  frame.src = src + (hash ? "#" + hash : "");
})();
