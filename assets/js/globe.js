(function () {
  "use strict";

  var box = document.getElementById("globe");
  if (!box) return;

  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var D2R = Math.PI / 180;
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  var cv = box.querySelector("canvas");
  var topo = box.querySelector(".topo");
  var hud = box.querySelector("[data-hud]");
  var coordEl = box.querySelector("[data-coord]");
  var buttons = box.querySelectorAll("[data-view]");

  var nodes = [
    { n: "BANDUNG", s: "ITB · 2014", lat: -6.91, lon: 107.61, c: "#E0374A" },
    { n: "JAKARTA", s: "LAZADA · TELKOMSEL", lat: -6.21, lon: 106.85, c: "#E0374A" },
    { n: "SINGAPORE", s: "SINGTEL · ECOFLOW", lat: 1.35, lon: 103.82, c: "#E0374A" },
    { n: "PITTSBURGH", s: "CMU · URA", lat: 40.44, lon: -80.0, c: "#189D9C" },
    { n: "SEOUL", s: "WORLD BANK · WINNER", lat: 37.57, lon: 126.98, c: "#FFFFFF" }
  ];
  var arcs = [[0, 1], [1, 2], [1, 3], [3, 4]];
  var views = {
    pgh: { lat: 40.44, lon: -80.0, k: 16, hud: "PITTSBURGH · THREE RIVERS" },
    route: { lat: 62, lon: -170, k: 1, hud: "JAKARTA → PITTSBURGH" },
    java: { lat: -6.6, lon: 107.2, k: 9, hud: "BANDUNG · JAKARTA" },
    globe: { lat: 18, lon: 40, k: 0.95, hud: "EVERY DOT" }
  };

  var tour = ["pgh", "route", "java", "globe"];
  var tourI = 0;
  var tourT = 0;
  var touring = !RM;
  var view = "pgh";
  var cam = { lat: 40.44, lon: -80, k: 16 };
  var target = { lat: 40.44, lon: -80, k: 16 };
  var dots = [];
  var java = [];
  var W = 0;
  var H = 0;
  var dpr = 1;
  var drag = null;
  var visible = true;
  var topoA = 0;
  var lastHud = 0;
  var rafId = 0;
  var last = performance.now();

  fetch("assets/globe-dots.json")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      dots = d.d;
      java = d.j;
    })
    .catch(function () {});

  function setView(v) {
    view = v;
    var t = views[v];
    target = { lat: t.lat, lon: t.lon, k: t.k };
    buttons.forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.view === v ? "true" : "false");
    });
    hud.textContent = t.hud;
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      touring = false;
      setView(b.dataset.view);
    });
  });

  function resize() {
    var r = box.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(box);
  else window.addEventListener("resize", resize);
  resize();

  box.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return;
    drag = { x: e.clientX, y: e.clientY };
    touring = false;
    view = "free";
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
    hud.textContent = "FREE LOOK · DRAG TO ROTATE";
    box.setPointerCapture(e.pointerId);
  });

  box.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY };
    cam.lon -= dx * 0.3 / cam.k;
    cam.lat = clamp(cam.lat + dy * 0.3 / cam.k, -80, 80);
    target = { lat: cam.lat, lon: cam.lon, k: cam.k };
  });

  ["pointerup", "pointercancel"].forEach(function (t) {
    box.addEventListener(t, function () { drag = null; });
  });

  function angDist(a, b) {
    var c = Math.sin(a.lat * D2R) * Math.sin(b.lat * D2R) +
      Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.cos((a.lon - b.lon) * D2R);
    return Math.acos(clamp(c, -1, 1)) / D2R;
  }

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

  function vec(q) {
    return [
      Math.cos(q.lat * D2R) * Math.cos(q.lon * D2R),
      Math.cos(q.lat * D2R) * Math.sin(q.lon * D2R),
      Math.sin(q.lat * D2R)
    ];
  }

  function slerp(A, B, t) {
    var a = vec(A);
    var b = vec(B);
    var w = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
    var s = Math.sin(w) || 1;
    var f1 = Math.sin((1 - t) * w) / s;
    var f2 = Math.sin(t * w) / s;
    var x = f1 * a[0] + f2 * b[0];
    var y = f1 * a[1] + f2 * b[1];
    var z = f1 * a[2] + f2 * b[2];
    return {
      lat: Math.atan2(z, Math.hypot(x, y)) / D2R,
      lon: Math.atan2(y, x) / D2R,
      w: w / D2R
    };
  }

  function fmt(x, p, n) {
    return Math.abs(x).toFixed(2) + "° " + (x >= 0 ? p : n);
  }

  function drawGlobe(time) {
    var g = cv.getContext("2d");
    var k = cam.k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    var R = Math.min(W, H) * 0.36 * k;
    var cx = W / 2;
    var cy = H * 0.54;

    g.globalAlpha = 1 - topoA;
    var sg = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    sg.addColorStop(0, "#1d2629");
    sg.addColorStop(1, "#0d1113");
    g.fillStyle = sg;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();

    if (k < 3) {
      g.strokeStyle = "rgba(24,157,156,0.45)";
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = "rgba(24,157,156,0.12)";
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, cy, R + 5, 0, Math.PI * 2);
      g.stroke();
    }

    var lo, la, q, on;
    if (k < 4) {
      g.strokeStyle = "rgba(255,255,255,0.06)";
      g.lineWidth = 1;
      for (lo = -180; lo < 180; lo += 20) {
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

    var sz = Math.min(1.4 + (k - 1) * 0.12, 2.6);
    var buckets = [[], [], [], []];
    function put(list) {
      for (var i = 0; i < list.length; i++) {
        var p = proj(list[i][0], list[i][1], R);
        if (p.c <= 0 || p.x < -4 || p.y < -4 || p.x > W + 4 || p.y > H + 4) continue;
        buckets[Math.min(3, Math.floor(p.c * 4))].push(p);
      }
    }
    put(dots);
    if (k > 3) put(java);
    for (var b = 0; b < 4; b++) {
      g.fillStyle = "rgba(200,210,212," + (0.16 + b * 0.16) + ")";
      g.beginPath();
      for (var j = 0; j < buckets[b].length; j++) {
        var d = buckets[b][j];
        g.rect(d.x - sz / 2, d.y - sz / 2, sz, sz);
      }
      g.fill();
    }

    g.globalAlpha = 1;
    arcs.forEach(function (pr, i) {
      var A = nodes[pr[0]];
      var B = nodes[pr[1]];
      var span = slerp(A, B, 1).w;
      var hmax = Math.min(0.22, span / 500) * Math.min(1, 3 / k);
      var pts = [];
      for (var s = 0; s <= 72; s++) {
        var t = s / 72;
        var m = slerp(A, B, t);
        var h = hmax * Math.sin(Math.PI * t);
        var p = proj(m.lon, m.lat, R, h);
        p.v = p.c > -h * 1.2;
        pts.push(p);
      }
      var vis = pts.filter(function (p) { return p.v; });
      if (vis.length < 2) return;
      var gr = g.createLinearGradient(vis[0].x, vis[0].y, vis[vis.length - 1].x, vis[vis.length - 1].y);
      gr.addColorStop(0, A.c);
      gr.addColorStop(1, B.c);
      g.strokeStyle = gr;
      g.lineWidth = 1.8;
      g.beginPath();
      var o = false;
      pts.forEach(function (p) {
        if (p.v) {
          if (o) g.lineTo(p.x, p.y);
          else g.moveTo(p.x, p.y);
          o = true;
        } else {
          o = false;
        }
      });
      g.stroke();

      var tt = RM ? 0.6 : (time * 0.08 + i * 0.27) % 1;
      var pl = pts[Math.round(tt * 72)];
      if (pl && pl.v) {
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.beginPath();
        g.arc(pl.x, pl.y, 7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.beginPath();
        g.arc(pl.x, pl.y, 2.4, 0, Math.PI * 2);
        g.fill();
      }
    });

    nodes.forEach(function (n, i) {
      var p = proj(n.lon, n.lat, R);
      if (p.c <= 0.02 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) return;
      var ph = RM ? 0.4 : (time * 0.6 + i * 0.2) % 1;
      g.strokeStyle = n.c;
      g.globalAlpha = 1 - ph;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(p.x, p.y, 4 + ph * 14, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = n.c;
      g.beginPath();
      g.arc(p.x, p.y, 4, 0, Math.PI * 2);
      g.fill();
      var near = k > 4 && i < 2;
      var dx = ((near && i === 1) || i === 2) ? -14 : 14;
      var oy = (near && i === 0) ? 22 : (near ? -14 : (i === 2 ? 12 : 0));
      g.textAlign = dx < 0 ? "right" : "left";
      g.font = "500 11px 'Atkinson Hyperlegible Mono', monospace";
      g.fillStyle = "#FFFFFF";
      g.fillText(n.n, p.x + dx, p.y - 4 + oy);
      g.font = "400 10px 'Atkinson Hyperlegible Mono', monospace";
      g.fillStyle = "#B4B4B4";
      g.fillText(n.s, p.x + dx, p.y + 10 + oy);
    });
  }

  function stepGlobe(dt, ts) {
    if (touring && ts - tourT > 5600) {
      tourT = ts;
      tourI = (tourI + 1) % tour.length;
      setView(tour[tourI]);
    }
    if (view === "globe" && !drag && !RM) target.lon += dt * 5;
    var a = RM ? 1 : 1 - Math.exp(-dt * 2.6);
    var dl = ((target.lon - cam.lon + 540) % 360) - 180;
    cam.lon += dl * a;
    cam.lat += (target.lat - cam.lat) * a;
    var kt = Math.min(target.k, Math.max(0.95, 18 / (1 + angDist(cam, target) / 5)));
    cam.k *= Math.exp(Math.log(kt / cam.k) * a);
    topoA = view === "pgh" ? clamp((cam.k - 6) / 7, 0, 1) : 0;
    topo.style.opacity = topoA.toFixed(2);
    if (ts - lastHud > 200) {
      lastHud = ts;
      var lon = ((cam.lon + 540) % 360) - 180;
      coordEl.textContent = fmt(cam.lat, "N", "S") + "  " + fmt(lon, "E", "W") + "  · ZOOM " + cam.k.toFixed(1) + "x";
    }
    drawGlobe(ts / 1000);
  }

  function frame(ts) {
    rafId = 0;
    if (!visible) return;
    var dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (W) stepGlobe(dt, ts);
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId || !visible) return;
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
      if (visible) startLoop();
      else stopLoop();
    }).observe(box);
  }

  startLoop();
})();
