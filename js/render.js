/* render.js: a canvas 2D painter's-algorithm renderer.
 *
 * There is no z-buffer and no 3D library. Everything with a footprint on the
 * ground goes into one list, that list is sorted by x + y (distance from the
 * camera in this projection), and it is painted back to front. Get that one
 * pass right and the scene composites correctly for free.
 *
 * Layers, in order: sky, ground, district washes, roads, THE SORTED PASS,
 * overlays that are meant to sit on top of everything, then screen-space
 * labels with the world transform removed.
 */
(function (global) {
  'use strict';

  var Iso = global.Iso, World = global.World, Sim = global.Sim, Aero = global.Aero;
  var P = Iso.project;

  var cam = null, ctx = null, t = 0;
  var labels = [];
  var showLabels = true;
  var C = World.palette;

  /* ------------------------------------------------------------------ sky */

  function drawSky(w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#eef3f6');
    g.addColorStop(0.55, '#e9eef0');
    g.addColorStop(1, '#e3e6e2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* --------------------------------------------------------------- ground */

  function plate(inset, z) {
    return [
      P(inset, inset, z), P(World.GW - inset, inset, z),
      P(World.GW - inset, World.GH - inset, z), P(inset, World.GH - inset, z)
    ];
  }

  var GRASS = ['#8aa96a', '#93b073', '#83a463', '#9ab77c'];

  function drawGround() {
    /* a shadow skirt, so the plate reads as a solid object on the sky */
    ctx.fillStyle = 'rgba(120,124,110,0.30)';
    Iso.poly(ctx, plate(-0.9, -0.35));

    ctx.fillStyle = '#93b073';
    Iso.poly(ctx, plate(0, 0));

    /* Deterministic tufts: hash2, never Math.random(), or the whole field
       shimmers on every frame. */
    for (var gx = 1; gx < World.GW; gx += 2) {
      for (var gy = 1; gy < World.GH; gy += 2) {
        var n = Iso.hash2(gx, gy, 17);
        if (n < 0.45) continue;
        ctx.fillStyle = GRASS[(n * 4) | 0];
        Iso.disc(ctx, gx + n, gy + (1 - n), 0, 0.7 + n * 0.5);
      }
    }

    ctx.strokeStyle = 'rgba(74,69,64,0.28)';
    ctx.lineWidth = 1.4;
    Iso.polyLine(ctx, plate(0, 0), true);
  }

  /* A wash under the district being narrated, so the eye knows where to look
     even when the label is off screen. */
  function drawZones(activeId) {
    for (var i = 0; i < World.districts.length; i++) {
      var d = World.districts[i];
      var on = d.id === activeId;
      ctx.fillStyle = Iso.rgba(d.color, on ? 0.16 : 0.055);
      Iso.disc(ctx, d.x, d.y, 0.01, d.r);
      if (on) {
        ctx.strokeStyle = Iso.rgba(d.color, 0.5);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        var p = P(d.x, d.y, 0.01);
        ctx.ellipse(p.x, p.y, d.r * Iso.TW * 1.41421, d.r * Iso.TH * 1.41421, 0, 0, 6.2832);
        ctx.stroke();
      }
    }
  }

  /* ---------------------------------------------------------------- roads */

  function roadQuad(a, b, width, dz) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len * width / 2, ny = dx / len * width / 2;
    var za = (a.z || 0) + (dz || 0), zb = (b.z || 0) + (dz || 0);
    Iso.poly(ctx, [
      P(a.x + nx, a.y + ny, za), P(b.x + nx, b.y + ny, zb),
      P(b.x - nx, b.y - ny, zb), P(a.x - nx, a.y - ny, za)
    ]);
  }

  /* The near fascia of an elevated deck: the side facing the camera, dropped
     by the deck's thickness. Without it the road reads as a floating ribbon. */
  function deckFascia(a, b, width, thick) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len * width / 2, ny = dx / len * width / 2;
    /* pick the edge closer to the camera: larger x + y */
    var s = (nx + ny) > 0 ? 1 : -1;
    var ax = a.x + nx * s, ay = a.y + ny * s;
    var bx = b.x + nx * s, by = b.y + ny * s;
    var za = a.z || 0, zb = b.z || 0;
    ctx.fillStyle = '#a49c8c';
    Iso.poly(ctx, [
      P(ax, ay, za), P(bx, by, zb), P(bx, by, zb - thick), P(ax, ay, za - thick)
    ]);
  }

  function drawRoute(route, opts) {
    var width = opts.width, i, s;
    var elevated = false;
    for (i = 0; i < route.segs.length; i++) {
      if ((route.segs[i].a.z || 0) > 0.25) { elevated = true; break; }
    }

    /* soft ground shadow under an elevated deck */
    if (elevated) {
      ctx.fillStyle = 'rgba(90,88,78,0.16)';
      for (i = 0; i < route.segs.length; i++) {
        s = route.segs[i];
        Iso.ribbon(ctx, s.a.x + 0.5, s.a.y + 0.5, s.b.x + 0.5, s.b.y + 0.5, width, 0.02);
      }
    }

    if (elevated) {
      for (i = 0; i < route.segs.length; i++) {
        s = route.segs[i];
        if ((s.a.z || 0) > 0.25 || (s.b.z || 0) > 0.25) deckFascia(s.a, s.b, width, 0.34);
      }
    }

    ctx.fillStyle = opts.shoulder || C.road;
    for (i = 0; i < route.segs.length; i++) {
      s = route.segs[i];
      roadQuad(s.a, s.b, width + 0.5, 0);
      Iso.disc(ctx, s.a.x, s.a.y, s.a.z || 0, (width + 0.5) / 2);
    }
    var last = route.pts[route.pts.length - 1];
    Iso.disc(ctx, last.x, last.y, last.z || 0, (width + 0.5) / 2);

    ctx.fillStyle = opts.surface || C.roadTop;
    for (i = 0; i < route.segs.length; i++) {
      s = route.segs[i];
      roadQuad(s.a, s.b, width, 0.005);
      Iso.disc(ctx, s.a.x, s.a.y, (s.a.z || 0) + 0.005, width / 2);
    }
    Iso.disc(ctx, last.x, last.y, (last.z || 0) + 0.005, width / 2);

    /* centre dashes, so travel direction and distance are both legible */
    ctx.strokeStyle = opts.dash || 'rgba(96,90,78,0.35)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    for (i = 0; i < route.pts.length; i++) {
      var p = P(route.pts[i].x, route.pts[i].y, (route.pts[i].z || 0) + 0.01);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawPillars() {
    for (var i = 0; i < World.pillars.length; i++) {
      var p = World.pillars[i];
      var here = nearestOn(World.routes.back, p[0], p[1]);
      Iso.cylinder(ctx, { x: p[0], y: p[1], z: 0, r: 0.45, h: Math.max(0.4, here - 0.2), color: '#b3ab9a' });
    }
  }

  /* The deck height above a given point, so a pillar is exactly as tall as it
     needs to be rather than a guessed constant. */
  function nearestOn(route, x, y) {
    var best = 1e9, z = 0;
    for (var i = 0; i < route.segs.length; i++) {
      var s = route.segs[i];
      var vx = s.b.x - s.a.x, vy = s.b.y - s.a.y;
      var tt = ((x - s.a.x) * vx + (y - s.a.y) * vy) / (vx * vx + vy * vy);
      tt = Math.max(0, Math.min(1, tt));
      var d = Math.hypot(x - (s.a.x + vx * tt), y - (s.a.y + vy * tt));
      if (d < best) { best = d; z = (s.a.z || 0) + ((s.b.z || 0) - (s.a.z || 0)) * tt; }
    }
    return z;
  }

  function drawRoads() {
    drawRoute(World.routes.out, { width: 2.6 });
    drawRoute(World.routes.under, { width: 2.2, surface: '#c5d4d2' });
    drawPillars();
    drawRoute(World.routes.back, { width: 2.4, surface: '#dcd2c4', dash: 'rgba(168,90,68,0.45)' });
  }

  /* ----------------------------------------------------------- landmarks  */

  /* One function per custom `kind` in world.js. Each takes the building record
     and draws in grid space; the sorted pass decides when. */

  function drawVane(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 0.16, h: 2.8, color: '#9aa4aa' });
    var p = P(b.x, b.y, 2.9);
    var flap = 16 + Math.sin(t * 1.6) * 3;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.45);
    ctx.fillStyle = Iso.shade(b.color, 1.05);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(flap, -5);
    ctx.lineTo(flap, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSplitter(b) {
    Iso.box(ctx, { x: b.x - 2.2, y: b.y - 0.7, z: 0, w: 4.4, d: 1.4, h: 0.42, color: Iso.mix(b.color, '#ffffff', 0.18) });
    Iso.box(ctx, { x: b.x - 2.4, y: b.y - 0.32, z: 0.42, w: 4.8, d: 0.64, h: 0.16, color: b.color });
  }

  function drawWheels(b) {
    var pos = [[-1.15, -0.7], [1.15, -0.7], [-1.15, 0.7], [1.15, 0.7]];
    for (var i = 0; i < 4; i++) {
      Iso.cylinder(ctx, {
        x: b.x + pos[i][0], y: b.y + pos[i][1], z: 0,
        r: 0.72, h: 1.12, color: i % 2 ? '#6a5a5e' : '#7a686c', ring: 0.45
      });
    }
  }

  function drawGatePost(b) {
    Iso.box(ctx, { x: b.x - 0.28, y: b.y - 0.28, z: 0, w: 0.56, d: 0.56, h: 3.1, color: b.color });
  }

  function drawGateBeam(b) {
    Iso.box(ctx, { x: b.x - 0.3, y: b.y - 1.85, z: 3.1, w: 0.6, d: 3.7, h: 0.42, color: Iso.mix(b.color, '#ffffff', 0.25) });
  }

  /* The angle of a wall in screen space, and how long a grid unit is along it.
     Anything painted onto a face — a door, a dial, a sign — needs these, and
     guessing pixel offsets instead is how face decoration ends up floating
     next to the building rather than on it. */
  var FACE_ANG = Math.atan2(Iso.TH, Iso.TW);
  var FACE_U = Math.hypot(Iso.TW, Iso.TH);

  function drawRadiator(b) {
    Iso.box(ctx, {
      x: b.x - 1.6, y: b.y - 1.1, z: 0, w: 3.2, d: 2.2, h: 2.2, color: '#d9b491',
      panels: { cols: 5, seed: 8, color: '#eed7bd' }
    });
    var p = P(b.x, b.y + 1.1, 1.15);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(FACE_ANG);
    ctx.strokeStyle = Iso.rgba(b.color, 0.6);
    ctx.lineWidth = 1.2;
    var i;
    for (i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(-FACE_U * 1.15, -Iso.TZ * 0.7 + i * Iso.TZ * 0.22);
      ctx.lineTo(FACE_U * 1.15, -Iso.TZ * 0.7 + i * Iso.TZ * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStack(b) {
    Iso.cylinder(ctx, { x: b.x, y: b.y, z: 0, r: 0.7, h: 5.2, color: '#cbbfae', ring: 0.25 });
    var heat = Sim.state.heatKw;
    var busy = heat > 1 || Sim.state.station === 'cooling';
    var dens = Sim.state.plan ? Math.min(1.2, heat / 110) : 0.4;
    for (var i = 0; i < 4; i++) {
      var ph = (t * 0.35 + i * 0.25) % 1;
      var p = P(b.x, b.y, 5.2 + ph * 3.4);
      ctx.fillStyle = Iso.rgba('#ffffff', (busy ? 0.22 + 0.32 * dens : 0.14) * (1 - ph));
      ctx.beginPath();
      ctx.arc(p.x - ph * 12, p.y, 5 + ph * 13, 0, 6.2832);
      ctx.fill();
    }
  }

  function drawSideWall(b, h, color) {
    Iso.box(ctx, { x: b.x - 0.35, y: b.y - h.along / 2, z: 0, w: 0.7, d: h.along, h: h.h, color: color });
  }
  function drawPinchFar(b) { drawSideWall(b, { along: 3.4, h: 2.6 }, '#8fb3b0'); }
  function drawPinchNear(b) { drawSideWall(b, { along: 3.4, h: 2.6 }, '#7aa3a0'); }
  function drawPinchBeam(b) {
    Iso.box(ctx, {
      x: b.x - 2.6, y: b.y - 0.4, z: 2.6, w: 5.2, d: 0.8, h: 0.32,
      color: Iso.mix(b.color, '#ffffff', 0.22)
    });
  }
  function drawFlareFar(b) { drawSideWall(b, { along: 4.4, h: 1.8 }, '#a8c0a2'); }
  function drawFlareNear(b) { drawSideWall(b, { along: 4.4, h: 1.8 }, '#9cb896'); }

  function drawWingPost(b) {
    Iso.box(ctx, { x: b.x - 0.22, y: b.y - 0.22, z: 0, w: 0.44, d: 0.44, h: 4.25, color: b.color });
  }
  function drawWingBeam(b) {
    Iso.box(ctx, {
      x: b.x - 0.45, y: b.y - 2.2, z: 4.15, w: 0.9, d: 4.4, h: 0.28,
      color: Iso.mix(b.color, '#ffffff', 0.15)
    });
    Iso.box(ctx, { x: b.x - 0.55, y: b.y - 2.3, z: 4.43, w: 1.1, d: 4.6, h: 0.16, color: b.color });
  }

  function drawWake(b) {
    var busy = Sim.state.elapsedDragN > 50 || Sim.state.station === 'wake';
    for (var i = 0; i < 3; i++) {
      Iso.cylinder(ctx, {
        x: b.x - 1.6 + i * 1.6, y: b.y, z: 0, r: 0.55, h: 2.3 + i * 0.28,
        color: '#cbbfae', ring: 0.25
      });
      for (var k = 0; k < 3; k++) {
        var ph = (t * 0.28 + i * 0.2 + k * 0.3) % 1;
        var p = P(b.x - 1.6 + i * 1.6, b.y, 2.5 + ph * 2.8);
        ctx.fillStyle = Iso.rgba('#8a8278', (busy ? 0.28 : 0.12) * (1 - ph));
        ctx.beginPath();
        ctx.arc(p.x + ph * 10, p.y, 6 + ph * 14, 0, 6.2832);
        ctx.fill();
      }
    }
  }

  function drawRooftop(o) {
    var m = 0.5;
    Iso.box(ctx, {
      x: o.x + m, y: o.y + m, z: o.z + o.h, w: Math.max(0.8, o.w - m * 2),
      d: Math.max(0.8, o.d - m * 2), h: 0.4, color: Iso.mix(o.rooftop, '#ffffff', 0.35)
    });
  }

  var KIND = {
    vane: drawVane, splitter: drawSplitter, wheels: drawWheels,
    gatePost: drawGatePost, gateBeam: drawGateBeam, radiator: drawRadiator,
    stack: drawStack, pinchFar: drawPinchFar, pinchNear: drawPinchNear,
    pinchBeam: drawPinchBeam, flareFar: drawFlareFar, flareNear: drawFlareNear,
    wingPost: drawWingPost, wingBeam: drawWingBeam, wake: drawWake
  };

  /* -------------------------------------------------------- small props  */

  function drawLamp(p) {
    Iso.cylinder(ctx, { x: p.x, y: p.y, z: 0, r: 0.13, h: 2.7, color: '#9c968a' });
    Iso.box(ctx, { x: p.x - 0.28, y: p.y - 0.22, z: 2.7, w: 0.56, d: 0.44, h: 0.18, color: '#c8c2b2' });
  }

  function drawTree(p) {
    var n = Iso.hash2(p.x, p.y, p.seed || 1);
    Iso.cylinder(ctx, { x: p.x, y: p.y, z: 0, r: 0.18, h: 0.9 + n * 0.4, color: '#8a7358' });
    var r = 0.85 + n * 0.5;
    ctx.fillStyle = n < 0.5 ? '#5f8a52' : '#6d9068';
    Iso.disc(ctx, p.x, p.y, 1.5 + n * 0.8, r);
    ctx.fillStyle = Iso.rgba('#ffffff', 0.16);
    Iso.disc(ctx, p.x - r * 0.25, p.y - r * 0.25, 1.62 + n * 0.8, r * 0.6);
  }

  /* --------------------------------------------------------------- the van
     The point of the vehicle is that it is carrying the state, not that it is
     a vehicle: the gauge on its flank is the millisecond budget spent so far,
     and the crates in the bed are the actual bytes on the wire. */

  function drawVan(v) {
    var s = Sim.state;
    var hx = v.dx, hy = v.dy;
    var z = v.z || 0;

    /* shadow on whatever surface it is driving on */
    ctx.fillStyle = 'rgba(80,76,66,0.22)';
    Iso.disc(ctx, v.x, v.y, z + 0.01, 1.05);

    Iso.orientedBox(ctx, { x: v.x, y: v.y, z: z + 0.16, hx: hx, hy: hy, len: 2.5, wid: 1.25, h: 0.34, color: '#5c6a72' });
    /* box body */
    Iso.orientedBox(ctx, { x: v.x - hx * 0.35, y: v.y - hy * 0.35, z: z + 0.5, hx: hx, hy: hy, len: 1.7, wid: 1.2, h: 1.0, color: '#eae6da' });
    /* cab */
    Iso.orientedBox(ctx, { x: v.x + hx * 0.85, y: v.y + hy * 0.85, z: z + 0.5, hx: hx, hy: hy, len: 0.85, wid: 1.1, h: 0.76, color: '#b8503f' });

    /* The gauge: how much of this trip's total the van has already spent.
       It goes on whichever flank faces the camera — in this projection both +x
       and +y lean toward it, so the side whose perpendicular has px + py > 0 is
       the visible one, and painting on the other is painting on the far wall. */
    var live = Sim.planNow();
    var frac = live.liftN ? Math.min(1, s.elapsedLiftN / live.liftN) : 0;
    var px = -hy, py = hx;
    var side = (px + py) > 0 ? 1 : -1;
    var gx = v.x - hx * 0.35 + px * side * 0.63;
    var gy = v.y - hy * 0.35 + py * side * 0.63;
    var GLEN = 1.5;
    Iso.orientedBox(ctx, {
      x: gx, y: gy, z: z + 0.72, hx: hx, hy: hy, len: GLEN, wid: 0.03, h: 0.42,
      color: '#6d675c', edge: false
    });
    if (frac > 0) {
      /* Grows from the rear of the van forward, so it fills toward the cab.
         The box is centred, hence the half-of-the-unfilled-part offset. */
      Iso.orientedBox(ctx, {
        x: gx - hx * (GLEN * (1 - frac) / 2), y: gy - hy * (GLEN * (1 - frac) / 2),
        z: z + 0.74, hx: hx, hy: hy, len: Math.max(0.07, GLEN * frac - 0.06),
        wid: 0.05, h: 0.34,
        color: frac > 0.66 ? '#e4643f' : frac > 0.33 ? '#e8b34a' : '#7fc06a', edge: false
      });
    }

    /* the cargo: one crate per 20 kW of heat actually dumped */
    if (s.heatKw > 1) {
      var crates = Math.max(1, Math.min(8, Math.round(s.heatKw / 20)));
      for (var i = 0; i < crates; i++) {
        var row = i % 2, col = (i / 2) | 0;
        Iso.orientedBox(ctx, {
          x: v.x - hx * (0.9 - col * 0.42) + px * (row ? 0.28 : -0.28),
          y: v.y - hy * (0.9 - col * 0.42) + py * (row ? 0.28 : -0.28),
          z: z + 1.5, hx: hx, hy: hy, len: 0.38, wid: 0.4, h: 0.34,
          color: i % 3 === 0 ? '#c07a3c' : i % 3 === 1 ? '#a8926a' : '#b8a577'
        });
      }
    }

    /* wheels */
    ctx.fillStyle = '#3f3a34';
    [[0.8, 0.5], [0.8, -0.5], [-0.8, 0.5], [-0.8, -0.5]].forEach(function (o) {
      Iso.disc(ctx, v.x + hx * o[0] + px * o[1], v.y + hy * o[0] + py * o[1], z + 0.14, 0.22);
    });
  }

  /* -------------------------------------------------------------- labels  */

  function drawLabels() {
    /* Screen space, but still dpr-scaled: cam.ox and cam.scale are in CSS
       pixels, so an identity transform would read them as device pixels and
       every plate would land at half its true position on a 2x display. */
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    ctx.textBaseline = 'middle';

    /* Measure every plate first, then place them, because placing needs to
       know what is already on screen. Highest priority is measured first and
       keeps its natural position; the rest give way. */
    labels.sort(function (a, b) { return (b.pri || 0) - (a.pri || 0); });

    var placed = [];
    var i;
    for (i = 0; i < labels.length; i++) {
      var L = labels[i];
      var p = P(L.x, L.y, L.z);
      L.ax = p.x * cam.scale + cam.ox;
      L.ay = p.y * cam.scale + cam.oy;

      /* Plates stay legible instead of shrinking with the town, so they are
         always somewhat oversized when zoomed out. */
      L.px = (L.size || 12) * Math.min(1.15, Math.max(0.92, cam.scale));
      ctx.font = (L.bold ? '600 ' : '') + L.px + 'px ' + fontOf(L);
      var wpx = ctx.measureText(L.text).width;
      var subw = L.sub ? ctx.measureText(L.sub).width * 0.85 : 0;
      L.boxW = Math.max(wpx, subw) + 16;
      L.boxH = L.sub ? L.px * 2.4 : L.px * 1.75;

      /* Because plates are oversized, one centred on its anchor swallows the
         landmark underneath it at low zoom. Sit it on its bottom edge instead,
         a constant gap above the anchor, which reads the same at every zoom. */
      L.sy = L.lift ? L.ay - L.lift - L.boxH / 2 : L.ay;

      /* Two plates on top of each other are worse than one plate slightly out
         of place, so nudge upward until this one is clear. Ten steps, then give
         up and draw it anyway — a stuck loop is worse than an overlap. */
      for (var tries = 0; tries < 10 && overlaps(L, placed); tries++) {
        L.sy -= L.boxH * 0.92;
      }
      placed.push(L);
    }

    for (i = 0; i < labels.length; i++) drawPlate(labels[i]);
  }

  function fontOf(L) {
    return L.mono
      ? 'ui-monospace, Menlo, Consolas, monospace'
      : '"Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif';
  }

  function overlaps(L, placed) {
    for (var i = 0; i < placed.length; i++) {
      var o = placed[i];
      if (Math.abs(L.ax - o.ax) < (L.boxW + o.boxW) / 2 + 2 &&
          Math.abs(L.sy - o.sy) < (L.boxH + o.boxH) / 2 + 2) return true;
    }
    return false;
  }

  function drawPlate(L) {
    var ax = L.ax, ay = L.ay, sy = L.sy, size = L.px;
    var boxW = L.boxW, boxH = L.boxH;
    ctx.textAlign = 'center';
    ctx.font = (L.bold ? '600 ' : '') + size + 'px ' + fontOf(L);

    /* A leader down to the anchor, so a plate that had to be nudged out of the
       way is still visibly attached to the thing it names. */
    if (L.lift) {
      ctx.strokeStyle = Iso.rgba(L.tint || '#6e6250', 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax, sy + boxH / 2);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = Iso.rgba(L.tint || '#6e6250', 0.85);
      ctx.beginPath();
      ctx.arc(ax, ay, 2.4, 0, 6.2832);
      ctx.fill();
    }

    /* a drop shadow lifts the plate off pale roofs and grass alike */
    ctx.fillStyle = 'rgba(96,84,66,0.26)';
    roundRect(ax - boxW / 2 + 1, sy - boxH / 2 + 2.5, boxW, boxH, 5);
    ctx.fill();

    /* Washed with the district's own colour rather than plain white, so a
       plate reads as belonging to the building it points at. */
    ctx.fillStyle = L.tint ? Iso.mix('#fffdf7', L.tint, 0.14) : '#fffdf7';
    roundRect(ax - boxW / 2, sy - boxH / 2, boxW, boxH, 5);
    ctx.fill();
    ctx.strokeStyle = Iso.rgba(L.tint || '#6e6250', 0.85);
    ctx.lineWidth = L.bold ? 1.7 : 1.2;
    roundRect(ax - boxW / 2, sy - boxH / 2, boxW, boxH, 5);
    ctx.stroke();

    ctx.fillStyle = L.color || '#3a352e';
    ctx.fillText(L.text, ax, sy + (L.sub ? -size * 0.42 : 0));
    if (L.sub) {
      ctx.font = (size * 0.85) + 'px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(88,80,68,0.75)';
      ctx.fillText(L.sub, ax, sy + size * 0.62);
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---------------------------------------------------------------- draw  */

  /* Depth key. A box's visual depth is its near corner, not its origin, hence
     the half-footprint term; anything drawn from its centre uses x + y. */
  function key(o) { return o.x + o.y + ((o.w || 0) + (o.d || 0)) * 0.5; }

  function draw(canvas, camera, time, activeDistrict, hoverDistrict) {
    ctx = canvas.getContext('2d');
    cam = camera;
    t = time;
    labels.length = 0;

    var w = canvas.width / cam.dpr, h = canvas.height / cam.dpr;
    ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
    drawSky(w, h);

    ctx.setTransform(cam.scale * cam.dpr, 0, 0, cam.scale * cam.dpr,
                     cam.ox * cam.dpr, cam.oy * cam.dpr);

    drawGround();
    drawZones(activeDistrict);
    drawRoads();

    /* ---- one sorted pass over everything with a footprint ---- */
    var items = [];
    var i, s = Sim.state;

    for (i = 0; i < World.buildings.length; i++) {
      var b = World.buildings[i];
      if (b.kind && KIND[b.kind]) items.push({ k: b.x + b.y, f: KIND[b.kind], a: b });
      else items.push({ k: key(b), f: null, a: b });
    }
    for (i = 0; i < World.props.length; i++) {
      var pr = World.props[i];
      items.push({ k: pr.x + pr.y, f: pr.kind === 'tree' ? drawTree : drawLamp, a: pr });
    }
    var v = Sim.vanPosition();
    items.push({ k: v.x + v.y + 0.2, f: drawVan, a: v });

    items.sort(function (p, q) { return p.k - q.k; });
    for (i = 0; i < items.length; i++) {
      if (items[i].f) { items[i].f(items[i].a); continue; }
      var o = items[i].a;
      Iso.box(ctx, o);
      if (o.roof) {
        Iso.gableRoof(ctx, {
          x: o.x - 0.08, y: o.y - 0.08, z: o.z + o.h,
          w: o.w + 0.16, d: o.d + 0.16, h: o.roofH || 0.45, color: o.roof
        });
      } else if (o.rooftop) {
        drawRooftop(o);
      }
    }

    /* ---- district plates -------------------------------------------------
       Zoomed far out (where a phone starts) every plate at once is an
       unreadable pile, so show only the live one. */
    if (showLabels) {
      var declutter = cam.scale < 0.34;
      for (i = 0; i < World.districts.length; i++) {
        var d = World.districts[i];
        var isActive = d.id === activeDistrict || d.id === hoverDistrict;
        if (declutter && !isActive) continue;
        /* Once a station has been paid for, its plate carries the price. That
           is the number the reader came for, so it outranks the tagline. */
        var sub = isActive ? d.tag : null;
        if (s.charged && s.charged[d.id] != null) {
          var ch = s.charged[d.id];
          sub = ch.liftN >= 80 ? Aero.fmtForce(ch.liftN) : (ch.dragN >= 80 ? Aero.fmtForce(ch.dragN) + ' D' : '—');
        }
        labels.push({
          x: d.x, y: d.y, z: 0, lift: isActive ? 34 : 26,
          text: d.name, sub: sub,
          color: isActive ? d.color : '#3d3831',
          tint: d.color,
          size: isActive ? 16.5 : 14, bold: isActive,
          pri: isActive ? 2 : 1
        });
      }
    }

    /* The running total, riding above the van. Highest priority: it is the one
       number that changes every frame, so it keeps its place and the static
       plates move out of its way. */
    if (s.running) {
      labels.push({
        x: v.x, y: v.y, z: (v.z || 0) + 2.4, lift: 8,
        text: Aero.fmtForce(s.elapsedLiftN),
        sub: Aero.fmtForce(s.elapsedDragN) + ' drag',
        color: '#3d3831', tint: '#8a8272', size: 14, bold: true, mono: true,
        pri: 3
      });
    }

    drawLabels();
  }

  global.Renderer = {
    draw: draw,
    setLabels: function (v) { showLabels = v; }
  };
})(window);
