---
name: ms-datasets
description: Catalogue of data sources for the MS/ALS hackathon project (the organisers' synthetic dataset, Floodlight Open (Roche), weather APIs (Open-Meteo, Meteocat XEMA on Socrata, AEMET), elevateMS, PRO-ACT/Answer ALS, IMSERSO dependency statistics and validated questionnaires (MFIS, EQ-5D-5L, Barthel, ALSFRS-R)). Use when choosing, accessing, joining or describing any dataset, deciding weather variables or features, or checking licences and access limits.
---

# Datasets for "El meu dia amb EM"

Full catalogue with links, statuses and sources: `docs/02-datasets.md`. Read it before giving details. Key points:

## Provided by the organisers
- **Synthetic dataset (main challenge):** "calibrated with the literature (a biomarker study) and a real patient's experience".
  **The schema is unknown until the event.** Once known, document it in `docs/02-datasets.md` §1.1 and tick `docs/06-open-questions.md`.
- **Floodlight Open (extra):** a smartphone study with ~1,350 self-declared MS and ~1,133 non-MS participants. Tests: SDMT, Pinching, Draw a
  Shape, Static Balance, U-Turn, 2-Minute Walk, Daily Mood question. **GPS was excluded** from the public data, so a fine-grained weather join is probably
  impossible. The official portal is closed (access now via a Roche request). Adherence was poor.
  - **Public Kaggle mirror:** `kaggle.com/datasets/kmader/floodlight-ms-dataset`. Version 4 (2023-05-05), ~300 MB, categories Brain / Hand /
    Mobility / Passive. It needs a free Kaggle account. The only term is to cite the Floodlight Open study. Use it to explore now, and prefer the organisers'
    copy for the extra challenge.
  - Its files and columns are **not yet documented**. Whoever opens it first writes the schema into `docs/02-datasets.md` §1.2. Don't guess column names.
- **Historical weather:** the organisers' file. Format unknown.

## Open datasets that match our variables (details in `docs/02-datasets.md` §1.3)
No public dataset has everything (daily fatigue + sleep + stress + activity + local weather + costs). The closest:
- ⭐ **ETH Zurich MS dataset, Zenodo 10497826** (open, CC BY 4.0, ~2.95 GB zip): 74 PwMS + 30 controls (97 folders). Per participant:
  `fatigueVAS.csv` (fatigue 1–10 several times a day, **real unix timestamps**, e.g. May 2021), the Everion arm sensor at 1 Hz (`algo1` activity and
  activity class, `algo2` energy, `rawBoard` with **skin temperature `objectTemp`, air pressure `mBar`**, `eda`), `hrv_segments`, `everion_walks`,
  plus phone accelerometer, lock/unlock and tapping. `Patient_health_info.xlsx` has MS yes/no, EDSS and FSMC. **No location**, so join weather by date
  assuming the Zurich area. Companion papers: Moebus 2024 iScience (likely the brief's "biomarker study") and Gashi 2024 npj Digit Med.
- **BarKA-MS, Zenodo 17485784** (open, CC BY 4.0): minute-level Fitbit steps, HR and sleep stages, with FSMC fatigue only at weeks 0, 4 and 8.
  **Dates are shifted**, so there's no weather join. Good for sleep and activity realism, not for daily prediction.
- Right data but not public: Chacko 2021 (VA clinic visits + weather), Romero del Rincón 2024 (Castellón MRI + AEMET), MSLife, RADAR-CNS, FITriMS.

## Weather we can fetch ourselves
- **Open-Meteo** (no key, CC BY 4.0, free tier non-commercial, 10k calls/day). History: `https://archive-api.open-meteo.com/v1/archive`.
  Forecast: `https://api.open-meteo.com/v1/forecast`. Daily names: `temperature_2m_max/min`, `apparent_temperature_max/min`,
  `daylight_duration`, `sunshine_duration`, `precipitation_sum`… Hourly: `relative_humidity_2m`, `pressure_msl`, `surface_pressure`,
  `dew_point_2m`. The ERA5 archive lags about 5 days. Daily *mean* variable names are unconfirmed; verify them or aggregate from hourly.
- **Meteocat XEMA** on `analisi.transparenciacatalunya.cat` (Socrata, no key): daily `7bvh-jvq2`, semi-hourly `nzvn-apee`,
  variable metadata `4fb2-n3yi`, stations `yqwd-vj5e`. Verify field names on the portal. The official api.meteo.cat needs a key.
- **AEMET OpenData:** free key, a two-step response (a `datos` URL), one station per request.
- Derived features: Δ temperature day-over-day, heatwave and first-cold flags, Δ pressure 24 h, daylight hours.

## Real-world references (cite them; access is hard over a weekend)
- **elevateMS** (Sage, Synapse): 495 people with MS, with **weather logged at each test**. Temperature was associated with test performance,
  and heat was the top self-reported trigger (52.3%). This is the closest prior work to our idea.
- **PRO-ACT** (ALS, free registration, ALSFRS-R from 13k+ trial records) and **Answer ALS** (DUA + committee approval) for the ALS scalability story.

## Cost and dependency data
IMSERSO monthly SAAD indicators (waiting times by region), Observatorio Estatal de la Dependencia, Generalitat quarterly Llei 39/2006 reports.
See the `hidden-cost` skill.

## Questionnaires
Daily single-item fatigue 0–10 (fast, limited validation) · MFIS-5 (Spanish-validated) · FSS · PROMIS MS fatigue · EQ-5D-5L (Spanish value
set, **licence required**) · adapted Barthel · ALSFRS-R.

## Rules
- Never commit API keys or real personal health data.
- Keep `docs/02-datasets.md` the single source of truth: add what you learn there.
