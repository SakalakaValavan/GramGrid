# GramGrid: Every Home, Its Own Sun

![The opening page](docs/screens/v3.jpg)

A simulated 1 kW solar microgrid for one home in Sulur, Coimbatore, and for the village around it. Each home has three solar panels, an MPPT buck charge controller, a LiFePO4 battery, an inverter and the grid as backup. It runs on real Sulur weather.

## Open it

Works on a brand new computer, with nothing installed and no internet. There is no need to turn off Smart App Control.

1. Press Code, then Download ZIP.
2. Right-click the ZIP and choose Extract All.
3. In the new folder, double-click `START_HERE.html`, and pick a version.

It opens in Chrome, Edge, Brave or Firefox. To go straight to the final version, double-click `web/index.html`.

**From the terminal (optional).** This runs the first version on real Streamlit, and v1 and v2 with their own server and SQLite database. On a new Windows computer, open the unzipped folder, right-click an empty spot, choose "Open in Terminal", and paste this line. The first time, it installs what is missing: Python, then Streamlit. After that it just starts.

```powershell
if (-not (Get-Command python -ErrorAction Ignore | Where-Object Source -notlike '*WindowsApps*')) { winget install --exact --id Python.Python.3.13 --scope user --accept-source-agreements --accept-package-agreements; $env:Path = "$env:LocalAppData\Programs\Python\Python313;$env:Path" }; python open_all_versions.py
```

On a computer that already has Python, `python open_all_versions.py` is enough. `python server.py` runs only the final version, and saves the weather you download in `data/gramgrid.db`.

**As a package (optional).** With Docker installed, this runs the final version at http://127.0.0.1:8000. `:v1` and `:v2` run the earlier ones.

```
docker run --rm -p 8000:8000 ghcr.io/sakalakavalavan/gramgrid:v3
```

While the package is private, first sign in with `docker login ghcr.io` and a GitHub token that can read packages.

## Make your own data sheet

Run GramGrid for your own village or town.

