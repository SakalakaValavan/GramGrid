"""Makes the blank data sheet and the filled example, and stores both inside the web app.
Needs openpyxl. Usage: python make_sheets.py [example.json]   (example.json holds hourly rows for the example place)
Then open and save both files once in Excel or LibreOffice, so the sums are worked out, and run: python make_sheets.py --pack"""
import base64, datetime as dt, json, os, sys
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
DEEP, YELLOW, MIST, LINE = '0B3D36', 'FFF4CC', 'EDF3F0', 'C9D6D1'
F = lambda **k: Font(name='Arial', size=k.pop('size', 11), **k)
fill = lambda c: PatternFill('solid', fgColor=c)
edge = Border(*[Side(style='thin', color=LINE)] * 4)
MONTHS = 'January February March April May June July August September October November December'.split()

def head(ws, row, names):
    for i, n in enumerate(names, 1):
        c = ws.cell(row, i, n); c.font = F(bold=True, color='FFFFFF'); c.fill = fill(DEEP); c.border = edge
        c.alignment = Alignment(wrap_text=True, vertical='center')
    ws.row_dimensions[row].height = 34

def title(ws, text, sub, width):
    ws['A1'] = text; ws['A1'].font = F(size=16, bold=True, color=DEEP); ws.row_dimensions[1].height = 26
    ws['A2'] = sub; ws['A2'].font = F(color='4D655F'); ws['A2'].alignment = Alignment(wrap_text=True, vertical='top')
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=width); ws.row_dimensions[2].height = 48
    ws.sheet_view.showGridLines = False

def put(ws, r, c, v=None, inp=False, note=False, fmt=None):
    x = ws.cell(r, c, v); x.border = edge; x.font = F(color='0000FF') if inp else F(color='6B7F79', italic=True) if note else F()
    x.alignment = Alignment(wrap_text=True, vertical='center')
    if inp: x.fill = fill(YELLOW)
    if fmt: x.number_format = fmt
    return x

def limit(ws, cells, lo, hi, what, kind='decimal'):
    d = DataValidation(type=kind, operator='between', formula1=str(lo), formula2=str(hi), allow_blank=True, showErrorMessage=True)
    d.errorTitle = 'Check this number'; d.error = f'{what} should be between {lo} and {hi}.'; ws.add_data_validation(d); d.add(cells)

def choice(ws, cell, items):
    d = DataValidation(type='list', formula1='"' + ','.join(items) + '"', allow_blank=True); ws.add_data_validation(d); d.add(cell)

PLACE = [ # label, unit, needed, where to find it, example, limits
    ('Name of the place', '', 'Must have', 'Village, town or city', 'Sulur', None),
    ('Latitude', 'degrees', 'Must have', 'Google Maps: right-click the place. The first number is the latitude.', 11.03, (-66, 66)),
    ('Longitude', 'degrees', 'Must have', 'The second number in Google Maps', 77.13, (-180, 180)),
    ('Time zone', 'hours from UTC', 'Only outside India', 'India is 5.5', 5.5, (-12, 14)),
    ('Number of panels', '2 to 6', 'Optional', 'The roof, or the quote from the solar shop', 3, (2, 6)),
    ('Power of each panel', 'W', 'Optional', 'Label on the back of the panel', 335, (50, 800)),
    ('Panel tilt', 'degrees', 'Optional', 'Angle from flat. Close to the latitude is usual.', 11, (0, 90)),
    ('Panels face', '', 'Optional', 'Direction the panels look towards', 'South', None),
    ('Battery size', 'kWh, 1.3 to 10.2', 'Optional', 'Label on the battery. Volts x Ah / 1000 = kWh.', 2.56, (1.28, 10.24)),
    ('Inverter size', 'VA', 'Optional', 'Label on the inverter', 1000, (200, 5000)),
    ('Dust on the panels', '% lost', 'Optional', '2 for clean panels, 10 or more for dusty places', 2, (0, 30)),
    ('Grid connection', 'yes or no', 'Optional', 'Is there normal electricity as backup?', 'yes', None),
    ('Power cut starts', 'hour, 0 to 23', 'Optional', 'Only if the power goes off at a fixed time each day', 18, (0, 23)),
    ('Power cut ends', 'hour, 1 to 24', 'Optional', '', 20, (1, 24)),
    ('Price of a unit', 'rupees per kWh', 'Optional', 'Electricity bill', 6, (0, 30)),
    ('Units on the bill in a month', 'kWh', 'If the Appliances tab is empty', 'Electricity bill', 140, (10, 1500)),
]
EX_SUN = None  # Sulur monthly averages, filled from the stored year below

