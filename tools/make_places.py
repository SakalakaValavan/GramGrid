"""Builds the town search and the stored weather of the "Your place" page:
   web/data/places.js  the listed capitals and southern districts
   web/data/towns.js   other Indian towns and the world's capitals (GeoNames, CC BY 4.0)
   web/data/wx/*.js    a year of hourly weather for the listed places, one file for each southern state (Open-Meteo open data, ECMWF IFS, CC BY 4.0)
   Usage: python make_places.py WORKDIR towns|weather   (WORKDIR holds out.json and raw/*.npy)"""
import sys, json, re, os, gzip, base64, unicodedata, datetime as dt
WORK, WHAT = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'data')
P = json.load(open(os.path.join(WORK, 'out.json')))
plain = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
slug = lambda p: re.sub(r'[^a-z]+', '-', p[0].lower())
FIRST, LAST = '2025-12-24', '2026-12-22'

def towns():
    import geonamescache
    rows = [[slug(p), p[0], '' if p[1] == p[0] else p[1], p[2], round(p[4], 3), round(p[5], 3), ','.join(p[3])] for p in P]
    assert len({r[0] for r in rows}) == len(rows), 'two places share an id'
    head = '/* Capitals and southern districts with a year of stored weather. Positions: GeoNames (CC BY 4.0). Made by tools/make_places.py\n   id, name, district (if it has another name), state, latitude, longitude, other spellings */\n'
    open(os.path.join(OUT, 'places.js'), 'w', encoding='utf-8').write(head + 'window.GG_PLACES=' + json.dumps({'first': FIRST, 'last': LAST, 'list': rows}, ensure_ascii=False, separators=(',', ':')).replace('],[', '],\n[') + ';\n')
    G = geonamescache.GeonamesCache(min_city_population=500); C = list(G.get_cities().values())
    ST = {'01': 'Andaman and Nicobar', '02': 'Andhra Pradesh', '03': 'Assam', '05': 'Chandigarh', '07': 'Delhi', '09': 'Gujarat', '10': 'Haryana', '11': 'Himachal Pradesh', '12': 'Jammu and Kashmir', '13': 'Kerala', '14': 'Lakshadweep', '16': 'Maharashtra', '17': 'Manipur', '18': 'Meghalaya', '19': 'Karnataka', '20': 'Nagaland', '21': 'Odisha', '22': 'Puducherry', '23': 'Punjab', '24': 'Rajasthan', '25': 'Tamil Nadu', '26': 'Tripura', '28': 'West Bengal', '29': 'Sikkim', '30': 'Arunachal Pradesh', '31': 'Mizoram', '33': 'Goa', '34': 'Bihar', '35': 'Madhya Pradesh', '36': 'Uttar Pradesh', '37': 'Chhattisgarh', '38': 'Jharkhand', '39': 'Uttarakhand', '40': 'Telangana', '41': 'Ladakh', '52': 'Dadra and Nagar Haveli and Daman and Diu'}
    near = lambda x: any(abs(x['latitude'] - p[4]) < .03 and abs(x['longitude'] - p[5]) < .03 for p in P)
    lines = []
    def alts(x, n):
        me, a = plain(x['name']).lower(), []
        for s in x['alternatenames']:
            t = plain(s)
            if re.fullmatch(r"[A-Za-z][A-Za-z .'-]{3,24}", t) and s[0].isupper() and not t.isupper() and t.lower() not in [me] + [q.lower() for q in a]: a.append(t)
        return ','.join(a[:n])
    for x in sorted((x for x in C if x['countrycode'] == 'IN'), key=lambda x: -x['population']):
        if near(x): continue
        lines.append('|'.join([plain(x['name']), ST.get(x['admin1code'], 'India'), f"{x['latitude']:.2f}", f"{x['longitude']:.2f}", alts(x, 4)]))
    n = len(lines); w = 0
    for c in G.get_countries().values():
        if c['iso'] == 'IN' or not c['capital']: continue
        q = [x for x in C if x['countrycode'] == c['iso'] and (plain(x['name']).lower() == plain(c['capital']).lower() or c['capital'] in x['alternatenames'])]
        if q: x = max(q, key=lambda x: x['population']); w += 1; lines.append('|'.join([plain(c['capital']), c['name'], f"{x['latitude']:.2f}", f"{x['longitude']:.2f}", '', '1']))
    open(os.path.join(OUT, 'towns.js'), 'w', encoding='utf-8').write('/* Indian towns, largest first, then world capitals. Source: GeoNames, https://www.geonames.org (CC BY 4.0). Made by tools/make_places.py\n   name|state or country|latitude|longitude|other spellings|1 = outside India */\nwindow.GG_TOWNS=`' + '\n'.join(lines).replace('`', "'") + '`;\n')
    print(len(rows), 'listed,', n, 'Indian towns,', w, 'world capitals')

