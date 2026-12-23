import streamlit as st
import math
import csv
import io
from html import escape

st.set_page_config(page_title="Solar Microgrid | Sulur Community Energy System", layout="wide")

# -----------------------------
# Solar Microgrid: illustrative hourly energy-balance simulation
# Uses Python's standard library only (no pandas, NumPy or Plotly).
# -----------------------------

HOUSEHOLDS = [
    {"name": "House 01", "type": "Small family", "budget": 1.15, "appliances": "LED lights, fans, TV, phone charging"},
    {"name": "House 02", "type": "Small family", "budget": 1.35, "appliances": "LED lights, fans, TV, refrigerator"},
    {"name": "House 03", "type": "Family + home workspace", "budget": 1.85, "appliances": "Lights, fans, refrigerator, computer"},
    {"name": "House 04", "type": "Small family", "budget": 1.10, "appliances": "LED lights, fans, phone charging"},
    {"name": "House 05", "type": "Medium family", "budget": 1.45, "appliances": "Lights, fans, TV, refrigerator"},
    {"name": "House 06", "type": "Medium family", "budget": 1.75, "appliances": "Lights, fans, refrigerator, mixer"},
    {"name": "House 07", "type": "Medium family", "budget": 1.55, "appliances": "Lights, fans, TV, computer"},
    {"name": "House 08", "type": "Larger family", "budget": 1.80, "appliances": "Lights, fans, refrigerator, TV"},
    {"name": "House 09", "type": "Small family", "budget": 1.20, "appliances": "LED lights, fans, TV"},
    {"name": "House 10", "type": "Larger family", "budget": 1.80, "appliances": "Lights, fans, refrigerator, water pump"},
]

# Relative hourly use shape: night, morning, midday, evening.
HOURLY_SHAPE = [0.025,0.02,0.018,0.018,0.02,0.03,0.055,0.07,0.045,0.03,0.028,0.03,
                0.032,0.03,0.03,0.032,0.04,0.055,0.085,0.095,0.075,0.055,0.04,0.032]
SHAPE_SUM = sum(HOURLY_SHAPE)
SOLAR_SHAPE = [0,0,0,0,0,0.01,0.04,0.10,0.17,0.22,0.25,0.27,
               0.28,0.27,0.24,0.19,0.13,0.07,0.025,0,0,0,0,0]
SOLAR_SUM = sum(SOLAR_SHAPE)

