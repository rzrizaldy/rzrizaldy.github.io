(function () {
  "use strict";

  var threadEl = document.getElementById("thread");
  var projectsEl = document.getElementById("projects");
  var list = document.getElementById("dots");
  var wrap = document.getElementById("dots-wrap") || (list ? list.parentElement : null);
  var linesBox = document.getElementById("lines");
  if (!list || !wrap || !linesBox) return;

  var rmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var smallQuery = window.matchMedia("(max-width: 900px)");
  var stackedLinesQuery = window.matchMedia("(max-width: 1160px)");
  var RM = rmQuery.matches;
  var isSmall = smallQuery.matches;
  var isStackedLines = stackedLinesQuery.matches;
  var isSubwayOn = !!(threadEl && threadEl.classList.contains("subway-on"));
  var isStripMap = !isSubwayOn && (isSmall || RM || !!(threadEl && threadEl.classList.contains("subway-static")));

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  var fill = wrap.querySelector(".rail-fill");
  var bg = wrap.querySelector(".rail-bg");
  var items = Array.prototype.slice.call(list.querySelectorAll(".dot"));
  var trunk = linesBox.querySelector(".trunk");
  var lineRows = Array.prototype.slice.call(linesBox.querySelectorAll(".line"));
  if (!fill || !bg || !items.length || !trunk || !lineRows.length) return;

  /* Inject bright moving head into .dots-wrap (keeps <ol id="dots"> strictly <li>-only) */
  var head = document.createElement("span");
  head.className = "rail-head";
  head.setAttribute("aria-hidden", "true");
  fill.insertAdjacentElement("afterend", head);

  /* Inject matching dark spine track behind .trunk for seamless continuous rail */
  var trunkBg = document.createElement("span");
  trunkBg.className = "trunk-bg";
  trunkBg.setAttribute("aria-hidden", "true");
  trunk.insertAdjacentElement("beforebegin", trunkBg);

  /* =====================================================================
   * Day Vignelli NYC Subway Car Strip Map (<= 900px & reduced motion)
   * ===================================================================== */
  var ROUTE_LINES = {
    I: { letter: "I", name: "Information Technology", color: "#0039A6" },
    M: { letter: "E", name: "Econometrics & Optimization", color: "#996633" },
    T: { letter: "C", name: "Consumer Insight", color: "#FF6319" },
    G: { letter: "G", name: "Geospatial", color: "#00933C" },
    A: { letter: "A", name: "AI & Agents", color: "#B933AD" },
    P: { letter: "P", name: "Public Sector", color: "#EE352E" }
  };

  var LEGEND_ORDER = ["G", "T", "I", "M", "A", "P"];

  var STATION_ROUTES = [
    ["I"],                      /* 0: ITB */
    ["I", "T"],                 /* 1: Lazada */
    ["T", "G"],                 /* 2: Consultative Insight */
    ["T", "I", "A"],            /* 3: Data Scientist */
    ["T", "G"],                 /* 4: EcoFlow */
    ["G", "A", "P", "I", "M"],  /* 5: Carnegie Mellon */
    ["G", "A", "P", "I", "M"],  /* 6: URA */
    ["T", "A", "P", "I"],       /* 7: Vitamin Bob */
    ["G", "A", "P"]             /* 8: Next */
  ];

  var stripEntries = [];
  var stripLegend = null;

  function setEntryOpen(entry, open) {
    entry.open = !!open;
    if (!isStripMap) return;
    entry.item.classList.toggle("is-open", entry.open);
    entry.btn.setAttribute("aria-expanded", entry.open ? "true" : "false");
    entry.panel.classList.toggle("is-open", entry.open);
    entry.panel.setAttribute("aria-hidden", entry.open ? "false" : "true");
    entry.links.forEach(function (a) {
      a.tabIndex = entry.open ? 0 : -1;
    });
  }

  function setupStripMap() {
    /* Compact Vignelli route key (shown only on <= 900px where diagram legend is hidden) */
    stripLegend = document.createElement("ul");
    stripLegend.className = "strip-legend";
    stripLegend.setAttribute("aria-label", "Knowledge lines");
    LEGEND_ORDER.forEach(function (key) {
      var meta = ROUTE_LINES[key];
      var li = document.createElement("li");
      var disc = document.createElement("span");
      disc.className = "strip-bullet strip-bullet-sm";
      disc.style.setProperty("--b", meta.color);
      disc.setAttribute("aria-hidden", "true");
      disc.textContent = meta.letter;
      var txt = document.createElement("span");
      txt.textContent = meta.name;
      li.appendChild(disc);
      li.appendChild(txt);
      stripLegend.appendChild(li);
    });
    wrap.insertBefore(stripLegend, list);

    /* Enhance each station <li> while preserving exact subway.js selectors (.when span, h3, p, .body a) */
    items.forEach(function (item, idx) {
      var when = item.querySelector(".when");
      var pin = item.querySelector(".pin");
      var body = item.querySelector(".body");
      var h3 = body && body.querySelector("h3");
      var p = body && body.querySelector("p");
      if (!when || !body || !h3 || !p) return;

      item.setAttribute("data-station-index", String(idx));
      if (pin) pin.setAttribute("aria-hidden", "true");

      var headingId = h3.id || ("strip-h-" + idx);
      h3.id = headingId;
      var panelId = "strip-panel-" + idx;

      var row = document.createElement("div");
      row.className = "strip-row";

      var headBox = document.createElement("div");
      headBox.className = "strip-head";

      var info = document.createElement("div");
      info.className = "strip-info";
      info.appendChild(h3);
      info.appendChild(when);

      var routeKeys = STATION_ROUTES[idx] || [];
      var bullets = document.createElement("span");
      bullets.className = "strip-bullets";
      if (routeKeys.length) {
        bullets.setAttribute(
          "aria-label",
          "Lines: " + routeKeys.map(function (k) { return ROUTE_LINES[k].name; }).join(", ")
        );
      }
      routeKeys.forEach(function (k) {
        var meta = ROUTE_LINES[k];
        if (!meta) return;
        var b = document.createElement("span");
        b.className = "strip-bullet";
        b.style.setProperty("--b", meta.color);
        b.setAttribute("title", meta.name);
        b.setAttribute("aria-hidden", "true");
        b.textContent = meta.letter;
        bullets.appendChild(b);
      });

      headBox.appendChild(info);
      headBox.appendChild(bullets);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "strip-toggle";
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", panelId);
      btn.setAttribute("aria-labelledby", headingId);

      var icon = document.createElement("span");
      icon.className = "strip-icon";
      icon.setAttribute("aria-hidden", "true");
      btn.appendChild(icon);

      row.appendChild(headBox);
      row.appendChild(btn);

      var panel = document.createElement("div");
      panel.className = "strip-panel";
      panel.id = panelId;

      var panelIn = document.createElement("div");
      panelIn.className = "strip-panel-in";

      /* Move description <p> and any remaining body children (e.g. Start a Conversation <a>) into panel */
      var links = [];
      var tailNodes = Array.prototype.slice.call(body.childNodes);
      tailNodes.forEach(function (node) {
        panelIn.appendChild(node);
        if (node.nodeType === 1) {
          if (node.tagName === "A") links.push(node);
          Array.prototype.forEach.call(node.querySelectorAll("a"), function (a) {
            links.push(a);
          });
        }
      });

      panel.appendChild(panelIn);
      body.appendChild(row);
      body.appendChild(panel);

      var entry = {
        idx: idx,
        item: item,
        btn: btn,
        panel: panel,
        links: links,
        open: false
      };

      btn.addEventListener("click", function () {
        if (!isStripMap) return;
        setEntryOpen(entry, !entry.open);
      });

      stripEntries.push(entry);
    });
  }

  function syncStripMapMode() {
    isSmall = smallQuery.matches;
    isSubwayOn = !!(threadEl && threadEl.classList.contains("subway-on"));
    isStripMap = !isSubwayOn && (isSmall || RM || !!(threadEl && threadEl.classList.contains("subway-static")));
    wrap.classList.toggle("is-stripmap", isStripMap);

    stripEntries.forEach(function (entry) {
      if (isStripMap) {
        entry.btn.hidden = false;
        entry.item.classList.toggle("is-open", entry.open);
        entry.btn.setAttribute("aria-expanded", entry.open ? "true" : "false");
        entry.panel.classList.toggle("is-open", entry.open);
        entry.panel.setAttribute("aria-hidden", entry.open ? "false" : "true");
        entry.links.forEach(function (a) {
          a.tabIndex = entry.open ? 0 : -1;
        });
      } else {
        /* Desktop subway-on: preserve Round 2 sr-only accessibility & Start a Conversation focus reveal */
        entry.btn.hidden = true;
        entry.item.classList.remove("is-open");
        entry.panel.classList.remove("is-open");
        entry.panel.removeAttribute("aria-hidden");
        entry.links.forEach(function (a) {
          a.removeAttribute("tabindex");
        });
      }
    });
  }

  setupStripMap();

  /* Slug mapping fallback (exact Title Case stop <em> text -> assets/gen/stops/<slug>.webp) */
  var STOP_SLUGS = {
    "NYC Transit Access": "nyc-transit",
    "PGH Transit Atlas": "pgh-atlas",
    "Chicago Crash Intel": "chicago-crash",
    "Big Yellow Taxi": "big-yellow-taxi",
    "EcoFlow": "ecoflow",
    "Vitamin Bob": "vitamin-bob",
    "URA Monitoring": "ura-monitoring",
    "AI Surveillance Policy, 2nd": "ai-surveillance",
    "Emergency Package Model": "emergency-package",
    "tSurvey Sampling": "tsurvey",
    "Install Predictor": "install-predictor",
    "Tuyul Trading": "tuyul",
    "LPDP CTRL+F": "lpdp-ctrlf",
    "twin.md": "twin-md",
    "BukuGambar.AI": "bukugambar"
  };

  /* Cached layout geometry (recomputed on resize, load, fonts, ResizeObserver, subway mode toggle) */
  var railTopInDots = 12;
  var spineStartDocY = 0;
  var dotsRailH = 1;
  var trunkTopPx = 0;
  var trunkRailH = 1;
  var totalSpineH = 1;
  var dotOffsets = [];
  var lineData = [];

  /* Smooth scroll-linked animation state */
  var targetRawPx = 0;
  var currRawPx = 0;
  var lastScrollHeadPx = 0;
  var lastMark = 0;
  var lastScrollY = 0;
  var followRafId = 0;
  var lastFrameTs = 0;
  var hasInitialized = false;

  /* Off-screen pause tracking */
  var threadVisible = true;
  var projectsVisible = true;
  var inView = true;

  /* Prepare stops metadata, inject .track-train, and ensure keyboard accessibility */
  lineRows.forEach(function (row) {
    var path = row.querySelector(".branch path");
    var track = row.querySelector(".track");
    var branch = row.querySelector(".branch");
    var stopsUl = row.querySelector(".stops");

    var train = null;
    if (track) {
      train = document.createElement("span");
      train.className = "track-train";
      train.setAttribute("aria-hidden", "true");
      if (stopsUl) track.insertBefore(train, stopsUl);
      else track.appendChild(train);
    }

    var stopLis = Array.prototype.slice.call(row.querySelectorAll(".stops li"));
    var stopCount = stopLis.length;
    var stops = stopLis.map(function (li, idx) {
      var em = li.querySelector("em");
      var label = em ? em.textContent.trim() : "";
      var slug = li.dataset.slug || STOP_SLUGS[label] || "";
      var link = li.querySelector("a");
      var dotEl = li.querySelector("span.s") || link;
      var focusEl = link || dotEl;
      if (!link && dotEl) {
        dotEl.setAttribute("tabindex", "0");
        if (label && !dotEl.getAttribute("aria-label")) {
          dotEl.setAttribute("aria-label", label);
        }
      }
      return {
        li: li,
        em: em,
        link: link,
        dotEl: dotEl,
        focusEl: focusEl,
        label: label,
        slug: slug,
        fallbackFrac: stopCount > 1 ? idx / (stopCount - 1) : 0,
        frac: stopCount > 1 ? idx / (stopCount - 1) : 0,
        docY: 0
      };
    });

    lineData.push({
      row: row,
      branch: branch,
      path: path,
      track: track,
      train: train,
      trackW: 0,
      stops: stops,
      branchOffsetPx: 0,
      targetRowP: 0,
      currRowP: 0
    });
  });

  function layoutRails() {
    isStackedLines = stackedLinesQuery.matches;
    syncStripMapMode();
    var isStandaloneLines = isSubwayOn || isStripMap;
    inView = isStandaloneLines ? projectsVisible : (threadVisible || projectsVisible);
    linesBox.classList.toggle("is-standalone", isStandaloneLines);

    var scrollY = window.scrollY || window.pageYOffset || 0;
    var linesRect = linesBox.getBoundingClientRect();
    var firstData = lineData[0];
    var lastData = lineData[lineData.length - 1];

    if (isStandaloneLines) {
      /* Desktop subway mode or Day strip map mode: #lines keeps its own self-contained Night spine */
      dotsRailH = 0;

      if (!isStackedLines && firstData.branch) {
        /* Start trunk cleanly aligned with the top of .lines-head padding above the first branch */
        trunkTopPx = 24;
      } else {
        /* Stacked (<= 1160px): connect cleanly from first junction node to last junction node */
        var firstRowRect = firstData.row.getBoundingClientRect();
        trunkTopPx = Math.max(0, (firstRowRect.top + 11.5) - linesRect.top);
      }

      var endY;
      if (!isStackedLines && lastData.branch) {
        var lastBr = lastData.branch.getBoundingClientRect();
        endY = lastBr.top - linesRect.top + 1;
      } else {
        var lastRr = lastData.row.getBoundingClientRect();
        endY = (lastRr.top + 11.5) - linesRect.top;
      }
      trunkRailH = Math.max(1, endY - trunkTopPx);
      spineStartDocY = linesRect.top + scrollY + trunkTopPx;
      totalSpineH = trunkRailH;
    } else {
      /* Vertical #dots-wrap timeline mode (mobile <= 900px or reduced motion) */
      var wrapRect = wrap.getBoundingClientRect();
      var firstPin = items[0].querySelector(".pin i");
      var firstPinRect = firstPin.getBoundingClientRect();

      railTopInDots = firstPinRect.top + firstPinRect.height / 2 - wrapRect.top;
      spineStartDocY = wrapRect.top + scrollY + railTopInDots;

      var joinDocY = linesRect.top + scrollY;
      dotsRailH = Math.max(1, joinDocY - spineStartDocY);

      var railCssHeight = dotsRailH + 1;
      bg.style.top = railTopInDots.toFixed(2) + "px";
      bg.style.height = railCssHeight.toFixed(2) + "px";
      bg.style.bottom = "auto";
      fill.style.top = railTopInDots.toFixed(2) + "px";
      fill.style.height = railCssHeight.toFixed(2) + "px";
      fill.style.bottom = "auto";

      var mergePin = list.querySelector("[data-merge] .pin i");
      if (mergePin) {
        var mergeRect = mergePin.getBoundingClientRect();
        var mergePx = (mergeRect.top + mergeRect.height / 2 + scrollY) - spineStartDocY;
        var redEnd = Math.max(0, mergePx - 28).toFixed(1);
        var tealStart = mergePx.toFixed(1);
        var tealEnd = (mergePx + 12).toFixed(1);
        var whiteStart = (mergePx + 58).toFixed(1);
        fill.style.background =
          "linear-gradient(to bottom, #E0374A 0px, #E0374A " + redEnd +
          "px, #189D9C " + tealStart + "px, #189D9C " + tealEnd +
          "px, #E4E4E4 " + whiteStart + "px, #E4E4E4 100%)";
      }

      dotOffsets = items.map(function (it) {
        var pin = it.querySelector(".pin i");
        var pr = pin.getBoundingClientRect();
        return (pr.top + pr.height / 2 + scrollY) - spineStartDocY;
      });

      trunkTopPx = 0;
      if (!isStackedLines && lastData.branch) {
        var lastBranchRect = lastData.branch.getBoundingClientRect();
        trunkRailH = Math.max(1, lastBranchRect.top - linesRect.top + 1);
      } else {
        var lastRowRect = lastData.row.getBoundingClientRect();
        trunkRailH = Math.max(1, (lastRowRect.top + 11.5) - linesRect.top);
      }

      totalSpineH = dotsRailH + trunkRailH;
    }

    trunkBg.style.top = trunkTopPx.toFixed(2) + "px";
    trunkBg.style.height = trunkRailH.toFixed(2) + "px";
    trunk.style.top = trunkTopPx.toFixed(2) + "px";
    trunk.style.height = trunkRailH.toFixed(2) + "px";

    /* Per-line branch trigger offsets, track widths, and exact per-stop horizontal fractions */
    lineData.forEach(function (ld) {
      if (!isStackedLines && ld.branch) {
        var br = ld.branch.getBoundingClientRect();
        ld.branchOffsetPx = (br.top + scrollY) - spineStartDocY;
      } else {
        var rr = ld.row.getBoundingClientRect();
        ld.branchOffsetPx = (rr.top + 11.5 + scrollY) - spineStartDocY;
      }

      var trackRect = ld.track ? ld.track.getBoundingClientRect() : null;
      ld.trackW = trackRect ? trackRect.width : 0;

      ld.stops.forEach(function (st) {
        if (!st.dotEl) return;
        var dr = st.dotEl.getBoundingClientRect();
        st.docY = dr.top + dr.height / 2 + scrollY;
        if (!isStackedLines && trackRect && trackRect.width > 0) {
          st.frac = clamp((dr.left + dr.width / 2 - trackRect.left) / trackRect.width, 0, 1);
        } else {
          st.frac = st.fallbackFrac;
        }
      });
    });
  }

  function computeTargets() {
    var vh = window.innerHeight || 800;
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var docH = document.documentElement.scrollHeight;
    var maxScroll = Math.max(1, docH - vh);

    /* Gently ease activation mark near page bottom so tall viewports always finish 100% */
    var nb = clamp((scrollY - (maxScroll - 240)) / 240, 0, 1);
    var smoothNb = nb * nb * (3 - 2 * nb);
    var baseMark = isSubwayOn ? 0.68 : 0.62;
    var mark = vh * (baseMark + (0.96 - baseMark) * smoothNb);

    var spineTopViewportY = spineStartDocY - scrollY;
    var scrollHeadPx = RM ? (totalSpineH + 600) : (mark - spineTopViewportY);
    targetRawPx = RM ? totalSpineH : clamp(scrollHeadPx, 0, totalSpineH);

    lastScrollHeadPx = scrollHeadPx;
    lastMark = mark;
    lastScrollY = scrollY;

    var rowDrawSpan = isSubwayOn
      ? Math.min(vh * 0.28, 210)
      : Math.min(vh * 0.22, 165);

    for (var r = 0; r < lineData.length; r++) {
      var ld = lineData[r];
      ld.targetRowP = RM ? 1 : clamp((scrollHeadPx - ld.branchOffsetPx) / rowDrawSpan, 0, 1);
    }
  }

  function applyState() {
    var rawPx = RM ? totalSpineH : currRawPx;

    /* Vertical #dots-wrap rail (only when legacy dark vertical timeline is active) */
    if (!isSubwayOn && !isStripMap) {
      var railCssHeight = dotsRailH + 1;
      var dotsDrawnPx = RM ? railCssHeight : clamp(rawPx, 0, railCssHeight);
      var unrevealedPx = Math.max(0, railCssHeight - dotsDrawnPx);
      if (RM || unrevealedPx <= 0.1) {
        fill.style.clipPath = "inset(0 0 0 0)";
      } else {
        fill.style.clipPath = "inset(0 0 " + unrevealedPx.toFixed(2) + "px 0)";
      }

      if (RM) {
        head.style.opacity = "0";
      } else {
        var headY = railTopInDots + rawPx;
        head.style.transform = "translate3d(-50%, " + headY.toFixed(2) + "px, 0)";
        var fadeIn = clamp(rawPx / 10, 0, 1);
        var fadeOut = clamp((totalSpineH - rawPx) / 14, 0, 1);
        head.style.opacity = (fadeIn * fadeOut).toFixed(3);
      }

      for (var i = 0; i < items.length; i++) {
        var threshold = Math.max(1, dotOffsets[i] - 2);
        items[i].classList.toggle("on", RM || rawPx >= threshold);
      }
    } else {
      head.style.opacity = "0";
    }

    /* Vertical trunk inside #lines */
    var trunkDrawnPx = RM ? trunkRailH : clamp(rawPx - dotsRailH, 0, trunkRailH);
    var trunkP = trunkRailH > 0 ? clamp(trunkDrawnPx / trunkRailH, 0, 1) : 1;
    trunk.style.transform = "scaleY(" + trunkP.toFixed(5) + ")";

    /* Per-line curved branch, horizontal track, moving train dot, and sequential stop pops */
    for (var r = 0; r < lineData.length; r++) {
      var ld = lineData[r];
      var rowP = RM ? 1 : ld.currRowP;
      var rowOn = RM || rowP > 0.005 || lastScrollHeadPx >= ld.branchOffsetPx - 2;
      ld.row.classList.toggle("on", rowOn);

      var branchP = RM ? 1 : clamp(rowP / 0.22, 0, 1);
      var trackP = RM ? 1 : clamp((rowP - 0.18) / 0.82, 0, 1);

      if (ld.path) {
        ld.path.style.strokeDasharray = "1.05";
        if (RM || branchP > 0.002) {
          ld.path.style.opacity = "1";
          ld.path.style.strokeDashoffset = (1.05 * (1 - branchP)).toFixed(4);
        } else {
          ld.path.style.opacity = "0";
          ld.path.style.strokeDashoffset = "1.05";
        }
      }

      ld.row.style.setProperty("--p", trackP.toFixed(4));

      /* Metro train dot riding the exact leading edge of .track::before (desktop only) */
      if (ld.train) {
        if (RM || isStackedLines || ld.trackW <= 0) {
          ld.train.style.opacity = "0";
        } else {
          var trainX = trackP * ld.trackW;
          ld.train.style.transform = "translate3d(" + (trainX - 15).toFixed(2) + "px, 0, 0)";
          var tIn = smoothstep(0.005, 0.045, trackP);
          var tOut = 1 - smoothstep(0.955, 0.995, trackP);
          ld.train.style.opacity = (tIn * tOut).toFixed(3);
        }
      }

      /* Pop each stop dot at the exact moment the train reaches its horizontal fraction */
      for (var s = 0; s < ld.stops.length; s++) {
        var st = ld.stops[s];
        var stopOn;
        if (RM) {
          stopOn = true;
        } else if (isStackedLines) {
          stopOn = (st.docY - lastScrollY) <= lastMark + 4;
        } else {
          stopOn = trackP > 0.004 && trackP >= st.frac - 0.008;
        }
        st.li.classList.toggle("on", stopOn);
      }
    }

    if (activeStop) {
      positionPreview(activeStop);
    }
  }

  function snapToTargets() {
    currRawPx = targetRawPx;
    for (var r = 0; r < lineData.length; r++) {
      lineData[r].currRowP = lineData[r].targetRowP;
    }
    applyState();
  }

  function stopFollow() {
    if (!followRafId) return;
    cancelAnimationFrame(followRafId);
    followRafId = 0;
  }

  function tickFollow(ts) {
    followRafId = 0;
    if (RM || !inView || document.hidden) return;

    var dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;
    var ease = 1 - Math.exp(-dt * 15);
    var moving = false;

    var dRaw = targetRawPx - currRawPx;
    if (Math.abs(dRaw) > 0.25) {
      currRawPx += dRaw * ease;
      moving = true;
    } else {
      currRawPx = targetRawPx;
    }

    for (var r = 0; r < lineData.length; r++) {
      var ld = lineData[r];
      var dRow = ld.targetRowP - ld.currRowP;
      if (Math.abs(dRow) > 0.0005) {
        ld.currRowP += dRow * ease;
        moving = true;
      } else {
        ld.currRowP = ld.targetRowP;
      }
    }

    applyState();

    if (moving) {
      followRafId = requestAnimationFrame(tickFollow);
    }
  }

  function startFollow() {
    if (RM || !inView || document.hidden) {
      stopFollow();
      snapToTargets();
      return;
    }
    if (!followRafId) {
      lastFrameTs = performance.now();
      followRafId = requestAnimationFrame(tickFollow);
    }
  }

  function stepScroll(immediate) {
    computeTargets();
    if (RM || immediate || !hasInitialized || !inView || document.hidden) {
      stopFollow();
      snapToTargets();
      hasInitialized = true;
    } else {
      startFollow();
    }
  }

  /* =====================================================================
   * Floating stop preview card (assets/gen/stops/<slug>.webp + fallback)
   * ===================================================================== */
  var preview = document.createElement("div");
  preview.className = "stop-preview is-fallback";
  preview.dataset.placement = "above";
  preview.setAttribute("role", "tooltip");
  preview.setAttribute("aria-hidden", "true");

  var previewMedia = document.createElement("div");
  previewMedia.className = "stop-preview-media";
  var previewImg = document.createElement("img");
  previewImg.alt = "";
  previewImg.width = 256;
  previewImg.height = 160;
  previewImg.decoding = "async";
  previewMedia.appendChild(previewImg);

  var previewCap = document.createElement("div");
  previewCap.className = "stop-preview-cap";

  preview.appendChild(previewMedia);
  preview.appendChild(previewCap);
  document.body.appendChild(preview);

  var activeStop = null;
  var imgCache = {}; /* slug -> { status: "loading" | "ok" | "missing", url: string } */

  function getLineColor(row) {
    var c = window.getComputedStyle(row).getPropertyValue("--c").trim();
    return c || "#E4E4E4";
  }

  function positionPreview(stopObj) {
    if (!stopObj || !stopObj.dotEl) return;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var margin = 16;
    var gap = 12;

    var dotRect = stopObj.dotEl.getBoundingClientRect();
    /* Hide cleanly if anchor scrolled completely outside viewport */
    if (dotRect.bottom < 0 || dotRect.top > vh) {
      hidePreview();
      return;
    }

    var emRect = stopObj.em ? stopObj.em.getBoundingClientRect() : dotRect;
    var cardW = preview.offsetWidth || 258;
    var cardH = preview.offsetHeight || 42;

    var anchorCenterX = isStackedLines
      ? (stopObj.li.getBoundingClientRect().left + Math.min(stopObj.li.getBoundingClientRect().width / 2, 140))
      : (dotRect.left + dotRect.width / 2);

    var left = clamp(anchorCenterX - cardW / 2, margin, Math.max(margin, vw - cardW - margin));

    /* On desktop, clear the <em> label positioned above the stop dot */
    var topRef = isStackedLines ? dotRect.top : Math.min(dotRect.top, emRect.top);
    var preferredTop = topRef - cardH - gap;
    var top;
    var placement;
    if (preferredTop >= margin) {
      top = preferredTop;
      placement = "above";
    } else {
      top = dotRect.bottom + gap + 2;
      placement = "below";
    }
    top = clamp(top, margin, Math.max(margin, vh - cardH - margin));

    preview.dataset.placement = placement;
    preview.style.left = Math.round(left) + "px";
    preview.style.top = Math.round(top) + "px";
  }

  function applyMediaState(stopObj) {
    var slug = stopObj.slug;
    if (!slug) {
      preview.classList.add("is-fallback");
      previewImg.removeAttribute("src");
      return;
    }

    var url = "assets/gen/stops/" + slug + ".webp";
    var entry = imgCache[slug];

    if (!entry) {
      entry = { status: "loading", url: url };
      imgCache[slug] = entry;
      preview.classList.add("is-fallback");
      previewImg.removeAttribute("src");

      var probe = new Image();
      probe.onload = function () {
        if (probe.naturalWidth > 0) {
          entry.status = "ok";
          if (activeStop === stopObj) {
            previewImg.src = url;
            preview.classList.remove("is-fallback");
            positionPreview(stopObj);
          }
        } else {
          entry.status = "missing";
          if (activeStop === stopObj) {
            preview.classList.add("is-fallback");
            previewImg.removeAttribute("src");
            positionPreview(stopObj);
          }
        }
      };
      probe.onerror = function () {
        entry.status = "missing";
        if (activeStop === stopObj) {
          preview.classList.add("is-fallback");
          previewImg.removeAttribute("src");
          positionPreview(stopObj);
        }
      };
      probe.src = url;
      return;
    }

    if (entry.status === "ok") {
      if (previewImg.getAttribute("src") !== url) {
        previewImg.src = url;
      }
      preview.classList.remove("is-fallback");
    } else {
      preview.classList.add("is-fallback");
      previewImg.removeAttribute("src");
    }
  }

  function showPreview(stopObj, row) {
    var isSwitching = activeStop && activeStop !== stopObj;
    if (isSwitching) {
      activeStop.li.classList.remove("is-active");
    }
    activeStop = stopObj;
    stopObj.li.classList.add("is-active");

    previewCap.textContent = stopObj.label;
    preview.style.setProperty("--preview-c", getLineColor(row));
    applyMediaState(stopObj);

    /* Position & set data-placement BEFORE opening so directional slide starts from the stop */
    positionPreview(stopObj);

    if (!RM) {
      preview.classList.remove("is-open");
      void preview.offsetWidth;
    }
    preview.classList.add("is-open");
    preview.setAttribute("aria-hidden", "false");
  }

  function hidePreview(stopObj) {
    if (stopObj && activeStop !== stopObj) return;
    if (activeStop) {
      activeStop.li.classList.remove("is-active");
      activeStop = null;
    }
    preview.classList.remove("is-open");
    preview.setAttribute("aria-hidden", "true");
  }

  previewImg.addEventListener("error", function () {
    if (activeStop && activeStop.slug) {
      imgCache[activeStop.slug] = { status: "missing", url: "" };
    }
    preview.classList.add("is-fallback");
    previewImg.removeAttribute("src");
    if (activeStop) positionPreview(activeStop);
  });

  lineData.forEach(function (ld) {
    ld.stops.forEach(function (st) {
      st.li.addEventListener("mouseenter", function () {
        showPreview(st, ld.row);
      });
      st.li.addEventListener("mouseleave", function () {
        hidePreview(st);
      });
      if (st.focusEl) {
        st.focusEl.addEventListener("focus", function () {
          showPreview(st, ld.row);
        });
        st.focusEl.addEventListener("blur", function () {
          hidePreview(st);
        });
      }
    });
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && activeStop) {
      hidePreview();
    }
  });

  /* =====================================================================
   * Event, visibility & layout lifecycle
   * ===================================================================== */
  var scrollQueued = false;
  function scheduleScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(function () {
      scrollQueued = false;
      stepScroll(false);
    });
  }

  function onRelayout() {
    layoutRails();
    stepScroll(true);
  }

  function onMotionChange(e) {
    RM = e.matches;
    onRelayout();
  }

  if (rmQuery.addEventListener) {
    rmQuery.addEventListener("change", onMotionChange);
  } else if (rmQuery.addListener) {
    rmQuery.addListener(onMotionChange);
  }

  if (smallQuery.addEventListener) {
    smallQuery.addEventListener("change", onRelayout);
  } else if (smallQuery.addListener) {
    smallQuery.addListener(onRelayout);
  }

  if (stackedLinesQuery.addEventListener) {
    stackedLinesQuery.addEventListener("change", onRelayout);
  } else if (stackedLinesQuery.addListener) {
    stackedLinesQuery.addListener(onRelayout);
  }

  /* React immediately when subway.js toggles .subway-on / .subway-static on #thread */
  if (threadEl && typeof MutationObserver !== "undefined") {
    new MutationObserver(function () {
      var nextSubway = threadEl.classList.contains("subway-on");
      var nextStrip = !nextSubway && (smallQuery.matches || RM || threadEl.classList.contains("subway-static"));
      if (nextSubway !== isSubwayOn || nextStrip !== isStripMap) {
        onRelayout();
      }
    }).observe(threadEl, { attributes: true, attributeFilter: ["class"] });
  }

  if (typeof ResizeObserver !== "undefined") {
    var ro = new ResizeObserver(function () {
      onRelayout();
    });
    ro.observe(wrap);
    ro.observe(linesBox);
  }

  if (typeof IntersectionObserver !== "undefined") {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (entry.target === threadEl) threadVisible = entry.isIntersecting;
        if (entry.target === (projectsEl || linesBox)) projectsVisible = entry.isIntersecting;
      }
      var nextInView = (isSubwayOn || isStripMap) ? projectsVisible : (threadVisible || projectsVisible);
      inView = nextInView;
      if (!inView) {
        stopFollow();
      } else if (!document.hidden && !RM) {
        scheduleScroll();
      }
    }, { rootMargin: "240px 0px" });
    if (threadEl) io.observe(threadEl);
    io.observe(projectsEl || linesBox);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopFollow();
    } else if (inView && !RM) {
      scheduleScroll();
    }
  });

  window.addEventListener("scroll", scheduleScroll, { passive: true });
  window.addEventListener("resize", onRelayout, { passive: true });
  window.addEventListener("load", onRelayout);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(onRelayout);
  }

  layoutRails();
  stepScroll(true);
})();
