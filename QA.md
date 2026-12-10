# Phase 1 QA Audit Report — `allrize.tech`

**Branch:** `redesign-antigravity`  
**Auditor:** Agent D · QA (Read-Only)  
**Scope & Timestamps:**
- **Pass 1 (Baseline `index.html` + `site.css` + initial `globe.*`/`thread.*`):** `2026-12-10T00:57:12Z`
- **Pass 2 (Re-check after parallel Agents A, B, and C landed `globe.js`/`globe.css`, `thread.js`/`thread.css`, `assets/gen/og.png`, and `assets/gen/stops/*.webp`):** `2026-12-10T00:59:35Z`
- **Environment:** macOS, Google Chrome Headless (`--headless=new`) via CDP, local Python `http.server`, live `curl` HTTP verification. `lighthouse` CLI is not installed locally (`which lighthouse` / `npx lighthouse` unavailable offline), so Core Web Vitals (FCP, LCP, CLS), CDP `Performance.getMetrics`, CDP `Accessibility.getFullAXTree`, and resource transfer budgets were measured directly via Chrome DevTools Protocol.

---

## Executive Summary & Pass/Fail Matrix

The redesign baseline (`index.html`, `assets/css/site.css`, and newly landed `globe.*`/`thread.*`) loads cleanly with **zero console errors**, **zero uncaught exceptions**, **zero failed network requests**, **zero horizontal overflow** at all four tested widths (`375`, `768`, `1280`, `1920`), **100% live HTTP 200 links**, and a lean **530.8 KB** total transfer weight (**34.6%** of the `1.5 MB` budget). Globe rendering sustains **60.6 FPS** on-screen, pauses cleanly (**0 draws**) off-screen, and after Agent A's update also pauses cleanly (**0 draws**) under `prefers-reduced-motion: reduce`.

However, automated CDP checks and visual screenshot inspection surfaced **6 High (`P1`)**, **6 Medium (`P2`)**, and **4 Low (`P3`)** issues that should be resolved in Phase 2 (no `P0` hard crash/broken-route blockers).

| Audit Category | Status | Summary |
|---|---|---|
| **1. Responsive Layout & Overflow (`375/768/1280/1920`)** | **WARN / FAIL** | `0px` horizontal overflow at all 4 widths, but `.intro` overlaps `.globe` (`3–5px` across `901–1440px`), Mobility stop labels overlap (`9–50px` across `901–1145px`), and 15 interactive links are `< 44×44px`. |
| **2. `prefers-reduced-motion: reduce`** | **FAIL** | Thread rail/dots/lines & (post-Agent A) globe static state **PASS** (`0` draws/s). **FAIL:** Marquee `.mq-group` stays `flex-wrap: nowrap`, clipping 60%–90% of logos inside `overflow: hidden`. |
| **3. Keyboard Focus & Accessibility** | **FAIL** | All 23 focusable controls show `2px solid #189D9C` `:focus-visible` with logical order and no traps, and headings (`h1→h2→h3`) + ARIA names are clean. **FAIL:** `a.skip` drops focus to `<body>` (`<main>` lacks `tabindex="-1"`), and `<ol id="dots">` has 3 invalid direct `<span>` children (`rail-bg`, `rail-fill`, `rail-head`). |
| **4. Color Contrast (WCAG AA)** | **WARN / FAIL** | All steady-state text pairs **PASS** (`.brand .tech` `6.55:1`, `var(--teal)` `5.56:1`, `.hire .mono` `6.48:1`, `.hire p` `11.37:1`, `var(--subtle)` `8.89:1`). **FAIL:** Unrevealed `.dot`/`.stops li` text opacity (`1.70:1–3.05:1`), `var(--line)` UI borders (`1.62:1`), and nav/HUD legibility over bright cyan topo lines. |
| **5. Links, PDFs, Images & `os.html#tuyul`** | **PASS (1 Phase 2 item)** | All 8 external URLs, 2 local PDFs (valid `%PDF-`, 2 pp & 15 pp), 13 local images/icons, and fresh `os.html#tuyul` navigation **PASS** (`200 OK`, `#w-tuyul` opens with SVG chart). `og:image` still points to legacy `assets/og-image.png` instead of new `assets/gen/og.png`. |
| **6. Console / Runtime / Network Errors** | **PASS** | `0` `console.error`, `0` `console.warning`, `0` `pageerror`, `0` HTTP `>= 400` across all 4 viewports + `os.html` + `os.html#tuyul`. |
| **7. Performance, Page Weight & Globe FPS** | **PASS** | `485.1 KB` baseline / `530.8 KB` post-Agent A+B (`< 1,536 KB` budget); FCP `72 ms`, LCP `72 ms`, CLS `0.0002`; Globe `60.6 FPS` on-screen, `0` draws off-screen. |
| **8. Brand & Ground-Rule Compliance** | **PASS (1 minor note)** | Only Google Fonts external CDN; `0px` square corners on all boxes/buttons/cards; no `backdrop-filter`; no purple gradients; `os.html` & copy untouched. Minor note: post-Agent B `.rail-head` adds an `8px` white `box-shadow` glow. |

---

## Ranked Failures & Phase 2 Recommendations

### P0 · Critical
*None.* No page crashes, broken routes, missing assets, or horizontal document scrollbars were found.

---

### P1 · High

#### P1-1. Marquee clips 60%–90% of logos under `prefers-reduced-motion: reduce`
- **Location:** `assets/css/site.css:201-226`, `assets/css/site.css:359-371` (`.mq`, `.mq-track`, `.mq-group`)
- **Measured vs Threshold:**
  - Expected: All 11 accolade/client logos wrap cleanly and remain fully visible without horizontal clipping.
  - Actual (`1280×800`, reduced motion): `.mq` `scrollWidth = 2371px` vs `clientWidth = 1280px` (`mqOverflowClipped = true`). `.mq-group` has `flex-wrap: nowrap; flex-shrink: 0` (`2264px` wide), slicing Gojek (`goje`) and completely hiding Tokopedia, Bukalapak, Bank Mandiri, BPS, Lazada, and URA (7 of 11 items invisible).
  - Actual (`375×812`, reduced motion): `.mq` `scrollWidth = 2296px` vs `clientWidth = 375px`. Clips `Carnegie Mellon Univ` and hides 10 of 11 items.
