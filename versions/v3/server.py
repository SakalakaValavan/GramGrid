"""
GramGrid microgrid simulator - local server (Python standard library only).

* Serves the web app from ./web
* Fetches hourly weather from Open-Meteo, stores every timestamped row in
  SQLite (./data/gramgrid.db), and serves stored rows back to the browser,
  which uses them as the simulation input.
* Stores simulation run summaries.

Run:  python server.py        then open http://127.0.0.1:8000
"""
import datetime as dt
import json
import os
import sqlite3
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
DB_PATH = os.environ.get("GRAMGRID_DB") or os.path.join(ROOT, "data", "gramgrid.db")
PORT = int(os.environ.get("GRAMGRID_PORT", "8000"))
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))

HOURLY_VARS = [
    "shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation",
    "global_tilted_irradiance", "temperature_2m", "wind_speed_10m", "cloud_cover",
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS weather (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    latitude      REAL NOT NULL,
    longitude     REAL NOT NULL,
    tilt          REAL NOT NULL,
    azimuth       REAL NOT NULL,
    ts_utc        INTEGER NOT NULL,      -- end of the hourly interval, unix seconds
    ts_local      TEXT NOT NULL,         -- ISO time in Asia/Kolkata
    ghi_wm2       REAL,                  -- shortwave_radiation, preceding-hour mean
    dni_wm2       REAL,
    dhi_wm2       REAL,
    gti_wm2       REAL,                  -- global tilted irradiance on the array plane
    temp_c        REAL,
    wind_ms       REAL,
    cloud_pct     REAL,
    source_api    TEXT NOT NULL,         -- forecast | archive
    fetched_at    TEXT NOT NULL,         -- when this row was retrieved (UTC ISO)
    UNIQUE (latitude, longitude, tilt, azimuth, ts_utc)
);
CREATE TABLE IF NOT EXISTS fetch_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    fetched_at  TEXT NOT NULL,
    url         TEXT NOT NULL,
    start_date  TEXT, end_date TEXT,
    rows        INTEGER, status TEXT
);
CREATE TABLE IF NOT EXISTS sim_runs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at  TEXT NOT NULL,
    start_date  TEXT, end_date TEXT,
    params_json TEXT NOT NULL,
    kpi_json    TEXT NOT NULL,
    balance_json TEXT NOT NULL
);
"""


def db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def now_utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def fetch_open_meteo(lat, lon, tilt, azimuth, start, end):
    """Download hourly weather for [start, end] (local dates) and upsert into SQLite."""
    today = dt.datetime.now(IST).date()
    d0 = dt.date.fromisoformat(start)
    d1 = dt.date.fromisoformat(end)
    if d1 < d0:
        raise ValueError("end date is before start date")
    if (d1 - d0).days > 31:
        raise ValueError("please request at most 31 days at a time")
    if d1 > today + dt.timedelta(days=15):
        raise ValueError("Open-Meteo forecasts reach at most 16 days ahead")
    # Forecast API covers ~3 months back; older dates come from the ERA5 archive.
    if d0 >= today - dt.timedelta(days=90):
        base, source = "https://api.open-meteo.com/v1/forecast", "forecast"
    else:
        base, source = "https://archive-api.open-meteo.com/v1/archive", "archive"
    q = {
        "latitude": lat, "longitude": lon, "tilt": tilt, "azimuth": azimuth,
        "hourly": ",".join(HOURLY_VARS), "timezone": "UTC",
        "timeformat": "unixtime", "wind_speed_unit": "ms",
        # Open-Meteo's hours are UTC hours. India is UTC+5:30, so an hour ends at half past in local
        # time. (Asking for Asia/Kolkata relabels the hours to the full hour, 30 minutes early.)
        # One extra UTC day on each side covers the whole local day.
        "start_date": (d0 - dt.timedelta(days=1)).isoformat(),
        "end_date": min(d1 + dt.timedelta(days=1), today + dt.timedelta(days=15)).isoformat(),
    }
    url = base + "?" + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={"User-Agent": "GramGrid/11"})
    fetched = now_utc()
    con = db()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        con.execute("INSERT INTO fetch_log(fetched_at,url,start_date,end_date,rows,status) VALUES (?,?,?,?,?,?)",
                    (fetched, url, start, end, 0, f"HTTP {e.code}: {body[:300]}"))
        con.commit()
        raise RuntimeError(f"Open-Meteo returned HTTP {e.code}: {body[:300]}")
    h = data.get("hourly") or {}
    times = h.get("time") or []
    rows = 0
    for i, t in enumerate(times):
        def v(name):
            arr = h.get(name)
            return arr[i] if arr is not None and i < len(arr) else None
        if v("global_tilted_irradiance") is None or v("temperature_2m") is None:
            continue   # skip hours the API has no value for; never invent one
        ts_local = dt.datetime.fromtimestamp(int(t), IST).isoformat()
        con.execute(
            """INSERT INTO weather(latitude,longitude,tilt,azimuth,ts_utc,ts_local,ghi_wm2,dni_wm2,dhi_wm2,
                                   gti_wm2,temp_c,wind_ms,cloud_pct,source_api,fetched_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
               ON CONFLICT(latitude,longitude,tilt,azimuth,ts_utc) DO UPDATE SET
                 ghi_wm2=excluded.ghi_wm2, dni_wm2=excluded.dni_wm2, dhi_wm2=excluded.dhi_wm2,
                 gti_wm2=excluded.gti_wm2, temp_c=excluded.temp_c, wind_ms=excluded.wind_ms,
                 cloud_pct=excluded.cloud_pct, source_api=excluded.source_api, fetched_at=excluded.fetched_at""",
            (lat, lon, tilt, azimuth, int(t), ts_local, v("shortwave_radiation"), v("direct_normal_irradiance"),
             v("diffuse_radiation"), v("global_tilted_irradiance"), v("temperature_2m"), v("wind_speed_10m"),
             v("cloud_cover"), source, fetched))
        rows += 1
    con.execute("INSERT INTO fetch_log(fetched_at,url,start_date,end_date,rows,status) VALUES (?,?,?,?,?,?)",
                (fetched, url, start, end, rows, "ok"))
    con.commit()
    con.close()
    return {"rows": rows, "source": source, "url": url, "fetched_at": fetched,
            "model_elevation_m": data.get("elevation"), "grid_lat": data.get("latitude"),
            "grid_lon": data.get("longitude")}


def local_day_bounds(start, end):
    """Unix bounds for local days, with one neighbouring hourly row on each side."""
    d0 = dt.datetime.combine(dt.date.fromisoformat(start), dt.time(0), IST)
    d1 = dt.datetime.combine(dt.date.fromisoformat(end) + dt.timedelta(days=1), dt.time(0), IST)
    return int(d0.timestamp()) - 1800, int(d1.timestamp()) + 5400


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    def log_message(self, fmt, *args):
        sys.stderr.write("[gramgrid] " + (fmt % args) + "\n")

    def send_json(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def params(self):
        return {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).items()}

    def site(self, p):
        return (round(float(p.get("lat", 11.03)), 4), round(float(p.get("lon", 77.13)), 4),
                float(p.get("tilt", 11)), float(p.get("azimuth", 0)))

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/api/health":
                return self.send_json({"ok": True, "db": DB_PATH, "time": now_utc()})
            if path == "/api/weather/fetch":
                p = self.params()
                lat, lon, tilt, az = self.site(p)
                return self.send_json(fetch_open_meteo(lat, lon, tilt, az, p["start"], p["end"]))
            if path == "/api/weather":
                p = self.params()
                lat, lon, tilt, az = self.site(p)
                t0, t1 = local_day_bounds(p["start"], p["end"])
                con = db()
                rows = [dict(r) for r in con.execute(
                    """SELECT ts_utc, ts_local, ghi_wm2, dni_wm2, dhi_wm2, gti_wm2, temp_c, wind_ms, cloud_pct,
                              source_api, fetched_at FROM weather
                       WHERE latitude=? AND longitude=? AND tilt=? AND azimuth=? AND ts_utc BETWEEN ? AND ?
                         AND ts_utc % 3600 = 0  -- skips rows stored by older versions with shifted hours
                       ORDER BY ts_utc""", (lat, lon, tilt, az, t0, t1))]
                con.close()
                return self.send_json({"rows": rows, "expected_rows": (t1 - t0) // 3600})
            if path == "/api/weather/coverage":
                con = db()
                rows = [dict(r) for r in con.execute(
                    """SELECT latitude, longitude, tilt, azimuth, substr(ts_local,1,10) AS day, COUNT(*) AS hours,
                              MAX(fetched_at) AS fetched_at, MAX(source_api) AS source_api
                       FROM weather GROUP BY latitude, longitude, tilt, azimuth, day ORDER BY day DESC LIMIT 400""")]
                log = [dict(r) for r in con.execute(
                    "SELECT fetched_at, start_date, end_date, rows, status FROM fetch_log ORDER BY id DESC LIMIT 20")]
                con.close()
                return self.send_json({"days": rows, "log": log})
            if path == "/api/runs":
                con = db()
                rows = [dict(r) for r in con.execute(
                    "SELECT id, created_at, start_date, end_date, kpi_json, balance_json FROM sim_runs ORDER BY id DESC LIMIT 30")]
                con.close()
                return self.send_json({"runs": rows})
        except KeyError as e:
            return self.send_json({"error": f"missing parameter {e}"}, 400)
        except (ValueError, RuntimeError) as e:
            return self.send_json({"error": str(e)}, 400)
        except urllib.error.URLError as e:
            return self.send_json({"error": f"could not reach Open-Meteo: {e.reason}"}, 502)
        except Exception as e:  # noqa: BLE001
            return self.send_json({"error": f"{type(e).__name__}: {e}"}, 500)
        if path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path != "/api/runs":
            return self.send_json({"error": "not found"}, 404)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(n).decode("utf-8"))
            con = db()
            cur = con.execute(
                "INSERT INTO sim_runs(created_at,start_date,end_date,params_json,kpi_json,balance_json) VALUES (?,?,?,?,?,?)",
                (now_utc(), body.get("start"), body.get("end"), json.dumps(body.get("params")),
                 json.dumps(body.get("kpi")), json.dumps(body.get("balance"))))
            con.commit()
            rid = cur.lastrowid
            con.close()
            return self.send_json({"id": rid})
        except Exception as e:  # noqa: BLE001
            return self.send_json({"error": str(e)}, 400)


def main():
    db().close()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    url = f"http://127.0.0.1:{PORT}/"
    print(f"GramGrid microgrid simulator running at {url}  (database: {DB_PATH})")
    print("Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