def weather():
    import numpy as np
    IST = dt.timezone(dt.timedelta(hours=5, minutes=30)); a = int(dt.datetime(2025, 12, 24, tzinfo=IST).timestamp()); b = int(dt.datetime(2026, 12, 23, tzinfo=IST).timestamp())
    C = range(973, 991); ts = 973 * 504 * 3600 + 3600 * np.arange(18 * 504); m = (ts >= a - 1800) & (ts <= b + 5400); n = int(m.sum())
    ser = lambda v: np.concatenate([np.load(os.path.join(WORK, 'raw', f'{v}_{c}.npy')) for c in C], axis=1)[:, m]
    g, d, T, u, v, cc = [ser(k) for k in ['shortwave_radiation', 'direct_radiation', 'temperature_2m', 'wind_u_component_10m', 'wind_v_component_10m', 'cloud_cover']]
    os.makedirs(os.path.join(OUT, 'wx'), exist_ok=True); tot = 0; info = []; parts = {}; south = ['Karnataka', 'Andhra Pradesh', 'Tamil Nadu', 'Telangana', 'Kerala', 'Puducherry']
    for i, p in enumerate(P):
        if p[0] == 'Sulur': continue
        assert not any(np.isnan(x[i]).any() for x in (g, d, T, u, v, cc)), p[0]
        G = np.clip(np.round(g[i]), 0, 1500).astype(int); D = np.clip(np.round(g[i] - np.minimum(d[i], g[i])), 0, 1500).astype(int); t = np.round(T[i] * 10).astype(int); dT = np.diff(t, prepend=t[0]); W = np.clip(np.round(np.hypot(u[i], v[i]) * 5), 0, 255).astype(int); K = np.clip(np.round(cc[i]), 0, 100).astype(int)
        big = np.abs(dT) > 126; assert not big.any(), (p[0], dT[big])
        raw = b''.join([(G & 255).astype('u1').tobytes(), (G >> 8).astype('u1').tobytes(), (D & 255).astype('u1').tobytes(), (D >> 8).astype('u1').tobytes(), dT.astype('i1').tobytes(), W.astype('u1').tobytes(), K.astype('u1').tobytes()])
        s = f'GG_WX["{slug(p)}"]={{t0:{int(ts[m][0])},n:{n},t:{int(t[0])},z:"{base64.b64encode(gzip.compress(raw, 9, mtime=0)).decode()}"}};\n'
        parts.setdefault(slug([p[2]]) if p[2] in south else 'cities', []).append(s); tot += len(s); info.append((round(g[i].sum() / 1000 / (n / 24), 2), p[0], round(float(T[i].min()), 1), round(float(T[i].max()), 1)))
    for k, v in parts.items(): open(os.path.join(OUT, 'wx', k + '.js'), 'w').write('/* A year of hourly weather. Source: Open-Meteo open data (ECMWF IFS), CC BY 4.0. Made by tools/make_places.py */\nwindow.GG_WX = window.GG_WX || {};\n' + ''.join(v))
    info.sort(); print(len(info), 'places', n, 'hours', round(tot / 1e6, 2), 'MB'); print('least sun', info[:4]); print('most sun', info[-4:]); print([x for x in info if x[1] in ('Belagavi', 'Jaisalmer', 'Coimbatore', 'Leh', 'Chennai')])

towns() if WHAT == 'towns' else weather()