- **Reproduction:** Emulate `prefers-reduced-motion: reduce` in DevTools Rendering panel, load `index.html`, scroll to `.mq`.
- **Phase 2 Fix:** Inside `@media (prefers-reduced-motion: reduce)` in `assets/css/site.css`, add wrapping to `.mq-group` and remove right clipping:
  ```css
  @media (prefers-reduced-motion: reduce) {
    .mq-track { animation: none; width: auto; padding: 0 var(--edge); }
    .mq-group { flex-wrap: wrap; flex-shrink: 1; row-gap: 20px; column-gap: 36px; padding-right: 0; }
    .mq-group[aria-hidden] { display: none; }
  }
  ```

#### P1-2. Invalid non-`<li>` direct children inside `<ol class="dots">` (HTML validity & a11y)
- **Location:** `index.html:106-107` (`<span class="rail-bg">`, `<span class="rail-fill">`) and `assets/js/thread.js` (post-Agent B dynamically injects `<span class="rail-head">` inside `#dots`)
- **Measured vs Threshold:**
  - Expected: `0` invalid children inside `<ol>`/`<ul>` (HTML Living Standard & axe-core `list` rule allow only `<li>`, `<script>`, `<template>`).
  - Actual: **3** invalid direct `<span>` children (`span.rail-bg`, `span.rail-fill`, `span.rail-head`) inside `<ol class="dots" id="dots">`.
- **Reproduction:** Inspect `#dots` direct children in DOM or run W3C HTML Validator / axe-core.
- **Phase 2 Fix:** Wrap `<ol class="dots">` in a positioned container `<div class="dots-wrap" id="dots-wrap">` and move `.rail-bg`, `.rail-fill`, and `.rail-head` out of `<ol>` as siblings before `<ol>` inside `.dots-wrap` (updating `thread.js` to query the wrapper for rail geometry while keeping `<ol>` strictly `<li>`-only).

#### P1-3. Skip link (`Skip to content`) fails to move keyboard focus to `#main`
- **Location:** `index.html:27` (`<a class="skip" href="#main">`), `index.html:40` (`<main id="main">`)
- **Measured vs Threshold:**
  - Expected: Pressing `Enter` on `.skip` moves focus into `<main id="main">` so the next `Tab` enters main content (WCAG 2.4.1 Bypass Blocks).
  - Actual: Pressing `Enter` updates hash to `#main` and scrolls `scrollY = 96`, but `document.activeElement` resets to `<body>`. The next `Tab` returns to `.skip` / header navigation instead of bypassing the header.
- **Reproduction:** Load `index.html`, press `Tab` (focuses `Skip to content`), press `Enter`, inspect `document.activeElement` (`BODY`), press `Tab` again.
- **Phase 2 Fix:** Add `tabindex="-1"` to `<main id="main" tabindex="-1">` in `index.html` and add `main:focus { outline: none; }` in `assets/css/site.css` (leaving `:focus-visible` intact or suppressed cleanly on programmatic skip).

#### P1-4. `.intro` overlaps `.globe` across desktop widths `901px`–`1440px`
- **Location:** `assets/css/site.css:14, 133-141` (`.intro`), `assets/css/globe.css:2-8` (`.globe`)
- **Measured vs Threshold:**
  - Expected: `0px` horizontal overlap between `.intro` text/cards and `.globe` canvas/topo container.
  - Actual: `margin-left: var(--edge)` (`8.33vw`) + `max-width: min(40%, 600px)` places `.intro`'s right edge at `48.33vw`, while `.globe` occupies the right `52vw` (`left: 48vw`). Measured overlap: `3px` at `901–1024px`, `4px` at `1200–1366px` (`4px × 457px` at `1280×800`, where the Telkomsel proof box intersects the topo edge), `5px` at `1440px`. Clears only above `1500px` (`1920px`).
- **Reproduction:** Load `index.html` at `1280×800` and compare `getBoundingClientRect()` of `.intro` (`right: 618px`) vs `.globe` (`left: 614px`).
- **Phase 2 Fix:** Set `.intro { max-width: min(37.5vw, 560px); }` (or reduce `.globe { width: 50%; }` and add a `24px` gutter between columns) so `8.33vw + introWidth <= 48vw - 24px` at all widths `>= 901px`.

#### P1-5. Project stop labels overlap horizontally on `Mobility` line (`901px`–`1145px`)
- **Location:** `assets/css/thread.css:323-353, 422-449` (`.line .track`, `.stops em`), `index.html:127-133`
- **Measured vs Threshold:**
  - Expected: `0px` collision between adjacent `.stops em` labels at all desktop widths.
  - Actual: On the 5-stop `Mobility` line, `"NYC Transit Access"` (`left: 0`) collides with `"PGH Transit Atlas"` (`left: 50%; transform: translateX(-50%)`):
    - `901px`: **`50px` overlap**
    - `960px`: **`38px` overlap**
    - `1024px`: **`24px` overlap**
    - `1100px`: **`9px` overlap**
    - `1200px+`: `0px` (clears)
- **Reproduction:** Resize viewport to `1024×800`, scroll to `#projects`, inspect `Mobility` stops 1 and 2.
- **Phase 2 Fix:** Either move the mobile stacked-lines breakpoint from `max-width: 900px` to `max-width: 1150px` (for `.lines`/`.stops` specifically), or reduce `--when` to `150px` and stagger even/odd stop labels above/below the track between `901px` and `1180px`.