def make_chart(title, labels, series, height=250, y_label="kWh"):
    """Small self-contained SVG chart; series = [(name, values), ...]."""
    width, left, right, top, bottom = 760, 48, 18, 24, 42
    plot_w, plot_h = width-left-right, height-top-bottom
    all_vals = [max(0.0, float(v)) for _, vals in series for v in vals]
    ymax = max(all_vals + [1]) * 1.18
    colors = ["#38bdf8", "#f59e0b", "#34d399", "#f87171"]
    parts = [f'<div style="font-size:15px;font-weight:650;margin:0 0 8px">{escape(title)}</div>',
             f'<svg viewBox="0 0 {width} {height}" style="width:100%;height:auto;background:#111827;border-radius:12px" role="img">']
    for tick in range(5):
        y = top + plot_h * tick / 4
        val = ymax * (1-tick/4)
        parts.append(f'<line x1="{left}" y1="{y:.1f}" x2="{width-right}" y2="{y:.1f}" stroke="#374151" stroke-width="1"/>')
        parts.append(f'<text x="{left-8}" y="{y+4:.1f}" text-anchor="end" font-size="10" fill="#9ca3af">{val:.1f}</text>')
    n = max(1, len(labels))
    for idx, lab in enumerate(labels):
        if idx % max(1, n//8) == 0:
            x = left + plot_w * idx / max(1,n-1)
            parts.append(f'<text x="{x:.1f}" y="{height-14}" text-anchor="middle" font-size="10" fill="#9ca3af">{escape(str(lab))}</text>')
    for sidx, (name, vals) in enumerate(series):
        pts = []
        for i, v in enumerate(vals):
            x = left + plot_w * i / max(1,len(vals)-1)
            y = top + plot_h * (1-float(v)/ymax)
            pts.append(f"{x:.1f},{y:.1f}")
        parts.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{colors[sidx%len(colors)]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>')
    parts.append('</svg><div style="display:flex;gap:16px;flex-wrap:wrap;margin:8px 2px 0">')
    for i,(name,_) in enumerate(series):
        parts.append(f'<span style="font-size:12px;color:#cbd5e1"> {escape(name)}</span>')
    parts.append('</div>')
    return "".join(parts)

def make_bar_chart(title, labels, values, height=260):
    width, left, right, top, bottom = 760, 110, 25, 20, 28
    plot_w, plot_h = width-left-right, height-top-bottom
    vmax = max(values+[1])*1.2
    row_h = plot_h/max(1,len(values))
    out = [f'<div style="font-size:15px;font-weight:650;margin:0 0 8px">{escape(title)}</div>',
           f'<svg viewBox="0 0 {width} {height}" style="width:100%;height:auto;background:#111827;border-radius:12px">']
    for i,(lab,val) in enumerate(zip(labels,values)):
        y = top+i*row_h+row_h*0.18
        bh = row_h*0.58
        bw = plot_w*val/vmax
        out.append(f'<text x="{left-10}" y="{y+bh*.72:.1f}" text-anchor="end" font-size="11" fill="#cbd5e1">{escape(lab)}</text>')
        out.append(f'<rect x="{left}" y="{y:.1f}" width="{bw:.1f}" height="{bh:.1f}" rx="4" fill="#38bdf8"/>')
        out.append(f'<text x="{left+bw+7:.1f}" y="{y+bh*.72:.1f}" font-size="11" fill="#e5e7eb">{val:.2f}</text>')
    out.append('</svg>')
    return "".join(out)

def simulate(weather_factor, demand_factor, start_soc, house03_extra, pv_kw=5.0, battery_kwh=30.0,
             min_soc=10.0, max_soc=95.0, max_battery_kw=5.0, inverter_eff=0.95, battery_eff=0.95):
    solar = [pv_kw * 4.8 * (v/SOLAR_SUM) * weather_factor for v in SOLAR_SHAPE]
    per_house = []
    for idx, h in enumerate(HOUSEHOLDS):
        daily = h["budget"] * demand_factor
        if idx == 2:
            daily += house03_extra
        # Small deterministic variation in timing for different households.
        shift = idx % 3
        shifted = HOURLY_SHAPE[-shift:] + HOURLY_SHAPE[:-shift] if shift else HOURLY_SHAPE
        per_house.append([daily * x/SHAPE_SUM for x in shifted])
    load = [sum(per_house[j][i] for j in range(len(per_house))) for i in range(24)]
    stored = battery_kwh * start_soc/100.0
    min_energy = battery_kwh * min_soc/100.0
    max_energy = battery_kwh * max_soc/100.0
    rows = []
    for hour in range(24):
        pv = solar[hour] * inverter_eff
        demand = load[hour]
        pv_to_load = min(pv, demand)
        surplus = max(0.0, pv-demand)
        deficit = max(0.0, demand-pv)
        charged = min(surplus, max_battery_kw, max(0.0, max_energy-stored)/battery_eff)
        stored += charged*battery_eff
        available_output = max(0.0, stored-min_energy)*battery_eff
        discharged = min(deficit, max_battery_kw, available_output)
        stored -= discharged/battery_eff
        unmet = max(0.0, deficit-discharged)
        rows.append({
            "hour": f"{hour:02d}:00", "solar_kwh": solar[hour], "demand_kwh": demand,
            "pv_to_load_kwh": pv_to_load, "battery_charge_kwh": charged,
            "battery_discharge_kwh": discharged, "unmet_kwh": unmet,
            "soc": 100*stored/battery_kwh
        })
    household_totals = []
    for i,h in enumerate(HOUSEHOLDS):
        actual = sum(per_house[i])
        household_totals.append({"name":h["name"],"type":h["type"],"appliances":h["appliances"],
                                 "budget":h["budget"]*demand_factor+(house03_extra if i==2 else 0),
                                 "consumption":actual})
    totals = {
        "solar":sum(solar), "demand":sum(load), "unmet":sum(r["unmet_kwh"] for r in rows),
        "pv_direct":sum(r["pv_to_load_kwh"] for r in rows),
        "charge":sum(r["battery_charge_kwh"] for r in rows),
        "discharge":sum(r["battery_discharge_kwh"] for r in rows),
        "final_soc":rows[-1]["soc"], "initial_soc":start_soc
    }
    return rows, household_totals, totals

def fmt(value):
    return f"{value:,.2f}"

st.title("Solar Microgrid Simulation")

with st.sidebar:
    st.header("System Parameters")
    weather_name = st.selectbox("Solar Conditions", ["Sunny", "Cloudy", "Rainy"], index=0)
    weather_factor = {"Sunny":1.0, "Cloudy":0.55, "Rainy":0.25}[weather_name]
    demand_factor = st.slider("Demand Multiplier", 0.70, 1.60, 1.00, 0.05)
    start_soc = st.slider("Initial Battery SOC (%)", 10, 95, 50, 5)
    house03_extra = st.slider("Additional Load – House 03 (kWh/day)", 0.0, 2.0, 0.0, 0.1)
    st.divider()
    st.markdown("**Installed System Configuration**")
    st.write("PV Array Rating: **5 kWp**")
    st.write("Battery Capacity: **30 kWh**")
    st.write("Battery operating range: **10â€“95%**")
    st.write("Battery Charge/Discharge Limit: **5 kW**")

rows, household_totals, totals = simulate(weather_factor, demand_factor, start_soc, house03_extra)
labels = [r["hour"] for r in rows]
solar_values = [r["solar_kwh"] for r in rows]
load_values = [r["demand_kwh"] for r in rows]
soc_values = [r["soc"] for r in rows]

st.markdown(f"**Scenario:** {weather_name} weather Â· {demand_factor:.2f}Ã— demand")
c1,c2,c3,c4 = st.columns(4)
c1.metric("Solar generation", f"{fmt(totals['solar'])} kWh")
c2.metric("Community demand", f"{fmt(totals['demand'])} kWh")
c3.metric("Final battery SOC", f"{totals['final_soc']:.1f}%")
c4.metric("Unmet energy", f"{fmt(totals['unmet'])} kWh")

overview, homes, lab, advice = st.tabs(["Overview", "Household Data", "Hourly Results", "System Analysis"])

with overview:
    left,right = st.columns(2)
    with left:
        st.markdown(make_chart("PV Generation and Community Load", labels,
                               [("Solar generation",solar_values),("Community demand",load_values)]),
                    unsafe_allow_html=True)
    with right:
        st.markdown(make_chart("Battery State of Charge", labels, [("Battery SOC (%)",soc_values)]),
                    unsafe_allow_html=True)
    st.subheader("Daily Energy Summary")
    b1,b2,b3 = st.columns(3)
    b1.metric("Direct PV Supply", f"{fmt(totals['pv_direct'])} kWh")
    b2.metric("Battery Discharge", f"{fmt(totals['discharge'])} kWh")
    b3.metric("Battery Charge", f"{fmt(totals['charge'])} kWh")

with homes:
    st.subheader("Household Load Data")
    st.markdown(make_bar_chart("Daily Consumption by Household", [h["name"] for h in household_totals],
                               [h["consumption"] for h in household_totals]), unsafe_allow_html=True)
    table = ["<table style='width:100%;border-collapse:collapse;font-size:13px'>",
             "<tr style='background:#1f2937;color:#e5e7eb'><th style='padding:9px;text-align:left'>Household</th><th style='padding:9px;text-align:left'>Profile</th><th style='padding:9px;text-align:right'>Daily use</th><th style='padding:9px;text-align:right'>Budget</th><th style='padding:9px;text-align:left'>Status</th></tr>"]
    for h in household_totals:
        over = h["consumption"] > h["budget"]*1.2
        status = "Consumption Review" if over else "Within Allocated Consumption"
        color = "#fca5a5" if over else "#86efac"
        table.append(f"<tr style='border-bottom:1px solid #374151'><td style='padding:9px'>{escape(h['name'])}</td><td style='padding:9px'>{escape(h['type'])}</td><td style='padding:9px;text-align:right'>{h['consumption']:.2f} kWh</td><td style='padding:9px;text-align:right'>{h['budget']:.2f} kWh</td><td style='padding:9px;color:{color}'>{status}</td></tr>")
    table.append("</table>")
    st.markdown("".join(table), unsafe_allow_html=True)

with lab:
    st.subheader("Hourly Simulation Results")
    st.markdown(make_chart("Hourly Energy Supply", labels,
                           [("Solar to load", [r["pv_to_load_kwh"] for r in rows]),
                            ("Battery discharge", [r["battery_discharge_kwh"] for r in rows]),
                            ("Unmet demand", [r["unmet_kwh"] for r in rows])]), unsafe_allow_html=True)
    st.markdown("**Hourly Energy Balance (kWh, SOC in %)**")
    table = ["<div style='overflow-x:auto'><table style='width:100%;border-collapse:collapse;font-size:12px'>",
             "<tr style='background:#1f2937'><th>Hour</th><th>Solar</th><th>Demand</th><th>PVâ†’Load</th><th>Charge</th><th>Discharge</th><th>Unmet</th><th>SOC</th></tr>"]
    for r in rows:
        table.append("<tr style='border-bottom:1px solid #374151'>" +
                     "".join(f"<td style='padding:6px;text-align:right'>{v}</td>" for v in
                             [r["hour"],f'{r["solar_kwh"]:.2f}',f'{r["demand_kwh"]:.2f}',
                              f'{r["pv_to_load_kwh"]:.2f}',f'{r["battery_charge_kwh"]:.2f}',
                              f'{r["battery_discharge_kwh"]:.2f}',f'{r["unmet_kwh"]:.2f}',f'{r["soc"]:.1f}%']) +
                     "</tr>")
    table.append("</table></div>")
    st.markdown("".join(table), unsafe_allow_html=True)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Hour","Solar generation (kWh)","Community demand (kWh)","PV direct to load (kWh)",
                     "Battery charge (kWh)","Battery discharge (kWh)","Unmet demand (kWh)","Battery SOC (%)"])
    for r in rows:
        writer.writerow([r["hour"],f'{r["solar_kwh"]:.3f}',f'{r["demand_kwh"]:.3f}',
                         f'{r["pv_to_load_kwh"]:.3f}',f'{r["battery_charge_kwh"]:.3f}',
                         f'{r["battery_discharge_kwh"]:.3f}',f'{r["unmet_kwh"]:.3f}',f'{r["soc"]:.2f}'])
    st.download_button("Download CSV", output.getvalue().encode("utf-8"),
                       file_name="solar_microgrid_results.csv", mime="text/csv")

