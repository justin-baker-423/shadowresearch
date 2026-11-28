"""Convert the EPA LMOP and EIA pipeline spreadsheets into compact JSON.

Usage (from the scripts dir):
  python3 -E prep_sheets.py <lmop.xlsx> <eia_statetostate.xlsx> <eia_liqpip.xlsx> <out_dir>
"""
import json
import math
import sys
import warnings

warnings.filterwarnings("ignore")
import pandas as pd  # noqa: E402

lmop_path, gas_path, liq_path, out = sys.argv[1:5]


def clean(v):
    if v is None:
        return None
    if isinstance(v, float) and math.isnan(v):
        return None
    if hasattr(v, "item"):
        v = v.item()
    return v


# ── 1. Landfills (EPA LMOP) ──────────────────────────────────────
lm = pd.read_excel(lmop_path, sheet_name="LMOP Database")
lm = lm.drop_duplicates("Landfill ID")
rows = []
for _, r in lm.iterrows():
    lat, lon = clean(r["Latitude"]), clean(r["Longitude"])
    if lat is None or lon is None:
        continue
    rows.append({
        "id": int(r["Landfill ID"]),
        "name": clean(r["Landfill Name"]),
        "state": clean(r["State"]), "city": clean(r["City"]),
        "lat": float(lat), "lon": float(lon),
        "owner": clean(r["Landfill Owner Organization(s)"]),
        "operator": clean(r["Landfill Operator Organization"]),
        "ownType": clean(r["Ownership Type"]),
        "status": clean(r["Current Landfill Status"]),
        "wip": clean(r["Waste in Place (tons)"]), "wipYear": clean(r["Waste in Place Year"]),
        "accept": clean(r["Annual Waste Acceptance Rate (tons per year)"]),
        "acceptYear": clean(r["Annual Waste Acceptance Year"]),
        "design": clean(r["Landfill Design Capacity (tons)"]),
        "opened": clean(r["Year Landfill Opened"]), "closes": clean(r["Landfill Closure Year"]),
        "acres": clean(r["Current Landfill Area (acres)"]),
    })
json.dump(rows, open(f"{out}/landfills.json", "w"))
print("landfills:", len(rows), "| with acceptance:", sum(1 for x in rows if x["accept"]),
      "| acceptance years:", pd.Series([x["acceptYear"] for x in rows if x["acceptYear"]]).value_counts().head(5).to_dict())

# ── 2. Gas pipeline capacity (EIA state-to-state) ────────────────
g = pd.read_excel(gas_path, sheet_name="Pipeline State2State Capacity", header=1)
g.columns = [str(c).strip() for c in g.columns]
yr = int(g["year"].max())
cur = g[g["year"] == yr]
cap = cur.groupby("Pipeline")["Capacity (mmcfd)"].agg(["max", "count"]).reset_index()
gas = {r["Pipeline"]: {"max": float(r["max"]), "crossings": int(r["count"])} for _, r in cap.iterrows()}
json.dump({"year": yr, "pipelines": gas}, open(f"{out}/gas_capacity.json", "w"))
top = cap.sort_values("max", ascending=False).head(15)
print(f"gas capacity year {yr}: {len(gas)} pipelines; top:", [(p, int(m)) for p, m in zip(top["Pipeline"], top["max"])])

# ── 3. Liquids pipeline projects (EIA) ───────────────────────────
lq = pd.read_excel(liq_path, sheet_name="Pipeline_projects")
lq.columns = [str(c).strip() for c in lq.columns]
print("liquids columns:", list(lq.columns))
print("status values:", lq["Status"].value_counts().to_dict())
proj = []
for _, r in lq.iterrows():
    proj.append({k: clean(r[k]) for k in ["ID", "Project Name", "Project Developer(s)", "Project Type", "Status",
                                           "Start Year", "State(s)", "Miles", "Product Type", "Added Capacity"]
                 if k in lq.columns})
json.dump(proj, open(f"{out}/liquids_projects.json", "w"))
print("liquids projects:", len(proj))