#### P1-6. Undersized touch targets (`< 44×44px`) on interactive links and unlinked stop label text
- **Location:** `assets/css/site.css:101-122, 335-337`, `assets/css/thread.css:367-408, 592-605`, `index.html:128-160`
- **Measured vs Threshold:**
  - Expected: `>= 44×44px` interactive touch targets (WCAG 2.5.5 / Apple HIG / checklist) and semantic links wrapping their visible label text.
  - Actual (measured bounding boxes):
    - `.brand`: `151.6×25px`
    - Header nav links (`The thread`, `Projects`, `Hire me`): `71.3×18px`, `53.7×18px`, `52.5×18px`
    - Thread CTA (`Start a conversation`): `18px` height
    - Footer link (`Open the allrize OS desktop`): `160.3×16px`
    - All 9 project stop `<a>` elements: **`15×15px`** box. (Agent B added `::before { inset: -14px }` on desktop = `43×43px`, 1px shy; on mobile `<= 900px` `inset: -8px` = **`31×31px`**.) Moreover, `<em>` is a sibling outside `<a>`, so focus outlines only ring the `15px` dot and native link interactions (middle-click / context menu / drag-URL) don't work on the text label.
- **Reproduction:** Inspect computed boxes of `header nav a`, `.stops a`, `.dot .body a`, and `footer a` at `375×812`.
- **Phase 2 Fix:**
  1. Add vertical padding (`min-height: 44px; display: inline-flex; align-items: center;`) to `.brand`, `.top nav a`, `.dot .body a`, and `footer a` (adjusting header/footer gaps so visual alignment is preserved).
  2. In `index.html` + `thread.css`, move `<em>` inside `<a>` for linking stops (or expand `.stops a::before` to `inset: -15px` on desktop and cover the full `<li>` row on mobile with `min-height: 44px`).

---

### P2 · Medium

#### P2-1. Top-right navigation & `.hud` sit over bright cyan topo contours without a backdrop scrim
- **Location:** `assets/css/site.css:89-122` (`header.top nav`), `assets/css/globe.css:41-68` (`.hud`)
- **Measured vs Threshold:** Visually verified in `vp-1280-top.png` and `vp-1920-top.png`: `The thread`, `Projects`, `Hire me`, and `.hud` (`40.44° N 80.00° W`) cross high-contrast cyan contour strokes of `topo-confluence.svg`, reducing effective local contrast below `4.5:1` where `#B4B4B4` crosses cyan lines.
- **Phase 2 Fix:** Add a crisp flat `background: var(--ground)` (or subtle solid `rgba(20, 20, 20, 0.88)` pill/plate with `border-radius: 0` — no `backdrop-filter`) behind `.hud` and give `.top nav` a subtle dark linear fade or solid `#141414` plate on desktop.

#### P2-2. Unrevealed timeline rows (`.dot`) and stops (`.stops li`) fall below `4.5:1` contrast while visible in viewport
- **Location:** `assets/css/thread.css:88-114` (`.dot`, `.dot .when`), `assets/css/thread.css:355-365` (`.stops li`)
- **Measured vs Threshold:**
  - Baseline `.dot` (`opacity: 0.35`): `#B4B4B4` `.yr` becomes `#4C4C4C` on `#141414` = **`2.15:1`** (FAIL `< 4.5:1`); `#E4E4E4` body becomes `#5D5D5D` = **`2.79:1`** (FAIL `< 4.5:1`).
  - Post-Agent B `.dot` (`opacity: 0.32`) × `.when` (`opacity: 0.75`) = `0.24` effective opacity: `#B4B4B4` `.yr` drops to **`1.61:1`** before scroll reveal! And unrevealed `.stops li` (`opacity: 0.34`) drops `#FFFFFF` labels to **`3.05:1`** (FAIL `< 4.5:1`).
  - Once scrolled past `62%` viewport height (`.on`), all rows reach `opacity: 1` and pass (`8.89:1`–`18.42:1`).
- **Phase 2 Fix:** Raise unrevealed `.dot` opacity to `>= 0.58` (yielding `>= 4.6:1` on `#E4E4E4`) or keep text at full `opacity: 1` (using `#B4B4B4` → `#FFFFFF` color transition) while animating only the dot pin fill and subtle `translateY`. Raise unrevealed `.stops li` opacity to `>= 0.55` (`>= 5.1:1` on `#FFFFFF`).

#### P2-3. Inactive UI borders (`var(--line)` `#3A3A3A` on `#141414`) fall below WCAG 1.4.11 `3:1` non-text contrast
- **Location:** `assets/css/site.css:4, 174`, `assets/css/globe.css:100`
- **Measured vs Threshold:** `#3A3A3A` on `#141414` measures **`1.62:1`** (threshold `3.0:1` for interactive control boundaries such as inactive `.views button` borders).
- **Phase 2 Fix:** Keep `--line: #3A3A3A` for decorative dividers, and introduce `--border-control: #5C5C5C` (`3.01:1` on `#141414`) for interactive `.views button` borders.

#### P2-4. `<meta property="og:image">` still references legacy `assets/og-image.png` (`544.6 KB`)
- **Location:** `index.html:10`
- **Measured vs Threshold:** Points to `https://allrize.tech/assets/og-image.png` (`1200×630`, `544,649 B`), whereas Agent C has now landed `assets/gen/og.png` (`1200×630`, `328,782 B`, 40% smaller).
- **Phase 2 Fix:** Update `index.html:10` to `https://allrize.tech/assets/gen/og.png` and add `og:image:width` (`1200`) and `og:image:height` (`630`).