with advice:
    st.subheader("System Analysis")
    if totals["unmet"] > 0.05:
        st.error(f"Supply deficit: approximately {totals['unmet']:.2f} kWh of the calculated daily load remains unserved under the selected operating conditions.")
        st.write("- Shift controllable loads, including water pumping, towards the daytime PV generation period.")
        st.write("- Review evening demand or evaluate additional storage and generation capacity.")
    else:
        st.success("The available PV generation and battery storage meet the calculated daily demand under the selected conditions.")
    if totals["final_soc"] < 25:
        st.warning("The battery finishes the assessment period at a low SOC. Review evening demand and the available charging window.")
    if totals["solar"] > totals["demand"] + 2:
        st.info("Calculated PV generation exceeds daily consumption. The surplus may be used for additional storage charging or scheduled daytime loads.")
    over_budget = [h for h in household_totals if h["consumption"] > h["budget"]*1.2]
    if over_budget:
        st.warning("Consumption exceeds the allocated household limit for: " + ", ".join(h["name"] for h in over_budget))
    if house03_extra > 0:
        st.info("An additional load has been assigned to House 03 to assess its effect on the overall community energy balance.")
    if weather_name != "Sunny":
        st.write("The selected low-generation condition highlights the importance of load scheduling and battery energy management.")

st.divider()

