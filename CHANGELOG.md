# What changed in each version

The first version and three big updates, newest first. Times are India time.

## v1: First revamp

9 December 2026, 16:22

| Opening page | Simulation |
|---|---|
| ![](docs/screens/v1.jpg) | ![](docs/screens/v1_simulation.jpg) |

- Rebuilt as a web app that simulates in the browser, minute by minute
- Real Sulur weather from Open-Meteo, kept in SQLite, in place of the fixed curve
- A 1 kW home modelled part by part: solar cells, MPPT, buck converter, battery, inverter and grid
- 25 checks, a circuit diagram, a live view and interactive graphs
- Year in Sulur, scenarios, sizing and a load planner
- An illustrated Sulur opening page

<details><summary>Small updates merged into it</summary>

- 9 December 2026, 14:02: **First web build.** The simulation rebuilt in JavaScript: solar cells, MPPT, buck converter, battery, inverter and grid, on real Sulur weather kept in SQLite.
- 9 December 2026, 15:09: **Visual upgrade.** More pages and animations, Plotly charts, a schematic and a validation page.
- 9 December 2026, 16:15: **App layout.** Dark sidebar, top bar for dates and Run, tabbed pages that fit one screen. New: Year in Sulur, Scenarios, Load planner.
- 9 December 2026, 16:22: **Landing page.** Illustrated Sulur opening, floating fact cards, energy flowchart, feature slider.

</details>

## v0: First version

9 December 2026, 13:28 · [Files](https://github.com/SakalakaValavan/GramGrid/tree/4a38c6f89d924b80ea08ddb91e04d281cf00cc2b) · [ZIP](https://github.com/SakalakaValavan/GramGrid/archive/4a38c6f89d924b80ea08ddb91e04d281cf00cc2b.zip)

| Opening page | Simulation |
|---|---|
| ![](docs/screens/v0.jpg) | ![](docs/screens/v0_simulation.jpg) |

- A Streamlit page written in Python
- Hourly energy balance for ten houses with 5 kW of panels and a 30 kWh battery
- A fixed sunshine curve with three choices: sunny, cloudy, rainy
- Tables, simple graphs and a CSV file

The Team page lists the current team in every version that has one.