#### P2-5. `.views` map switcher buttons sit below the fold on `1280×800` viewports
- **Location:** `assets/css/globe.css:2-8, 84-89`
- **Measured vs Threshold:** `.globe` is `top: -96px; height: 960px` (`bottom` at `y = 864px`), placing `.views` (`bottom: 40px`) at `y = 780–824px`, partially/fully cut off on standard `1280×800` laptops (`vp-1280-top.png`).
- **Phase 2 Fix:** Clamp desktop hero/globe height with `height: min(960px, max(720px, 100vh))` and `.hero { min-height: min(880px, calc(100vh - 96px)); }` so `.views` stays cleanly above the fold on `1280×800` and `1440×900`.

#### P2-6. No visual affordance distinguishing linking stops (`.stops a`) from non-linking stops (`.stops span.s`)
- **Location:** `assets/css/thread.css:367-378`, `index.html:128-160`
- **Measured vs Threshold:** 9 of 15 stops are `<a href>` links and 6 are non-linking `<span class="s">` stops, yet all 15 render identically (hollow circles with `cursor: pointer` post-Agent B). Users cannot distinguish clickable demos/PDFs from unlinked items without hovering.
- **Phase 2 Fix:** Differentiate linking stops visually (e.g., filled center dot, subtle underline on `<em>`, or square `↗` external indicator for external links) and use `cursor: default` on non-linking `span.s` (unless a preview card intentionally opens on click).

---

### P3 · Low

#### P3-1. `assets/hackathon-ai-policy.pdf` is `11.85 MB` (`12,421,214 B`)
- **Location:** `index.html:141` (`assets/hackathon-ai-policy.pdf`)
- **Impact:** Not fetched on initial page load (does not affect the `1.5 MB` budget), and opens validly (`%PDF-1.3`, 15 pages), but is slow to download on mobile networks when clicked.
- **Phase 2 Fix:** Re-compress embedded images in `assets/hackathon-ai-policy.pdf` (e.g., `gs -dPDFSETTINGS=/ebook`) to bring it under `~2 MB`.

#### P3-2. Fixed `height: 96px` on `header.top` and `height: 80px` on `footer` risk clipping when wrapped or zoomed
- **Location:** `assets/css/site.css:92, 324`
- **Measured vs Threshold:** At `375×812`, `header.top nav` wraps to a second row inside `height: 96px` (`vp-375-top.png`) and `footer` wraps to 2 lines inside `height: 80px` (`vp-375-bottom.png`) with tight vertical margins. At 200% text zoom (WCAG 1.4.4), fixed heights will overflow.
- **Phase 2 Fix:** Replace `height: 96px` / `height: 80px` with `min-height: 96px; padding: 16px var(--edge);` and `min-height: 80px; padding: 20px var(--edge);`.

#### P3-3. Minor soft glow on `.rail-head` (`thread.css:68`) & dead CSS rules in `site.css` / `globe.css` / `thread.css`
- **Location:** `assets/css/thread.css:68` (`box-shadow: 0 0 0 2px rgba(255,255,255,0.28), 0 0 8px rgba(255,255,255,0.85)`); unused rules: `.eyebrow` (`site.css:143`), `.proof .when` (`site.css:193`), `.hire .mono` (`site.css:279`), `.hud .k` (`globe.css:55`), `.hud-r` (`globe.css:70`), `.thread-head .mono`/`.thread-head p` (`thread.css:16-27`), `.lines-head .mono` (`thread.css:275`).
- **Phase 2 Fix:** If enforcing strict zero-glow cartographic styling, replace the `8px` blur on `.rail-head` with a crisp `1px` solid ring; prune unused CSS selectors if not planned for Phase 2 copy.

#### P3-4. `os.html` hash routing only runs on initial page boot (informational)
- **Location:** `os.html:2390-2402` (locked untouched)
- **Measured vs Threshold:** Navigating fresh from `index.html` to `os.html#tuyul` **passes 100%** (`#w-tuyul` opens, `tuyul.json` fetches, SVG chart renders, 0 errors). Changing the hash in-place on an already loaded `os.html` does not re-trigger `initialWindows()`. No action needed since `os.html` is locked untouched and `index.html` performs a full page navigation.

---

## Full Link & Asset Audit Table

### Links (`<a href>` in `index.html`)

