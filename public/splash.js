(function () {
  var fill = document.getElementById("progressFill");
  var txt = document.getElementById("statusText");
  var pctEl = document.getElementById("statusPct");
  var root = document.getElementById("splashRoot");
  var currentPct = 12;

  window.__setSplash = function (pct, status) {
    var next = Math.max(currentPct, Math.min(100, Math.round(Number(pct) || 0)));
    currentPct = next;
    if (fill) fill.style.width = next + "%";
    if (pctEl) pctEl.textContent = next + "%";
    if (txt && typeof status === "string" && status.length > 0) {
      txt.textContent = status;
    }
  };

  window.__finishSplash = function () {
    window.__setSplash(100, "Готово");
    if (root) root.classList.add("closing");
  };

  var bootTimer = setInterval(function () {
    if (currentPct >= 34) {
      clearInterval(bootTimer);
      return;
    }
    currentPct += 2;
    if (fill) fill.style.width = currentPct + "%";
    if (pctEl) pctEl.textContent = currentPct + "%";
  }, 120);
})();
