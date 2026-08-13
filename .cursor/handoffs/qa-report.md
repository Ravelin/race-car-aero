# QA Report: Aero Works

| Field | Value |
|-------|-------|
| **Date** | 2026-08-13 |
| **URL** | http://127.0.0.1:8000/ |
| **Branch** | master |
| **Commit** | — (no commits yet) |
| **PR** | — |
| **Tier** | Standard |
| **Scope** | Full explainer: stations, sliders/model, HUD/panel, About modal, van/labels |
| **Duration** | ~20 min |
| **Pages visited** | 1 (single-page canvas explainer) |
| **Screenshots** | 5 (landing, datum HUD, About modal, zoom-fit labels, stall-at-fit) |
| **Framework** | Vanilla JS + Canvas 2D (isometric explainer) |
| **Index** | [All QA runs](./index.md) |

## Health Score: 93/100

| Category | Score |
|----------|-------|
| Console | 100 |
| Links | 95 |
| Visual | 90 |
| Functional | 96 |
| UX | 92 |
| Performance | 95 |
| Accessibility | 82 |

Baseline (before fixes): **68/100**. Overall health feels: **Good**.

## Top 3 Things to Fix

1. **ISSUE-001: HUD/panel ignored live sliders** — fixed: `paint()` now calls `Sim.planNow()` so bars and totals move with `model.js`.
2. **ISSUE-002: Stall/overheat HUD hidden while reading** — fixed: warnings now outrank the reading-stop note.
3. **ISSUE-005: Label crowding at fit-world zoom** — deferred (do not restyle): Wind Gate plate sits on the van; Expansion Yard stacks above Tail Plane.

## Console Health

| Error | Count | First seen |
|-------|-------|------------|
| — | 0 | — |

Pre-fix: `Failed to load resource: 404 favicon.ico` at `http://127.0.0.1:8000/favicon.ico` (1). Cleared by an inline SVG favicon.

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 1 |
| Medium | 2 |
| Low | 2 |
| **Total** | **5** |

### Acceptance checks

| Check | Result |
|-------|--------|
| 1. `node --check` every `js/*.js` | **PASS** (7/7, before and after fixes) |
| 2. Load page, no console/page errors | **PASS** after ISSUE-003 (was favicon 404 only) |
| 3. Step/run every station (Sim.step at high speed) | **PASS** — Wind Gate → Splitter Quay → Wheel Court → Radiator Works → Venturi Cellars → Expansion Yard → Tail Plane → Wake Wharf, two parcels, then `done` |
| 4. Slider experiments (numbers move because `model.js` moved) | **PASS** after ISSUE-001 |
| 5. Visual: van visible, district labels, panel bars match model | **PASS** |

Datum at 250 km/h / 50 mm / cooling 1: **q 2954 Pa, 16.0 kN (1630 kg), drag 3.54 kN, L/D 4.52, balance 46% front, floor 59%**. Ride 80 mm: total 1172 kg, underfloor 9.4→6.1 kN, wing stays 1.9 kN. Ride 22 mm: stall HUD + load collapse (926 kg, floor 3.8 kN). Cooling 40%: overheat HUD, heat margin **−46.0 kW**. Reset (⟲) replays the slow tour (`reading: true`, ~26 s); Run keeps what was read (`reading: false`). About modal includes the fidelity ledger (Genuinely computed / Assumed / Deliberately faked) and closes via ×, overlay, and Escape.

## Issues

### ISSUE-001: HUD/panel ignored live slider model

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | http://127.0.0.1:8000/ |

**Description:** `Aero.compute()` / `Sim.planNow()` updated when Air speed, Ride height, or Cooling moved, but the HUD, parcel stats, waterfall bars, and stall/overheat copy kept the last charged `Sim.state.plan`. At 80 mm and 22 mm the panel still showed 1630 kg / L/D 4.52 / floor 9.4 kN. Expected: unpaid bars and totals follow the live model immediately.

**Repro Steps:**

1. Navigate to http://127.0.0.1:8000/ and wait for the first reading stop.
2. Drag Ride height to 80 mm (or 22 mm).
3. **Observe (before fix):** label updates to 80 mm but Downforce / L/D / Underfloor bar stay at the 50 mm datum. **After fix:** 1630 kg → 1172 kg, Underfloor 9.4 → 6.1 kN, wing unchanged at 1.9 kN.

---

### ISSUE-002: Stall and overheat HUD notes suppressed during a reading stop

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | http://127.0.0.1:8000/ |

**Description:** `hudNote()` returned the reading-hold message before checking `plan.stalled` / `plan.overheat`, so the required HUD warnings never appeared on a first-visit stop. Expected: 22 mm shows the floor-stall warning; cooling 40% at 250 km/h shows the overheat warning.

**Repro Steps:**

1. Stop on any first-visit station (default boot).
2. Set Ride height to 22 mm, or Cooling to 40% at 250 km/h.
3. **Observe (before):** HUD stayed on “holding here so you can read the panel”. **After:** stall / overheat warnings show.

---

