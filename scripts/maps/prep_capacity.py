"""Pipeline capacity tables.

Gas: EIA state-to-state capacity, 2025 — for each pipeline, sum the county-level
crossings of each state border, then take the largest border (MMcf/d). That is
the system's peak mainline capacity.

Liquids: EIA liquids pipeline projects — for each pipeline base name, sum the
added capacity of its completed new/expansion/conversion/reversal projects (b/d).

Usage (from the scripts dir):
  python3 -E prep_capacity.py <eia_statetostate.xlsx> <eia_liqpip.xlsx> <out_dir>
"""
import json
import re
import sys
import warnings

warnings.filterwarnings("ignore")
import pandas as pd  # noqa: E402

gas_path, liq_path, out = sys.argv[1:4]

g = pd.read_excel(gas_path, sheet_name="Pipeline State2State Capacity", header=1)
g.columns = [str(c).strip() for c in g.columns]
yr = int(g["year"].max())
cur = g[g["year"] == yr]
border = cur.groupby(["Pipeline", "State From", "State To"])["Capacity (mmcfd)"].sum().reset_index()
peak = border.groupby("Pipeline")["Capacity (mmcfd)"].max().sort_values(ascending=False)
json.dump({"year": yr, "pipelines": {k: float(v) for k, v in peak.items()}}, open(f"{out}/gas_capacity.json", "w"))
print(f"gas {yr}: {len(peak)} pipelines")
print(peak.head(25).round().astype(int).to_string())

lq = pd.read_excel(liq_path, sheet_name="Pipeline_projects")
lq.columns = [str(c).strip() for c in lq.columns]
done = lq[lq["Status"] == "Completed"].copy()


def base(name: str) -> str:
    s = str(name)
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"\b(expansion|extension|reversal|conversion|twin|loop(ing)?|phase\s*\w+|project|pipeline|system|"
               r"lateral|segment|crude|ngl|y-grade|ethane|propane|products?|\d{4}|ii|iii|iv|i)\b", " ", s, flags=re.I)
    return re.sub(r"\s+", " ", s).strip().lower()


done["base"] = done["Project Name"].map(base)
agg = done.groupby("base").agg(cap=("Added Capacity", "sum"), n=("ID", "count"),
                               names=("Project Name", lambda x: "; ".join(sorted(set(map(str, x)))[:4])),
                               dev=("Project Developer(s)", "first"), prod=("Product Type", "first")).reset_index()
agg = agg.sort_values("cap", ascending=False)
json.dump([{k: (v.item() if hasattr(v, "item") else v) for k, v in r.items()} for r in agg.to_dict("records")],
          open(f"{out}/liquids_capacity.json", "w"))
print(f"\nliquids: {len(agg)} base names from {len(done)} completed projects; top 45:")
with pd.option_context("display.width", 220, "display.max_colwidth", 70):
    print(agg.head(45)[["base", "cap", "n", "prod", "dev", "names"]].to_string(index=False))