| # | Line | Label / Element | `href` | Type | Verification Result | Status |
|---|---|---|---|---|---|---|
| 1 | 27 | `Skip to content` | `#main` | Internal anchor | Target `#main` exists; scrolls to `y=96`, but drops focus to `<body>` (see **P1-3**) | **WARN** |
| 2 | 29 | `allrize.tech` (`.brand`) | `#top` | Internal anchor | Target `#top` exists (`<section class="hero" id="top">`) | **PASS** |
| 3 | 34 | `The thread` | `#thread` | Internal anchor | Target `#thread` exists | **PASS** |
| 4 | 35 | `Projects` | `#projects` | Internal anchor | Target `#projects` exists | **PASS** |
| 5 | 36 | `Hire me` | `#hire` | Internal anchor | Target `#hire` exists | **PASS** |
| 6 | 116 | `Start a conversation` | `#hire` | Internal anchor | Target `#hire` exists | **PASS** |
| 7 | 128 | `NYC Transit Access` | `https://nyc-transit-intel.netlify.app` | External | `HTTP 200` (`text/html`, 3.21s, `100.3 KB`) | **PASS** |
| 8 | 129 | `PGH Transit Atlas` | `https://rzrizaldy.github.io/pgh-transit-atlas/` | External | `HTTP 200` (`text/html`, 0.22s, `154.1 KB`) | **PASS** |
| 9 | 130 | `Chicago Crash Intel` | `https://rzrizaldy.github.io/chicago_crash_dashboard/` | External | `HTTP 200` (`text/html`, 0.07s, `124.8 KB`) | **PASS** |
| 10 | 141 | `AI surveillance policy, 2nd` | `assets/hackathon-ai-policy.pdf` | Local PDF | `HTTP 200` (`application/pdf`), valid `%PDF-1.3` + `%%EOF`, 15 pp, `12,421,214 B` (`11.85 MB`, see **P3-1**) | **PASS** |
| 11 | 149 | `tSurvey sampling` | `https://tsurvey.id` | External | `HTTP 200` (`text/html`, 1.95s, `21.1 KB`) | **PASS** |
| 12 | 157 | `Tuyul trading` | `os.html#tuyul` | Local page + hash | `HTTP 200`, fresh load opens `#w-tuyul`, loads `assets/tuyul.json`, renders SVG chart, `0` errors | **PASS** |
| 13 | 158 | `LPDP CTRL+F` | `https://lpdpfind.allrize.tech` | External | `HTTP 200` (`text/html`, 0.14s, `28.7 KB`) | **PASS** |
| 14 | 159 | `twin.md` | `https://rzrizaldy.github.io/twin_md/` | External | `HTTP 200` (`text/html`, 0.08s, `16.1 KB`) | **PASS** |
| 15 | 160 | `BukuGambar.AI` | `https://colorize.allrize.tech/` | External | `HTTP 200` (`text/html`, 0.18s, `14.9 KB`) | **PASS** |
| 16 | 173 | `Email me` | `mailto:rutomo@andrew.cmu.edu` | Mailto | Valid `mailto:` URI format | **PASS** |
| 17 | 174 | `Resume PDF` | `assets/resume.pdf` | Local PDF | `HTTP 200` (`application/pdf`), valid `%PDF-1.7` + `%%EOF`, 2 pp, `136,875 B` (`133.7 KB`) | **PASS** |
| 18 | 175 | `LinkedIn` | `https://linkedin.com/in/rizaldykautsar` | External | `HTTP 200` (`text/html`, 0.21s) | **PASS** |
| 19 | 182 | `Open the allrize OS desktop` | `os.html` | Local page | `HTTP 200`, boots desktop (`w-hello`, `w-projects`, `w-quest`), `0` console/page/network errors | **PASS** |

### Images, Icons & Meta Assets

| Asset | Usage | HTTP | Natural Dims | Rendered Dims (1280) | File Size | `alt` / Notes | Status |
|---|---|---|---|---|---|---|---|
| `assets/topo-confluence.svg` | Hero `.topo` `<img>` | `200` | SVG | Full `.globe` (`666×960`) | `193.2 KB` | `alt=""` (decorative) — largest initial asset | **PASS** |
| `assets/logos/worldbank.svg` | Proof + Marquee | `200` | `124×25` | `129×26` / `139×28` | `6.0 KB` | `alt="The World Bank"` (dup group `aria-hidden`) | **PASS** |
| `assets/logos/telkomsel.svg` | Proof + Marquee | `200` | `1634×445` | `88×24` / `95×26` | `12.6 KB` | `alt="Telkomsel"` | **PASS** |
| `assets/logos/cmu.svg` | Marquee | `200` | SVG | `177×18` | `12.8 KB` | `alt="Carnegie Mellon University"` | **PASS** |
| `assets/logos/singtel.svg` | Marquee | `200` | `200×110` | `62×34` | `7.4 KB` | `alt="Singtel"` | **PASS** |
| `assets/logos/gojek.svg` | Marquee | `200` | `119×28` | `111×26` | `1.8 KB` | `alt="Gojek"` | **PASS** |
| `assets/logos/tokopedia.svg` | Marquee | `200` | `400×87` | `110×24` | `3.6 KB` | `alt="Tokopedia"` | **PASS** |
| `assets/logos/bukalapak.svg` | Marquee | `200` | `248×40` | `149×24` | `16.0 KB` | `alt="Bukalapak"` | **PASS** |
| `assets/logos/mandiri.svg` | Marquee | `200` | `227×66` | `103×30` | `7.5 KB` | `alt="Bank Mandiri"` | **PASS** |
| `assets/logos/bps.svg` | Marquee (`.mq-bps`) | `200` | `1841×1427` | `41×32` | `20.9 KB` | `alt=""` (adjacent text `"Badan Pusat Statistik"`) | **PASS** |
| `assets/logos/lazada.svg` | Marquee | `200` | `1551×406` | `99×26` | `16.6 KB` | `alt="Lazada"` | **PASS** |
| `assets/logos/ura.png` | Marquee | `200` | `197×183` | `47×44` | `26.8 KB` | `alt="Urban Redevelopment Authority of Pittsburgh"` | **PASS** |
| `assets/brand/allrize-favicon.svg` | `<link rel="icon">` | `200` | SVG | — | `1.1 KB` | `type="image/svg+xml"` | **PASS** |
| `assets/brand/favicon.ico` | `<link rel="icon">` | `200` | ICO | — | `7.2 KB` | `sizes="any"` | **PASS** |
| `assets/brand/allrize-favicon-180.png` | `apple-touch-icon` | `200` | `180×180` | — | `5.9 KB` | Valid PNG | **PASS** |
| `https://allrize.tech/assets/og-image.png` | `meta[og:image]` | `200` | `1200×630` | — | `544.6 KB` | Live `200`, but Phase 2 should wire `assets/gen/og.png` (`328.8 KB`, `1200×630`) (**P2-4**) | **WARN** |
| `assets/gen/stops/*.webp` (15 files) | Lazy hover previews (Agent B/C) | `200` (on hover) | — | — | Not fetched on initial load | All 15 WebP files present in `assets/gen/stops/` | **PASS** |

---

## Full Color Contrast Audit Table (WCAG 2.1 AA)

Thresholds: **4.5:1** normal text, **3.0:1** large text (`>= 24px` normal or `>= 18.66px` bold), **3.0:1** non-text UI components/focus indicators.