def make(path, values=None, months=None, things=None, hours=None):
    values = values or {}; wb = Workbook(); ws = wb.active; ws.title = 'Start here'
    title(ws, 'GramGrid data sheet', 'Fill in the yellow cells, save the file, and drop it on the “Your place” page of GramGrid. The simulation then runs for your place.', 4)
    for c, w in zip('ABCD', (30, 46, 46, 20)): ws.column_dimensions[c].width = w
    head(ws, 4, ['What to gather', 'Where to find it', 'Where to write it', 'Needed?'])
    rows = [('Name, latitude and longitude', 'Google Maps: right-click the place', 'Tab “Place and home”', 'Must have'),
            ('Sunlight for each month', 'NASA POWER or PVGIS websites, free, by latitude and longitude', 'Tab “Sunlight by month”', 'Must have, or use hourly'),
            ('Day and night temperature for each month', 'The same websites, or a weather site', 'Tab “Sunlight by month”', 'Good to have'),
            ('Sunlight for every hour (more exact)', 'open-meteo.com, Historical Weather API, or your own sensor', 'Tab “Hourly data”', 'Instead of monthly'),
            ('Appliances: watts, how many, which hours', 'Label on each appliance, and ask the family', 'Tab “Appliances”', 'Good to have'),
            ('Units used in a month', 'Electricity bill', 'Tab “Place and home”', 'If no appliance list'),
            ('Panels, battery and inverter', 'Labels, or the quote from the solar shop', 'Tab “Place and home”', 'Optional'),
            ('Price of a unit, power cut hours', 'Electricity bill, and ask the family', 'Tab “Place and home”', 'Optional')]
    for i, r in enumerate(rows, 5):
        for j, v in enumerate(r, 1): put(ws, i, j, v)
        ws.row_dimensions[i].height = 34
    ws['A14'] = 'Colours'; ws['A14'].font = F(bold=True); put(ws, 15, 1, 'Yellow: fill this in', inp=True); put(ws, 16, 1, 'Grey: an example, leave it', note=True)
    ws['A18'] = 'Anything optional that you leave empty uses the standard GramGrid value. The page shows you which ones.'; ws['A18'].font = F(color='4D655F')

    ws = wb.create_sheet('Place and home'); title(ws, 'The place and the home', 'Write in the yellow column. The first three are a must. Leave the rest empty if you do not know them.', 6)
    for c, w in zip('ABCDEF', (31, 20, 18, 24, 50, 14)): ws.column_dimensions[c].width = w
    head(ws, 4, ['What', 'Your value', 'Unit', 'Needed?', 'Where to find it', 'Example'])
    for i, (n, u, need, where, ex, lim) in enumerate(PLACE, 5):
        put(ws, i, 1, n); put(ws, i, 2, values.get(n), inp=True); put(ws, i, 3, u); put(ws, i, 4, need); put(ws, i, 5, where); put(ws, i, 6, ex, note=True); ws.row_dimensions[i].height = 31
        for c in (2, 6): ws.cell(i, c).alignment = Alignment(horizontal='left', vertical='center')
        if lim: limit(ws, f'B{i}', *lim, n)
        if n == 'Panels face': choice(ws, f'B{i}', ['South', 'South-east', 'South-west', 'East', 'West', 'North'])
        if n == 'Grid connection': choice(ws, f'B{i}', ['yes', 'no'])
    ws.freeze_panes = 'A5'

    ws = wb.create_sheet('Sunlight by month'); title(ws, 'Sunlight and temperature by month', 'Average for one day of each month. Sunlight is on flat ground (global horizontal, GHI). In NASA POWER it is “All Sky Surface Shortwave Downward Irradiance”. Leave this empty if you use the hourly tab.', 7)
    for c, w in zip('ABCDEFG', (16, 22, 20, 20, 3, 20, 26)): ws.column_dimensions[c].width = w
    head(ws, 4, ['Month', 'Sunlight in a day, kWh/m²', 'Highest temperature, °C', 'Lowest temperature, °C']); 
    c = ws.cell(4, 6, 'Example: sunlight in Sulur'); c.font = F(bold=True, color='6B7F79'); c.alignment = Alignment(wrap_text=True, vertical='center')
    for i, m in enumerate(MONTHS):
        put(ws, 5 + i, 1, m)
        for j in range(3): put(ws, 5 + i, 2 + j, months[i][j] if months else None, inp=True, fmt='0.00' if j == 0 else '0.0')
        put(ws, 5 + i, 6, EX_SUN[i], note=True, fmt='0.00')
    limit(ws, 'B5:B16', 0, 300, 'Sunlight'); limit(ws, 'C5:D16', -45, 58, 'Temperature'); ws.freeze_panes = 'A5'

    ws = wb.create_sheet('Appliances'); title(ws, 'What runs in the home', 'One line for each appliance. If something runs twice a day, write it on two lines. Hours go from 0 (midnight) to 24.', 6)
    for c, w in zip('ABCDEF', (32, 16, 14, 18, 18, 22)): ws.column_dimensions[c].width = w
    head(ws, 4, ['Appliance', 'Watts each', 'How many', 'From hour (0 to 23)', 'To hour (1 to 24)', 'kWh a day (worked out)'])
    for j, v in enumerate(['Example: ceiling fan', 70, 2, 20, 6], 1): put(ws, 5, j, v, note=True)
    for r in range(6, 31):
        t = things[r - 6] if things and r - 6 < len(things) else [None] * 5
        for j in range(5): put(ws, r, j + 1, t[j], inp=True)
    for r in range(5, 31): put(ws, r, 6, f'=IF(OR(B{r}="",D{r}="",E{r}=""),"",B{r}*IF(C{r}="",1,C{r})*IF(E{r}>D{r},E{r}-D{r},E{r}-D{r}+24)/1000)', note=r == 5, fmt='0.00')
    put(ws, 31, 1, 'Total, without the example').font = F(bold=True); put(ws, 31, 6, '=SUM(F6:F30)', fmt='0.00').font = F(bold=True)
    limit(ws, 'B6:B30', 1, 5000, 'Watts'); limit(ws, 'C6:C30', 1, 100, 'How many'); limit(ws, 'D6:D30', 0, 24, 'The hour'); limit(ws, 'E6:E30', 0, 24, 'The hour'); ws.freeze_panes = 'A5'

    ws = wb.create_sheet('Hourly data'); title(ws, 'Hourly data, only if you have it', 'From one day to one year, one row for each hour. Sunlight is the average over that hour on flat ground, in W/m². If this tab is filled in, it is used instead of the monthly one.', 6)
    for c, w in zip('ABCDEF', (22, 18, 20, 16, 24, 18)): ws.column_dimensions[c].width = w
    head(ws, 4, ['Date (day/month/year)', 'Hour starting (0 to 23)', 'Sunlight, W/m²', 'Temperature, °C', 'Diffuse sunlight, W/m² (optional)', 'Wind, m/s (optional)'])
    for j, v in enumerate(['Example: 22/12/2026', 13, 742, 30.5, 160, 2.1], 1): put(ws, 5, j, v, note=True)
    if hours:
        for i, h in enumerate(hours, 6):
            for j, v in enumerate(h, 1):
                c = ws.cell(i, j, v); c.font = F(color='0000FF')
                if j == 1: c.number_format = 'dd/mm/yyyy'; c.alignment = Alignment(horizontal='left')
    else:
        for r in range(6, 174):
            for j in range(1, 7): put(ws, r, j, None, inp=True, fmt='dd/mm/yyyy' if j == 1 else None)
    ws.freeze_panes = 'A5'
    wb.save(path)

