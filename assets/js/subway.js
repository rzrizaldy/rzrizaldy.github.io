/* Knowledge metro: a train rides the CV route as you scroll, stopping at each station. */
(function () {
  "use strict";
  var section = document.getElementById("thread");
  var subway = section && section.querySelector(".subway");
  if (!subway) return;

  var svg = subway.querySelector(".sw-map");
  var route = svg.querySelector("#sw-route");
  var trace = svg.querySelector(".sw-trace");
  var train = svg.querySelector(".sw-train");
  var cars = Array.prototype.slice.call(train.querySelectorAll(".sw-car"));
  var stations = Array.prototype.slice.call(svg.querySelectorAll(".sw-st"));
  var card = subway.querySelector(".sw-card");
  var items = Array.prototype.slice.call(section.querySelectorAll(".dot"));
  var LINES = {
    geo: ["Geospatial", "var(--teal)"],
    tel: ["Telco & Market", "var(--red)"],
    mea: ["Measurement", "#FFFFFF"],
    ai: ["AI & Agents", "var(--plum)"],
    pol: ["Policy & Health", "#8FA3B8"]
  };

  var mqSmall = window.matchMedia("(max-width: 900px)");
  var mqRM = window.matchMedia("(prefers-reduced-motion: reduce)");
  var total = route.getTotalLength();
  var stopLen = [];
  var active = -1, mode = "";

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function smooth(t) { return t * t * (3 - 2 * t); }

  /* Where along the route each station sits. */
  function measure() {
    var samples = 900, pts = [];
    for (var i = 0; i <= samples; i++) {
      var l = total * i / samples, p = route.getPointAtLength(l);
      pts.push({ l: l, x: p.x, y: p.y });
    }
    stopLen = stations.map(function (st) {
      var x = +st.dataset.x, y = +st.dataset.y, best = 0, bd = Infinity;
      pts.forEach(function (p) {
        var d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bd) { bd = d; best = p.l; }
      });
      return best;
    });
    trace.style.strokeDasharray = total + " " + total;
  }

  function fillCard(i) {
    var it = items[i]; if (!it) return;
    var when = it.querySelectorAll(".when span");
    var h = it.querySelector("h3"), p = it.querySelector("p"), a = it.querySelector(".body a");
    var lines = (stations[i].dataset.lines || "").split(" ").filter(Boolean);
    var html = '<span class="meta">' + when[0].textContent + " · " + when[1].textContent + "</span>" +
      "<h3>" + h.innerHTML + "</h3><p>" + p.innerHTML + "</p>";
    if (lines.length) {
      html += '<div class="lines">' + lines.map(function (k) {
        return '<span style="--c:' + LINES[k][1] + '">' + LINES[k][0] + "</span>";
      }).join("") + "</div>";
    }
    if (a) html += '<a href="' + a.getAttribute("href") + '">' + a.textContent + "</a>";
    card.innerHTML = html;
    card.classList.remove("swap"); void card.offsetWidth; card.classList.add("swap");
  }

  function placeTrain(pos) {
    cars.forEach(function (car, k) {
      var l = clamp(pos - k * 76, 0, total);
      var a = route.getPointAtLength(Math.max(0, l - 2)), b = route.getPointAtLength(Math.min(total, l + 2));
      var p = route.getPointAtLength(l);
      var ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      car.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ") rotate(" + ang.toFixed(1) + ")");
    });
  }

  function setActive(i) {
    if (i === active) return;
    active = i;
    stations.forEach(function (st, k) {
      st.classList.toggle("lit", k <= i);
      st.classList.toggle("here", k === i);
    });
    fillCard(i);
  }

  function step() {
    if (mode !== "on") return;
    var r = subway.getBoundingClientRect(), vh = window.innerHeight;
    var p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
    var n = stopLen.length - 1, s = p * n, seg = Math.min(n - 1, Math.floor(s)), f = s - seg;
    var hold = 0.38, e = f < hold ? 0 : smooth((f - hold) / (1 - hold));
    var pos = stopLen[seg] + (stopLen[seg + 1] - stopLen[seg]) * e;
    if (p >= 1) pos = stopLen[n];
    trace.style.strokeDashoffset = (total - pos).toFixed(1);
    placeTrain(pos);
    setActive(e > 0.92 ? seg + 1 : seg);
  }

  function setMode() {
    var next = mqSmall.matches ? "off" : (mqRM.matches ? "static" : "on");
    if (next === mode) return;
    mode = next;
    section.classList.toggle("subway-on", mode === "on");
    section.classList.toggle("subway-static", mode === "static");
    if (mode === "static") {
      trace.style.strokeDashoffset = "0";
      stations.forEach(function (st) { st.classList.add("lit"); st.classList.remove("here"); });
    }
    if (mode === "on") { active = -1; measure(); step(); }
  }

  var queued = false;
  function onScroll() {
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; step(); });
  }

  measure();
  setMode();
  [mqSmall, mqRM].forEach(function (mq) {
    if (mq.addEventListener) mq.addEventListener("change", setMode); else mq.addListener(setMode);
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
})();