| Element / State | Foreground (Effective) | Background (Effective) | Font Size / Weight | Ratio | Threshold | Result |
|---|---|---|---|---|---|---|
| `.brand b` (`allrize`) | `#FFFFFF` | `#141414` | `20px / 700` (Large) | `18.42:1` | `3.0:1` | **PASS** |
| `.brand .tech` (`.tech`) | `#9A9A9A` | `#141414` | `20px / 400` | `6.55:1` | `4.5:1` | **PASS** |
| `header.top nav a` (rest) | `#FFFFFF` | `#141414`* | `15px / 400` | `18.42:1`* | `4.5:1` | **PASS*** *(see P2-1 over topo)* |
| `a:hover` / `nav a:hover` (`var(--teal)`) | `#189D9C` | `#141414` | `15px / 400` | `5.56:1` | `4.5:1` | **PASS** |
| `footer a:hover` (`var(--teal)`) | `#189D9C` | `#141414` | `13px / 400` | `5.56:1` | `4.5:1` | **PASS** |
| `.dot .body a:hover` (`var(--teal)`) | `#189D9C` | `#141414` | `15px / 700` | `5.56:1` | `4.5:1` | **PASS** |
| `.hud .v` (`PITTSBURGH · THREE RIVERS`) | `#FFFFFF` | `#141414`* | `13px / 400` | `18.42:1`* | `4.5:1` | **PASS*** *(see P2-1 over topo)* |
| `.hud .c` (coordinates, `var(--subtle)`) | `#B4B4B4` | `#141414`* | `11px / 400` | `8.89:1`* | `4.5:1` | **PASS*** *(see P2-1 over topo)* |
| `.views button` (inactive, `rgba(20,20,20,.78–.86)` over `#1d2629`) | `#FFFFFF` | `#161819` | `12px / 400` | `17.83:1` | `4.5:1` | **PASS** |
| `.views button[aria-pressed="true"]` | `#141414` | `#FFFFFF` | `12px / 400` | `18.42:1` | `4.5:1` | **PASS** |
| Canvas city label (`BANDUNG`, etc.) | `#FFFFFF` | `#1D2629` | `11px / 500` | `15.42:1` | `4.5:1` | **PASS** |
| Canvas city sublabel (`CMU · URA`, etc.) | `#B4B4B4` | `#1D2629` | `10px / 400` | `7.44:1` | `4.5:1` | **PASS** |
| `h1` (`Signals, mapped into solutions.`) | `#FFFFFF` | `#141414` | `61.4px / 700 & 400` (Large) | `18.42:1` | `3.0:1` | **PASS** |
| `.lede` (`var(--muted)`) | `#E4E4E4` | `#141414` | `19px / 400` | `14.49:1` | `4.5:1` | **PASS** |
| `.caps span` (`var(--subtle)`) | `#B4B4B4` | `#141414` | `16px / 400` | `8.89:1` | `4.5:1` | **PASS** |
| `.proof span` / `b` | `#FFFFFF` | `#141414` | `16px / 400 & 700` | `18.42:1` | `4.5:1` | **PASS** |
| `.mq-group .mono` (`ACCOLADES FROM`) | `#B4B4B4` | `#141414` | `12px / 400` | `8.89:1` | `4.5:1` | **PASS** |
| `.mq-bps` (`opacity: 0.85`) | `#DCDCDC` | `#141414` | `14px / 700` | `13.40:1` | `4.5:1` | **PASS** |
| `.dot.on .when .yr` (revealed) | `#B4B4B4` | `#141414` | `15px / 400` | `8.89:1` | `4.5:1` | **PASS** |
| `.dot.on p` (revealed) | `#E4E4E4` | `#141414` | `16px / 400` | `14.49:1` | `4.5:1` | **PASS** |
| `.dot.on h3` (revealed) | `#FFFFFF` | `#141414` | `22px / 700` (Large) | `18.42:1` | `3.0:1` | **PASS** |
| `.dot:not(.on) p` (dimmed `op: 0.35`) | `#5D5D5D` | `#141414` | `16px / 400` | **`2.79:1`** | `4.5:1` | **FAIL (P2-2)** |
| `.dot:not(.on) .yr` (dimmed `op: 0.35` / `0.24` post-B) | `#4C4C4C` / `#3A3A3A` | `#141414` | `15px / 400` | **`2.15:1` / `1.61:1`** | `4.5:1` | **FAIL (P2-2)** |
| `.stops li.on em` (revealed) | `#FFFFFF` | `#141414` | `14px / 400` | `18.42:1` | `4.5:1` | **PASS** |
| `.stops li:not(.on) em` (post-B `op: 0.34`) | `#646464` | `#141414` | `14px / 400` | **`3.05:1`** | `4.5:1` | **FAIL (P2-2)** |
| `.line .name` (revealed / unrevealed post-B) | `#FFFFFF` / `#B4B4B4` | `#141414` | `18px / 700` | `18.42:1` / `8.89:1` | `4.5:1` | **PASS** |
| `.hire h2` | `#141414` | `#FFFFFF` | `66.6px / 700 & 400` (Large) | `18.42:1` | `3.0:1` | **PASS** |
| `.hire .mono` *(unused rule in CSS)* | `#5E5E5E` | `#FFFFFF` | `12px / 400` | `6.48:1` | `4.5:1` | **PASS** |
| `.hire p` | `#3A3A3A` | `#FFFFFF` | `17px / 400` | `11.37:1` | `4.5:1` | **PASS** |
| `.cta a.primary` (`Email me`) | `#FFFFFF` | `#141414` | `16px / 700` | `18.42:1` | `4.5:1` | **PASS** |
| `.cta a` (`Resume PDF`, `LinkedIn`) | `#141414` | `#FFFFFF` | `16px / 400` | `18.42:1` | `4.5:1` | **PASS** |
| `footer` & `footer a` (`var(--subtle)`) | `#B4B4B4` | `#141414` | `13px / 400` | `8.89:1` | `4.5:1` | **PASS** |
| Focus ring `var(--teal)` on `#141414` | `#189D9C` | `#141414` | `2px solid` (Non-text) | `5.56:1` | `3.0:1` | **PASS** |
| Focus ring `var(--teal)` on `#FFFFFF` (`.hire`) | `#189D9C` | `#FFFFFF` | `2px solid` (Non-text) | `3.31:1` | `3.0:1` | **PASS** |
| Plum stop border (`var(--plum)`) | `#9A8A94` | `#141414` | `3px` (Non-text) | `5.65:1` | `3.0:1` | **PASS** |
| Control border `var(--line)` (`.views button`) | `#3A3A3A` | `#141414` | `1px` (Non-text) | **`1.62:1`** | `3.0:1` | **FAIL (P2-3)** |

