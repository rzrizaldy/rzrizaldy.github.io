(function () {
  "use strict";

  var list = document.getElementById("dots");
  var linesBox = document.getElementById("lines");
  if (!list || !linesBox) return;

  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  var fill = list.querySelector(".rail-fill");
  var bg = list.querySelector(".rail-bg");
  var items = Array.prototype.slice.call(list.querySelectorAll(".dot"));
  var trunk = linesBox.querySelector(".trunk");
  var lineRows = Array.prototype.slice.call(linesBox.querySelectorAll(".line"));

  function layoutRails() {
    var first = items[0].querySelector(".pin i");
    var lt = list.getBoundingClientRect().top;
    var top = first.getBoundingClientRect().top - lt + 8;
    var bottom = list.getBoundingClientRect().height;
    [bg, fill].forEach(function (el) {
      el.style.top = top + "px";
      el.style.height = (bottom - top) + "px";
      el.style.bottom = "auto";
    });
    var merge = list.querySelector("[data-merge] .pin i").getBoundingClientRect().top - lt + 8;
    var m = ((merge - top) / (bottom - top) * 100).toFixed(1);
    fill.style.background =
      "linear-gradient(to bottom, #E0374A 0%, #E0374A " + m +
      "%, #189D9C " + m + "%, #E4E4E4 calc(" + m + "% + 40px), #E4E4E4 100%)";
    var lastRow = lineRows[lineRows.length - 1];
    trunk.style.height = (lastRow.offsetTop + 20) + "px";
  }

  function stepScroll() {
    var vh = window.innerHeight;
    var mark = vh * 0.62;
    var fr = fill.getBoundingClientRect();
    var fh = parseFloat(fill.style.height) || 1;
    var p = RM ? 1 : clamp((mark - fr.top) / fh, 0, 1);
    fill.style.transform = "scaleY(" + p.toFixed(4) + ")";

    items.forEach(function (it) {
      var y = it.querySelector(".pin i").getBoundingClientRect().top;
      it.classList.toggle("on", RM || y < mark + 4);
    });

    var lr = linesBox.getBoundingClientRect();
    var th = parseFloat(trunk.style.height) || 1;
    var tp = RM ? 1 : clamp((mark - lr.top) / th, 0, 1);
    trunk.style.transform = "scaleY(" + tp.toFixed(4) + ")";

    lineRows.forEach(function (row) {
      var r = row.getBoundingClientRect();
      var lp = RM ? 1 : clamp((mark - r.top) / (vh * 0.35), 0, 1);
      row.style.setProperty("--p", lp.toFixed(3));
      var path = row.querySelector(".branch path");
      path.style.strokeDasharray = "1";
      path.style.strokeDashoffset = (1 - clamp(lp * 3, 0, 1)).toFixed(3);
    });
  }

  var pending = false;
  function scheduleScroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      stepScroll();
    });
  }

  function onRelayout() {
    layoutRails();
    scheduleScroll();
  }

  window.addEventListener("scroll", scheduleScroll, { passive: true });
  window.addEventListener("resize", onRelayout, { passive: true });
  window.addEventListener("load", onRelayout);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(onRelayout);
  }

  layoutRails();
  stepScroll();
})();
