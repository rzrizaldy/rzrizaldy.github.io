/* Knowledge metro: articulated 3-car train with Vignelli/Mini Metro transit physics. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var section = document.getElementById("thread");
  var subway = section && section.querySelector(".subway");
  if (!subway) return;

  var svg = subway.querySelector(".sw-map");
  var route = svg && svg.querySelector("#sw-route");
  var trace = svg && svg.querySelector(".sw-trace");
  var train = svg && svg.querySelector(".sw-train");
  var card = subway.querySelector(".sw-card");
  if (!svg || !route || !trace || !train || !card) return;

  var cars = Array.prototype.slice.call(train.querySelectorAll(".sw-car"));
  var stations = Array.prototype.slice.call(svg.querySelectorAll(".sw-st"));
  var items = Array.prototype.slice.call(section.querySelectorAll(".dot"));

  var CAR_SPACING = 78;
  var BOGIE_HALF = 18;
  var CAR_ANCHOR = 32;
  var HOLD_FRAC = 0.34;

  var STATION_SLUGS = [
    "itb",
    "lazada",
    "consultative-insight",
    "data-scientist",
    "ecoflow",
    "cmu",
    "ura",
    "vitamin-bob",
    "next"
  ];

  var LINE_META = {
    geo: { name: "Geospatial", color: "var(--teal)", hex: "#189D9C", entry: 2 },
    tel: { name: "Telco & Market", color: "var(--red)", hex: "#E0374A", entry: 1 },
    mea: { name: "Measurement", color: "#FFFFFF", hex: "#FFFFFF", entry: 0 },
    ai:  { name: "AI & Agents", color: "var(--plum)", hex: "#9A8A94", entry: 3 },
    pol: { name: "Policy & Health", color: "#8FA3B8", hex: "#8FA3B8", entry: 5 }
  };

  var HEX_TO_KEY = {
    "#189D9C": "geo",
    "#E0374A": "tel",
    "#FFFFFF": "mea",
    "#9A8A94": "ai",
    "#8FA3B8": "pol"
  };

  /* Major interchange transfer sweeps: upcoming route leg & next line color */
  var INTERCHANGES = {
    3: { d: "M980 700 L1260 700", color: "#189D9C" },
    5: { d: "M1260 420 L1540 420", color: "#8FA3B8" },
    6: { d: "M1540 420 L1820 700", color: "#8FA3B8" },
    7: { d: "M1820 700 L1820 140", color: "#189D9C" }
  };

  var mqSmall = window.matchMedia("(max-width: 900px)");
  var mqRM = window.matchMedia("(prefers-reduced-motion: reduce)");

  var total = route.getTotalLength();
  var stopLen = [];
  var startPt = { x: 140, y: 980 };
  var endPt = { x: 1820, y: 140 };
  var startDir = { x: 0.70710678, y: -0.70710678 };
  var endDir = { x: 0, y: -1 };

  var lineMap = {};
  var legendMap = {};
  var couplers = [];
  var transferPath = null;
  var transferHead = null;
  var pulseLayer = null;
  var cardInner = null;

  var active = -1;
  var mode = "";
  var isVisible = true;
  var currentPos = 0;
  var targetPos = 0;
  var scrollInTransit = false;
  var rafId = 0;
  var lastTime = 0;
  var scrollQueued = false;
  var cardTimer = 0;
  var cardRendered = false;
  var doorTimer = 0;
  var transferActiveIdx = -1;
  var stationImgMissing = {};
  var stationImagesWarmed = false;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  /* Asymmetric metro traction S-curve: smooth ease-in departure, cruise, gentle ease-out braking */
  function tractionEase(u) {
    var t = clamp(u, 0, 1);
    var w = t + 0.16 * t * (1 - t);
    return w * w * w * (w * (6 * w - 15) + 10);
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, String(attrs[k]));
      });
    }
    return node;
  }

  function setupDom() {
    /* 1. Headlight directional linear gradient in <defs> */
    var defs = svg.querySelector("defs");
    if (!defs) {
      defs = svgEl("defs");
      svg.insertBefore(defs, svg.firstChild);
    }
    var grad = svgEl("linearGradient", {
      id: "sw-headlight-grad",
      x1: "0%",
      y1: "50%",
      x2: "100%",
      y2: "50%"
    });
    grad.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#FFFFFF", "stop-opacity": "0.36" }));
    grad.appendChild(svgEl("stop", { offset: "52%", "stop-color": "#FFFFFF", "stop-opacity": "0.12" }));
    grad.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#FFFFFF", "stop-opacity": "0" }));
    defs.appendChild(grad);

    /* 2. Progressive 5-line base + energized live overlays */
    var baseLines = Array.prototype.slice.call(svg.querySelectorAll(".sw-line"));
    baseLines.forEach(function (base) {
      var stroke = (base.getAttribute("stroke") || "").trim().toUpperCase();
      var key = HEX_TO_KEY[stroke];
      if (!key) return;
      base.classList.add("sw-line-base");
      base.setAttribute("data-line-key", key);

      var live = base.cloneNode(false);
      live.setAttribute("class", "sw-line sw-line-live");
      live.setAttribute("data-line-key", key);
      svg.insertBefore(live, route);

      var len = live.getTotalLength();
      live.style.strokeDasharray = len.toFixed(1) + " " + len.toFixed(1);
      live.style.strokeDashoffset = len.toFixed(1);

      lineMap[key] = {
        key: key,
        base: base,
        live: live,
        len: len,
        powered: false,
        surgeTimer: 0
      };
    });

    /* 3. Legend items mapped to knowledge lines */
    var legendItems = Array.prototype.slice.call(subway.querySelectorAll(".sw-legend li"));
    legendItems.forEach(function (li) {
      var c = (li.style.getPropertyValue("--c") || "").trim().toUpperCase();
      var key = HEX_TO_KEY[c];
      if (!key) return;
      li.setAttribute("data-line-key", key);
      legendMap[key] = li;
    });

    /* 4. Transfer sweep overlay & station pulse layer beneath stations */
    var firstStation = stations[0] || train;
    transferPath = svgEl("path", { class: "sw-transfer", "aria-hidden": "true" });
    transferHead = svgEl("path", { class: "sw-transfer-head", "aria-hidden": "true" });
    pulseLayer = svgEl("g", { class: "sw-pulses", "aria-hidden": "true" });
    svg.insertBefore(transferPath, firstStation);
    svg.insertBefore(transferHead, firstStation);
    svg.insertBefore(pulseLayer, firstStation);

    /* 5. Secondary dashed outer ring on under-construction terminus (Next) */
    var planned = svg.querySelector(".sw-st.planned");
    if (planned) {
      var pCircle = planned.querySelector("circle");
      if (pCircle) {
        var outer = svgEl("circle", {
          class: "sw-planned-outer",
          cx: pCircle.getAttribute("cx"),
          cy: pCircle.getAttribute("cy"),
          r: String((+pCircle.getAttribute("r") || 30) + 11)
        });
        planned.insertBefore(outer, pCircle);
      }
    }

    /* 6. Articulated couplers between cars + crisp forward headlight cone on lead car */
    if (cars.length > 1) {
      for (var cIdx = 0; cIdx < cars.length - 1; cIdx++) {
        var cp = svgEl("line", { class: "sw-coupler" });
        train.insertBefore(cp, cars[0]);
        couplers.push(cp);
      }
    }
    if (cars[0]) {
      var beam = svgEl("polygon", {
        class: "sw-headlight",
        points: "34,-7 128,-24 128,24 34,7",
        fill: "url(#sw-headlight-grad)"
      });
      cars[0].insertBefore(beam, cars[0].firstChild);
      cars[0].appendChild(svgEl("rect", {
        class: "sw-lamp",
        x: "32",
        y: "-8",
        width: "3",
        height: "16",
        rx: "1"
      }));
    }

    /* 7. Inner crossfade wrapper inside .sw-card */
    cardInner = document.createElement("div");
    cardInner.className = "sw-card-inner";
    card.innerHTML = "";
    card.appendChild(cardInner);
  }

  /* Measure exact station distances and endpoint tangents along #sw-route */
  function measure() {
    total = route.getTotalLength();
    var p0 = route.getPointAtLength(0);
    var p1 = route.getPointAtLength(Math.min(4, total));
    var d0 = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    startPt = { x: p0.x, y: p0.y };
    startDir = { x: (p1.x - p0.x) / d0, y: (p1.y - p0.y) / d0 };

    var pE0 = route.getPointAtLength(Math.max(0, total - 4));
    var pE1 = route.getPointAtLength(total);
    var dE = Math.hypot(pE1.x - pE0.x, pE1.y - pE0.y) || 1;
    endPt = { x: pE1.x, y: pE1.y };
    endDir = { x: (pE1.x - pE0.x) / dE, y: (pE1.y - pE0.y) / dE };

    var samples = 1800;
    var pts = [];
    for (var i = 0; i <= samples; i++) {
      var l = (total * i) / samples;
      var pt = route.getPointAtLength(l);
      pts.push({ l: l, x: pt.x, y: pt.y });
    }

    stopLen = stations.map(function (st) {
      var x = +st.dataset.x;
      var y = +st.dataset.y;
      var best = 0;
      var bd = Infinity;
      for (var j = 0; j < pts.length; j++) {
        var dx = pts[j].x - x;
        var dy = pts[j].y - y;
        var dist = dx * dx + dy * dy;
        if (dist < bd) {
          bd = dist;
          best = pts[j].l;
        }
      }
      /* Local sub-unit refinement */
      var lo = Math.max(0, best - 2.5);
      var hi = Math.min(total, best + 2.5);
      for (var r = lo; r <= hi; r += 0.15) {
        var rp = route.getPointAtLength(r);
        var rdx = rp.x - x;
        var rdy = rp.y - y;
        var rdist = rdx * rdx + rdy * rdy;
        if (rdist < bd) {
          bd = rdist;
          best = r;
        }
      }
      return best;
    });

    trace.style.strokeDasharray = total.toFixed(1) + " " + total.toFixed(1);
  }

  function sampleRoute(l) {
    if (l < 0) {
      return {
        x: startPt.x + startDir.x * l,
        y: startPt.y + startDir.y * l
      };
    }
    if (l > total) {
      var extra = l - total;
      return {
        x: endPt.x + endDir.x * extra,
        y: endPt.y + endDir.y * extra
      };
    }
    return route.getPointAtLength(l);
  }

  /* Dual-bogie sampling for smooth articulated pivoting around 45/90/135 deg bends */
  function placeTrain(pos) {
    var poses = [];
    for (var k = 0; k < cars.length; k++) {
      var l = pos - k * CAR_SPACING;
      var rearBogie = sampleRoute(l - BOGIE_HALF);
      var frontBogie = sampleRoute(l + BOGIE_HALF);
      var cx = (rearBogie.x + frontBogie.x) * 0.5;
      var cy = (rearBogie.y + frontBogie.y) * 0.5;
      var rad = Math.atan2(frontBogie.y - rearBogie.y, frontBogie.x - rearBogie.x);
      var deg = rad * (180 / Math.PI);

      cars[k].setAttribute(
        "transform",
        "translate(" + cx.toFixed(1) + " " + cy.toFixed(1) + ") rotate(" + deg.toFixed(2) + ")"
      );
      poses.push({ x: cx, y: cy, cos: Math.cos(rad), sin: Math.sin(rad) });
    }

    for (var c = 0; c < couplers.length; c++) {
      var lead = poses[c];
      var trail = poses[c + 1];
      var x1 = lead.x - lead.cos * CAR_ANCHOR;
      var y1 = lead.y - lead.sin * CAR_ANCHOR;
      var x2 = trail.x + trail.cos * CAR_ANCHOR;
      var y2 = trail.y + trail.sin * CAR_ANCHOR;
      couplers[c].setAttribute("x1", x1.toFixed(1));
      couplers[c].setAttribute("y1", y1.toFixed(1));
      couplers[c].setAttribute("x2", x2.toFixed(1));
      couplers[c].setAttribute("y2", y2.toFixed(1));
    }
  }

  /* Lazy background warm-up of station posters once #thread nears view */
  function warmStationImages() {
    if (stationImagesWarmed || mode !== "on") return;
    stationImagesWarmed = true;
    STATION_SLUGS.forEach(function (slug) {
      if (!slug || stationImgMissing[slug]) return;
      var probe = new Image();
      probe.decoding = "async";
      probe.onerror = function () {
        stationImgMissing[slug] = true;
        var liveImg = cardInner && cardInner.querySelector('.sw-card-media[data-slug="' + slug + '"]');
        if (liveImg && liveImg.parentNode) {
          liveImg.parentNode.removeChild(liveImg);
        }
      };
      probe.src = "assets/gen/stations/" + slug + ".webp";
    });
  }

  /* 120ms pure opacity crossfade inside rock-steady .sw-card frame */
  function buildCardBodyHtml(i) {
    var it = items[i];
    if (!it) return "";
    var when = it.querySelectorAll(".when span");
    var h = it.querySelector("h3");
    var p = it.querySelector("p");
    var a = it.querySelector(".body a");
    var lines = (stations[i].dataset.lines || "").split(" ").filter(Boolean);

    var html =
      '<span class="meta">' + when[0].textContent + " · " + when[1].textContent + "</span>" +
      "<h3>" + h.innerHTML + "</h3><p>" + p.innerHTML + "</p>";
    if (lines.length) {
      html += '<div class="lines">' + lines.map(function (k) {
        return '<span style="--c:' + LINE_META[k].color + '">' + LINE_META[k].name + "</span>";
      }).join("") + "</div>";
    }
    if (a) {
      html += '<a href="' + a.getAttribute("href") + '" tabindex="-1">' + a.textContent + "</a>";
    }
    return html;
  }

  function renderCardInner(i) {
    var bodyHtml = buildCardBodyHtml(i);
    if (!bodyHtml) return false;

    cardInner.innerHTML = "";
    var slug = STATION_SLUGS[i] || "";
    if (slug && !stationImgMissing[slug]) {
      var img = document.createElement("img");
      img.className = "sw-card-media";
      img.setAttribute("data-slug", slug);
      img.alt = "";
      img.width = 480;
      img.height = 300;
      img.decoding = "async";
      img.addEventListener("error", function () {
        stationImgMissing[slug] = true;
        if (img.parentNode) img.parentNode.removeChild(img);
      });
      img.addEventListener("load", function () {
        if (img.naturalWidth === 0) {
          stationImgMissing[slug] = true;
          if (img.parentNode) img.parentNode.removeChild(img);
        }
      });
      img.src = "assets/gen/stations/" + slug + ".webp";
      cardInner.appendChild(img);
    }

    var body = document.createElement("div");
    body.className = "sw-card-body";
    body.innerHTML = bodyHtml;
    cardInner.appendChild(body);
    return true;
  }

  function fillCard(i, instant) {
    if (!items[i]) return;
    clearTimeout(cardTimer);
    if (instant || !cardRendered) {
      cardInner.classList.remove("is-fading");
      if (renderCardInner(i)) cardRendered = true;
      return;
    }
    cardInner.classList.add("is-fading");
    cardTimer = setTimeout(function () {
      renderCardInner(i);
      void cardInner.offsetWidth;
      cardInner.classList.remove("is-fading");
    }, 60);
  }

  /* Progressive line power-on (34% dim base -> crisp energized stroke draw-in) */
  function syncLines(stationIdx, instant) {
    Object.keys(lineMap).forEach(function (key) {
      var entry = lineMap[key];
      var shouldPower = stationIdx >= LINE_META[key].entry;
      var leg = legendMap[key];

      if (shouldPower && !entry.powered) {
        entry.powered = true;
        if (instant) {
          entry.live.style.transition = "none";
          entry.live.classList.add("is-powered");
          entry.live.style.strokeDashoffset = "0";
          void entry.live.getBoundingClientRect();
          entry.live.style.transition = "";
        } else {
          entry.live.classList.add("is-powered");
          entry.live.style.strokeDashoffset = "0";
        }
      } else if (!shouldPower && entry.powered) {
        entry.powered = false;
        entry.live.classList.remove("is-powered", "sw-line-surge");
        entry.live.style.strokeDashoffset = entry.len.toFixed(1);
      }

      if (leg) {
        leg.classList.toggle("is-powered", entry.powered);
      }
    });
  }

  function syncLegendServing(lines) {
    Object.keys(legendMap).forEach(function (key) {
      var leg = legendMap[key];
      var serving = lines.indexOf(key) !== -1;
      leg.classList.toggle("is-serving", serving);
      if (!serving) leg.classList.remove("is-surging");
    });
  }

  /* Station arrival choreography: ring pulse, serving line surge, door blink */
  function spawnStationPulse(st, strokeHex) {
    if (!pulseLayer) return;
    var cx = +st.dataset.x;
    var cy = +st.dataset.y;
    var wrap = svgEl("g", { transform: "translate(" + cx + " " + cy + ")" });
    var rect = st.querySelector("rect");
    var circle = st.querySelector("circle:not(.sw-planned-outer)");
    var shape = null;

    if (rect) {
      var w = +rect.getAttribute("width") || 52;
      var h = +rect.getAttribute("height") || 84;
      var rx = +rect.getAttribute("rx") || 26;
      shape = svgEl("rect", {
        class: "sw-pulse",
        x: String(-w / 2),
        y: String(-h / 2),
        width: String(w),
        height: String(h),
        rx: String(rx),
        stroke: strokeHex
      });
    } else if (circle) {
      var r = +circle.getAttribute("r") || 26;
      shape = svgEl("circle", {
        class: "sw-pulse",
        cx: "0",
        cy: "0",
        r: String(r),
        stroke: strokeHex
      });
    }

    if (!shape) return;
    wrap.appendChild(shape);
    pulseLayer.appendChild(wrap);

    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }
    shape.addEventListener("animationend", cleanup, { once: true });
    setTimeout(cleanup, 760);
  }

  function surgeServingLines(lines) {
    lines.forEach(function (key) {
      var entry = lineMap[key];
      if (entry && entry.powered) {
        clearTimeout(entry.surgeTimer);
        entry.live.classList.remove("sw-line-surge");
        void entry.live.getBoundingClientRect();
        entry.live.classList.add("sw-line-surge");
        entry.surgeTimer = setTimeout(function () {
          entry.live.classList.remove("sw-line-surge");
        }, 560);
      }
      var leg = legendMap[key];
      if (leg) {
        leg.classList.remove("is-surging");
        void leg.offsetWidth;
        leg.classList.add("is-surging");
      }
    });
  }

  function blinkDoors() {
    clearTimeout(doorTimer);
    train.classList.remove("doors-open");
    void train.getBoundingClientRect();
    train.classList.add("doors-open");
    doorTimer = setTimeout(function () {
      train.classList.remove("doors-open");
    }, 760);
  }

  /* Interchange transfer sweep along upcoming leg */
  function clearTransfer() {
    if (transferActiveIdx === -1) return;
    transferActiveIdx = -1;
    transferPath.classList.remove("is-sweeping");
    transferPath.classList.add("is-fading");
    transferHead.style.opacity = "0";
  }

  function triggerTransfer(stationIdx) {
    var cfg = INTERCHANGES[stationIdx];
    if (!cfg) {
      clearTransfer();
      return;
    }
    transferActiveIdx = stationIdx;
    transferPath.setAttribute("d", cfg.d);
    transferPath.setAttribute("stroke", cfg.color);
    transferHead.setAttribute("d", cfg.d);

    var segLen = transferPath.getTotalLength();
    transferPath.classList.remove("is-sweeping", "is-fading");
    transferPath.style.strokeDasharray = segLen.toFixed(1) + " " + segLen.toFixed(1);
    transferPath.style.strokeDashoffset = segLen.toFixed(1);

    transferHead.style.transition = "none";
    transferHead.style.strokeDasharray = "68 " + (segLen + 90).toFixed(1);
    transferHead.style.strokeDashoffset = "68";
    transferHead.style.opacity = "0.95";

    void transferPath.getBoundingClientRect();

    transferPath.classList.add("is-sweeping");
    transferPath.style.strokeDashoffset = "0";
    transferHead.style.transition =
      "stroke-dashoffset 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease 360ms";
    transferHead.style.strokeDashoffset = (-segLen).toFixed(1);
    transferHead.style.opacity = "0";
  }

  function setActive(i, instant) {
    if (i === active) return;
    var prev = active;
    active = i;

    stations.forEach(function (st, k) {
      st.classList.toggle("lit", k <= i);
      st.classList.toggle("here", k === i);
    });

    var lines = (stations[i].dataset.lines || "").split(" ").filter(Boolean);
    syncLines(i, instant);
    syncLegendServing(lines);
    fillCard(i, instant);

    if (!instant && prev !== -1) {
      var pulseColor = (lines.length && LINE_META[lines[lines.length - 1]])
        ? LINE_META[lines[lines.length - 1]].hex
        : "#189D9C";
      spawnStationPulse(stations[i], pulseColor);
      surgeServingLines(lines);
      blinkDoors();
      triggerTransfer(i);
    } else if (INTERCHANGES[i]) {
      triggerTransfer(i);
    } else {
      clearTransfer();
    }
  }

  function stationForPos(pos) {
    var lastIdx = stopLen.length - 1;
    if (lastIdx <= 0) return 0;
    if (pos >= stopLen[lastIdx] - 18) return lastIdx;
    for (var s = 0; s < lastIdx; s++) {
      if (pos <= stopLen[s + 1] + 0.01) {
        var span = Math.max(1, stopLen[s + 1] - stopLen[s]);
        var frac = (pos - stopLen[s]) / span;
        return frac > 0.90 ? s + 1 : s;
      }
    }
    return lastIdx;
  }

  function computeScrollTarget() {
    var r = subway.getBoundingClientRect();
    var vh = window.innerHeight;
    var p = clamp(-r.top / Math.max(1, r.height - vh), 0, 1);
    var n = stopLen.length - 1;
    var s = p * n;
    var seg = Math.min(n - 1, Math.floor(s));
    var f = s - seg;
    var e = f < HOLD_FRAC ? 0 : tractionEase((f - HOLD_FRAC) / (1 - HOLD_FRAC));
    var pos = stopLen[seg] + (stopLen[seg + 1] - stopLen[seg]) * e;
    if (p >= 1) {
      pos = stopLen[n];
      e = 0;
    }
    scrollInTransit = p > 0 && p < 1 && e > 0.015 && e < 0.985;
    return pos;
  }

  function renderFrame(pos, moving, instant) {
    trace.style.strokeDashoffset = Math.max(0, total - pos).toFixed(1);
    placeTrain(pos);
    train.classList.toggle("is-moving", moving);
    setActive(stationForPos(pos), instant);
  }

  function tick(now) {
    rafId = 0;
    if (mode !== "on" || !isVisible || document.hidden) return;

    var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    var diff = targetPos - currentPos;
    if (Math.abs(diff) > 680) {
      currentPos = targetPos;
    } else if (Math.abs(diff) <= 0.3) {
      currentPos = targetPos;
    } else {
      currentPos += diff * (1 - Math.exp(-18 * dt));
    }

    var stillGliding = Math.abs(targetPos - currentPos) > 0.3;
    renderFrame(currentPos, stillGliding || scrollInTransit, false);

    if (stillGliding) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastTime = 0;
    }
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = 0;
  }

  function syncFromScroll(snap) {
    if (mode !== "on") return;
    targetPos = computeScrollTarget();
    if (snap) {
      stopLoop();
      currentPos = targetPos;
      renderFrame(currentPos, scrollInTransit, active === -1);
      return;
    }
    if (!isVisible || document.hidden) return;
    if (Math.abs(targetPos - currentPos) <= 0.3) {
      currentPos = targetPos;
      renderFrame(currentPos, scrollInTransit, false);
      return;
    }
    if (!rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  function updatePauseState() {
    var paused = !isVisible || document.hidden || mode !== "on";
    subway.classList.toggle("is-paused", paused);
    if (paused) {
      stopLoop();
    } else if (mode === "on") {
      syncFromScroll(false);
    }
  }

  function setMode() {
    var next = mqSmall.matches ? "off" : (mqRM.matches ? "static" : "on");
    if (next === mode) return;
    mode = next;
    section.classList.toggle("subway-on", mode === "on");
    section.classList.toggle("subway-static", mode === "static");

    if (mode === "static") {
      stopLoop();
      clearTransfer();
      trace.style.strokeDashoffset = "0";
      stations.forEach(function (st) {
        st.classList.add("lit");
        st.classList.remove("here");
      });
      Object.keys(lineMap).forEach(function (key) {
        lineMap[key].powered = true;
        lineMap[key].live.classList.add("is-powered");
        lineMap[key].live.style.strokeDashoffset = "0";
      });
    } else if (mode === "off") {
      stopLoop();
      clearTransfer();
    } else if (mode === "on") {
      active = -1;
      cardRendered = false;
      Object.keys(lineMap).forEach(function (key) {
        lineMap[key].powered = false;
        lineMap[key].live.classList.remove("is-powered", "sw-line-surge");
        lineMap[key].live.style.strokeDashoffset = lineMap[key].len.toFixed(1);
      });
      measure();
      syncFromScroll(true);
    }
    updatePauseState();
  }

  function onScroll() {
    if (mode !== "on" || !isVisible || document.hidden) return;
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(function () {
      scrollQueued = false;
      syncFromScroll(false);
    });
  }

  function onResize() {
    if (mode !== "on") return;
    measure();
    syncFromScroll(true);
  }

  setupDom();
  measure();
  setMode();

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        isVisible = entry.isIntersecting;
      });
      if (isVisible) warmStationImages();
      updatePauseState();
    }, { rootMargin: "240px 0px" });
    io.observe(subway);
  }

  document.addEventListener("visibilitychange", updatePauseState);
  [mqSmall, mqRM].forEach(function (mq) {
    if (mq.addEventListener) mq.addEventListener("change", setMode);
    else mq.addListener(setMode);
  });
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
})();
