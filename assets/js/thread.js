(function () {
  "use strict";

  var list = document.getElementById("dots");
  var wrap = document.getElementById("dots-wrap") || (list ? list.parentElement : null);
  var linesBox = document.getElementById("lines");
  if (!list || !wrap || !linesBox) return;

  var rmQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stackedLinesQuery = window.matchMedia("(max-width: 1160px)");
  var RM = rmQuery.matches;
  var isStackedLines = stackedLinesQuery.matches;

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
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

  /* Slug mapping fallback (exact stop <em> text -> assets/gen/stops/<slug>.webp) */
  var STOP_SLUGS = {
    "NYC Transit Access": "nyc-transit",
    "PGH Transit Atlas": "pgh-atlas",
    "Chicago Crash Intel": "chicago-crash",
    "Big Yellow Taxi": "big-yellow-taxi",
    "EcoFlow": "ecoflow",
    "Vitamin Bob": "vitamin-bob",
    "URA monitoring": "ura-monitoring",
    "AI surveillance policy, 2nd": "ai-surveillance",
    "Emergency Package model": "emergency-package",
    "tSurvey sampling": "tsurvey",
    "Install predictor": "install-predictor",
    "Tuyul trading": "tuyul",
    "LPDP CTRL+F": "lpdp-ctrlf",
    "twin.md": "twin-md",
    "BukuGambar.AI": "bukugambar"
  };

  /* Cached layout geometry (recomputed on resize, load, fonts, ResizeObserver) */
  var railTopInDots = 12;
  var spineStartDocY = 0;
  var dotsRailH = 1;
  var trunkRailH = 1;
  var totalSpineH = 1;
  var dotOffsets = [];
  var lineData = [];

  /* Prepare stops metadata and keyboard accessibility */
  lineRows.forEach(function (row) {
    var path = row.querySelector(".branch path");
    var track = row.querySelector(".track");
    var branch = row.querySelector(".branch");
    var stopLis = Array.prototype.slice.call(row.querySelectorAll(".stops li"));
    var stops = stopLis.map(function (li) {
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
        frac: 0,
        docY: 0
      };
    });
    lineData.push({
      row: row,
      branch: branch,
      path: path,
      track: track,
      stops: stops,
      branchOffsetPx: 0
    });
  });

  function layoutRails() {
    isStackedLines = stackedLinesQuery.matches;
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var wrapRect = wrap.getBoundingClientRect();
    var linesRect = linesBox.getBoundingClientRect();
    var firstPin = items[0].querySelector(".pin i");
    var firstPinRect = firstPin.getBoundingClientRect();

    railTopInDots = firstPinRect.top + firstPinRect.height / 2 - wrapRect.top;
    spineStartDocY = wrapRect.top + scrollY + railTopInDots;

    /* Exact live distance from start of rail to top of #lines (ZERO vertical gap) */
    var joinDocY = linesRect.top + scrollY;
    dotsRailH = Math.max(1, joinDocY - spineStartDocY);

    /* +1px overlap into .trunk eliminates subpixel hairline gaps at any DPR/zoom */
    var railCssHeight = dotsRailH + 1;
    bg.style.top = railTopInDots.toFixed(2) + "px";
    bg.style.height = railCssHeight.toFixed(2) + "px";
    bg.style.bottom = "auto";
    fill.style.top = railTopInDots.toFixed(2) + "px";
    fill.style.height = railCssHeight.toFixed(2) + "px";
    fill.style.bottom = "auto";

    /* Confluence gradient locked to exact pixel coordinates of the merge dot */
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

    /* Exact dot center offsets along the continuous spine */
    dotOffsets = items.map(function (it) {
      var pin = it.querySelector(".pin i");
      var pr = pin.getBoundingClientRect();
      return (pr.top + pr.height / 2 + scrollY) - spineStartDocY;
    });

    /* Exact trunk height inside #lines stopping cleanly at the 4th branch/node */
    var lastData = lineData[lineData.length - 1];
    if (!isStackedLines && lastData.branch) {
      var lastBranchRect = lastData.branch.getBoundingClientRect();
      trunkRailH = Math.max(1, lastBranchRect.top - linesRect.top + 1);
    } else {
      var lastRowRect = lastData.row.getBoundingClientRect();
      trunkRailH = Math.max(1, (lastRowRect.top + 11.5) - linesRect.top);
    }

    trunkBg.style.top = "0px";
    trunkBg.style.height = trunkRailH.toFixed(2) + "px";
    trunk.style.top = "0px";
    trunk.style.height = trunkRailH.toFixed(2) + "px";

    totalSpineH = dotsRailH + trunkRailH;

    /* Per-line branch trigger offsets and per-stop track fractions */
    lineData.forEach(function (ld) {
      if (!isStackedLines && ld.branch) {
        var br = ld.branch.getBoundingClientRect();
        ld.branchOffsetPx = (br.top + scrollY) - spineStartDocY;
      } else {
        var rr = ld.row.getBoundingClientRect();
        ld.branchOffsetPx = (rr.top + 11.5 + scrollY) - spineStartDocY;
      }

      var trackRect = ld.track ? ld.track.getBoundingClientRect() : null;
      ld.stops.forEach(function (st) {
        if (!st.dotEl) return;
        var dr = st.dotEl.getBoundingClientRect();
        st.docY = dr.top + dr.height / 2 + scrollY;
        if (trackRect && trackRect.width > 0) {
          st.frac = clamp((dr.left + dr.width / 2 - trackRect.left) / trackRect.width, 0, 1);
        } else {
          st.frac = 0;
        }
      });
    });
  }

  function stepScroll() {
    var vh = window.innerHeight || 800;
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var docH = document.documentElement.scrollHeight;
    var maxScroll = Math.max(1, docH - vh);

    /* Gently ease activation mark near page bottom so tall viewports always finish 100% */
    var nb = clamp((scrollY - (maxScroll - 220)) / 220, 0, 1);
    var smoothNb = nb * nb * (3 - 2 * nb);
    var mark = vh * (0.62 + 0.30 * smoothNb);

    var spineTopViewportY = spineStartDocY - scrollY;
    var scrollHeadPx = RM ? (totalSpineH + 500) : (mark - spineTopViewportY);
    var rawPx = RM ? totalSpineH : clamp(scrollHeadPx, 0, totalSpineH);

    /* Reveal #dots rail in-place via clip-path so gradient stays pixel-locked */
    var railCssHeight = dotsRailH + 1;
    var dotsDrawnPx = RM ? railCssHeight : clamp(rawPx, 0, railCssHeight);
    var unrevealedPx = Math.max(0, railCssHeight - dotsDrawnPx);
    if (RM || unrevealedPx <= 0.1) {
      fill.style.clipPath = "inset(0 0 0 0)";
    } else {
      fill.style.clipPath = "inset(0 0 " + unrevealedPx.toFixed(2) + "px 0)";
    }

    /* Position bright moving head cleanly along the unified spine */
    if (RM) {
      head.style.opacity = "0";
    } else {
      var headY = railTopInDots + rawPx;
      head.style.transform = "translate3d(-50%, " + headY.toFixed(2) + "px, 0)";
      var fadeIn = clamp(rawPx / 10, 0, 1);
      var fadeOut = clamp((totalSpineH - rawPx) / 14, 0, 1);
      head.style.opacity = (fadeIn * fadeOut).toFixed(3);
    }

    /* Pop each dot precisely when the moving head reaches its center */
    for (var i = 0; i < items.length; i++) {
      var threshold = Math.max(1, dotOffsets[i] - 2);
      items[i].classList.toggle("on", RM || rawPx >= threshold);
    }

    /* Continuous vertical trunk continuation into #lines */
    var trunkDrawnPx = RM ? trunkRailH : clamp(rawPx - dotsRailH, 0, trunkRailH);
    var trunkP = trunkRailH > 0 ? clamp(trunkDrawnPx / trunkRailH, 0, 1) : 1;
    trunk.style.transform = "scaleY(" + trunkP.toFixed(5) + ")";

    /* Trigger each curved branch, horizontal track, and sequential stop dot pops */
    var rowDrawSpan = Math.min(vh * 0.22, 165);
    for (var r = 0; r < lineData.length; r++) {
      var ld = lineData[r];
      var rowOn = RM || scrollHeadPx >= ld.branchOffsetPx - 2;
      ld.row.classList.toggle("on", rowOn);

      var rowP = RM ? 1 : clamp((scrollHeadPx - ld.branchOffsetPx) / rowDrawSpan, 0, 1);
      var branchP = clamp(rowP / 0.24, 0, 1);
      var trackP = clamp((rowP - 0.20) / 0.80, 0, 1);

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

      for (var s = 0; s < ld.stops.length; s++) {
        var st = ld.stops[s];
        var stopOn;
        if (RM) {
          stopOn = true;
        } else if (isStackedLines) {
          stopOn = (st.docY - scrollY) <= mark + 4;
        } else {
          stopOn = rowP > 0.20 && trackP >= st.frac - 0.015;
        }
        st.li.classList.toggle("on", stopOn);
      }
    }

    if (activeStop) {
      positionPreview(activeStop);
    }
  }

  /* =====================================================================
   * Floating stop preview card (assets/gen/stops/<slug>.webp + fallback)
   * ===================================================================== */
  var preview = document.createElement("div");
  preview.className = "stop-preview is-fallback";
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
    var cardRect = preview.getBoundingClientRect();
    var cardW = cardRect.width || 258;
    var cardH = cardRect.height || 42;

    var anchorCenterX = isStackedLines
      ? (stopObj.li.getBoundingClientRect().left + Math.min(stopObj.li.getBoundingClientRect().width / 2, 140))
      : (dotRect.left + dotRect.width / 2);

    var left = clamp(anchorCenterX - cardW / 2, margin, Math.max(margin, vw - cardW - margin));

    /* On desktop, clear the <em> label positioned above the stop dot */
    var topRef = isStackedLines ? dotRect.top : Math.min(dotRect.top, emRect.top);
    var preferredTop = topRef - cardH - gap;
    var top;
    if (preferredTop >= margin) {
      top = preferredTop;
    } else {
      top = dotRect.bottom + gap + 2;
    }
    top = clamp(top, margin, Math.max(margin, vh - cardH - margin));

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
    if (activeStop && activeStop !== stopObj) {
      activeStop.li.classList.remove("is-active");
    }
    activeStop = stopObj;
    stopObj.li.classList.add("is-active");

    previewCap.textContent = stopObj.label;
    preview.style.setProperty("--preview-c", getLineColor(row));
    applyMediaState(stopObj);

    preview.classList.add("is-open");
    preview.setAttribute("aria-hidden", "false");
    positionPreview(stopObj);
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
   * Event & layout lifecycle
   * ===================================================================== */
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
    stepScroll();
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

  if (stackedLinesQuery.addEventListener) {
    stackedLinesQuery.addEventListener("change", onRelayout);
  } else if (stackedLinesQuery.addListener) {
    stackedLinesQuery.addListener(onRelayout);
  }

  if (typeof ResizeObserver !== "undefined") {
    var ro = new ResizeObserver(function () {
      onRelayout();
    });
    ro.observe(wrap);
    ro.observe(linesBox);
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