1. **Download the sheet:** [GramGrid_data_sheet.xlsx](https://github.com/SakalakaValavan/GramGrid/raw/main/data_sheet/GramGrid_data_sheet.xlsx). It opens in Excel, Google Sheets or LibreOffice.
2. **Gather the data.** The first tab lists everything and where to find it.
3. **Fill in the yellow cells** and save it as .xlsx.
4. **Run it.** Open `web/index.html`, go to "Your place", drop the file there and press "Run the simulation".

| What to gather | Where to find it | Needed? |
|---|---|---|
| Name, latitude and longitude | Google Maps: right-click the place | Must have |
| Sunlight for each month | NASA POWER or PVGIS websites, free | Must have, or use hourly |
| Sunlight for every hour (more exact) | open-meteo.com, or your own sensor | Instead of monthly |
| Day and night temperature for each month | The same websites | Good to have |
| Appliances: watts, how many, which hours | Labels, and ask the family | Good to have |
| Units used in a month | Electricity bill | If there is no appliance list |
| Panels, battery, inverter, unit price, power cuts | Labels, solar shop quote, bill | Optional |

To see a finished one, download [Example_Jaisalmer.xlsx](https://github.com/SakalakaValavan/GramGrid/raw/main/data_sheet/Example_Jaisalmer.xlsx). It has 364 days of real hourly weather and runs straight away.

## How it grew

The first version and three big updates. To run any of them, download this repository, double-click `START_HERE.html`, and press "Open". The small updates inside each one are in [CHANGELOG.md](CHANGELOG.md).

### v0: First Light

The first working version: ten houses sharing one solar system, worked out hour by hour.

| Opening page | Simulation |
|---|---|
| <img src="docs/screens/v0.jpg" alt="v0 opening page"> | <img src="docs/screens/v0_simulation.jpg" alt="v0 simulation"> |

- A Streamlit page written in Python
- Hourly energy balance for ten houses with 5 kW of panels and a 30 kWh battery
- A fixed sunshine curve with three choices: sunny, cloudy, rainy
- Tables, simple graphs and a CSV file

[Download and details](https://github.com/SakalakaValavan/GramGrid/releases/tag/v0)

### v1: Sulur Skies

The first revamp. GramGrid becomes a web app and runs on real Sulur weather, minute by minute.

| Opening page | Simulation |
|---|---|
| <img src="docs/screens/v1.jpg" alt="v1 opening page"> | <img src="docs/screens/v1_simulation.jpg" alt="v1 simulation"> |

- Rebuilt as a web app that simulates in the browser, minute by minute
- Real Sulur weather from Open-Meteo, kept in SQLite, in place of the fixed curve
- A 1 kW home modelled part by part: solar cells, MPPT, buck converter, battery, inverter and grid
- 25 checks, a circuit diagram, a live view and interactive graphs
- Year in Sulur, scenarios, sizing and a load planner
- An illustrated Sulur opening page

[Download and details](https://github.com/SakalakaValavan/GramGrid/releases/tag/v1)

### v2: Dyson Sphere

The second revamp, all about animation: a dark green look with a Dyson sphere rising over it.

| Opening page | Simulation |
|---|---|
| <img src="docs/screens/v2.jpg" alt="v2 opening page"> | <img src="docs/screens/v2_simulation.jpg" alt="v2 simulation"> |

- The sidebar became a top menu with animated dropdowns
- A dark green opening with moving circuit traces and a sunrise
- A Dyson sphere that turns around the sun
- Run any day straight from the menu
- One style on every page, easier to read, with a full-screen menu on phones

[Download and details](https://github.com/SakalakaValavan/GramGrid/releases/tag/v2)

### v3: Every Home, Its Own Sun

The biggest update. A 3D home and village you can turn around and explore, for Sulur or any other place.

| Opening page | Simulation |
|---|---|
| <img src="docs/screens/v3.jpg" alt="v3 opening page"> | <img src="docs/screens/v3_simulation.jpg" alt="v3 simulation"> |

- A 3D home and a 3D village that play through a real day
- A new logo and title: Every Home, Its Own Sun
- A plasma sun inside a redesigned Dyson sphere
- A year of real weather stored inside, so it opens without a server or internet
- Explain: nine animated steps, with a look inside the panel, converter, battery and inverter
- Your place: search a town or drop in your own data sheet, and watch it being worked out
- Village sharing, battery life over 15 years, selling spare sun, the best hour for a pump, and a one-page report

[Download and details](https://github.com/SakalakaValavan/GramGrid/releases/tag/v3)

## What is in it

| Page | What it is for |
|---|---|
| Opening | The village through a day, with one plasma sun circling over the main home. Press the logo to come back to it. |
| Home | One home in 3D. Play the day, drag to turn it, press a label to learn about that part. |
| Explain | Nine short steps from the sun to the result. Use the arrow keys when presenting, or "Play all steps" to run it hands-free. "Look inside" opens the panel, converter, battery and inverter. "If someone asks for more" has the technical answer. |
| Simulate | Build your own home beside the 3D model: tap the panels, size the battery, choose appliances, cut the grid, pick any day. The ring shows where the energy came from. "Timing" finds the best hour for a pump, a washing machine or an iron box. "Save" keeps your design under "What if". |
| Your place | Run it for any other town or village. Drop in a filled data sheet, find a city, district or town by name, or type the numbers in. The page lists what to gather, shows what it read, then works through the days on screen. Every other page then uses that place, until you press the name at the top to go back to Sulur. |
| Village | Six buildings with the same system, each alone or sharing one line. |
| Year | The same home over 364 real days, what would improve it most, how the battery ages over 15 years, and what the spare sunshine could earn. |
| Engineering | Circuit with live values, interactive graphs, converter lab, panel lab, 26 checks, weather data, method, CSV files, and a one-page report to print or save as PDF. |
| Team | Who made it. |

## How other places are worked out

A CSV file downloaded from open-meteo.com works on the "Your place" page too.

The page says which values were missing and which standard values it used instead. With only monthly averages it builds typical days, so the answer is a little less exact: Sulur gives 74.6% from its monthly averages and 73.1% from its hourly data.

The home in the Jaisalmer example gets 73% of its power from the sun over the 364 days (1,472 kWh made, 509 kWh bought). The same home in Sulur gets 70%. It uses a little more power than the standard Sulur home, so do not compare it with the 73% below.

**Find a town.** 191 places have a year of real hourly weather stored inside, so they work without internet: the state capitals, some other big cities, and every district headquarters of Karnataka, Andhra Pradesh, Tamil Nadu, Telangana, Kerala and Puducherry. The search forgives spelling and knows old names, so "belgavi" and "Belgaum" both find Belagavi. It also knows about 6,800 other Indian towns and the world's capitals. For those it gets the weather from Open-Meteo. If that cannot be reached, it uses the nearest stored place within 60 km and says so.

## Results for the standard design

3 x 335 W panels, 51.2 V 50 Ah battery, 4.61 kWh of home use a day.

| Period | Panels made | From solar | Bought from the grid |
|---|---|---|---|
| 8 Dec 2026 | 3.72 kWh | 94.5% | 0.25 kWh |
| 22 Dec 2026 | 3.73 kWh | 94.7% | 0.24 kWh |
| 24 Dec 2025 to 22 Dec 2026 | 1,342 kWh | 73% | 451 kWh |

A single day starts with the battery at 60%. Over a year the battery has to earn every charge, so the year figure is lower and more honest. Doubling the battery lifts the year to about 94%. One more panel only lifts it to about 75%.

**The village.** With the standard design, six buildings working alone get 82% of their power from the sun over the year and buy 1,489 kWh from the grid. Sharing one line they get 97% and buy 225 kWh, because the classroom, shop and pump use little power in the evening, when the homes need it most. The hourly use of the other five buildings is assumed, and losses in the shared wires are left out.

**Battery life.** At 275 full cycles a year the battery holds about 79% of its size after 10 years, and the sun then runs 65% of the home. This assumes panels that lose 0.5% a year, 6,000 full cycles to 80% (you can change it) and 20% fade from age alone in 17 years at about 30 °C, taken between the published values for 25 °C and 40 °C in Energies 2021, 14, 1732.

**Selling spare sunshine.** About 408 kWh a year could go to the grid. The price is a slider. ₹3.61 a unit was the Tamil Nadu rate for systems up to 10 kW in 2021, so check the current one.

**Change from the earlier version.** The earlier version asked Open-Meteo for India time and got each hour labelled 30 minutes early, because India is 5 hours 30 minutes from UTC. This version asks in UTC. It also counts glass reflection, wiring and mismatch losses, and cooling by wind, which the earlier version left out. For 8 Dec the solar share is now 94.5% instead of 92.6%.

## How accurate is it

* **Second opinion.** The panels' best-point energy over the stored year is 1,772 kWh here and 1,768 kWh in pvlib, a separate open-source solar library, with a real 335 W module and the same weather and losses. `tools/check_with_pvlib.py` repeats the comparison.
* **Losses counted.** Dust 2%, glass reflection 3%, wiring, mismatch, connectors, first-year fading and label tolerance 7% (the values used by NREL's PVWatts), heat, MPPT, converter, battery and inverter. All can be changed under "All values".
* **Panel temperature** follows air temperature, sunlight and wind.
* **Energy balance.** Everything that goes in comes out as use, loss or stored charge, to less than a millionth of a watt-hour.
* **What limits it.** The weather is from a model, not a sensor on the roof, and the home use is assumed. Those two matter more than anything in the electrical model.

## What is real and what is assumed

* Real input: hourly sunlight, temperature, wind and cloud from Open-Meteo. Columns in the CSV files that start with `WX_` are weather. Columns that start with `SIM_` are calculated.
* Assumed input, all editable: the hourly home use, the panel datasheet, the ₹6 tariff and the CO2 factor.
* Not modelled: shading. Battery ageing and selling power are worked out on the Year page only and do not change the daily results.
* Sunlight on the tilted panels for the stored year was worked out from total and direct sunlight with the isotropic sky model. It matches Open-Meteo's own value for 8 Dec to within 0.03%.

## What can come next

* Readings from a sensor on a real panel, to compare with the model.
* Shade from trees and nearby roofs.
* Losses in the village wires.
* Tomorrow's forecast, used to plan when to run heavy machines.

## Files

* `web/js/engine.js` is the electrical simulation. `web/js/validation.js` holds the 26 checks.
* `web/js/dyson.js` draws the sun: a star of moving plasma inside a half-built Dyson sphere.
* `web/js/stage.js`, `village3d.js` and `bench.js` are the 3D home, the village and the see-inside parts. `village.js` works out the sharing.
* `web/js/place.js` is the "Your place" page and `web/js/sheet.js` reads and checks the data sheet.
* `web/js/finder.js` is the town search. `web/data/places.js` and `towns.js` are its lists, and `web/data/wx/` is the stored weather of the listed places.
* `web/data/sulur-year.js` is the stored weather of Sulur.
* `tools/make_sheets.py` made the two data sheets, and `tools/make_places.py` made the town lists and their weather.
* `server.py` is the optional local server, standard library only.
* `tools/check_with_pvlib.py` compares a year of panel output with pvlib.
* `node tests/validate_node.js` runs the checks from a terminal.

## Credits

Weather data by Open-Meteo.com (CC BY 4.0). Town names and positions by GeoNames (CC BY 4.0). three.js (MIT). Plotly.js (MIT). Anek Latin and Anek Tamil by Ek Type (SIL Open Font License).

## Team

- Harsha, Project Lead
- Yashwanth, Project Lead
- Chenna Shishir, UI Designer: UI redesign, animation direction and testing
