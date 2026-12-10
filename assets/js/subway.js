/* Day Knowledge Metro: Vignelli 1972 NYC subway diagram with articulated 3-car
 * stainless-steel train, switching front route bullet, sliding doors, and
 * 35%->100% progressive line saturation. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var section = document.getElementById("thread");
  var subway = section && section.querySelector(".subway");
  if (!subway) return;

  var svg = subway.querySelector(".sw-map");
  var linesGroup = svg && svg.querySelector(".sw-lines");
  var route = svg && svg.querySelector("#sw-route");
  var train = svg && svg.querySelector(".sw-train");
  var card = subway.querySelector(".sw-card");
  if (!svg || !linesGroup || !route || !train || !card) return;

  var cars = Array.prototype.slice.call(train.querySelectorAll(".sw-car"));
  var stations = Array.prototype.slice.call(svg.querySelectorAll(".sw-st"));
  var items = Array.prototype.slice.call(section.querySelectorAll(".dot"));
  var frontBulletGroup = train.querySelector(".sw-front-bullet");
  var frontBulletCircle = frontBulletGroup && frontBulletGroup.querySelector("circle");
  var frontBulletText = frontBulletGroup && frontBulletGroup.querySelector("text");

  var CAR_SPACING = 42;
  var BOGIE_HALF = 10;
  var CAR_ANCHOR = 18;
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
    geo: { letter: "G", name: "Geospatial", hex: "#00933C", entry: 2 },
    tel: { letter: "C", name: "Consumer Insight", hex: "#FF6319", entry: 1 },
    it:  { letter: "I", name: "Information Technology", hex: "#0039A6", entry: 0 },
    mea: { letter: "E", name: "Econometrics & Optimization", hex: "#996633", entry: 5 },
    ai:  { letter: "A", name: "AI & Agents", hex: "#B933AD", entry: 3 },
    pol: { letter: "P", name: "Public Sector", hex: "#EE352E", entry: 5 }
  };

  var mqSmall = window.matchMedia("(max-width: 900px)");
  var mqRM = window.matchMedia("(prefers-reduced-motion: reduce)");

  var total = route.getTotalLength();
  var stopLen = [];
  var startPt = { x: 100, y: 816 };
  var endPt = { x: 1140, y: 154 };
  var startDir = { x: 0.70710678, y: -0.70710678 };
  var endDir = { x: 0, y: -1 };

  var lineMap = {};
  var legendMap = {};
  var bulletsByLine = {};
  var extByLine = {};
  var couplers = [];
  var pulseLayer = null;
  var cardInner = null;

  var active = -1;
  var currentLineKey = "";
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
  var stationImgMissing = {};
  var stationImagesWarmed = false;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  /* Smooth metro traction curve: ease-in departure, cruise, gentle ease-out docking */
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
    /* 1. 5 Knowledge Lines: 35% untravelled base + 100% saturated live overlay */
    var baseLines = Array.prototype.slice.call(linesGroup.querySelectorAll(".sw-line"));
    baseLines.forEach(function (base) {
      var key = base.getAttribute("data-line-key");
      if (!key || !LINE_META[key]) return;
      base.classList.add("sw-line-base");

      var live = base.cloneNode(false);
      live.setAttribute("class", "sw-line sw-line-live");
      live.setAttribute("data-line-key", key);
      linesGroup.insertBefore(live, route);

      var len = live.getTotalLength();
      live.style.strokeDasharray = len.toFixed(1) + " " + len.toFixed(1);
      live.style.strokeDashoffset = len.toFixed(1);

      lineMap[key] = {
        key: key,
        base: base,
        live: live,
        len: len,
        powered: false
      };
    });

    /* 2. Map route bullets & dashed extensions by line key */
    Array.prototype.slice.call(svg.querySelectorAll(".sw-bullet")).forEach(function (b) {
      var key = b.getAttribute("data-line-key");
      if (!key) return;
      if (!bulletsByLine[key]) bulletsByLine[key] = [];
      bulletsByLine[key].push(b);
    });

    Array.prototype.slice.call(svg.querySelectorAll(".sw-ext-dashed")).forEach(function (e) {
      var key = e.getAttribute("data-line-key");
      if (!key) return;
      if (!extByLine[key]) extByLine[key] = [];
      extByLine[key].push(e);
    });

    /* 3. Legend items mapped to knowledge lines */
    Array.prototype.slice.call(subway.querySelectorAll(".sw-legend li")).forEach(function (li) {
      var key = li.getAttribute("data-line-key");
      if (key && LINE_META[key]) legendMap[key] = li;
    });

    /* 4. Station pulse layer beneath stations */
    var stationsGroup = svg.querySelector(".sw-stations");
    pulseLayer = svgEl("g", { class: "sw-pulses", "aria-hidden": "true" });
    if (stationsGroup && stationsGroup.parentNode) {
      stationsGroup.parentNode.insertBefore(pulseLayer, stationsGroup);
    }

    /* 5. Articulated couplers between the 3 stainless-steel cars */
    if (cars.length > 1) {
      for (var cIdx = 0; cIdx < cars.length - 1; cIdx++) {
        var cp = svgEl("line", { class: "sw-coupler" });
        train.insertBefore(cp, cars[0]);
        couplers.push(cp);
      }
    }

    /* 6. Inner crossfade wrapper inside .sw-card */
    cardInner = document.createElement("div");
    cardInner.className = "sw-card-inner";
    card.innerHTML = "";
    card.appendChild(cardInner);
  }

  /* Measure exact station distances along #sw-route */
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

  /* Current active line key for the front-car route bullet */
  function lineForPos(pos) {
    if (stopLen.length < 9) return "it";
    if (pos < stopLen[1] - 4) return "it";
    if (pos < stopLen[4] - 4) return "tel";
    if (pos < stopLen[6] + 6) return "geo";
    if (pos < stopLen[7] + 6) return "pol";
    return "geo";
  }

  function updateFrontBullet(lineKey) {
    if (!frontBulletCircle || !frontBulletText || lineKey === currentLineKey) return;
    var meta = LINE_META[lineKey];
    if (!meta) return;
    currentLineKey = lineKey;
    frontBulletCircle.setAttribute("fill", meta.hex);
    frontBulletText.textContent = meta.letter;
  }

  /* Dual-bogie placement for smooth cornering around 45/90 deg bends */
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

      /* Keep lead car route bullet upright regardless of heading angle */
      if (k === 0 && frontBulletGroup) {
        frontBulletGroup.setAttribute(
          "transform",
          "translate(9 0) rotate(" + (-deg).toFixed(2) + ")"
        );
      }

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

    updateFrontBullet(lineForPos(pos));
  }

  /* Lazy warm-up of station posters once #thread nears view */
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

  /* Black NYC platform countdown card (120ms crossfade, zero layout shift) */
  function buildCardBodyHtml(i) {
    var it = items[i];
    if (!it) return "";
    var when = it.querySelectorAll(".when span");
    var h = it.querySelector("h3");
    var p = it.querySelector("p");
    var a = it.querySelector(".body a");
    var lines = (stations[i].dataset.lines || "").split(" ").filter(Boolean);

    var bulletsHtml = "";
    if (lines.length) {
      bulletsHtml = '<span class="sw-card-bullets">' + lines.map(function (k) {
        var m = LINE_META[k];
        if (!m) return "";
        return '<span class="sw-card-bul" style="--c:' + m.hex + '">' + m.letter + "</span>";
      }).join("") + "</span>";
    }

    var html =
      '<div class="sw-card-head">' +
        bulletsHtml +
        '<span class="meta">' + when[0].textContent + " · " + when[1].textContent + "</span>" +
      "</div>" +
      '<div class="sw-card-title">' + h.innerHTML + "</div>" +
      "<p>" + p.innerHTML + "</p>";

    if (a) {
      html += '<a class="sw-card-cta" href="' + a.getAttribute("href") + '" tabindex="-1">' + a.textContent + "</a>";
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

  /* Progressive 35% -> 100% line saturation + route bullet activation */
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
        entry.live.classList.remove("is-powered");
        entry.live.style.strokeDashoffset = entry.len.toFixed(1);
      }

      if (bulletsByLine[key]) {
        bulletsByLine[key].forEach(function (b) {
          b.classList.toggle("is-powered", entry.powered);
        });
      }

      if (extByLine[key]) {
        extByLine[key].forEach(function (e) {
          e.classList.toggle("is-powered", entry.powered);
        });
      }

      if (leg) {
        leg.classList.toggle("is-powered", entry.powered);
      }
    });
  }

  function syncLegendServing(lines) {
    Object.keys(legendMap).forEach(function (key) {
      legendMap[key].classList.toggle("is-serving", lines.indexOf(key) !== -1);
    });
  }

  /* Crisp Vignelli station arrival ring pulse */
  function spawnStationPulse(st, strokeHex) {
    if (!pulseLayer) return;
    var rect = st.querySelector("rect");
    var circle = st.querySelector("circle");
    var cx = +st.dataset.x;
    var cy = +st.dataset.y;
    var shape = null;

    if (rect) {
      var rx0 = +rect.getAttribute("x") || 0;
      var ry0 = +rect.getAttribute("y") || 0;
      var w = +rect.getAttribute("width") || 16;
      var h = +rect.getAttribute("height") || 28;
      var rx = +rect.getAttribute("rx") || 8;
      cx = rx0 + w / 2;
      cy = ry0 + h / 2;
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
      cx = +circle.getAttribute("cx") || cx;
      cy = +circle.getAttribute("cy") || cy;
      var r = +circle.getAttribute("r") || 9;
      shape = svgEl("circle", {
        class: "sw-pulse",
        cx: "0",
        cy: "0",
        r: String(r),
        stroke: strokeHex
      });
    }

    if (!shape) return;
    var wrap = svgEl("g", { transform: "translate(" + cx + " " + cy + ")" });
    wrap.appendChild(shape);
    pulseLayer.appendChild(wrap);

    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }
    shape.addEventListener("animationend", cleanup, { once: true });
    setTimeout(cleanup, 700);
  }

  /* Sliding NYC subway doors open cleanly on station dock, then close */
  function cycleDoors() {
    clearTimeout(doorTimer);
    train.classList.add("doors-open");
    doorTimer = setTimeout(function () {
      train.classList.remove("doors-open");
    }, 820);
  }

  function closeDoors() {
    clearTimeout(doorTimer);
    train.classList.remove("doors-open");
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
        : "#00933C";
      spawnStationPulse(stations[i], pulseColor);
      cycleDoors();
    }
  }

  function stationForPos(pos) {
    var lastIdx = stopLen.length - 1;
    if (lastIdx <= 0) return 0;
    if (pos >= stopLen[lastIdx] - 12) return lastIdx;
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
    placeTrain(pos);
    if (moving) closeDoors();
    train.classList.toggle("is-moving", moving);
    setActive(stationForPos(pos), instant);
  }

  function tick(now) {
    rafId = 0;
    if (mode !== "on" || !isVisible || document.hidden) return;

    var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    var diff = targetPos - currentPos;
    if (Math.abs(diff) > 540) {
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
      /* If train just finished gliding to a docked station, open doors cleanly */
      if (!scrollInTransit) {
        cycleDoors();
      }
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
      closeDoors();
      stations.forEach(function (st) {
        st.classList.add("lit");
        st.classList.remove("here");
      });
      Object.keys(lineMap).forEach(function (key) {
        lineMap[key].powered = true;
        lineMap[key].live.classList.add("is-powered");
        lineMap[key].live.style.strokeDashoffset = "0";
        if (bulletsByLine[key]) {
          bulletsByLine[key].forEach(function (b) { b.classList.add("is-powered"); });
        }
        if (extByLine[key]) {
          extByLine[key].forEach(function (e) { e.classList.add("is-powered"); });
        }
      });
    } else if (mode === "off") {
      stopLoop();
      closeDoors();
    } else if (mode === "on") {
      active = -1;
      currentLineKey = "";
      cardRendered = false;
      Object.keys(lineMap).forEach(function (key) {
        lineMap[key].powered = false;
        lineMap[key].live.classList.remove("is-powered");
        lineMap[key].live.style.strokeDashoffset = lineMap[key].len.toFixed(1);
        if (bulletsByLine[key]) {
          bulletsByLine[key].forEach(function (b) { b.classList.remove("is-powered"); });
        }
        if (extByLine[key]) {
          extByLine[key].forEach(function (e) { e.classList.remove("is-powered"); });
        }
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
