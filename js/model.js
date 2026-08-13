/* model.js: how a closed-cockpit race car makes (and pays for) downforce.
 *
 * THIS IS THE LESSON. Every number on the panel comes out of compute() below.
 * Nothing here is a table of pre-baked results: drag a slider and the
 * coefficients move, so the forces move.
 *
 * Teaching car: a generic Le Mans-style prototype / GT racer — closed body,
 * underfloor venturi, cooling ducts, a modest rear wing. Not an open-wheel
 * car and not a year-accurate regulation model.
 *
 * The honest boundary, restated in the About modal and the README:
 *
 *   Genuinely computed  q = 1/2 rho V^2; per-station lift and drag from
 *                       q * S * C_L and q * S * C_D; ride-height scale with
 *                       a stall cliff; cooling drag and floor penalty;
 *                       aero balance from station moment arms; heat dump
 *                       vs heat need.
 *   Assumed             ISA density, frontal area, wheelbase, the split of
 *                       C_L / C_D across stations, stall height, heat figures.
 *   Deliberately faked  no viscosity, no vortices, no yaw, no unsteadiness.
 *                       Continuity + Bernoulli is the teaching model.
 */
(function (global) {
  'use strict';

  var RHO = 1.225;                 // ASSUMED: ISA sea-level kg/m^3
  var S = 2.00;                    // ASSUMED: frontal area m^2, closed prototype
  var WHEELBASE = 2.98;            // ASSUMED: m, typical LMP / DPi
  var H_REF = 0.050;               // m: 50 mm front ride height teaching datum
  var H_STALL = 0.028;             // ASSUMED: mean ride height where the floor stalls
  var RAKE = 0.012;                // ASSUMED: rear sits 12 mm higher than front (fixed)
  var V_REF = 250 / 3.6;           // m/s: the speed the coefficients are quoted at
  var G = 9.80665;

  /* Heat. Prototypes reject a large fraction of fuel energy through the
     radiators; the numbers are order-of-magnitude, not a cooling map. */
  var Q_NEED_REF = 90;             // ASSUMED kW the powertrain wants dumped at V_REF
  var Q_CAP_REF = 110;             // ASSUMED kW the ducts can dump at cooling = 1, V_REF

  /* Station coefficients at (H_REF, RAKE, cooling = 1). The floor is the
     factory; the wing is a trim tab. Wheels are the drag bill you cannot
     negotiate. */
  var STATIONS = [
    { id: 'freestream', label: 'Free stream',  cl: 0,    cd: 0,     arm: -1.20, heat: false },
    { id: 'splitter',   label: 'Splitter',     cl: 0.28, cd: 0.040, arm: -0.35, heat: false },
    { id: 'arches',     label: 'Wheel arches', cl: 0.05, cd: 0.155, arm:  0.15, heat: false },
    { id: 'cooling',    label: 'Cooling',      cl: 0.02, cd: 0.085, arm:  1.05, heat: true  },
    { id: 'floor',      label: 'Underfloor',   cl: 1.70, cd: 0.075, arm:  1.45, heat: false },
    { id: 'diffuser',   label: 'Diffuser',     cl: 0.48, cd: 0.048, arm:  2.55, heat: false },
    { id: 'wing',       label: 'Rear wing',    cl: 0.32, cd: 0.125, arm:  3.15, heat: false },
    { id: 'wake',       label: 'Wake',         cl: 0,    cd: 0.072, arm:  3.40, heat: false }
  ];

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function dynamicPressure(speedKmh) {
    var v = speedKmh / 3.6;
    return 0.5 * RHO * v * v;
  }

  /* Closer to the ground → faster underbody flow → more load, until the
     seals break and the floor stalls. Mean height is front + rake/2. */
  function groundScale(rideHeightMm) {
    var h = rideHeightMm / 1000;
    var mean = h + RAKE / 2;
    if (mean <= H_STALL) {
      var depth = (H_STALL - mean) / H_STALL;
      return 0.28 + 0.10 * Math.max(0, 1 - depth * 1.8);
    }
    var x = (H_REF - mean) / H_REF;
    return 1 + 0.55 * x;
  }

  function stalled(rideHeightMm) {
    return (rideHeightMm / 1000 + RAKE / 2) <= H_STALL;
  }

  /* The splitter sits in ground effect of its own, milder than the floor. */
  function splitterScale(rideHeightMm) {
    var h = rideHeightMm / 1000;
    return clamp(1 + 0.25 * (H_REF - h) / H_REF, 0.7, 1.35);
  }

  /* Extra cooling mass-flow is extra ram drag, and it steals a little air
     the floor wanted. cooling = 1 is the teaching datum. */
  function coolingDragMul(cooling) {
    return 0.45 + 0.55 * cooling;
  }
  function floorCoolingMul(cooling) {
    return clamp(1 - 0.08 * (cooling - 1), 0.82, 1.08);
  }

  /* p = { speedKmh, rideHeightMm, cooling }
   * Returns one phase per station, plus derived totals. Forces in newtons,
   * heat in kW. Signs: liftN is downforce (positive into the ground). */
  function compute(p) {
    var q = dynamicPressure(p.speedKmh);
    var v = p.speedKmh / 3.6;
    var gs = groundScale(p.rideHeightMm);
    var ss = splitterScale(p.rideHeightMm);
    var cdCool = coolingDragMul(p.cooling);
    var flCool = floorCoolingMul(p.cooling);
    var isStalled = stalled(p.rideHeightMm);

    var phases = [];
    var liftN = 0, dragN = 0, heatKw = 0;
    var momentFront = 0;
    var i, st, cl, cd, L, D, Q, note;

    for (i = 0; i < STATIONS.length; i++) {
      st = STATIONS[i];
      cl = st.cl;
      cd = st.cd;
      Q = 0;
      note = '';

      if (st.id === 'splitter') {
        cl *= ss;
        note = 'seals the floor; load rises a little as ride height falls';
      } else if (st.id === 'arches') {
        note = 'bluff-body drag from the wheels; almost no load';
      } else if (st.id === 'cooling') {
        cd *= cdCool;
        Q = Q_CAP_REF * p.cooling * (v / V_REF);
        note = p.cooling > 1.15
          ? 'ducts open: more heat out, more ram drag, a little less floor'
          : p.cooling < 0.75
            ? 'ducts pinched: less drag, less heat rejected'
            : 'radiators take a bite of mass-flow the body would rather keep';
      } else if (st.id === 'floor') {
        cl *= gs * flCool;
        cd *= 0.85 + 0.15 * gs;
        note = isStalled
          ? 'STALLED: the underbody has unstuck; most of this load is gone'
          : 'the factory — constriction under the car, ride-height sensitive';
      } else if (st.id === 'diffuser') {
        cl *= gs * flCool;
        note = isStalled
          ? 'nothing to recover: the floor is already stalled'
          : 'expands the underbody jet and keeps the underfloor extracting';
      } else if (st.id === 'wing') {
        note = 'trim and a little load; expensive in drag for a prototype';
      } else if (st.id === 'wake') {
        note = 'base pressure drag of the stern; the bill you towed here';
      } else {
        note = 'q = ½ρV² at ' + p.speedKmh + ' km/h';
      }

      L = q * S * cl;
      D = q * S * cd;
      phases.push({
        id: st.id,
        label: st.label,
        liftN: L,
        dragN: D,
        heatKw: Q,
        cl: cl,
        cd: cd,
        arm: st.arm,
        note: note
      });
      liftN += L;
      dragN += D;
      heatKw += Q;
      /* Load on the front axle: F_i * (wheelbase - arm) / wheelbase.
         An arm behind the rear axle (wing) is a negative front contribution. */
      momentFront += L * (WHEELBASE - st.arm) / WHEELBASE;
    }

    var needKw = Q_NEED_REF * (0.40 + 0.60 * (v / V_REF));
    var balance = liftN > 1 ? (momentFront / liftN) * 100 : 50;
    var ld = dragN > 1 ? liftN / dragN : 0;

    return {
      q: q,
      speedKmh: p.speedKmh,
      rideHeightMm: p.rideHeightMm,
      cooling: p.cooling,
      stalled: isStalled,
      groundScale: gs,
      phases: phases,
      liftN: liftN,
      dragN: dragN,
      ld: ld,
      balancePct: balance,
      heatKw: heatKw,
      heatNeedKw: needKw,
      heatMarginKw: heatKw - needKw,
      overheat: heatKw < needKw,
      kgf: liftN / G
    };
  }

  function phaseOf(plan, id) {
    for (var i = 0; i < plan.phases.length; i++) {
      if (plan.phases[i].id === id) return plan.phases[i];
    }
    return null;
  }

  function fmtForce(n) {
    var k = n / 1000;
    if (Math.abs(k) >= 10) return k.toFixed(1) + ' kN';
    if (Math.abs(k) >= 1) return k.toFixed(2) + ' kN';
    if (Math.abs(n) < 8) return '0 kN';
    return k.toFixed(2) + ' kN';
  }

  function fmtKg(n) {
    return Math.round(n / G) + ' kg';
  }

  function fmtKw(w) {
    return (Math.round(w * 10) / 10).toFixed(1) + ' kW';
  }

  function fmtQ(q) {
    if (q >= 1000) return Math.round(q) + ' Pa';
    return q.toFixed(0) + ' Pa';
  }

  global.Aero = {
    RHO: RHO,
    S: S,
    WHEELBASE: WHEELBASE,
    H_REF: H_REF,
    H_STALL: H_STALL,
    RAKE: RAKE,
    V_REF: V_REF,
    Q_NEED_REF: Q_NEED_REF,
    Q_CAP_REF: Q_CAP_REF,
    STATIONS: STATIONS,
    dynamicPressure: dynamicPressure,
    groundScale: groundScale,
    stalled: stalled,
    compute: compute,
    phaseOf: phaseOf,
    fmtForce: fmtForce,
    fmtKg: fmtKg,
    fmtKw: fmtKw,
    fmtQ: fmtQ
  };
})(typeof window !== 'undefined' ? window : global);
