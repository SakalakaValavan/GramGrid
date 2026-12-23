# Make your own data sheet

Run GramGrid for your own village or town.

1. **Download the sheet:** [GramGrid_data_sheet.xlsx](https://github.com/SakalakaValavan/GramGrid/raw/main/data_sheet/GramGrid_data_sheet.xlsx). It opens in Excel, Google Sheets or LibreOffice.
2. **Gather the data.** The first tab lists everything and where to find it.
3. **Fill in the yellow cells** and save it as .xlsx.
4. **Run it.** Open `web/index.html` of GramGrid, go to "Your place", drop the file there and press "Run the simulation".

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