def pack():
    """Store both files inside the app as text, so the buttons work without a server."""
    for f, js in (('GramGrid_data_sheet.xlsx', 'sheet-blank.js'), ('Example_Jaisalmer.xlsx', 'sheet-example.js')):
        b = base64.b64encode(open(f'{ROOT}/data_sheet/{f}', 'rb').read()).decode()
        open(f'{ROOT}/web/data/{js}', 'w').write(f'/* {f}, made by tools/make_sheets.py */\n(window.GG_FILES = window.GG_FILES || {{}})["{f}"] = "{b}";\n')

if __name__ == '__main__' and sys.argv[1:] == ['--pack']: pack()
elif __name__ == '__main__':
    y = json.loads(open(f'{ROOT}/web/data/sulur-year.js', encoding='utf-8').read().split('window.GG_YEAR=')[1].rstrip().rstrip(';'))
    acc = [[0, 0] for _ in range(12)]
    for i, g in enumerate(y['ghi']):
        d = dt.datetime.fromtimestamp(y['t0'] + 3600 * i - 1800 + 19800, dt.timezone.utc); acc[d.month - 1][0] += g / 1000; acc[d.month - 1][1] += 1 / 24
    EX_SUN = [round(a / b, 2) for a, b in acc]; print('Sulur kWh/m2 a day by month', EX_SUN)
    os.makedirs(f'{ROOT}/data_sheet', exist_ok=True); make(f'{ROOT}/data_sheet/GramGrid_data_sheet.xlsx')
    if len(sys.argv) > 1:
        e = json.load(open(sys.argv[1])); make(f'{ROOT}/data_sheet/Example_{e["name"]}.xlsx', e['place'], None, e['things'], [[dt.date.fromisoformat(r[0])] + r[1:] for r in e['hours']])
