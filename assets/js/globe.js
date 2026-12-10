(function () {
  "use strict";

  var box = document.getElementById("globe");
  if (!box) return;

  var rmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var RM = rmQuery.matches;
  var D2R = Math.PI / 180;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeInOutQuint(t) {
    return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
  }

  function hexToRgb(hex) {
    var h = hex.replace("#", "");
    return parseInt(h.slice(0, 2), 16) + "," +
      parseInt(h.slice(2, 4), 16) + "," +
      parseInt(h.slice(4, 6), 16);
  }

  var cv = box.querySelector("canvas");
  var g = cv.getContext("2d");
  var topo = box.querySelector(".topo");
  var hudEl = box.querySelector(".hud");
  var hud = box.querySelector("[data-hud]");
  var coordEl = box.querySelector("[data-coord]");
  var viewsEl = box.querySelector(".views");
  var buttons = box.querySelectorAll("[data-view]");

  /* create square-corner tactical hover tooltip */
  var tip = document.createElement("div");
  tip.className = "globe-tip";
  tip.setAttribute("role", "tooltip");
  tip.setAttribute("aria-hidden", "true");
  var tipName = document.createElement("span");
  tipName.className = "tip-name";
  var tipSub = document.createElement("span");
  tipSub.className = "tip-sub";
  var tipCoord = document.createElement("span");
  tipCoord.className = "tip-coord";
  tip.appendChild(tipName);
  tip.appendChild(tipSub);
  tip.appendChild(tipCoord);
  box.appendChild(tip);

  /* 16 candidate label anchor slots around a city node */
  var LABEL_SLOTS = [
    { dx: 14, dy: 0, align: "left", leader: false },
    { dx: -14, dy: 0, align: "right", leader: false },
    { dx: 14, dy: 22, align: "left", leader: true },
    { dx: 14, dy: -24, align: "left", leader: true },
    { dx: -14, dy: 22, align: "right", leader: true },
    { dx: -14, dy: -24, align: "right", leader: true },
    { dx: 0, dy: -32, align: "center", leader: true },
    { dx: 0, dy: 32, align: "center", leader: true },
    { dx: -12, dy: 34, align: "right", leader: true },
    { dx: 12, dy: 34, align: "left", leader: true },
    { dx: -12, dy: -34, align: "right", leader: true },
    { dx: 12, dy: -34, align: "left", leader: true },
    { dx: 26, dy: 38, align: "left", leader: true },
    { dx: -26, dy: -38, align: "right", leader: true },
    { dx: 26, dy: -38, align: "left", leader: true },
    { dx: -26, dy: 38, align: "right", leader: true }
  ];

  var nodes = [
    { n: "BANDUNG", s: "ITB · 2014", lat: -6.91, lon: 107.61, c: "#E0374A" },
    { n: "JAKARTA", s: "LAZADA · TELKOMSEL", lat: -6.21, lon: 106.85, c: "#E0374A" },
    { n: "SINGAPORE", s: "SINGTEL · ECOFLOW", lat: 1.35, lon: 103.82, c: "#E0374A" },
    { n: "PITTSBURGH", s: "CMU · URA", lat: 40.44, lon: -80.0, c: "#189D9C" },
    { n: "SEOUL", s: "WORLD BANK · WINNER", lat: 37.57, lon: 126.98, c: "#FFFFFF" }
  ];
  nodes.forEach(function (n) { n.rgb = hexToRgb(n.c); });

  var arcs = [[0, 1], [1, 2], [1, 3], [3, 4]];

  var views = {
    pgh: { lat: 40.44, lon: -80.0, k: 16, hud: "PITTSBURGH · THREE RIVERS" },
    route: { lat: 62, lon: -170, k: 1, hud: "JAKARTA → PITTSBURGH" },
    java: { lat: -6.6, lon: 107.2, k: 9, hud: "BANDUNG · JAKARTA" },
    globe: { lat: 18, lon: 40, k: 0.95, hud: "EVERY DOT" }
  };

  var tour = ["pgh", "route", "java", "globe"];
  var tourI = 0;
  var tourDwell = 0;
  var touring = !RM;
  var view = "pgh";

  var cam = { lat: 40.44, lon: -80.0, k: 16 };
  var flight = null;

  var dots = [];
  var java = [];
  var W = 0;
  var H = 0;
  var dpr = 1;
  var hudObstacle = null;
  var viewsObstacle = null;

  var drag = null;
  var visible = true;
  var topoA = 1;
  var lastHud = 0;
  var rafId = 0;
  var last = performance.now();
  var initialized = false;

  /* hover & tooltip state */
  var screenNodes = [];
  var hoveredIdx = -1;
  var pointerPos = null;
  var activeTipRect = null;

  function vec(q) {
    var cp = Math.cos(q.lat * D2R);
    return [
      cp * Math.cos(q.lon * D2R),
      cp * Math.sin(q.lon * D2R),
      Math.sin(q.lat * D2R)
    ];
  }

  function angDist(a, b) {
    var c = Math.sin(a.lat * D2R) * Math.sin(b.lat * D2R) +
      Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.cos((a.lon - b.lon) * D2R);
    return Math.acos(clamp(c, -1, 1)) / D2R;
  }

  function slerpVec(a, b, w, t) {
    if (w < 1e-4) {
      return {
        lat: Math.atan2(a[2], Math.hypot(a[0], a[1])) / D2R,
        lon: Math.atan2(a[1], a[0]) / D2R
      };
    }
    var s = Math.sin(w);
    var f1 = Math.sin((1 - t) * w) / s;
    var f2 = Math.sin(t * w) / s;
    var x = f1 * a[0] + f2 * b[0];
    var y = f1 * a[1] + f2 * b[1];
    var z = f1 * a[2] + f2 * b[2];
    return {
      lat: Math.atan2(z, Math.hypot(x, y)) / D2R,
      lon: Math.atan2(y, x) / D2R
    };
  }

  /* precompute great-circle samples for all 4 arcs */
  var ARC_STEPS = 80;
  var arcGeom = arcs.map(function (pr) {
    var A = nodes[pr[0]];
    var B = nodes[pr[1]];
    var va = vec(A);
    var vb = vec(B);
    var w = Math.acos(clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1));
    var samples = [];
    for (var s = 0; s <= ARC_STEPS; s++) {
      var t = s / ARC_STEPS;
      var m = slerpVec(va, vb, w, t);
      samples.push({
        lat: m.lat,
        lon: m.lon,
        sinT: Math.sin(Math.PI * t)
      });
    }
    return {
      aIdx: pr[0],
      bIdx: pr[1],
      A: A,
      B: B,
      spanDeg: w / D2R,
      samples: samples
    };
  });

  function fmt(x, p, n) {
    return Math.abs(x).toFixed(2) + "° " + (x >= 0 ? p : n);
  }

  function updateHudCoords(force) {
    var now = performance.now();
    if (!force && now - lastHud < 160) return;
    lastHud = now;
    var lon = ((cam.lon + 540) % 360) - 180;
    coordEl.textContent = fmt(cam.lat, "N", "S") + "  " + fmt(lon, "E", "W") + "  · ZOOM " + cam.k.toFixed(1) + "x";
  }

  function updateTopo() {
    var distPgh = angDist(cam, views.pgh);
    var zoomFade = smoothstep(5.5, 13.5, cam.k);
    var distFade = 1 - smoothstep(1.2, 5.5, distPgh);
    topoA = zoomFade * distFade;
    topo.style.opacity = topoA.toFixed(3);
    if (!RM && topoA > 0.005 && topoA < 0.999) {
      var sc = 1 + (1 - topoA) * 0.04;
      topo.style.transform = "scale(" + sc.toFixed(4) + ")";
    } else {
      topo.style.transform = "";
    }
  }

  function startFlight(toView) {
    var from = { lat: cam.lat, lon: cam.lon, k: cam.k };
    var to = { lat: toView.lat, lon: toView.lon, k: toView.k };
    var va = vec(from);
    var vb = vec(to);
    var dot = clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1);
    var w = Math.acos(dot);
    var dist = w / D2R;
    var dk = Math.abs(Math.log(to.k / from.k));

    if (RM || (dist < 0.05 && dk < 0.01)) {
      cam.lat = to.lat;
      cam.lon = to.lon;
      cam.k = to.k;
      flight = null;
      return;
    }

    var duration = clamp(0.95 + (dist / 180) * 1.45 + dk * 0.14, 0.9, 2.7);
    var baseMin = Math.min(from.k, to.k);
    var orbitK = clamp(24 / (1 + dist * 0.42), 0.9, 4.5);
    var kCruise = Math.min(baseMin, orbitK);
    if (dist > 15 && kCruise > baseMin * 0.88) {
      kCruise = Math.max(0.84, baseMin * 0.88);
    }

    var highZoomBlend = clamp((Math.max(from.k, to.k) - 1.5) / 8, 0, 1);

    flight = {
      va: va,
      vb: vb,
      w: w,
      dist: dist,
      lnFrom: Math.log(from.k),
      lnTo: Math.log(to.k),
      lnMid: Math.log(kCruise),
      dipWeight: smoothstep(2, 18, dist),
      highZoomBlend: highZoomBlend,
      elapsed: 0,
      duration: duration,
      to: to
    };
  }

  function stepFlight(dt) {
    if (!flight) return false;
    flight.elapsed += dt;
    var u = clamp(flight.elapsed / flight.duration, 0, 1);

    /* great-circle slerp along sphere with steepened ease for high-zoom pullout/dive */
    var eCubic = easeInOutCubic(u);
    var eQuint = easeInOutQuint(u);
    var posT = eCubic + (eQuint - eCubic) * flight.highZoomBlend;
    var m = slerpVec(flight.va, flight.vb, flight.w, posT);
    cam.lat = m.lat;
    cam.lon = m.lon;

    /* synchronized ballistic zoom out -> cruise -> zoom in */
    var eZoom = smoothstep(0, 1, u);
    var lnMonotonic = flight.lnFrom + (flight.lnTo - flight.lnFrom) * eZoom;
    var p = 2.4 + flight.highZoomBlend * 1.1;
    var lnBallistic = flight.lnMid +
      (flight.lnFrom - flight.lnMid) * Math.pow(1 - eZoom, p) +
      (flight.lnTo - flight.lnMid) * Math.pow(eZoom, p);
    var lnK = lnMonotonic + (lnBallistic - lnMonotonic) * flight.dipWeight;
    cam.k = Math.max(0.82, Math.exp(lnK));

    if (u >= 1) {
      cam.lat = flight.to.lat;
      cam.lon = flight.to.lon;
      cam.k = flight.to.k;
      flight = null;
      return false;
    }
    return true;
  }

  function setView(v) {
    view = v;
    var t = views[v];
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.view === v ? "true" : "false");
    });
    hud.textContent = t.hud;
    startFlight(t);
    tourDwell = 0;
    if (RM) renderStatic();
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      touring = false;
      clearHover();
      setView(b.dataset.view);
    });
  });

  function measureObstacles() {
    var br = box.getBoundingClientRect();
    if (hudEl) {
      var hr = hudEl.getBoundingClientRect();
      hudObstacle = {
        x: hr.left - br.left - 10,
        y: hr.top - br.top - 8,
        w: hr.width + 20,
        h: hr.height + 16
      };
    }
    if (viewsEl) {
      var vr = viewsEl.getBoundingClientRect();
      viewsObstacle = {
        x: vr.left - br.left - 8,
        y: vr.top - br.top - 10,
        w: vr.width + 16,
        h: vr.height + 16
      };
    }
  }

  function resize() {
    var r = box.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    measureObstacles();
    if (initialized && RM && W) renderStatic();
  }

  if (window.ResizeObserver) new ResizeObserver(resize).observe(box);
  else window.addEventListener("resize", resize);
  resize();

  function hideTip() {
    tip.classList.remove("is-open");
    tip.setAttribute("aria-hidden", "true");
    activeTipRect = null;
  }

  function clearHover() {
    if (hoveredIdx !== -1) {
      hoveredIdx = -1;
      box.classList.remove("is-hover-node");
      hideTip();
      if (RM) renderStatic();
    }
  }

  function positionTip(idx, px, py) {
    var n = nodes[idx];
    tip.style.setProperty("--tip-accent", n.c);
    tipName.textContent = n.n;
    tipSub.textContent = n.s;
    tipCoord.textContent = fmt(n.lat, "N", "S") + "  " + fmt(n.lon, "E", "W");

    var tw = tip.offsetWidth || 190;
    var th = tip.offsetHeight || 70;
    var pad = 12;
    var gap = 18;
    var maxBottom = viewsObstacle ? Math.min(H - pad, viewsObstacle.y - 8) : (H - pad);

    var tx = px + gap;
    if (tx + tw > W - pad) {
      tx = px - tw - gap;
    }
    tx = clamp(tx, pad, Math.max(pad, W - tw - pad));

    var ty = py - th * 0.5;
    if (ty + th > maxBottom) {
      ty = py - th - 14;
    }
    if (ty < pad) {
      ty = py + 16;
    }
    ty = clamp(ty, pad, Math.max(pad, maxBottom - th));

    tip.style.transform = "translate3d(" + Math.round(tx) + "px," + Math.round(ty) + "px,0)";
    tip.classList.add("is-open");
    tip.setAttribute("aria-hidden", "false");
    activeTipRect = { x: tx - 6, y: ty - 6, w: tw + 12, h: th + 12 };
  }

  function hitTestNode(mx, my) {
    var bestIdx = -1;
    var bestD = 22;
    for (var i = 0; i < screenNodes.length; i++) {
      var sn = screenNodes[i];
      if (!sn || !sn.vis) continue;
      var d = Math.hypot(mx - sn.x, my - sn.y);
      if (d <= bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  box.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return;
    drag = { x: e.clientX, y: e.clientY };
    flight = null;
    touring = false;
    clearHover();
    box.classList.add("is-dragging");
    view = "free";
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
    hud.textContent = "FREE LOOK · DRAG TO ROTATE";
    box.setPointerCapture(e.pointerId);
  });

  box.addEventListener("pointermove", function (e) {
    if (drag) {
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      drag = { x: e.clientX, y: e.clientY };
      cam.lon -= dx * 0.3 / cam.k;
      cam.lat = clamp(cam.lat + dy * 0.3 / cam.k, -80, 80);
      if (RM) renderStatic();
      return;
    }

    if (e.target.closest("button")) {
      pointerPos = null;
      clearHover();
      return;
    }

    var br = box.getBoundingClientRect();
    var mx = e.clientX - br.left;
    var my = e.clientY - br.top;
    pointerPos = { x: mx, y: my };

    var hit = hitTestNode(mx, my);
    if (hit !== hoveredIdx) {
      hoveredIdx = hit;
      if (hit !== -1) {
        box.classList.add("is-hover-node");
        positionTip(hit, screenNodes[hit].x, screenNodes[hit].y);
      } else {
        box.classList.remove("is-hover-node");
        hideTip();
      }
      if (RM) renderStatic();
    }
  });

  ["pointerup", "pointercancel"].forEach(function (t) {
    box.addEventListener(t, function () {
      drag = null;
      box.classList.remove("is-dragging");
    });
  });

  box.addEventListener("pointerleave", function () {
    pointerPos = null;
    clearHover();
  });

  function proj(lon, lat, R, lift) {
    var l = (lon - cam.lon) * D2R;
    var p = lat * D2R;
    var p0 = cam.lat * D2R;
    var cp = Math.cos(p);
    var cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cp * Math.cos(l);
    var f = R * (1 + (lift || 0));
    return {
      x: W / 2 + f * cp * Math.sin(l),
      y: H * 0.54 - f * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cp * Math.cos(l)),
      c: cosc
    };
  }

  function rectOverlapArea(a, b) {
    var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    if (ox <= 0) return 0;
    var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (oy <= 0) return 0;
    return ox * oy;
  }

  function drawGlobe(time) {
    var k = cam.k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    var R = Math.min(W, H) * 0.36 * k;
    var cx = W / 2;
    var cy = H * 0.54;
    var sphereAlpha = 1 - topoA;
    var rimFade = clamp(1 - (k - 1.4) / 2.2, 0, 1);

    /* 1. Sphere depth, terminator lighting, crisp Fresnel limb & graticule */
    if (sphereAlpha > 0.005) {
      g.save();
      g.globalAlpha = sphereAlpha;

      /* tight outer atmospheric edge strictly hugging radius R */
      if (rimFade > 0.01) {
        var atmoPad = Math.min(13, Math.max(6, R * 0.042));
        var atmo = g.createRadialGradient(cx, cy, Math.max(1, R - 1), cx, cy, R + atmoPad);
        atmo.addColorStop(0, "rgba(24,157,156," + (0.28 * rimFade).toFixed(3) + ")");
        atmo.addColorStop(0.28, "rgba(24,157,156," + (0.11 * rimFade).toFixed(3) + ")");
        atmo.addColorStop(0.65, "rgba(24,157,156," + (0.025 * rimFade).toFixed(3) + ")");
        atmo.addColorStop(1, "rgba(24,157,156,0)");
        g.fillStyle = atmo;
        g.beginPath();
        g.arc(cx, cy, R + atmoPad, 0, Math.PI * 2);
        g.fill();
      }

      /* dark matte planetary sphere with directional terminator lighting */
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip();

      var sg = g.createRadialGradient(
        cx - R * 0.36, cy - R * 0.4, R * 0.06,
        cx, cy, R * 1.04
      );
      sg.addColorStop(0, "#1f2628");
      sg.addColorStop(0.42, "#15191b");
      sg.addColorStop(0.78, "#0e1113");
      sg.addColorStop(1, "#080a0c");
      g.fillStyle = sg;
      g.fillRect(0, 0, W, H);

      /* subtle terminator shadow depth on lower-right hemisphere */
      if (rimFade > 0.01) {
        var term = g.createLinearGradient(cx - R * 0.85, cy - R * 0.85, cx + R * 0.9, cy + R * 0.9);
        term.addColorStop(0, "rgba(255,255,255,0)");
        term.addColorStop(0.58, "rgba(0,0,0,0)");
        term.addColorStop(1, "rgba(0,0,0," + (0.34 * rimFade).toFixed(3) + ")");
        g.fillStyle = term;
        g.fillRect(cx - R, cy - R, R * 2, R * 2);
      }

      /* crisp fine graticule lines fading smoothly with zoom */
      var gratFade = 1 - smoothstep(2.0, 5.5, k);
      var lo, la, q, on;
      if (gratFade > 0.01) {
        g.lineWidth = 0.75;
        for (lo = -180; lo < 180; lo += 20) {
          g.strokeStyle = lo === 0
            ? "rgba(255,255,255," + (0.1 * gratFade).toFixed(3) + ")"
            : "rgba(255,255,255," + (0.055 * gratFade).toFixed(3) + ")";
          g.beginPath();
          on = false;
          for (la = -80; la <= 80; la += 4) {
            q = proj(lo, la, R);
            if (q.c > 0) {
              if (on) g.lineTo(q.x, q.y);
              else g.moveTo(q.x, q.y);
              on = true;
            } else {
              on = false;
            }
          }
          g.stroke();
        }
        for (la = -60; la <= 60; la += 20) {
          g.strokeStyle = la === 0
            ? "rgba(255,255,255," + (0.1 * gratFade).toFixed(3) + ")"
            : "rgba(255,255,255," + (0.055 * gratFade).toFixed(3) + ")";
          g.beginPath();
          on = false;
          for (lo = -180; lo <= 180; lo += 4) {
            q = proj(lo, la, R);
            if (q.c > 0) {
              if (on) g.lineTo(q.x, q.y);
              else g.moveTo(q.x, q.y);
              on = true;
            } else {
              on = false;
            }
          }
          g.stroke();
        }
      }

      /* subtle 5-degree tactical regional grid when zoomed into Java/regional scale */
      var localGridFade = smoothstep(3.8, 6.2, k) * (1 - topoA);
      if (localGridFade > 0.02) {
        g.strokeStyle = "rgba(255,255,255," + (0.036 * localGridFade).toFixed(3) + ")";
        g.lineWidth = 0.75;
        var latMin = Math.max(-80, Math.floor((cam.lat - 20) / 5) * 5);
        var latMax = Math.min(80, Math.ceil((cam.lat + 20) / 5) * 5);
        var lonCenter = ((cam.lon + 540) % 360) - 180;
        var lonMin = Math.floor((lonCenter - 25) / 5) * 5;
        var lonMax = Math.ceil((lonCenter + 25) / 5) * 5;
        for (lo = lonMin; lo <= lonMax; lo += 5) {
          g.beginPath();
          on = false;
          for (la = latMin; la <= latMax; la += 1) {
            q = proj(lo, la, R);
            if (q.c > 0 && q.x > -20 && q.x < W + 20 && q.y > -20 && q.y < H + 20) {
              if (on) g.lineTo(q.x, q.y);
              else g.moveTo(q.x, q.y);
              on = true;
            } else {
              on = false;
            }
          }
          g.stroke();
        }
        for (la = latMin; la <= latMax; la += 5) {
          g.beginPath();
          on = false;
          for (lo = lonMin; lo <= lonMax; lo += 1) {
            q = proj(lo, la, R);
            if (q.c > 0 && q.x > -20 && q.x < W + 20 && q.y > -20 && q.y < H + 20) {
              if (on) g.lineTo(q.x, q.y);
              else g.moveTo(q.x, q.y);
              on = true;
            } else {
              on = false;
            }
          }
          g.stroke();
        }
      }

      /* landmass dot matrix (real geographic coordinates from globe-dots.json) */
      var sz = Math.min(1.45 + (k - 1) * 0.12, 2.5);
      var buckets = [[], [], [], []];
      function collectDots(list) {
        for (var i = 0; i < list.length; i++) {
          var p = proj(list[i][0], list[i][1], R);
          if (p.c <= 0.01 || p.x < -4 || p.y < -4 || p.x > W + 4 || p.y > H + 4) continue;
          buckets[Math.min(3, Math.floor(p.c * 4))].push(p);
        }
      }
      collectDots(dots);
      for (var b = 0; b < 4; b++) {
        if (!buckets[b].length) continue;
        g.fillStyle = "rgba(202,213,215," + (0.14 + b * 0.165).toFixed(3) + ")";
        g.beginPath();
        for (var j = 0; j < buckets[b].length; j++) {
          var d = buckets[b][j];
          g.rect(d.x - sz / 2, d.y - sz / 2, sz, sz);
        }
        g.fill();
      }

      /* smooth high-res Java landmass dots fade-in on regional zoom */
      var javaFade = smoothstep(2.4, 4.4, k);
      if (javaFade > 0.01 && java.length) {
        var jBuckets = [[], [], [], []];
        for (var ji = 0; ji < java.length; ji++) {
          var jp = proj(java[ji][0], java[ji][1], R);
          if (jp.c <= 0.01 || jp.x < -4 || jp.y < -4 || jp.x > W + 4 || jp.y > H + 4) continue;
          jBuckets[Math.min(3, Math.floor(jp.c * 4))].push(jp);
        }
        for (var jb = 0; jb < 4; jb++) {
          if (!jBuckets[jb].length) continue;
          g.fillStyle = "rgba(210,222,224," + ((0.16 + jb * 0.17) * javaFade).toFixed(3) + ")";
          g.beginPath();
          for (var jj = 0; jj < jBuckets[jb].length; jj++) {
            var jd = jBuckets[jb][jj];
            g.rect(jd.x - sz / 2, jd.y - sz / 2, sz, sz);
          }
          g.fill();
        }
      }

      /* razor-sharp inner Fresnel atmospheric rim along horizon */
      if (rimFade > 0.01) {
        var fresnel = g.createRadialGradient(cx, cy, R * 0.85, cx, cy, R);
        fresnel.addColorStop(0, "rgba(24,157,156,0)");
        fresnel.addColorStop(0.55, "rgba(24,157,156," + (0.055 * rimFade).toFixed(3) + ")");
        fresnel.addColorStop(0.88, "rgba(24,157,156," + (0.2 * rimFade).toFixed(3) + ")");
        fresnel.addColorStop(1, "rgba(182,235,234," + (0.42 * rimFade).toFixed(3) + ")");
        g.fillStyle = fresnel;
        g.fillRect(cx - R, cy - R, R * 2, R * 2);
      }

      g.restore(); /* end sphere clip */

      /* razor-sharp directional-lit limb stroke right on sphere edge */
      if (rimFade > 0.01) {
        var limbGrad = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
        limbGrad.addColorStop(0, "rgba(205,244,243," + (0.62 * rimFade).toFixed(3) + ")");
        limbGrad.addColorStop(0.45, "rgba(24,157,156," + (0.46 * rimFade).toFixed(3) + ")");
        limbGrad.addColorStop(1, "rgba(24,157,156," + (0.14 * rimFade).toFixed(3) + ")");
        g.strokeStyle = limbGrad;
        g.lineWidth = 1.1;
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.stroke();
      }

      g.restore();
    }

    /* 2. Great-circle flight arcs + telemetry pulses */
    g.globalAlpha = 1;
    var R2 = R * R;

    for (var ai = 0; ai < arcGeom.length; ai++) {
      var ag = arcGeom[ai];
      var hmax = Math.min(0.22, ag.spanDeg / 480) * Math.min(1, 3 / k);
      var pts = [];
      var groundPts = [];
      var drawGround = hmax > 0.025 && k < 3 && topoA < 0.85;
      var firstVis = null;
      var lastVis = null;

      for (var s = 0; s <= ARC_STEPS; s++) {
        var smp = ag.samples[s];
        var h = hmax * smp.sinT;
        var p = proj(smp.lon, smp.lat, R, h);
        var dxC = p.x - cx;
        var dyC = p.y - cy;
        /* exact 3D orthographic sphere occlusion */
        p.v = p.c >= 0 || (dxC * dxC + dyC * dyC) > R2;
        if (p.v) {
          if (!firstVis) firstVis = p;
          lastVis = p;
        }
        pts.push(p);
        if (drawGround) {
          var gp = proj(smp.lon, smp.lat, R, 0);
          gp.v = gp.c > 0.01;
          groundPts.push(gp);
        }
      }

      if (!firstVis || !lastVis || firstVis === lastVis) continue;

      /* subtle surface ground-track shadow for 3D altitude cue */
      if (drawGround) {
        g.save();
        g.strokeStyle = "rgba(255,255,255," + (0.065 * (1 - topoA)).toFixed(3) + ")";
        g.lineWidth = 0.8;
        g.setLineDash([3, 4]);
        g.beginPath();
        var go = false;
        for (var gs = 0; gs < groundPts.length; gs++) {
          var gp2 = groundPts[gs];
          if (gp2.v) {
            if (go) g.lineTo(gp2.x, gp2.y);
            else g.moveTo(gp2.x, gp2.y);
            go = true;
          } else {
            go = false;
          }
        }
        g.stroke();
        g.restore();
      }

      var arcHighlighted = hoveredIdx === ag.aIdx || hoveredIdx === ag.bIdx;
      var gr = g.createLinearGradient(firstVis.x, firstVis.y, lastVis.x, lastVis.y);
      gr.addColorStop(0, ag.A.c);
      gr.addColorStop(1, ag.B.c);

      function traceArc() {
        g.beginPath();
        var o = false;
        for (var ps = 0; ps < pts.length; ps++) {
          var pp = pts[ps];
          if (pp.v) {
            if (o) g.lineTo(pp.x, pp.y);
            else g.moveTo(pp.x, pp.y);
            o = true;
          } else {
            o = false;
          }
        }
      }

      /* tight luminous under-stroke */
      g.save();
      g.strokeStyle = gr;
      g.globalAlpha = arcHighlighted ? 0.28 : 0.16;
      g.lineWidth = arcHighlighted ? 5.2 : 4.2;
      g.lineCap = "round";
      traceArc();
      g.stroke();
      g.restore();

      /* crisp primary red->teal/white flight path */
      g.strokeStyle = gr;
      g.lineWidth = arcHighlighted ? 2.2 : 1.75;
      g.lineCap = "round";
      traceArc();
      g.stroke();

      /* sleek moving telemetry pulse + tapered heading trail */
      var tt = RM ? 0.62 : (time * 0.1 + ai * 0.27) % 1;
      var headIdx = Math.round(tt * ARC_STEPS);
      var tailLen = 9;
      for (var ts2 = tailLen; ts2 >= 1; ts2--) {
        var i0 = headIdx - ts2;
        var i1 = headIdx - ts2 + 1;
        if (i0 < 0 || i1 > ARC_STEPS) continue;
        var p0 = pts[i0];
        var p1 = pts[i1];
        if (!p0.v || !p1.v) continue;
        var frac = 1 - ts2 / (tailLen + 1);
        g.strokeStyle = "rgba(255,255,255," + (frac * frac * 0.85).toFixed(3) + ")";
        g.lineWidth = 1.2 + frac * 1.3;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
      }

      var pl = pts[headIdx];
      if (pl && pl.v) {
        g.fillStyle = "rgba(255,255,255,0.22)";
        g.beginPath();
        g.arc(pl.x, pl.y, 5.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.beginPath();
        g.arc(pl.x, pl.y, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }

    /* 3. Project nodes & update hover state dynamically */
    screenNodes = [];
    var visNodeIndices = [];
    for (var ni = 0; ni < nodes.length; ni++) {
      var n = nodes[ni];
      var np = proj(n.lon, n.lat, R);
      var isVis = np.c > 0.02 && np.x > -24 && np.x < W + 24 && np.y > -24 && np.y < H + 24;
      screenNodes[ni] = { x: np.x, y: np.y, c: np.c, vis: isVis };
      if (isVis) visNodeIndices.push(ni);
    }

    /* keep tooltip synced or hide if hovered node rotated behind horizon / moved away */
    if (hoveredIdx !== -1) {
      var hsn = screenNodes[hoveredIdx];
      var stillValid = hsn && hsn.vis &&
        (!pointerPos || Math.hypot(pointerPos.x - hsn.x, pointerPos.y - hsn.y) <= 30);
      if (stillValid) {
        positionTip(hoveredIdx, hsn.x, hsn.y);
      } else {
        hoveredIdx = -1;
        box.classList.remove("is-hover-node");
        hideTip();
      }
    }

    /* 4. Draw 5 city beacons with subtle localized city-light glow */
    for (var vi = 0; vi < visNodeIndices.length; vi++) {
      var idx = visNodeIndices[vi];
      var nd = nodes[idx];
      var sp = screenNodes[idx];
      var isHov = idx === hoveredIdx;

      /* subtle localized city-light surface glow */
      var glowR = isHov ? 22 : 15;
      var glow = g.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, glowR);
      glow.addColorStop(0, "rgba(" + nd.rgb + "," + (isHov ? "0.42" : "0.28") + ")");
      glow.addColorStop(0.38, "rgba(" + nd.rgb + "," + (isHov ? "0.14" : "0.08") + ")");
      glow.addColorStop(1, "rgba(" + nd.rgb + ",0)");
      g.fillStyle = glow;
      g.beginPath();
      g.arc(sp.x, sp.y, glowR, 0, Math.PI * 2);
      g.fill();

      /* refined expanding pulse ring (static in reduced motion) */
      var ph = RM ? 0.38 : (time * 0.52 + idx * 0.21) % 1;
      var easeOutPh = 1 - (1 - ph) * (1 - ph);
      var pulseR = 4.5 + easeOutPh * 13;
      var pulseA = RM ? 0.38 : (1 - ph) * (1 - ph) * 0.72;
      g.strokeStyle = "rgba(" + nd.rgb + "," + pulseA.toFixed(3) + ")";
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
      g.stroke();

      /* crisp tactical square corner brackets when hovered */
      if (isHov) {
        var rBox = 10;
        var tick = 4;
        g.strokeStyle = "#FFFFFF";
        g.lineWidth = 1.2;
        g.beginPath();
        /* top-left */
        g.moveTo(sp.x - rBox, sp.y - rBox + tick);
        g.lineTo(sp.x - rBox, sp.y - rBox);
        g.lineTo(sp.x - rBox + tick, sp.y - rBox);
        /* top-right */
        g.moveTo(sp.x + rBox - tick, sp.y - rBox);
        g.lineTo(sp.x + rBox, sp.y - rBox);
        g.lineTo(sp.x + rBox, sp.y - rBox + tick);
        /* bottom-right */
        g.moveTo(sp.x + rBox, sp.y + rBox - tick);
        g.lineTo(sp.x + rBox, sp.y + rBox);
        g.lineTo(sp.x + rBox - tick, sp.y + rBox);
        /* bottom-left */
        g.moveTo(sp.x - rBox + tick, sp.y + rBox);
        g.lineTo(sp.x - rBox, sp.y + rBox);
        g.lineTo(sp.x - rBox, sp.y + rBox - tick);
        g.stroke();
      }

      /* high-contrast dark ring + core dot + pinpoint highlight */
      g.fillStyle = "#141414";
      g.beginPath();
      g.arc(sp.x, sp.y, isHov ? 5.6 : 4.7, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = nd.c;
      g.beginPath();
      g.arc(sp.x, sp.y, isHov ? 4.3 : 3.5, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = "#FFFFFF";
      g.beginPath();
      g.arc(sp.x, sp.y, isHov ? 1.8 : 1.3, 0, Math.PI * 2);
      g.fill();
    }

    /* 5. 2D screen-space label collision avoidance */
    var sortedVis = visNodeIndices.slice().sort(function (a, b) {
      if (a === hoveredIdx) return -1;
      if (b === hoveredIdx) return 1;
      return screenNodes[b].c - screenNodes[a].c;
    });

    var fixedObstacles = [];
    if (hudObstacle) fixedObstacles.push(hudObstacle);
    if (viewsObstacle) fixedObstacles.push(viewsObstacle);
    if (activeTipRect) fixedObstacles.push(activeTipRect);

    var dotObstacles = [];
    for (var di = 0; di < visNodeIndices.length; di++) {
      var dIdx = visNodeIndices[di];
      var ds = screenNodes[dIdx];
      dotObstacles.push({ idx: dIdx, x: ds.x - 8, y: ds.y - 8, w: 16, h: 16 });
    }

    var placedBoxes = [];
    var padEdge = 12;

    for (var li = 0; li < sortedVis.length; li++) {
      var lIdx = sortedVis[li];
      /* suppress duplicate canvas label when the hover tooltip already displays it */
      if (lIdx === hoveredIdx && activeTipRect) continue;

      var ln = nodes[lIdx];
      var lp = screenNodes[lIdx];

      /* measure actual text dimensions */
      g.font = "500 11px 'Atkinson Hyperlegible Mono', monospace";
      var wTitle = g.measureText(ln.n).width;
      g.font = "400 10px 'Atkinson Hyperlegible Mono', monospace";
      var wSub = g.measureText(ln.s).width;
      var boxW = Math.ceil(Math.max(wTitle, wSub)) + 10;
      var boxH = 34;

      /* compute local cluster centroid so nearby cities naturally fan outward */
      var repX = 0;
      var repY = 0;
      var nearCount = 0;
      for (var oi = 0; oi < visNodeIndices.length; oi++) {
        var oIdx = visNodeIndices[oi];
        if (oIdx === lIdx) continue;
        var op = screenNodes[oIdx];
        var dNear = Math.hypot(lp.x - op.x, lp.y - op.y);
        if (dNear < 110 && dNear > 0.01) {
          repX += (lp.x - op.x) / dNear;
          repY += (lp.y - op.y) / dNear;
          nearCount++;
        }
      }

      var bestSlot = null;
      var bestBox = null;
      var bestScore = Infinity;

      for (var si = 0; si < LABEL_SLOTS.length; si++) {
        var slot = LABEL_SLOTS[si];
        var ax = lp.x + slot.dx;
        var ay = lp.y + slot.dy;

        var rx;
        if (slot.align === "left") rx = ax - 5;
        else if (slot.align === "right") rx = ax - boxW + 5;
        else rx = ax - boxW / 2;
        var ry = ay - 18;

        var cand = { x: rx, y: ry, w: boxW, h: boxH };
        var score = si * 10;

        /* gentle preference to fan away from clustered neighbor nodes */
        if (nearCount > 0) {
          var sLen = Math.hypot(slot.dx, slot.dy) || 1;
          var alignDot = (slot.dx / sLen) * repX + (slot.dy / sLen) * repY;
          score -= alignDot * 18;
        }

        /* strongly penalize going outside canvas bounds */
        if (cand.x < padEdge) score += 22000 + (padEdge - cand.x) * 100;
        if (cand.y < padEdge) score += 22000 + (padEdge - cand.y) * 100;
        if (cand.x + cand.w > W - padEdge) score += 22000 + (cand.x + cand.w - (W - padEdge)) * 100;
        if (cand.y + cand.h > H - padEdge) score += 22000 + (cand.y + cand.h - (H - padEdge)) * 100;

        /* penalize overlap with HUD, view buttons, or tooltip */
        for (var fi = 0; fi < fixedObstacles.length; fi++) {
          var fa = rectOverlapArea(cand, fixedObstacles[fi]);
          if (fa > 0) score += 8000 + fa * 5;
        }

        /* penalize overlap with any visible city dot */
        for (var dj = 0; dj < dotObstacles.length; dj++) {
          var da = rectOverlapArea(cand, dotObstacles[dj]);
          if (da > 0) score += 5000 + da * 6;
        }

        /* penalize overlap with already-placed labels */
        for (var pi = 0; pi < placedBoxes.length; pi++) {
          var pa = rectOverlapArea(cand, placedBoxes[pi]);
          if (pa > 0) score += 18000 + pa * 10;
        }

        if (score < bestScore) {
          bestScore = score;
          bestSlot = slot;
          bestBox = cand;
        }
      }

      if (!bestSlot || !bestBox) continue;
      placedBoxes.push(bestBox);

      var tx = lp.x + bestSlot.dx;
      var ty = lp.y + bestSlot.dy;

      /* hairline leader line when label is offset diagonally/farther from node */
      if (bestSlot.leader) {
        var anchorX = bestSlot.align === "left"
          ? bestBox.x + 1
          : bestSlot.align === "right"
            ? bestBox.x + bestBox.w - 1
            : bestBox.x + bestBox.w / 2;
        var anchorY = bestSlot.dy < 0
          ? bestBox.y + bestBox.h - 2
          : bestSlot.dy > 0
            ? bestBox.y + 3
            : bestBox.y + bestBox.h / 2;
        var ldx = anchorX - lp.x;
        var ldy = anchorY - lp.y;
        var ldist = Math.hypot(ldx, ldy);
        if (ldist > 10) {
          var startX = lp.x + (ldx / ldist) * 6.5;
          var startY = lp.y + (ldy / ldist) * 6.5;
          g.strokeStyle = "rgba(255,255,255,0.28)";
          g.lineWidth = 0.85;
          g.beginPath();
          g.moveTo(startX, startY);
          g.lineTo(anchorX, anchorY);
          g.stroke();
        }
      }

      /* draw crisp cartographic label with subtle dark halo for legibility */
      g.textAlign = bestSlot.align;
      g.textBaseline = "alphabetic";
      g.lineJoin = "round";
      g.strokeStyle = "rgba(20,20,20,0.82)";
      g.lineWidth = 3;

      g.font = "500 11px 'Atkinson Hyperlegible Mono', monospace";
      g.strokeText(ln.n, tx, ty - 4);
      g.fillStyle = "#FFFFFF";
      g.fillText(ln.n, tx, ty - 4);

      g.font = "400 10px 'Atkinson Hyperlegible Mono', monospace";
      g.strokeText(ln.s, tx, ty + 10);
      g.fillStyle = "#B4B4B4";
      g.fillText(ln.s, tx, ty + 10);
    }
  }

  function renderStatic() {
    if (!W) return;
    updateTopo();
    updateHudCoords(true);
    drawGlobe(0);
  }

  function stepGlobe(dt, ts) {
    var inFlight = stepFlight(dt);

    if (touring && !inFlight) {
      tourDwell += dt;
      if (tourDwell >= 3.8) {
        tourDwell = 0;
        tourI = (tourI + 1) % tour.length;
        setView(tour[tourI]);
      }
    }

    if (view === "globe" && !inFlight && !drag && !RM) {
      cam.lon += dt * 4.5;
    }

    updateTopo();
    updateHudCoords(false);
    drawGlobe(ts / 1000);
  }

  function frame(ts) {
    rafId = 0;
    if (!visible || document.hidden || RM) return;
    var dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (W) stepGlobe(dt, ts);
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (RM) {
      renderStatic();
      return;
    }
    if (rafId || !visible || document.hidden) return;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && !document.hidden) startLoop();
      else stopLoop();
    }).observe(box);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopLoop();
    else if (visible) startLoop();
  });

  if (rmQuery.addEventListener) {
    rmQuery.addEventListener("change", function (e) {
      RM = e.matches;
      if (RM) {
        touring = false;
        if (flight) {
          cam.lat = flight.to.lat;
          cam.lon = flight.to.lon;
          cam.k = flight.to.k;
          flight = null;
        }
        stopLoop();
        renderStatic();
      } else {
        startLoop();
      }
    });
  }

  fetch("assets/globe-dots.json")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      dots = d.d || [];
      java = d.j || [];
      if (RM) renderStatic();
    })
    .catch(function () {});

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      measureObstacles();
      if (RM) renderStatic();
    });
  }

  /* initial static paint + start animation loop if motion allowed */
  initialized = true;
  updateTopo();
  updateHudCoords(true);
  startLoop();
})();
