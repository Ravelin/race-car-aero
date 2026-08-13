# Aero Works

An isometric factory that walks a parcel of air through a closed-cockpit race car. Every station is one stage of how a prototype actually makes (and pays for) downforce: the splitter, the wheels, the radiators, the underfloor venturi, the diffuser, the rear wing, and the wake.

Open `index.html`. No build step, no network, no dependencies. Or:

```bash
python -m http.server 8000
# then http://localhost:8000/
```

A van leaves the Wind Gate carrying free-stream air. The gauge on its flank is the downforce accumulated so far. The crates in the bed are the heat actually dumped through the radiators. Both are read live from `js/model.js`.

## Controls

| Control | What it does |
|---|---|
| **Air speed** | Changes \(V\), so \(q=\tfrac12\rho V^2\), so every force. Double the speed, quadruple the load. |
| **Ride height** | Tightens or loosens the underbody throat. The floor and diffuser move; the wing barely does. Below ~28 mm mean height the floor stalls. |
| **Cooling** | Opens or pinches the ducts. More cooling dumps more heat and costs ram drag, plus a little floor load. Too little, and the heat margin goes negative. |
| **Tour speed** | Scales the animation, reading stops included. |
| **Space** / ❚❚ | Play / pause. Holds a reading stop indefinitely. |
| **S** / ⇥ | Advance exactly one station, then pause. |
| **R** / ⟲ | Reset and replay the slow tour. |
| **Run** | New run, keep what you have already read. |

Drag to pan, scroll to zoom, click a station to fly there. **F** toggles follow-camera, **L** toggles labels. The **⤢** button (or a double-click) fits the whole works.

## Pacing

The first visit to a station stops for as long as its write-up takes to read (9–26 seconds). A progress bar under the panel text shows how much of the stop is left. Later visits get a short beat. Once every district has been explained, the second parcel runs at a watchable pace. **Run** keeps what you have read; **Reset** starts the tour over.

Two parcels run on purpose. The road does not change between them — you do, if you move a slider.

## Stations

| Place | Step | What happens |
|---|---|---|
| Wind Gate | `freestream` | \(q=\tfrac12\rho V^2\). The budget. |
| Front Splitter | `splitter` | Seals the floor; a little load of its own. |
| Wheel Court | `arches` | Bluff-body drag. Almost no downforce. |
| Radiator Works | `cooling` | Heat out, ram drag in, a little air stolen from the floor. |
| Underfloor | `floor` | The factory. Ride-height sensitive, with a stall cliff. |
| Diffuser | `diffuser` | Recovers pressure so the underfloor keeps extracting. |
| Rear Wing | `wing` | Trim and a little load. Expensive in drag. |
| Wake | `wake` | Base drag. The bill, and the air a following car has to eat. |

## How much of it is real

**Genuinely computed, live, in the browser** (`js/model.js`):

- dynamic pressure \(q=\tfrac12\rho V^2\)
- per-station downforce and drag \(F=q\,S\,C_L\) and \(F=q\,S\,C_D\)
- ride-height scale on the floor and diffuser, with a stall cliff below about 28 mm mean height
- a milder ground-effect scale on the splitter
- cooling ram-drag and a small floor penalty as ducts open
- aero balance from station moment arms along a 2.98 m wheelbase
- heat dumped versus heat needed, as functions of speed and cooling
- L/D and the kilogram equivalent of downforce (\(F/g\))

**Assumed:** ISA sea-level density 1.225 kg/m³; frontal area 2.0 m²; the split of \(C_L\) and \(C_D\) across stations (floor \(C_L \approx 1.70\) at the datum, wheels the largest drag slice); stall height; 12 mm of rake; 90 kW of heat to reject at 250 km/h and 110 kW of duct capacity at cooling = 1. Teams do not publish these maps.

**Scaled down:** one parcel of air standing in for a continuous stream; two laps so a slider change is visible as a second pass along the same road.

**Deliberately faked:** no viscosity, no vortices, no yaw, no unsteadiness, no porpoising time-history. Continuity plus Bernoulli is the teaching physics. Real underbody flow is a mess of vortices and seals.

Treat the town as an illustration and the numbers on the panel as the lesson — and even then, trust **trends** (what moves when you drag a slider) more than absolute newtons.

## Files

| File | Role |
|---|---|
| `js/model.js` | The lesson. Real arithmetic, no drawing. |
| `js/world.js` | Routes, stations, districts, landmarks. |
| `js/sim.js` | State machine: travel, stations, reading stops. |
| `js/render.js` | One sorted painter’s pass, plus the van. |
| `js/ui.js` | Panel, sliders, live interpretation. |
| `js/iso.js`, `js/main.js` | Engine. Projection, camera, input, frame loop. |

The non-obvious layout rule: a building at \((m_x, m_y)\) hides the road at \((m_x, b_y)\) once half its footprint exceeds its setback. Big halls stand well back from the road. A structure the van drives through (the Wind Gate, the venturi pinch) is registered as separate pieces so each post sorts on its own depth.

## Architecture

Airflow is a linear pipeline, so the place is a factory street along the length of the car. The outbound road is the body; the inland road is the underfloor (the van drives between pinch walls that *are* the venturi); the elevated return is the wing and the wake. There is no cache-style branch: stalled air still goes under the car, it just stops making load. That cliff lives in the coefficients, not in the route.

`Sim.planNow()` is recomputed from the current sliders whenever a station charges, so dragging ride height mid-run changes the bars that have not been paid for yet and does not rewrite the ones that have.