---

## Viewport, Reduced Motion & Performance Metrics

### Responsive Viewport Matrix

| Viewport | Doc Height | Max Horiz. Overflow | `.intro` / `.globe` Overlap | Stop Label Overlaps | Header Nav Wrap | Console / Net Errors |
|---|---|---|---|---|---|---|
| `375 × 812` | `5,687 px` | `0 px` | None (stacked) | None (vertical list) | Yes (fits `96px`) | `0 / 0` |
| `768 × 1024` | `4,455 px` | `0 px` | None (stacked) | None (vertical list) | No | `0 / 0` |
| `901 × 800` *(probe)* | — | `0 px` | **`3 px`** | **`50 px`** (Mobility 1–2) | No | `0 / 0` |
| `1024 × 800` *(probe)* | — | `0 px` | **`3 px`** | **`24 px`** (Mobility 1–2) | No | `0 / 0` |
| `1280 × 800` | `3,679 px` | `0 px` | **`4 px`** (`× 457px`) | None | No | `0 / 0` |
| `1440 × 800` *(probe)* | — | `0 px` | **`5 px`** | None | No | `0 / 0` |
| `1920 × 1080` | `3,694 px` | `0 px` | None | None | No | `0 / 0` |

### `prefers-reduced-motion: reduce` Verification

| Check | Pass 1 (Baseline `00:57:12Z`) | Pass 2 (Post-Agent A/B `00:59:35Z`) |
|---|---|---|
| Marquee animation stopped (`animation-name: none`) & duplicate hidden (`display: none`) | PASS | PASS |
| Marquee wraps cleanly without clipping logos | **FAIL** (`scrollW 2371 > 1280`, `2296 > 375`) | **FAIL** (unchanged in `site.css` — **P1-1**) |
| Timeline rail, all 9 dots (`opacity: 1`), trunk, and all 4 project lines (`--p: 1`, `dashoffset: 0`) visible immediately | PASS | PASS |
| Globe renders static final state with no auto-tour and zero rAF loop draws | **FAIL** (no tour, but rAF spun at `60 FPS` / 72 draws in 1.2s) | **PASS** (Agent A fixed: **`0` canvas draws in 1.0s**) |

### Performance, Page Weight & Globe Runtime (`1280×800`, Cache Disabled)

| Metric | Measured Value | Budget / Target | Status |
|---|---|---|---|
| **Total Initial Transfer (Baseline / Post-Agent A+B)** | `485.1 KB` (`496,761 B`) / **`530.8 KB` (`543,498 B`)** across 24 requests | `< 1,536 KB` (`1.5 MB`) | **PASS** |
| **Largest Initial Assets** | `topo-confluence.svg` (`193.4 KB`), `globe-dots.json` (`72.8 KB`), `globe.js` (`37.6 KB` post-A), `ura.png` (`26.9 KB`), `bps.svg` (`21.1 KB`), 4 Google WOFF2 fonts (`52.5 KB` total) | — | **PASS** |
| **DOMContentLoaded / Load** | `45 ms` / `79 ms` | `< 1,000 ms` | **PASS** |
| **First Contentful Paint (FCP)** | `72 ms` | `< 1,800 ms` | **PASS** |
| **Largest Contentful Paint (LCP)** | `72 ms` (`<img>` `.topo`) | `< 2,500 ms` | **PASS** |
| **Cumulative Layout Shift (CLS)** | `0.0002` | `< 0.1` | **PASS** |
| **Globe On-Screen FPS** | `60.5 FPS` (baseline) / **`60.6 FPS`** (post-Agent A) | `>= 50 FPS` | **PASS** |
| **Globe Off-Screen rAF Pause** | **`0` draws** in 2.0s / 1.5s when scrolled to `#hire` | `0` draws | **PASS** |
| **Accessibility Tree (`Accessibility.getFullAXTree`)** | `0` unnamed links/buttons; 4 view buttons expose `pressed=true/false` | `0` unnamed controls | **PASS** |
| **Lighthouse CLI** | *Not installed locally* — substituted with full CDP CWV + Network + AXTree + Contrast audit above | — | *N/A* |

---

## Phase 2 Post-Fix Verification

**Verified:** `2026-12-10T01:13:11Z`  
**Branch:** `redesign-antigravity`  
**Scope:** All `P1` (`P1-1`–`P1-6`), all `P2` (`P2-1`–`P2-6`), plus `P3-2` and `P3-3` resolved. (`P3-1` `assets/hackathon-ai-policy.pdf` and `P3-4` `os.html` intentionally untouched per locked-file rules.)

### Issue Resolution Summary

