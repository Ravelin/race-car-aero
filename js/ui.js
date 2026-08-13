/* ui.js: DOM panels, controls, narration.
 *
 * The canvas shows the mechanism; this file shows the numbers. Every widget
 * here reads Sim.state or calls Aero directly — nothing is stored twice.
 */
(function (global) {
  'use strict';

  var Sim = global.Sim, World = global.World, Aero = global.Aero;

  var $ = function (id) { return document.getElementById(id); };

  var el = {};
  var activeDistrict = null;
  var pinnedDistrict = null;
  var lastPaint = 0;
  var flyTo = null;
  var sheetOpen = false;

  var STATION_LABEL = {
    freestream: 'q', splitter: 'nose', arches: 'wheels', cooling: 'heat',
    floor: 'floor', diffuser: 'diffuser', wing: 'wing', wake: 'wake',
    done: 'done'
  };

  function init() {
    [
      'stage-chip', 'stage-tag', 'stage-name', 'stage-short', 'stage-body',
      'dwell', 'dwell-bar', 'dwell-hint',
      'wf-list', 'wf-hint', 'sum-lift', 'sum-drag', 'sum-ld', 'sum-bal',
      'sum-note', 'district-chips',
      'hud-phase', 'hud-trip', 'hud-elapsed', 'hud-state', 'hud-note',
      'inspector', 'btn-run', 'btn-play', 'play-glyph', 'btn-step', 'btn-reset',
      'speed', 'v-speed', 'airspeed', 'v-airspeed', 'ride', 'v-ride',
      'cooling', 'v-cooling',
      'follow', 'labels',
      'btn-about', 'about', 'about-close', 'btn-panel', 'tooltip',
      'sheet-handle', 'btn-tune', 'dock', 'dock-tune'
    ].forEach(function (id) { el[id] = $(id); });

    buildChips();
    wire();
    applyResponsiveLabels();

    Sim.on(function (name, payload) {
      if (name === 'station') onStation(payload);
      if (name === 'reset') { pinnedDistrict = null; paint(true); }
    });
  }

  function buildChips() {
    World.districts.forEach(function (d) {
      var b = document.createElement('button');
      b.textContent = d.name;
      b.dataset.id = d.id;
      b.addEventListener('click', function () {
        showDistrict(d, true);
        flyTo = { x: d.x, y: d.y };
      });
      el['district-chips'].appendChild(b);
    });
  }

  function wire() {
    el['btn-run'].addEventListener('click', function () { Sim.run(); paint(true); });
    el['btn-play'].addEventListener('click', function () { Sim.toggle(); paint(true); });
    el['btn-step'].addEventListener('click', function () { Sim.step(); });
    el['btn-reset'].addEventListener('click', function () { Sim.replayTour(); Sim.run(); paint(true); });

    bindRange('speed', 'v-speed', function (v) { Sim.state.speed = v; return v.toFixed(2) + '×'; });
    bindRange('airspeed', 'v-airspeed', function (v) { Sim.state.speedKmh = v; return v + ' km/h'; });
    bindRange('ride', 'v-ride', function (v) { Sim.state.rideHeightMm = v; return v + ' mm'; });
    bindRange('cooling', 'v-cooling', function (v) {
      Sim.state.cooling = v;
      return (v * 100).toFixed(0) + '%';
    });

    el.labels.addEventListener('change', function () { global.Renderer.setLabels(el.labels.checked); });

    el['btn-about'].addEventListener('click', function () { el.about.hidden = false; });
    el['about-close'].addEventListener('click', function () { el.about.hidden = true; });
    el.about.addEventListener('click', function (e) { if (e.target === el.about) el.about.hidden = true; });

    el['btn-panel'].addEventListener('click', function () {
      var hidden = el.inspector.classList.toggle('hidden');
      el['btn-panel'].setAttribute('aria-expanded', String(!hidden));
      applyResponsiveLabels();
    });
    window.addEventListener('resize', applyResponsiveLabels);

    el['sheet-handle'].addEventListener('click', function () { setSheet(!sheetOpen); });

    el['btn-tune'].addEventListener('click', function () {
      var open = el.dock.classList.toggle('tune-open');
      el['btn-tune'].setAttribute('aria-expanded', String(open));
      el['btn-tune'].title = open ? 'Hide settings' : 'Show settings';
    });
  }

  function isMobile() { return window.matchMedia('(max-width: 900px)').matches; }

  function applyResponsiveLabels() {
    var hidden = el.inspector.classList.contains('hidden');
    var narrow = isMobile();
    el['btn-panel'].textContent = narrow ? (hidden ? 'Panel' : 'Hide')
                                         : (hidden ? 'Show panel' : 'Hide panel');
    el['btn-about'].textContent = narrow ? 'About' : 'About & accuracy';
    el['dwell-hint'].innerHTML = narrow
      ? 'reading stop: tap <b>❚❚</b> below to hold it here'
      : 'reading stop: press <kbd>Space</kbd> to hold it here';
  }

  function setSheet(open) {
    sheetOpen = open;
    el.inspector.classList.toggle('open', open);
    el['sheet-handle'].setAttribute('aria-expanded', String(open));
    if (open) el.inspector.scrollTop = 0;
  }

  function bindRange(id, out, fn) {
    var input = el[id];
    var apply = function () { el[out].textContent = fn(parseFloat(input.value)); };
    input.addEventListener('input', apply);
    apply();
  }

  function onStation(station) {
    var id = station === 'done' ? null : (World.stationToDistrict[station] || station);
    activeDistrict = id;
    if (!pinnedDistrict && id) {
      var d = World.districtById[id];
      if (d) writeCard(d, station);
    }
    if (station === 'done') writeDone();
    paint(true);
  }

  function writeCard(d, station) {
    el['stage-chip'].textContent = STATION_LABEL[station] || d.id;
    el['stage-chip'].style.color = d.color;
    el['stage-chip'].style.background = global.Iso.rgba(d.color, 0.14);
    el['stage-chip'].style.borderColor = global.Iso.rgba(d.color, 0.3);
    el['stage-tag'].textContent = d.tag;
    el['stage-name'].textContent = d.name;
    el['stage-short'].textContent = d.short;
    el['stage-body'].textContent = d.body;
  }

  function writeDone() {
    var s = Sim.state;
    el['stage-chip'].textContent = 'done';
    el['stage-tag'].textContent = s.laps + ' parcels';
    el['stage-name'].textContent = 'The air has left the car';
    el['stage-short'].textContent = 'This parcel made ' + Aero.fmtKg(s.lastLiftN) +
      ' of downforce at L/D ' + s.lastLd.toFixed(1) +
      ', with ' + s.lastBalance.toFixed(0) + '% on the front axle.';
    el['stage-body'].textContent = 'Most of that load came from the floor, not the wing. ' +
      'Raise ride height and press Run: the underfloor is where the number dies. ' +
      'Pinch cooling until the heat margin goes negative and you will see the other bill. ' +
      'The wing is still there either way — it just was never the factory.';
  }

  function showDistrict(d, pin) {
    pinnedDistrict = pin ? d.id : null;
    writeCard(d, Sim.state.station);
    if (pin) {
      el['stage-chip'].textContent = 'pinned';
      el['stage-tag'].textContent = d.tag + ' · tap empty ground to resume';
      if (isMobile()) setSheet(true);
    }
    updateChips();
  }

  function updateChips() {
    var kids = el['district-chips'].children;
    for (var i = 0; i < kids.length; i++) {
      kids[i].classList.toggle('on', kids[i].dataset.id === (pinnedDistrict || activeDistrict));
    }
  }

  function paint(force) {
    var now = performance.now();
    if (!force && now - lastPaint < 90) return;
    lastPaint = now;

    var s = Sim.state;
    /* Always recompute from the sliders. s.plan is the last charged snapshot
       and would freeze the panel until the next station. */
    var plan = Sim.planNow();

    el['play-glyph'].textContent = s.paused || s.finished ? '▶' : '❚❚';

    el['hud-phase'].textContent = s.station ? (STATION_LABEL[s.station] || s.station) : 'idle';
    el['hud-trip'].textContent = Math.min(s.laps + (s.finished ? 0 : 1), s.maxLaps) +
      ' / ' + s.maxLaps;
    el['hud-elapsed'].textContent = Aero.fmtForce(s.elapsedLiftN);
    el['hud-state'].textContent = Aero.fmtQ(plan.q);
    el['hud-note'].textContent = hudNote(s, plan);

    var showing = s.reading && s.dwellTotal > 0 && s.dwellLeft > 0;
    el.dwell.hidden = !showing;
    if (showing) {
      el['dwell-bar'].style.width = (s.dwellLeft / s.dwellTotal * 100).toFixed(1) + '%';
    }

    paintWaterfall(s, plan);
    paintSummary(s, plan);
    updateChips();
  }

  function hudNote(s, plan) {
    if (plan.stalled) return '⚠ floor stalled at this ride height: the underfloor has unstuck';
    if (plan.overheat) return '⚠ cooling cannot dump the heat the powertrain is making';
    if (s.finished) return '';
    if (s.reading) return '⏸ holding here so you can read the panel';
    if (!s.running) return 'Press Run to send a parcel of air through the car.';
    if (s.fastForward) return '⏩ second parcel: same road, live numbers from the sliders';
    if (s.tourDone) return '⏩ every district explained, running the rest at speed (drag Speed down to slow it)';
    return '';
  }

  function paintWaterfall(s, plan) {
    var max = 1;
    plan.phases.forEach(function (p) {
      var mag = Math.max(p.liftN, p.dragN);
      if (mag > max) max = mag;
    });

    el['wf-hint'].textContent = s.charged
      ? Object.keys(s.charged).length + ' of ' + plan.phases.length + ' paid'
      : 'projected';

    el['wf-list'].innerHTML = plan.phases.map(function (p) {
      var paid = s.charged && s.charged[p.id] != null;
      var live = s.station === p.id;
      var liftN = paid ? s.charged[p.id].liftN : p.liftN;
      var dragN = paid ? s.charged[p.id].dragN : p.dragN;
      var zero = liftN < 80 && dragN < 80;
      var barN = Math.max(liftN, dragN);
      var val = zero
        ? '—'
        : (liftN / 1000).toFixed(1) + ' / ' + (dragN / 1000).toFixed(1);
      return '<div class="bar' + (paid ? ' paid' : '') + (live ? ' live' : '') + (zero ? ' cut' : '') + '"' +
        ' title="' + escapeHtml(p.note) + '">' +
        '<span class="lbl">' + escapeHtml(p.label) + '</span>' +
        '<span class="track"><span class="fill" style="width:' +
        (barN / max * 100).toFixed(1) + '%"></span></span>' +
        '<span class="val">' + val + '</span></div>';
    }).join('');
  }

  function paintSummary(s, plan) {
    el['sum-lift'].textContent = Aero.fmtKg(plan.liftN);
    el['sum-drag'].textContent = Aero.fmtForce(plan.dragN);
    el['sum-ld'].textContent = plan.ld.toFixed(2);
    el['sum-bal'].textContent = plan.balancePct.toFixed(0) + '%';

    var note;
    if (plan.stalled) {
      note = 'The floor has stalled at ' + plan.rideHeightMm +
        ' mm. Most of the underbody load is gone; what is left is the splitter and the wing. Raise the car a little.';
    } else if (plan.overheat) {
      note = 'Heat margin ' + Aero.fmtKw(plan.heatMarginKw) +
        ': the ducts cannot reject ' + Aero.fmtKw(plan.heatNeedKw) +
        ' at this speed. Open Cooling — drag will rise and the floor will give up a little load.';
    } else {
      var floor = Aero.phaseOf(plan, 'floor') || { liftN: 0 };
      var share = plan.liftN > 1 ? Math.round(floor.liftN / plan.liftN * 100) : 0;
      note = 'At ' + plan.speedKmh + ' km/h the floor is ' + share +
        '% of downforce. q is ' + Aero.fmtQ(plan.q) +
        '. Drag Ride height: the underfloor bar should move more than the wing.';
    }
    el['sum-note'].textContent = note;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  global.UI = {
    init: init,
    paint: paint,
    run: function () { Sim.run(); paint(true); },
    resetAll: function () { Sim.replayTour(); Sim.run(); paint(true); },
    showDistrict: showDistrict,
    unpin: function () { pinnedDistrict = null; updateChips(); },
    activeDistrict: function () { return pinnedDistrict || activeDistrict; },
    takeFlyTo: function () { var f = flyTo; flyTo = null; return f; },
    el: el
  };
})(window);
