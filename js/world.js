/* world.js: the static place — routes, stations, districts, buildings, props.
 *
 * Aero Works is a factory street laid out as the length of a closed-cockpit
 * race car. The van is a parcel of air. The outbound road is the body; the
 * inland road is the underfloor; the elevated return is the wing and the wake.
 *
 * Nothing here animates and nothing here computes the lesson.
 */
(function (global) {
  'use strict';

  var Iso = global.Iso;
  var makeRoute = Iso.makeRoute;

  /* ---- routes ------------------------------------------------------------ */

  /* Along the flank of the car: free stream, nose, wheels, cooling. */
  var OUT = makeRoute([
    [4, 16],       // 0 approach
    [8, 16],       // 1 Wind Gate
    [18, 16],      // 2 Front Splitter
    [28, 16],      // 3 Wheel Court
    [38, 16],      // 4 Radiator Works
    [42, 16]       // 5 corner into the underfloor
  ]);

  /* Under the car: the floor and the diffuser. Same height as the rest of
     the ground so the van stays visible; the pinch walls are the metaphor. */
  var UNDER = makeRoute([
    [42, 16],      // 0 from cooling
    [46, 16],      // 1 corner
    [46, 22],      // 2 Underfloor
    [46, 28],      // 3 Diffuser
    [50, 28]       // 4 corner up to the rear wing
  ]);

  /* Up onto the rear wing, then home through the wake and back to the gate. */
  var BACK = makeRoute([
    [50, 28, 0],
    [54, 28, 0.6],
    [54, 20, 2.1], // 2 Rear Wing
    [54, 12, 1.2],
    [46, 8, 0.2],
    [28, 8, 0],    // 5 Wake
    [8, 8, 0],
    [4, 16, 0]     // 7 back at the approach
  ]);

  function station(route, idx, id, dwell) {
    return { dist: route.cum[idx], id: id, dwell: dwell == null ? 0.8 : dwell };
  }

  var STATIONS = {
    out: [
      station(OUT, 1, 'freestream', 1.4),
      station(OUT, 2, 'splitter', 1.4),
      station(OUT, 3, 'arches', 1.4),
      station(OUT, 4, 'cooling', 1.8)
    ],
    under: [
      station(UNDER, 2, 'floor', 2.0),
      station(UNDER, 3, 'diffuser', 1.6)
    ],
    back: [
      station(BACK, 2, 'wing', 1.6),
      station(BACK, 5, 'wake', 1.8)
    ]
  };

  var STATION_TO_DISTRICT = {
    freestream: 'freestream', splitter: 'splitter', arches: 'arches',
    cooling: 'cooling', floor: 'floor', diffuser: 'diffuser',
    wing: 'wing', wake: 'wake'
  };

  /* ---- palette ----------------------------------------------------------- */

  var C = {
    steel:  '#4a7a9b',
    violet: '#6f63a8',
    ochre:  '#c2913c',
    stone:  '#7d8b96',
    rose:   '#b05470',
    sage:   '#6d9068',
    teal:   '#3f8a86',
    orange: '#c07a3c',
    brick:  '#a85a44',
    moss:   '#5f8a52',
    plum:   '#8b5f96',
    ink:    '#4a4540',
    paper:  '#e5e1d5',
    road:   '#c9c4b6',
    roadTop:'#d8d3c6'
  };

  /* ---- districts --------------------------------------------------------- */

  var DISTRICTS = [
    {
      id: 'freestream', name: 'Wind Gate', x: 8, y: 16, r: 4.4, color: C.steel,
      tag: 'q = ½ρV²',
      short: 'Air has speed and density. That product is the whole budget.',
      body: 'At 250 km/h, with sea-level air, dynamic pressure is about 3 kPa. Every newton of downforce and drag on this car is that number, times an area, times a coefficient. Double the speed and you quadruple the load — which is why a prototype that is merely heavy in a slow corner is glued to the road on the straight. Drag Speed and watch q on the panel; nothing else in the model has to change for the forces to move. The rest of the works only decide how that pressure is spent.'
    },
    {
      id: 'splitter', name: 'Front Splitter', x: 18, y: 16, r: 4.2, color: C.ochre,
      tag: 'Seal the floor',
      short: 'The nose’s first job is to feed the underfloor, not to be the wing.',
      body: 'The splitter is a low blade at the leading edge. It makes a little load of its own — on this teaching car, about a sixth of the total — but its real work is to keep high-pressure air from sneaking under the floor and ruining the underbody. Drop ride height and the splitter’s own ground effect rises a little; raise the car and that seal gets leakier. The low plough beside the road is that blade. Drag Ride height and watch this bar move less than the underfloor’s will: the factory is still ahead.'
    },
    {
      id: 'arches', name: 'Wheel Court', x: 28, y: 16, r: 4.2, color: C.rose,
      tag: 'Bluff bodies',
      short: 'Wheels are the drag you cannot negotiate. Everything downstream inherits their wake.',
      body: 'An exposed wheel is a cylinder in a cross-flow. On this car the arches are the largest single drag station and almost the smallest load station — roughly 0.9 kN of drag at 250 km/h, against 0.3 kN of downforce. Closed-cockpit bodywork exists in part to hide that mess, and still the wakes wash the floor and the cooling inlets. There is no slider for “better wheels”. The four drums in the court are the tyres; the lesson is the bar that refuses to shrink.'
    },
    {
      id: 'cooling', name: 'Radiator Works', x: 38, y: 16, r: 4.4, color: C.orange,
      tag: 'Heat must leave',
      short: 'Cooling is not a side quest. Mass-flow through a duct is drag you chose to buy.',
      body: 'A prototype has to dump on the order of 90 kW of heat at race pace. The ducts do that by taking a bite of the free stream, slowing it through a core, and dumping it, warmer, into the wake. Open Cooling and two things move: ram drag goes up, and a little air the floor wanted is stolen, so underfloor load falls. Pinch the ducts and drag falls — until the heat margin goes negative and the engine cannot stay in this air. The stack’s plume is the heat actually being rejected, right now.'
    },
    {
      id: 'floor', name: 'Underfloor', x: 46, y: 22, r: 4.6, color: C.teal,
      tag: 'The factory',
      short: 'Most of the downforce is made under the car, and it is ride-height sensitive.',
      body: 'The underfloor is a constriction that speeds the underbody flow and drops its pressure — ground effect, not a sealed laboratory venturi. On this teaching car it is more than half of all downforce — about 9 kN of the 16 kN at 250 km/h and 50 mm. Drop ride height and the throat gets tighter, so load rises, until the seals break around 28 mm mean height and the floor stalls. The pinch walls the van drives between are that throat. Drag Ride height: the underfloor bar is the one that should leap, then fall off a cliff.'
    },
    {
      id: 'diffuser', name: 'Diffuser', x: 46, y: 28, r: 4.2, color: C.sage,
      tag: 'Recover pressure',
      short: 'The diffuser keeps the underfloor extracting. If it separates, the floor dies with it.',
      body: 'Air that has been sped under the floor has to rejoin the free stream without stalling. The diffuser is a controlled expansion that recovers pressure and keeps mass-flow moving through the underbody. On this car it is worth about 2.7 kN at the datum — the second-largest load station, still cheaper in drag than the wing. It shares the floor’s ride-height scale, including the stall. The walls flare here on purpose: watch them widen as the van leaves the pinch. Raise the car and this bar and the underfloor fall together.'
    },
    {
      id: 'wing', name: 'Rear Wing', x: 54, y: 20, r: 4.2, color: C.plum,
      tag: 'Trim, not the factory',
      short: 'Easy to add load. Expensive in drag, and not where a prototype makes its living.',
      body: 'The rear wing sits in dirty air and has a long lever arm behind the rear axle, so a little coefficient goes a long way on aero balance. It is still only about 2 kN of the 16 kN total here, and it costs more drag than the entire underfloor. That is the closed-cockpit bargain: the body and the floor do the work, the wing trims the balance. The beam over the road is the element. It does not care about ride height the way the underfloor does — which is why a high car still has a wing and almost no race.'
    },
    {
      id: 'wake', name: 'Wake', x: 28, y: 8, r: 5.0, color: C.brick,
      tag: 'The bill',
      short: 'Everything you spent is still behind you. That is the air a following car has to eat.',
      body: 'The stern leaves a low-pressure hole. On this model that base drag is a fixed slice of C_D — about 0.4 kN at 250 km/h — and it does not make downforce. The real damage is the wake itself: slow, turbulent air that starves the next car’s floor of the clean stream the underbody wanted. A prototype’s L/D of roughly 4.5 is the ratio of the underfloor’s work to this bill plus the wheels and the wing. Two parcels run on purpose. Change a slider before the second lap and watch the same road produce a different car.'
    }
  ];

  var DISTRICT_BY_ID = {};
  DISTRICTS.forEach(function (d) { DISTRICT_BY_ID[d.id] = d; });

  function readSeconds(stationId) {
    var d = DISTRICT_BY_ID[STATION_TO_DISTRICT[stationId] || stationId];
    if (!d) return 9;
    var words = (d.short + ' ' + d.body).split(/\s+/).length;
    return Math.min(26, Math.max(9, words / 3.8 + 3.5));
  }

  /* ---- buildings and props ----------------------------------------------- */

  var buildings = [];
  var props = [];

  function put(o) { buildings.push(o); return o; }

  function block(x, y, o) {
    put({
      x: x, y: y, z: 0, w: o.w, d: o.d, h: o.h, color: o.color,
      roof: o.roof, roofH: o.roofH,
      windows: { cols: o.cols || 3, seed: Math.round(x * 7 + y * 13), color: o.lit }
    });
  }

  function distToRoutes(x, y) {
    var best = 1e9;
    [OUT, UNDER, BACK].forEach(function (r) {
      r.segs.forEach(function (s) {
        var vx = s.b.x - s.a.x, vy = s.b.y - s.a.y;
        var t = ((x - s.a.x) * vx + (y - s.a.y) * vy) / (vx * vx + vy * vy);
        t = Math.max(0, Math.min(1, t));
        var d = Math.hypot(x - (s.a.x + vx * t), y - (s.a.y + vy * t));
        if (d < best) best = d;
      });
    });
    return best;
  }

  function build() {
    if (buildings.length) return;

    /* -- Wind Gate: the road runs under a three-bay gantry ----------------- */
    [6.5, 8.0, 9.5].forEach(function (gx) {
      put({ kind: 'gatePost', x: gx, y: 14.3, color: C.steel });
      put({ kind: 'gateBeam', x: gx, y: 16.0, color: C.steel });
      put({ kind: 'gatePost', x: gx, y: 17.7, color: C.steel });
    });
    put({ kind: 'vane', x: 8.2, y: 12.0, color: C.steel });
    block(3.2, 11.2, { w: 2.4, d: 2.0, h: 1.8, color: '#c3d0d9', cols: 2, lit: C.steel, roof: '#9aa8b2', roofH: 0.5 });
    block(10.6, 19.4, { w: 2.6, d: 2.0, h: 1.6, color: '#b9c9d4', cols: 3, lit: C.steel });

    /* -- Front Splitter: a low plough set well back from the road ---------- */
    put({ kind: 'splitter', x: 18.0, y: 12.0, color: C.ochre });
    block(14.4, 11.0, { w: 2.4, d: 2.0, h: 1.8, color: '#ddc79a', cols: 2, lit: C.ochre, roof: '#c4a36a', roofH: 0.45 });
    block(20.8, 19.6, { w: 2.6, d: 2.0, h: 1.6, color: '#e0cc9e', cols: 3, lit: C.ochre });

    /* -- Wheel Court: four drums standing in for the tyres ----------------- */
    put({ kind: 'wheels', x: 28.0, y: 11.6, color: C.rose });
    block(24.2, 19.6, { w: 2.4, d: 2.0, h: 1.8, color: '#d7b0bb', cols: 2, lit: C.rose });
    block(31.0, 11.2, { w: 2.2, d: 1.8, h: 1.6, color: '#d4a8b4', cols: 2, lit: C.rose });

    /* -- Radiator Works: a core and a stack that plumes with heat ---------- */
    put({ kind: 'radiator', x: 38.0, y: 11.4, color: C.orange });
    put({ kind: 'stack', x: 41.2, y: 12.0, color: C.orange });
    block(34.4, 19.6, { w: 2.6, d: 2.0, h: 2.0, color: '#e0c1a2', cols: 3, lit: C.orange });

    /* -- Underfloor: pinch walls the road runs between ---------------------
       Offset in x, not y, so they sit beside a +y road instead of swallowing it. */
    put({ kind: 'pinchFar', x: 43.7, y: 22.0, color: C.teal });
    put({ kind: 'pinchBeam', x: 46.0, y: 22.0, color: C.teal });
    put({ kind: 'pinchNear', x: 48.3, y: 22.0, color: C.teal });
    block(40.0, 24.6, { w: 2.4, d: 2.2, h: 2.4, color: '#a9c4c2', cols: 2, lit: C.teal });
    block(50.0, 19.4, { w: 2.2, d: 2.0, h: 1.8, color: '#b6cdcb', cols: 2, lit: C.teal });

    /* -- Diffuser: walls that flare as the van leaves the pinch ------------ */
    put({ kind: 'flareFar', x: 42.8, y: 28.0, color: C.sage });
    put({ kind: 'flareNear', x: 49.2, y: 28.0, color: C.sage });
    block(40.2, 29.4, { w: 2.4, d: 2.0, h: 1.8, color: '#b9cdb4', cols: 2, lit: C.sage });
    block(49.4, 30.4, { w: 2.2, d: 1.8, h: 1.6, color: '#c3d4bd', cols: 2, lit: C.sage });

    /* -- Rear Wing: an inverted wing over the elevated road ---------------- */
    put({ kind: 'wingPost', x: 52.2, y: 20.0, color: C.plum });
    put({ kind: 'wingPost', x: 55.8, y: 20.0, color: C.plum });
    put({ kind: 'wingBeam', x: 54.0, y: 20.0, color: C.plum });
    block(49.0, 16.6, { w: 2.2, d: 2.0, h: 1.6, color: '#cbb6d3', cols: 2, lit: C.plum });

    /* -- Wake: slow air, drawn as a row of cooling stacks ------------------ */
    put({ kind: 'wake', x: 28.0, y: 4.6, color: C.brick });
    block(23.4, 3.8, { w: 2.6, d: 2.0, h: 1.6, color: '#d6b8ac', cols: 3, lit: C.brick, roof: '#b89a8c', roofH: 0.45 });
    block(32.0, 11.4, { w: 2.4, d: 2.0, h: 1.8, color: '#cfaea1', cols: 2, lit: C.brick });
    block(12.0, 3.8, { w: 2.8, d: 2.2, h: 1.6, color: '#d2b4a8', cols: 3, lit: C.brick });

    /* -- scenery ----------------------------------------------------------- */
    var spots = [
      [12, 20], [16, 20], [22, 20], [32, 20], [42, 20],
      [12, 12], [22, 12], [32, 4], [40, 4], [50, 8],
      [50, 32], [40, 32], [34, 32], [22, 28], [16, 28],
      [8, 22], [4, 22], [56, 26], [56, 14], [20, 4]
    ];
    spots.forEach(function (s, i) {
      if (distToRoutes(s[0], s[1]) < 2.6) return;
      var n = Iso.hash2(s[0], s[1], 3);
      if (n < 0.34) {
        block(s[0], s[1], {
          w: 1.8 + n * 1.6, d: 1.6 + n, h: 1.4 + n * 1.6,
          color: n < 0.18 ? '#d8cfbe' : '#cfc7b6', cols: 2, lit: '#8b9aa4',
          roof: '#b09a86', roofH: 0.5
        });
      } else {
        props.push({ kind: n < 0.72 ? 'tree' : 'lamp', x: s[0], y: s[1], seed: i });
      }
    });
    for (var k = 0; k < 4; k++) {
      var lx = 12 + k * 8;
      props.push({ kind: 'lamp', x: lx, y: k % 2 ? 18.1 : 13.9, seed: lx });
    }
  }

  var PILLARS = [[54, 24], [54, 16], [54, 12], [48, 8]];

  global.World = {
    GW: 60, GH: 36,
    routes: { out: OUT, under: UNDER, back: BACK },
    pillars: PILLARS,
    stations: STATIONS,
    districts: DISTRICTS,
    districtById: DISTRICT_BY_ID,
    stationToDistrict: STATION_TO_DISTRICT,
    readSeconds: readSeconds,
    buildings: buildings,
    props: props,
    palette: C,
    distToRoutes: distToRoutes,
    build: build
  };
})(window);
