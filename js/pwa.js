(function () {
  "use strict";

  if (location.pathname.endsWith("/sports-goat-ai")) {
    location.replace(location.pathname + "/" + location.search + location.hash);
    return;
  }

  var deferredPrompt = null;

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function installButtons() {
    return Array.prototype.slice.call(document.querySelectorAll("[data-install]"));
  }

  function setInstallVisible(show) {
    installButtons().forEach(function (btn) {
      btn.hidden = !show;
    });
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (!isStandalone()) setInstallVisible(true);
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    setInstallVisible(false);
  });

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-install]");
    if (!btn) return;
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () {
        deferredPrompt = null;
        setInstallVisible(false);
      });
      return;
    }
    var hint = document.getElementById("install-hint");
    if (hint) hint.hidden = false;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(function () {});
    });
  }

  if (isStandalone()) setInstallVisible(false);
})();
