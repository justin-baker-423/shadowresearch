# Map data builders (/stalwarts map pages)

These scripts produce `public/data/maps/{pipelines,railroads,landfills,reserves}.json`.
They are not part of the Next.js build — run them by hand when the source data updates.

## Setup (any empty work dir, e.g. `/tmp/maps`)

1. `cd /tmp/maps && mkdir mapbuild && cd mapbuild && npm init -y && npm i d3-geo@3`
2. Natural Earth 50m `admin_0_countries`, `admin_1_states_provinces`, `lakes` GeoJSON →
   `/tmp/maps/ne_raw/` (from github.com/nvkelso/natural-earth-vector, `geojson/` folder).
3. Copy these scripts next to each other (they import `./maplib.mjs`).

## Sources → inputs

| Map | Source | Put it in |
|---|---|---|
| Pipelines | HIFLD copies of EIA layers: `services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/{Natural_Gas_Interstate_and_Intrastate_Pipelines_1, Crude_Oil_Trunk_Pipelines_1, Hydrocarbon_Gas_Liquids_Pipelines_1, Petroleum_Products_Pipelines_1}` (query as GeoJSON, `outSR=4326`, `maxAllowableOffset=0.01`, 2,000 per page) | `eia_raw/{gas,crude,ngl,products}_pN.json` |
| Pipeline capacity | EIA `naturalgas/pipelines/EIA-StatetoStateCapacity_<Mon><Year>.xlsx` and `petroleum/xls/EIA_LiqPipProject.xlsx` → `python3 prep_capacity.py <gas.xlsx> <liquids.xlsx> prep/` | `prep/` |
| Railroads | BTS NTAD `NTAD_North_American_Rail_Network_Lines_Class_I_Railroads` FeatureServer (same query style) | `rail_raw/rail_pNNN.json` |
| Landfills | EPA LMOP `lmopcompositedata.xlsx` → `python3 prep_sheets.py <lmop.xlsx> <gas.xlsx> <liquids.xlsx> prep/` | `prep/landfills.json` |
| Oil & gas | Hand-entered from 10-Ks / Q4 supplements inside `build_reserves.mjs` | — |

## Build

```
node build_pipelines.mjs /tmp/maps <repo>/public/data/maps/pipelines.json
node build_railroads.mjs /tmp/maps <repo>/public/data/maps/railroads.json
node build_landfills.mjs /tmp/maps <repo>/public/data/maps/landfills.json
node build_reserves.mjs  /tmp/maps <repo>/public/data/maps/reserves.json
```

Pipeline ownership rules (`GAS_RULES`, `LIQ_RULES`) map each operator of record to its *current* parent and the
liquids capacity table (`LIQ_CAP`) is curated — update both when assets change hands or new lines are built.
