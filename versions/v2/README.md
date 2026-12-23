# GramGrid: 1 kW solar microgrid simulator (Sulur, Coimbatore)

A browser-based electrical simulation of a 1 kW PV microgrid driven by real
Open-Meteo weather stored in SQLite. No MATLAB, Simulink or Proteus.

## Run
Double-click `web/index.html`. Nothing is installed. Weather comes from Open-Meteo, and without
internet from a stored year of Sulur weather (24 Dec 2025 to 22 Dec 2026).

As it ran at the time: `python server.py`, then open http://127.0.0.1:8000. This keeps the weather in
SQLite. Python standard library only; no pip installs.

## Use
The site is a compact app: a sidebar for pages, a sticky bar at the top with the date range,
**Get weather**, **Run** and **Design** (opens the full parameter drawer). Status messages appear
in the strip under the bar and as small pop-up notes.

- Overview: landing page with an illustrated Sulur hero, floating fact cards, a glass card with the latest run, an energy flowchart (kWh on every connector after a run), the day replay, a feature slider and a "what do you want to explore" picker. Every other page ends with "Where next?" shortcuts.
  Previously: one-screen dashboard. **Run yesterday in Sulur** fetches yesterday's real weather,
  runs the whole simulation and replays the day in one click.
- Live twin: simulates today from Open-Meteo data and shows the system at the current minute.
- Simulator: KPI row plus tabbed charts (weather, PV & MPPT, buck, battery, power flow, efficiency,
  energy balance, losses, savings & CO2, I-V curve). CSV menu: time series, energy balance, weather.
- Year in Sulur (new): fetches the past 365 days in 12 monthly requests, simulates the whole year in a
  Web Worker (5-minute steps) and shows monthly energy, a day-by-day calendar (click a day to open it
  in the Simulator) and sunshine vs harvest. Daily CSV export.
- Scenarios (new): eight what-ifs on the loaded weather (evening grid outage, grid down all day, dusty
  panels, load +50 %, half / double battery, one more module), each a full simulation.
- Sizing: battery capacity (25–150 Ah) × modules (2–4) heatmap; click a cell to load that design.
- Load planner (new): build the hourly load from appliances (watts, quantity, minutes per hour, hours on)
  and apply it to the design.
- Schematic, Converter lab, Validation (25 checks), Weather data (tabs), Method (tabbed sections),
  Report (print / save as PDF), About us.

## Files
- `web/js/engine.js` – simulation engine (PV single-diode, P&O MPPT, synchronous buck, LiFePO4 battery
  + CC/CV + LVD, DC bus, inverter loss model, AC load, grid transfer)
- `web/js/validation.js` – validation suite (also used by `node tests/validate_node.js`)
- `web/js/charts.js`, `schematic.js`, `app.js` – Plotly charts, SVG schematic, UI shell
- `web/js/features.js`, `year.worker.js` – Year in Sulur, Scenarios, Load planner
- `web/js/landing.js` – Overview hero cards, flowchart, slider, picker, Where-next strips
- `web/js/dyson.js` – animated Dyson ring artwork on the home hero (canvas, decorative only; pauses off-screen, still frame for reduced motion)
- `web/js/nav.js` – top menu: hover/click dropdowns (Simulate, Engineering, Data & docs) with a morphing panel background, sliding pill, "Run a day" popover, phone menu, glass header over the hero
- `server.py` – static server + Open-Meteo fetch + SQLite (`weather`, `fetch_log`, `sim_runs` tables)

## Data honesty
Weather values are shown with a "Weather data" label and `WX_` CSV prefix; everything computed
carries a "Simulated" label and `SIM_` prefix. The load profile and module datasheet values are
user-editable inputs, not measurements. See the Method page for models and limitations.
Weather data by Open-Meteo.com (CC BY 4.0).

## Ideas borrowed (no code copied)
Loss diagram: PVsyst / Sandia PVPMC waterfall analysis. Sizing sweep: MiGRIDS (UAF ACEP, MIT) and
Microgrids.py (MIT). Live digital-twin view: Vessim (TU Berlin). Grid CO2 factor: CEA CO2 Baseline Database v20.

## Team

- Harsha, Project Lead
- Yashwanth, Project Lead
- Chenna Shishir, UI Designer: UI redesign, animation direction and testing
