/* sim.js: the state machine that walks one parcel of air through the works.
 *
 * Pacing engine copied from the isometric-explainer template. Three ideas
 * do all the work:
 *
 *   1. The van moves along a route by distance, and a station fires when it
 *      passes one. Stations own the model steps; travel owns nothing.
 *   2. The FIRST time a station fires, the van stops for as long as its
 *      write-up takes to read. Every later visit gets a short beat instead.
 *   3. What the reader has already read (`tour`) lives outside the run state,
 *      so a reset replays the run but not the reading.
 */
(function (global) {
  'use strict';

  var Aero = global.Aero;
  var World = global.World;
  var Iso = global.Iso;

  var BASE_SPEED = 6;        // grid units / second at 1x

  var tour = { seen: Object.create(null), done: false };

  var state = {
    running: false,
    paused: true,
    finished: false,

    station: null,
    stationT: 0,
    stepMode: false,
    speed: 1,

    /* ---- model inputs, wired to the sliders in ui.js ---- */
    speedKmh: 250,
    rideHeightMm: 50,
    cooling: 1.0,
    maxLaps: 2,

    /* ---- model output ---- */
    plan: null,
    charged: null,           // station id -> { liftN, dragN, heatKw }
    elapsedLiftN: 0,
    elapsedDragN: 0,
    heatKw: 0,
    laps: 0,
    lastLiftN: 0,
    lastDragN: 0,
    lastLd: 0,
    lastBalance: 0,

    /* ---- pacing ---- */
    reading: false,
    dwellLeft: 0,
    dwellTotal: 0,
    fastForward: false,
    tourDone: false
  };

  var van = {
    routeName: 'out',
    dist: 0,
    dwell: 0,
    stationIdx: 0
  };

  var listeners = [];
  function emit(name, payload) {
    for (var i = 0; i < listeners.length; i++) listeners[i](name, payload);
  }

  /* Recomputed whenever it is needed rather than cached, so dragging a slider
     mid-trip changes the bars that have not been charged yet. Phases already
     paid for keep the number they were charged. */
  function planNow() {
    return Aero.compute({
      speedKmh: state.speedKmh,
      rideHeightMm: state.rideHeightMm,
      cooling: state.cooling
    });
  }

  function charge(id) {
    state.plan = planNow();
    var ph = Aero.phaseOf(state.plan, id);
    var liftN = ph ? ph.liftN : 0;
    var dragN = ph ? ph.dragN : 0;
    var heatKw = ph ? ph.heatKw : 0;
    state.charged[id] = { liftN: liftN, dragN: dragN, heatKw: heatKw };
    state.elapsedLiftN += liftN;
    state.elapsedDragN += dragN;
    state.heatKw += heatKw;
    return ph;
  }

  function beginTrip() {
    state.charged = Object.create(null);
    state.elapsedLiftN = 0;
    state.elapsedDragN = 0;
    state.heatKw = 0;
    state.station = null;
    state.plan = planNow();
    state.fastForward = state.laps > 0;
    van.routeName = 'out';
    van.dist = 0;
    van.stationIdx = 0;
    van.dwell = 0;
  }

  function reset() {
    state.finished = false;
    state.laps = 0;
    state.lastLiftN = 0;
    state.lastDragN = 0;
    state.lastLd = 0;
    state.lastBalance = 0;
    state.tourDone = tour.done;
    state.reading = false;
    state.dwellLeft = 0;
    state.dwellTotal = 0;
    beginTrip();
  }

  function run() {
    reset();
    state.running = true;
    state.paused = false;
    emit('reset');
  }

  var OPS = {
    freestream: function () { charge('freestream'); },
    splitter:   function () { charge('splitter'); },
    arches:     function () { charge('arches'); },
    cooling:    function () { charge('cooling'); },
    floor:      function () { charge('floor'); },
    diffuser:   function () { charge('diffuser'); },
    wing:       function () { charge('wing'); },
    wake: function () {
      charge('wake');
      state.laps++;
      var plan = state.plan;
      state.lastLiftN = state.elapsedLiftN;
      state.lastDragN = state.elapsedDragN;
      state.lastLd = plan ? plan.ld : 0;
      state.lastBalance = plan ? plan.balancePct : 0;
      tour.done = true;
      state.tourDone = true;
      emit('trip', state.laps);
    }
  };

  function routeOf(name) { return World.routes[name]; }

  function travelBoost() {
    return (state.fastForward ? 2.4 : 1) * (state.tourDone ? 3.0 : 1);
  }
  function dwellBoost() {
    return (state.fastForward ? 2.2 : 1) * (state.tourDone ? 1.4 : 1);
  }

  function fire(st) {
    state.station = st.id;
    state.stationT = 0;
    var op = OPS[st.id];
    if (op) op();
    emit('station', st.id);
  }

  function advanceRoute() {
    if (van.routeName === 'out') {
      van.routeName = 'under';
      van.dist = 0;
      van.stationIdx = 0;
      van.dwell = 0.3;
    } else if (van.routeName === 'under') {
      van.routeName = 'back';
      van.dist = 0;
      van.stationIdx = 0;
      van.dwell = 0.3;
    } else if (van.routeName === 'back') {
      if (state.laps >= state.maxLaps) {
        state.finished = true;
        state.paused = true;
        state.station = 'done';
        emit('station', 'done');
        return;
      }
      beginTrip();
    }
  }

  function update(dt) {
    state.stationT += dt;
    if (!state.running || state.paused || state.finished) return;

    var sdt = dt * state.speed * travelBoost();

    if (van.dwell > 0) {
      /* A stop is measured in reading seconds, so only the speed slider scales
         it; the travel boosts must never cut a first read short. */
      van.dwell -= dt * state.speed;
      state.dwellLeft = Math.max(0, van.dwell);
      if (van.dwell <= 0) { state.reading = false; state.dwellTotal = 0; }
      return;
    }

    var route = routeOf(van.routeName);
    van.dist += BASE_SPEED * sdt;

    var sts = World.stations[van.routeName];
    if (van.stationIdx < sts.length) {
      var st = sts[van.stationIdx];
      if (van.dist >= st.dist) {
        van.dist = st.dist;
        van.stationIdx++;
        var topic = World.stationToDistrict[st.id] || st.id;
        var firstTime = !tour.seen[topic];
        fire(st);
        tour.seen[topic] = true;
        van.dwell = firstTime ? World.readSeconds(st.id) : st.dwell / dwellBoost();
        state.reading = firstTime;
        state.dwellTotal = van.dwell;
        state.dwellLeft = van.dwell;
        if (state.stepMode) { state.paused = true; state.stepMode = false; }
        return;
      }
    }

    if (van.dist >= route.total) advanceRoute();
  }

  function vanPosition() {
    return Iso.smoothAt(routeOf(van.routeName), van.dist, 0.8);
  }

  global.Sim = {
    state: state,
    van: van,
    run: run,
    reset: function () { reset(); emit('reset'); },
    replayTour: function () { tour.seen = Object.create(null); tour.done = false; },
    update: update,
    vanPosition: vanPosition,
    planNow: planNow,
    on: function (fn) { listeners.push(fn); },
    play: function () { if (!state.finished) { state.paused = false; state.running = true; } },
    pause: function () { state.paused = true; },
    toggle: function () { if (state.paused) this.play(); else this.pause(); },
    step: function () {
      if (state.finished) return;
      state.running = true;
      state.stepMode = true;
      state.paused = false;
      if (van.dwell > 0) van.dwell = 0;
    }
  };
})(window);