### ISSUE-003: Missing favicon caused a console 404

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | console |
| **URL** | http://127.0.0.1:8000/favicon.ico |

**Description:** Chromium requested `/favicon.ico` and logged `Failed to load resource: 404`. No JS exception, but it failed the “no console errors” check and would fail `smoke.mjs` console gating.

**Repro Steps:**

1. Open http://127.0.0.1:8000/ with an empty cache.
2. Inspect the console.
3. **Observe (before):** 404 for favicon.ico. **After:** zero console errors.

---

### ISSUE-004: Floor stall used a strict `<` vs stall height

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional |
| **URL** | http://127.0.0.1:8000/ |

**Description:** `stalled()` and `groundScale()` used `mean < H_STALL`. At the slider minimum (22 mm) mean equals 28 mm stall height; stall only fired because `22/1000 + 0.006` is `0.027999…` in IEEE-754. Expected: 22 mm stalls by design.

**Repro Steps:**

1. Set Ride height to 22 mm.
2. **Observe (before):** stall happened only via floating-point rounding. **After:** `<= H_STALL` so 22 mm is a real stall cliff.

---

### ISSUE-005: District plates crowd at fit-world zoom

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | visual |
| **URL** | http://127.0.0.1:8000/ |

**Description:** After ⤢ (fit whole works), all eight district plates are on screen and readable, but Wind Gate sits on the van and Expansion Yard stacks above Tail Plane. Overlap nudging already runs; further layout would be a restyle, which is out of scope.

**Repro Steps:**

1. Click ⤢ (Fit whole works).
2. **Observe:** every district is labelled; some plates overlap the van or each other.

---

## Fixes Applied (if applicable)

| Issue | Fix Status | Commit | Files Changed |
|-------|-----------|--------|---------------|
| ISSUE-001 | verified | uncommitted | `js/ui.js`, `js/render.js` |
| ISSUE-002 | verified | uncommitted | `js/ui.js` |
| ISSUE-003 | verified | uncommitted | `index.html` |
| ISSUE-004 | verified | uncommitted | `js/model.js` |
| ISSUE-005 | deferred | — | — |

### Before/After Evidence

#### ISSUE-001: HUD/panel ignored live slider model
**Before:** Ride height 80 mm / 22 mm / cooling 40% left panel at 1630 kg, L/D 4.52, Underfloor 9.4 kN; `Sim.planNow().liftN` had already moved (11489 / stall true / overheat true).
**After:** 80 mm → 1172 kg, floor 6.1 vs wing 1.9; 22 mm → 926 kg + stall copy; cooling 40% → heat margin −46.0 kW + overheat HUD.

#### ISSUE-002: Stall/overheat HUD notes
**Before:** HUD stayed on the reading-hold line during slider experiments.
**After:** HUD shows “⚠ floor stalled…” at 22 mm and “⚠ cooling cannot dump the heat…” at cooling 40%.

#### ISSUE-003: Favicon 404
**Before:** console error on `/favicon.ico`.
**After:** inline SVG `rel="icon"`; console empty.

#### ISSUE-004: Stall comparison
**Before:** `mean < H_STALL` (22 mm only via FP).
**After:** `mean <= H_STALL` in `stalled()` and `groundScale()`.

---

## Regression Tests

| Issue | Test File | Status | Description |
|-------|-----------|--------|-------------|
| ISSUE-001–004 | `smoke.mjs` | skipped | Project has no local Playwright (`npm i -D playwright` required). Equivalent station walk + console check run via browser QA. |
| ISSUE-001 | — | deferred | No automated assertion that `UI.paint` uses `planNow()` vs cached `state.plan`. |

### Deferred Tests

#### ISSUE-001: Slider live-model panel
**Precondition:** App booted, first station reading.
**Action:** Set ride height to 80 mm, then 22 mm; set cooling to 0.4 at 250 km/h.
**Expected:** Panel kg / bars / HUD warnings change immediately from `Aero.compute()`.
**Why deferred:** `smoke.mjs` only steps stations and watches console; it does not assert slider → HUD coupling.

---

## Ship Readiness

| Metric | Value |
|--------|-------|
| Health score | 68 → 93 (+25) |
| Issues found | 5 |
| Fixes applied | 4 (verified: 4, best-effort: 0, reverted: 0) |
| Deferred | 1 (ISSUE-005 label crowding) |

**PR Summary:** "QA found 5 issues, fixed 4, health score 68 → 93. Sliders now drive the live aero model on the panel; stall/overheat HUD warnings show; favicon 404 gone. Explainer is ship-ready as a static teaching piece."

---

## Regression (if applicable)

| Metric | Baseline | Current | Delta |
|--------|----------|---------|-------|
| Health score | 68 | 93 | +25 |
| Issues | 5 open | 1 deferred | −4 |

**Fixed since baseline:** ISSUE-001 stale `state.plan` in `paint()`; ISSUE-002 HUD warning priority; ISSUE-003 favicon; ISSUE-004 stall `<=`.
**New since baseline:** none.
