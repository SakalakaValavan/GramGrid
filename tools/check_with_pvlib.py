"""
Works out the panel energy of the stored Sulur year with pvlib, an independent solar library,
to compare with web/js/engine.js. The result is the reference in web/js/validation.js.

    pip install pvlib
    python tools/check_with_pvlib.py
"""
import json
import os
import re

import numpy as np
import pandas as pd
import pvlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAT, LON, TILT = 11.03, 77.13, 11
MODULES, DUST, REFLECT, ARRAY = 3, 0.02, 0.03, 0.07      # the same losses as the app

text = open(os.path.join(ROOT, "web", "data", "sulur-year.js"), encoding="utf8").read()
year = json.loads(re.search(r"GG_YEAR=(\{.*?\});", text, re.S).group(1))
gti, ghi, dhi = (np.array(year[k], float) for k in ("gti", "ghi", "dhi"))
air, wind = np.array(year["t10"]) / 10, np.array(year["w10"]) / 10

# 1. How much light the glass reflects over the year (physical model, light split with the isotropic sky)
middle = pd.to_datetime(year["t0"] + 3600 * np.arange(len(gti)) - 1800, unit="s", utc=True)
sun = pvlib.solarposition.get_solarposition(middle, LAT, LON, altitude=340)
zenith = sun.apparent_zenith.values
angle = pvlib.irradiance.aoi(TILT, 180, zenith, sun.azimuth.values)
dni = np.where(zenith < 87, np.maximum(ghi - dhi, 0) / np.maximum(np.cos(np.radians(zenith)), 0.05), 0)
light = pd.DataFrame(pvlib.irradiance.get_total_irradiance(TILT, 180, zenith, sun.azimuth.values, dni, ghi, dhi)).fillna(0)
sky = pvlib.iam.marion_diffuse("physical", TILT)
passed = (light.poa_direct * np.nan_to_num(pvlib.iam.physical(angle)) + light.poa_sky_diffuse * sky["sky"]
          + light.poa_ground_diffuse * sky["ground"])
print(f"Light on the panels: {light.poa_global.sum() / 1000:.0f} kWh/m2 (the app has {gti.sum() / 1000:.0f})")
print(f"Reflected by the glass: {100 * (1 - passed.sum() / light.poa_global.sum()):.1f} %")

# 2. Best-point energy with a real 335 W, 72-cell module from the CEC database
module = pvlib.pvsystem.retrieve_sam("CECMod")["Canadian_Solar_Inc__CS6U_335P"]
day = gti > 0
cell = pvlib.temperature.noct_sam(gti[day], air[day], wind[day], noct=45, module_efficiency=335 / 1940)
diode = pvlib.pvsystem.calcparams_cec(gti[day] * (1 - DUST) * (1 - REFLECT), cell, module.alpha_sc, module.a_ref,
                                      module.I_L_ref, module.I_o_ref, module.R_sh_ref, module.R_s, module.Adjust)
power = np.asarray(pvlib.pvsystem.singlediode(*diode)["p_mp"], float) * MODULES * (1 - ARRAY)
print(f"Panel energy over the year: {power.sum() / 1000:.1f} kWh")
