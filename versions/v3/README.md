# GramGrid: Every Home, Its Own Sun

A simulated 1 kW solar microgrid for one home in Sulur, Coimbatore, and for the village around it. Each home has three solar panels, an MPPT buck charge controller, a LiFePO4 battery, an inverter and the grid as backup. It runs on real Sulur weather.

## Open it

Unzip the folder and double-click `START_HERE.html`. It opens in Chrome, Edge or Brave. Nothing is installed and no server is needed. A full year of weather (24 Dec 2025 to 22 Dec 2026) is stored inside, so it also works without internet.

**With the SQLite database (optional).** Any weather you download is then saved in `data/gramgrid.db`. With Python on the computer, run `python server.py` in this folder and open http://127.0.0.1:8000.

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

## Use it for another place

1. Open `data_sheet/GramGrid_data_sheet.xlsx`. The first tab lists what to gather and where to find it. Must have: the name, latitude and longitude, and the sunlight for each month (or for every hour). The rest is optional.
2. Fill in the yellow cells and save the file.
3. Drop it on the "Your place" page and press "Run the simulation".

`data_sheet/Example_Jaisalmer.xlsx` is already filled in with 364 days of real hourly weather, so you can try it straight away. A CSV file downloaded from open-meteo.com works too.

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