| Issue | Status | Resolution Applied | Verified Measurement |
|---|---|---|---|
| **P1-1** | **FIXED** | Wrapped `.mq-group` under `@media (prefers-reduced-motion: reduce)` (`flex-wrap: wrap; flex-shrink: 1; row-gap: 20px; column-gap: 36px; padding-right: 0`) with `.mq-track { width: auto; padding: 0 var(--edge); }` | `0` clipped logos across `375`, `768`, `1280`, `1920` (`scrollWidth === clientWidth`) |
| **P1-2** | **FIXED** | Wrapped `<ol id="dots">` in `<div class="dots-wrap" id="dots-wrap">`; moved `.rail-bg`, `.rail-fill`, and injected `.rail-head` into `.dots-wrap`; added `data-slug` on all 15 stop `<li>` items | `0` invalid direct children in `<ol id="dots">` (`<li>`-only); `15/15` `data-slug` match `assets/gen/stops/*.webp` |
| **P1-3** | **FIXED** | Added `tabindex="-1"` on `<main id="main" tabindex="-1">` and `main:focus { outline: none; }` | Tab → `.skip`, Enter → `document.activeElement.id === "main"` |
| **P1-4** | **FIXED** | Adjusted `.intro { max-width: min(37.5vw, 560px); }` and `.globe { width: 50%; }` | `0px` overlap; clean positive gutter: `30px` (`901`), `35px` (`1024`), `38px` (`1100`), `41px` (`1160`), `43px` (`1200`), `46px` (`1280`), `53px` (`1440`), `233px` (`1920`) |
| **P1-5** | **FIXED** | Switched `#lines`/`.stops` to stacked list layout at `@media (max-width: 1160px)` with vertical trunk aligned to `--when` and updated `thread.js` `stackedLinesQuery` | `0px` stop-label overlap across all 10 tested widths (`375`–`1920`); `0px` spine X delta and `-0.98px` (zero-gap) rail→trunk join |
| **P1-6** | **FIXED** | Added `min-height: 44px; display: inline-flex; align-items: center;` to `.brand`, `.top nav a`, `.dot .body a`, `.cta a`, `footer a`; moved `<em>` inside `<a>` on all 9 linked stops (`44×44px` hit box on desktop, full-row `min-height: 44px` on `<= 1160px`) | `0` undersized interactive targets across all 10 viewports |
| **P2-1** | **FIXED** | Added flat square-corner scrim `background: rgba(20, 20, 20, 0.9)` (`border-radius: 0`, no `backdrop-filter`) to `.hud` and desktop `.top nav` | Over bright cyan `#189D9C`: `.hud .v` & `.top nav a` `16.39:1`, `.hud .c` `7.90:1` |
| **P2-2** | **FIXED** | Removed compound low opacity on `.dot`/`.dot .when`; transitioned crisp resting colors (`#8E8E8E`–`#A8A8A8`) to revealed palette; raised unrevealed `.stops li` opacity to `0.60` | Unrevealed `.dot`: `5.62:1` (`.yr`), `6.55:1` (location & `p`), `7.75:1` (`h3`), `8.89:1` (`a`), `7.13:1` (`.stops em`); Revealed: `8.89:1`–`18.42:1` |
| **P2-3** | **FIXED** | Added `--border-control: #686868` in `site.css` and applied to `.views button` border in `globe.css` | `3.31:1` on `#141414` (`>= 3.0:1` WCAG 1.4.11 PASS) |
| **P2-4** | **FIXED** | Wired `https://allrize.tech/assets/gen/og.png` into `og:image` + `twitter:image` and added `og:image:width` (`1200`) / `og:image:height` (`630`) | Local `assets/gen/og.png` verified `1200×630` (`328.8 KB`) |
| **P2-5** | **FIXED** | Clamped desktop `.hero { min-height: min(860px, max(640px, calc(100vh - 96px))); }` and anchored `.globe { top: -96px; bottom: 0; }` | `.views` 100% above the fold at `1280×800` (`bottom: 764px <= 800px`) and `1440×900` (`bottom: 864px <= 900px`) |
| **P2-6** | **FIXED** | Styled linked stops (`.stops a`) with subtle underline (`rgba(255,255,255,0.42)`, intensifying to `var(--c)` on hover/focus) + center pip dot inside ring; kept unlinked stops as hollow rings (`cursor: default`, no underline) | Clear visual distinction with zero invented text/icons |
| **P3-2** | **FIXED** | Replaced fixed `height: 96px`/`80px` on `header.top`/`footer` with `min-height: 96px`/`80px` + vertical padding | Clean wrapping at `375px` and 200% zoom without clipping |
| **P3-3** | **FIXED** | Replaced `.rail-head` blurred `box-shadow` with sharp solid `outline: 1px solid rgba(255,255,255,0.55); outline-offset: 2px;` (`box-shadow: none`); pruned unused CSS rules across `site.css`, `globe.css`, `thread.css` | `boxShadow: "none"` verified; dead selectors removed |

### Phase 2 Automated Regression Check Summary

- **Copy Lock & Protected Files:** Visible `<body>` text 100% identical to `HEAD:index.html`; `os.html` and `assets/hackathon-ai-policy.pdf` untouched; `os.html#tuyul` boots `#w-tuyul` with SVG chart and `0` errors.
- **Viewports Tested (`10`):** `375×812`, `768×1024`, `901×800`, `1024×800`, `1100×800`, `1160×800`, `1200×800`, `1280×800`, `1440×900`, `1920×1080` — `0px` horizontal overflow, `0` console/runtime/network errors, `0` label collisions, `0` undersized targets, `0px` rail→trunk discontinuity.
- **Interactive Preview Cards:** Hovering stops loads `640×400` (`16:10`) WebP previews from `assets/gen/stops/*.webp`; missing-image fallback verified cleanly.
- **Performance & Motion:** Initial transfer **`535.2 KB`** (`24` requests, `< 1.5 MB` budget); globe **`60 FPS`** on-screen, **`0` draws** off-screen, and **`0` draws** under `prefers-reduced-motion: reduce`.
- **Visual Verification:** All 8 post-fix screenshots captured and visually inspected (`phase2-after/after-1440x900-*.png`, `after-375x812-*.png`, `after-1280x800-reduced-motion.png`).
