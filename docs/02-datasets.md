# Datasets and data sources

Status legend: ✅ checked online on 2026-12-11 · ⚠️ partly checked / needs confirming · ❓ unknown until the organisers hand it over.

## 0. Quick pick for a hackathon weekend

| Need | Use first | Why |
|---|---|---|
| Train / demo the prediction model | **Organisers' synthetic dataset** ❓ | It is the main challenge and what judges expect |
| **Real daily MS fatigue + wearables (closest open match)** | **ETH Zurich MS dataset, Zenodo 10497826** ✅ | Open, CC BY 4.0. Fatigue 1–10 several times a day with real timestamps, plus arm-sensor activity, HRV, skin temperature, air pressure. Same team as the "biomarker study" the brief cites. See §1.3 |
| Weather for any place and date (history) | **Open-Meteo Historical API** ✅ | No key; has temp, humidity, pressure, daylight; CC BY 4.0 |
| Weather for "tomorrow" (the alert) | **Open-Meteo Forecast API** ⚠️ | Same variable names as the history API |
| Official Catalan station data (credibility) | **Meteocat XEMA on Transparència Catalunya (Socrata)** ✅ | Real station records; open licence; no key for the Socrata copy |
| Real MS patient data (extra challenge) | **Floodlight Open**: the organisers' copy, or the **Kaggle mirror** `kmader/floodlight-ms-dataset` ✅ | The official portal is closed; Kaggle has a public snapshot (~300 MB, updated 2023-05-05) |
| Hidden-cost parameters | Proposal figures + IMSERSO/SAAD + cost-of-illness papers ✅ | See section 5 |
| ALS scalability story | PRO-ACT (ALSFRS-R) ✅ | Not realistic to fetch over a weekend; use it in the narrative |

---

## 1. Provided by the organisers

### 1.1 Synthetic dataset (MAIN challenge) ❓
- From the PDF: "calibrated with the literature (a biomarker study) and with the real experience of one patient".
- **Schema unknown until the event.** Questions for the mentors are in [`06-open-questions.md`](06-open-questions.md):
  variables, daily or intra-day, number of patients and days, target variable, and the location field to join weather.
- Expected (by the requirements): daily fatigue, sleep, stress, activity, perhaps pseudo-relapse events, and a location or date to join weather.

### 1.2 Floodlight Open (Roche/Genentech), the EXTRA challenge ⚠️
- A global, open-access, digital-only study. People with and without MS used a smartphone app on their own phones.
- **Size:** reported analysis of **1,350 participants with self-declared MS and 1,133 without** (Sci Rep 2024).
- **Active tests:** Symbol Digit Modalities Test (SDMT, cognition / processing speed), Pinching test (hand
  dexterity), Draw a Shape (hand-motor), Static Balance, U-Turn test (walk as fast as possible between two points ~4 m
  apart), Two-Minute Walk Test (2MWT). Also a **Daily Mood Questionnaire** (a patient-reported outcome) and passive mobility.
- **Access status:** the feature dataset was public on floodlightopen.com *for the duration of the study*. After the
  portal was decommissioned, access goes through Roche's data-sharing request process. **The organisers say they
  will provide a copy.**
- **Public mirror on Kaggle:** <https://www.kaggle.com/datasets/kmader/floodlight-ms-dataset> ✅
  - Title "Floodlight Open Dataset". Uploaded by K Scott Mader (`kmader`). **Version 4, "Data Update 2023-05-05"**, ~**300 MB**
    (314,892,364 bytes). Public. Kaggle's metadata also lists creator "Iris Shih".
  - Covers smartphone task assessments in four categories: **Brain, Hand, Mobility and Passive monitoring**.
  - **Licence:** "Other (specified in description)", but the description names no licence. The only term is to **cite the original Floodlight Open
    study** (floodlightopen.com) and its publications. Credit it in the pitch and repo.
  - **File list, columns, row and participant counts are not yet verified:** the Kaggle page needs a browser, and its API returned no file list.
    Whoever downloads it first: write the file names, column names and what one row is here. Also note whether there is any country or
    location field (the Kaggle description hints at "location" but doesn't document one).
  - Download needs a (free) Kaggle account, via the web page or the Kaggle CLI with an API token. Keep `kaggle.json` out of git.
  - **Compare it with the organisers' copy:** the Kaggle snapshot may be older or differ from what the challenge uses. Prefer the organisers'
    copy for the extra challenge, and use Kaggle to start exploring now.
- **Privacy:** GPS coordinates were obfuscated and **excluded** from the public dataset. ⇒ Fine-grained joins to
  local weather are probably impossible. Check whether a country or region field exists (open question).
- **Known caveat:** adherence was poor (people stop doing the tests over time). This supports our R1 point that
  daily capture must take only seconds.
- Community exploration repo: <https://github.com/kohleman/genentech_floodlight>.
- Useful as a real-data check: *do digital test scores vary by season or temperature?* Or as an example of real
  adherence curves for the pitch.

### 1.3 Open datasets with the kind of data we use (found 2026-12-11)

**No public dataset has everything at once** (daily fatigue + sleep + stress + activity + the person's local weather + costs).
These are the closest, best first:

#### ⭐ ETH Zurich / PHRT MS dataset: "Modeling Multiple Sclerosis using Mobile and Wearable Sensor Data" ✅
- **Where:** <https://zenodo.org/records/10497826> (doi:10.5281/zenodo.10497826). **Open access, CC BY 4.0** (attribution required).
  Published 2024-01-12 by Gashi, Oldrati, **Moebus**, Hilty, … Holz (ETH Zurich, University Hospital Zurich).
- **Who:** the record says **74 people with MS + 30 healthy controls** in free-living conditions (Switzerland). The zip holds **97 participant
  folders** with pseudonymous names (e.g. `calgary/`, `valencia/`). Not every participant has every file.
- **Size:** a single `Dataset.zip` of **~2.95 GB**. The big files are the 1 Hz sensor streams (~60–115 MB per person each).
  For a hackathon, `fatigueVAS.csv`, `hrv_segments.csv`, `everion_walks.csv` and daily aggregates of `algo1`/`rawBoard` are enough.
- **Contents** (from the zip's file list and `Readme.txt`, read on 2026-12-11):

| File (per participant) | What it holds | Our use |
|---|---|---|
| `fatigueVAS.csv` (95 folders) | `counter, phone_counter, userID, value, timestamp`. **Fatigue VAS 1 (none) – 10 (extreme)**, several times a day. Unix timestamps are **real dates** (e.g. 2021-05-19 → 2021-06-01) | **Target** (R1/R3) |
| `algo1.csv` | Everion arm sensor at 1 Hz: `activity` (accelerometer magnitude), `classActivity` (0 undefined, 1 resting, 10 bicycle, 11 running, 12 walking) | Activity / exertion features |
| `algo2.csv` | 1 Hz: `energy` (estimated energy expenditure; its reliability is unknown). Ignore its `hrv` column | Exertion |
| `hrv_segments.csv` | HRV features on high-quality 5-min segments (`start_time`, …) | Stress / autonomic proxy, sleep-period HRV |
| `rawBoard.csv` | 1 Hz on-device sensors: **`objectTemp` (skin temperature)**, **`mBar` (air pressure)**, `eda` (skin conductance) | Skin temperature (the brief's "proxy" debate), barometric pressure, stress proxy |
| `everion_walks.csv` | Pre-processed walks (`consecutive` = walk id) | Mobility |
| `accelerometer.csv`, `lockunlock.csv`, `tappingTask.csv` | Phone accelerometer (1 Hz), screen lock/unlock events (`isLock`), raw tapping-task taps | Behaviour, sleep/wake proxy (first unlock), dexterity |
| `stress.csv` (14 folders), `tiredness.csv` (11 folders) | Extra self-reports for a subset | Stress label for a few people |
| `Dataset/Patient_health_info.xlsx` | MS yes/no, **EDSS**, **FSMC** (fatigue scale) | Cohort description, cost buckets by EDSS |

- **What it lacks:** **no location field**, so weather must be joined from the date with an assumed Zurich-area location
  (Open-Meteo) ⚠️. Say this is an approximation. There's no explicit sleep diary (the Readme mentions a `userActivity.csv` label map with "Sleeping",
  but that file wasn't in the zip listing), and **no costs**.
- **Companion papers (cite them):**
  - Gashi et al., *npj Digital Medicine* 2024, doi:10.1038/s41746-024-01025-8 (PMC10928076). 55 PwMS + 24 controls, 489 days in total,
    distinguishing MS, disability and fatigue levels from phone and wearable features.
  - **Moebus et al., *iScience* 2024;27(2):108965, doi:10.1016/j.isci.2024.108965** (PMC10867654), "Meaningful digital biomarkers derived from
    wearable sensors to predict daily fatigue in MS patients and healthy controls". 51 MS + 23 controls, two weeks, **more than 5 fatigue ratings a day**
    (>3,700 ratings). **Interpretable GAMs** on per-participant-normalised signals. Predictors included physical activity, heart rate, sympathetic and
    parasympathetic activity, daily routine **and the weather**. State fatigue was harder to model in MS, partly because of autonomic dysfunction. The paper says
    *its* data is available only on request with a data-sharing agreement, but the Zenodo record above is open.
  - ⚠️ **This is almost certainly the "biomarker study" the organisers calibrated the synthetic dataset on.** The brief cites exactly this DOI on slide 4.
    Confirm with the mentors (see `06-open-questions.md`). If so, the open Zenodo data is the real-world counterpart of the synthetic set.

#### BarKA-MS: Fitbit and fatigue data during and after rehabilitation ✅
- **Where:** <https://zenodo.org/records/17485784> (doi:10.5281/zenodo.17485784). **Open, CC BY 4.0**, published 2025-10-30 (Baumer, von Wyl,
  Gonzenbach, Haag, Sieber; University of Zurich / Valens Clinics, Switzerland).
- **Files:** `BarKA_MS_Fitbit_data_anonymized.csv` (196 MB) and `BarKA_MS_basic_clinical_data_anonymized.csv`.
  - Fitbit (Inspire HR, **minute by minute**): `fakeID, fakeTime, WeekDay, Steps, HeartRate, SleepStage` (1 light, 2 REM, 3 deep), `Phase` (Rehabilitation/Home).
  - Clinical: `fakeID, Sex, Age, EDSS`, **FSMC** fatigue (total, cognitive, motor) at **weeks 0, 4 and 8 only**.
- **Limits:** **dates are shifted for anonymity** (time of day and weekday kept), so **no weather join is possible**. Fatigue is measured only 3 times,
  so it's **not usable for daily prediction**. It is useful for realistic sleep and activity patterns of people with MS, and for "does activity relate to
  fatigue change".
- People: the related study monitored 45 people with MS for up to 8 weeks ⚠️ (from a search summary; count it from the file).

#### Studies with the right data but **not public** (cite them, don't plan on the data)
| Study | Data | Access |
|---|---|---|
| Chacko et al. 2021 (US veterans), PMC8199586 | 533,066 MS clinic visits + daily weather, 2010–2013 | **Confidential** (Miami VA IRB) |
| Romero del Rincón et al. 2024 (Castellón, Spain) | 51 RRMS patients, 238 MRIs + monthly AEMET weather | Retrospective hospital data, not shared |
| MSLife (ACM IMWUT 2022, doi:10.1145/3494970) | Wearable + daily symptom diary (fatigue, sleep quality) | Not stated |
| RADAR-CNS MS (Italy, Spain, Denmark) | Fitbit + smartphone passive data | Consortium only |
| FITriMS (UCSF) | Year-long Fitbit step counts, 95 PwMS | UCSF platform; ask the authors |
| Powell et al. 2017 EMA (UK) | Fatigue 6 times a day for 4 days | Not public |
| BRAINTEASER / iDPP@CLEF 2022–2024 (MS + ALS, Pavia/Turin/Lisbon) | ALS: app + sensor data with ALSFRS-R. MS: EDSS sub-scores at clinic visits + air pollutants, task "predict a relapse" | Challenge data under a data-use agreement. ⚠️ **Zenodo 14030410 is NOT the data**: it holds only the 2024 participants' code, predictions and scores (checked 2026-12-12) |

### 1.4 Historical weather ❓ (format unknown) + our own sources below
Organisers promise temperature, humidity, pressure and daylight hours. If their file lacks a variable or a location,
use the sources in section 2.

---

## 2. Weather / environment sources

### 2.1 Open-Meteo ✅ (easiest)
- **Historical endpoint:** `https://archive-api.open-meteo.com/v1/archive`
  - Required: `latitude`, `longitude`, `start_date`, `end_date` (yyyy-mm-dd). If you use `daily`, set `timezone`
    (e.g. `Europe/Madrid` or `auto`).
  - **Daily variables (exact names):** `temperature_2m_max`, `temperature_2m_min`, `apparent_temperature_max`,
    `apparent_temperature_min`, `sunrise`, `sunset`, `daylight_duration`, `sunshine_duration`, `precipitation_sum`,
    `rain_sum`, `snowfall_sum`, `precipitation_hours`, `wind_speed_10m_max`, `wind_gusts_10m_max`,
    `wind_direction_10m_dominant`, `shortwave_radiation_sum`, `et0_fao_evapotranspiration`, `weather_code`.
    Daily means `temperature_2m_mean`, `relative_humidity_2m_mean` and `pressure_msl_mean` **work** in the archive API (tested 2026-12-12).
  - **Hourly variables:** `temperature_2m`, `apparent_temperature`, `relative_humidity_2m`, `dew_point_2m`,
    `pressure_msl`, `surface_pressure`, `cloud_cover`, `shortwave_radiation`, `sunshine_duration`, `wind_speed_10m`,
    `precipitation`, `vapour_pressure_deficit`, `is_day`, …
  - **Models:** "best match" blends ECMWF IFS (9 km, 2017→) with ERA5 (0.25°, 1940→) and ERA5-Land (0.1°, 1950→).
    CERRA covers Europe at 5 km for 1985 to Jun 2021.
  - **Delay:** the ERA5-based archive lags about 5 days; IFS has no delay.
  - **Licence:** data CC BY 4.0. Attribution is required ("Weather data by Open-Meteo.com" plus a link).
    Free tier is **non-commercial**: 600 calls/min, 5,000/h, 10,000/day. More than 10 variables or more than 2 weeks
    for one location counts as several calls.
  - Cite: Zippenfenig, P. (2023) Open-Meteo.com Weather API, Zenodo, doi:10.5281/ZENODO.7970649. ERA5: Hersbach et al.
- **Forecast endpoint** (for the "tomorrow" alert): `https://api.open-meteo.com/v1/forecast`, which uses the same variable names. ⚠️ Not re-checked today.
- Docs: <https://open-meteo.com/en/docs/historical-weather-api>

### 2.2 Meteocat — XEMA automatic station network (Catalonia) ✅
Open copies live on the Generalitat's Socrata portal `analisi.transparenciacatalunya.cat`, which needs no key:

| Dataset | Socrata id |
|---|---|
| Daily data from all XEMA stations (since measurements began) | `7bvh-jvq2` |
| Semi-hourly data ("Dades meteorològiques de la XEMA") | `nzvn-apee` |
| Variable metadata (`codi_variable`, acronyms such as `T`, `HR`, `VV2`) | `4fb2-n3yi` |
| Station metadata (code, name, coordinates, municipality) | `yqwd-vj5e` |

- The ids were confirmed via datos.gob.es and third-party scripts. **Check the field names on the portal itself.**
- Official Meteocat REST API: `https://api.meteo.cat/xema/v1/...`. It **needs a personal API key** (request it and tick XEMA data). Skip it for the hackathon.
- Licence: Generalitat open-data licence.
- Barcelona city stations also on Open Data BCN (`opendata-ajuntament.barcelona.cat`).

### 2.3 AEMET OpenData (Spain) ✅
- Free **API key** from <https://opendata.aemet.es>. Keep it in an env var and never commit it.
- Daily climatology endpoint pattern:
  `/opendata/api/valores/climatologicos/diarios/datos/fechaini/{ini}T00:00:00UTC/fechafin/{fin}T23:59:59UTC/estacion/{indicativo}`.
- **Two-step response:** the first JSON returns a `datos` URL that you fetch to get the values. One station per request.
- Use it if you need official Spanish data outside Catalonia, or AEMET heatwave definitions.

### 2.4 Derived environmental features (no extra data needed)
- **Daylight hours:** Open-Meteo `daylight_duration`, or compute astronomically from lat, lon and date.
- **Sudden change:** day-over-day Δ of `temperature_2m_max` or `apparent_temperature_max`, or Δ of the daily mean versus a 3–7-day rolling mean.
- **Heatwave flag:** N consecutive days above a local percentile (e.g. the 95th of summer Tmax). AEMET and Meteocat publish heat-warning thresholds. ⚠️ Look up the exact local threshold.
- **First cold days:** the first days of autumn whose Tmin falls below the local percentile. Cold intolerance is also documented in MS (Christogianni et al.).
- **Pressure change:** Δ `pressure_msl` over 24 h. The evidence is weak; see `03-domain-background.md`.

---

## 3. Other MS datasets (real data, mostly controlled access)

| Dataset | What's in it | Access | Weekend-feasible? |
|---|---|---|---|
| **elevateMS** (Sage Bionetworks, 2017–2019) ✅ | 12-week smartphone study: 660 enrolled, **495 with MS** + 134 controls. Self-reported symptoms and **triggers**, active tests (finger tapping, DSST, finger-to-nose, walk/balance) **and local weather logged at each test** (temperature, humidity, cloud cover, pressure). | Synapse; listed as `syn21140362` by a third-party catalogue ⚠️. Needs a Synapse account, likely qualified-researcher / controlled terms. Contact elevateMS@sagebase.org | Unlikely, but **cite its findings**: it is the closest prior work to our idea. Checked 2026-12-12: the daily check-in rates health, mobility and pain (5-point), **no daily fatigue rating**, so it can't give fatigue weights (`07-risk-model.md` §5f) |
| MSOAC placebo database (C-Path) | Pooled placebo arms of MS trials (EDSS, T25FW, 9HPT, SDMT…) | Request via C-Path | No |
| MSBase registry | Large international clinical registry (relapses, EDSS) | Collaboration only | No; cite only (Spelman 2014 seasonality) |

## 4. ALS datasets (for the "scalable to ALS" story)
- **BRAINTEASER / iDPP@CLEF** (see §1.3, not public): ALS app + sensor data linked to ALSFRS-R. Worth citing for the ALS story; the data needs a data-use agreement.

| Dataset | What's in it | Access |
|---|---|---|
| **PRO-ACT** ✅ | >8,500 records originally, **13,115** listed on the portal now. Pooled data from 17+ phase II/III ALS trials (1990–2010) with **ALSFRS / ALSFRS-R**, vitals, labs, survival | Free registration at <https://ncri1.partners.org/PROACT> |
| **Answer ALS / Neuromine** ✅ | Multi-omics + clinical data, now integrated with ALS TDI ARC data | Account + Data Use Agreement + Data Access Committee approval |
| ALS Knowledge Portal (Sage/Synapse, launched 2026) ⚠️ | Aggregated ALS research data | Synapse; terms per dataset |

PRO-ACT is the realistic one. It shows ALSFRS-R decline curves and could motivate an "anticipate support needs" module.

## 5. Hidden-cost and dependency data (for R4)

| Source | Contents | Status |
|---|---|---|
| **IMSERSO, "Evolución de los principales indicadores de la gestión del SAAD"** (monthly PDF, imserso.es) | National and per-region (CCAA) waiting lists, average management times (application→grade, grade→PIA, application→benefit). Latest seen: data as of 30 Jun 2026 | ✅ |
| SAAD panel, Oct 2025 | National average management time **349 days** (342 in June 2025) | ✅ |
| Generalitat quarterly report on Llei 39/2006 (social.bibliotecadigital.gencat.cat) | Catalan applications, assessments, PIAs, benefits | ✅ exists; the Socrata dataset was not found |
| Observatorio Estatal de la Dependencia (Asoc. Directoras y Gerentes SS.SS.) | Annual *dictamen*: deaths while waiting, waiting list, wait days | ✅ (proposal's source) |
| Pla CURA (Catalonia, 2026) | Target wait of 60 days. Provisional **€200/month** for grade III while waiting, which is not compatible with other dependency benefits | ⚠️ press sources (3Cat, que.es, Jun 2026) |
| Decret llei 1/2026 | Grade III+ (extreme dependency) top-ups, up to €4,929.5/month extra (per the proposal) | ⚠️ see DOGC |
| Cost-of-illness papers (Spain) | MS cost by EDSS and informal-care valuation | See [`04-hidden-cost.md`](04-hidden-cost.md) |

## 6. Validated scales (questionnaires you can embed)

| Scale | Use | Notes |
|---|---|---|
| Daily single-item fatigue 0–10 (NRS/VAS) | R1, a seconds-long daily input | Validation of a *daily* single item is limited. Nearest: Kos et al. 2006 VAS (impact on daily life), 81% sensitivity / 77% specificity vs MFIS ≥ 40 |
| MFIS (21 items) / **MFIS-5** | Periodic fatigue impact (weekly or monthly) | MFIS-5 has a Spanish validation (302 patients, α = 0.90) |
| FSS (9 items) | Fatigue severity | Test-retest ICC 0.76. Questionnaires respond poorly to change |
| PROMIS MS Fatigue SF | Fatigue | Discriminated fatigue levels better than FSS/MFIS in one 2023 comparison |
| **EQ-5D-5L** | Quality of life / utility (extension idea in the proposal) | Spanish value set by Ramos-Goñi et al. (hybrid interval regression, *Value in Health*). **The EuroQol licence/registration is required** |
| **Barthel index** (adapted, self-report) | Activities of daily living (0–100), support needs | Proposal's extension idea, especially for ALS |
| EDSS | Clinician-rated MS disability (0–10) | Not self-reportable; used to bucket costs (EDSS < 3, > 6) |
| ALSFRS-R | ALS function (12 items, 0–48) | Self-administered versions exist ⚠️; this is the ALS equivalent of the daily input |

---

## Sources
- ETH Zurich MS dataset (Zenodo): <https://zenodo.org/records/10497826> · Gashi et al. npj Digit Med 2024: <https://www.nature.com/articles/s41746-024-01025-8> · Moebus et al. iScience 2024: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10867654/>
- BarKA-MS (Zenodo): <https://zenodo.org/records/17485784>
- Chacko et al. 2021 (data confidential): <https://pmc.ncbi.nlm.nih.gov/articles/PMC8199586/> · MSLife: <https://dl.acm.org/doi/pdf/10.1145/3494970> · RADAR-CNS MS wearables: <https://arxiv.org/pdf/2112.11903>
- Floodlight Open Kaggle mirror: <https://www.kaggle.com/datasets/kmader/floodlight-ms-dataset>
- Floodlight Open, Sci Rep 2024: <https://www.nature.com/articles/s41598-023-49299-4> · Genentech: <https://www.gene.com/stories/floodlight-open> · adherence: <https://multiplesclerosisnewstoday.com/news-posts/2024/01/19/floodlight-smartphone-app-helps-monitor-ms-but-adherence-poor/>
- elevateMS, Pratap et al., JMIR mHealth uHealth 2020;8(10):e22108: <https://pmc.ncbi.nlm.nih.gov/articles/PMC7655470> · catalogue entry: <https://datasets.paloaltohealthlabs.com/datasets/elevatems-public-researcher-portal-synapse-syn21140362-smartphone-remote-monitor-1145040c4022>
- Open-Meteo docs: <https://open-meteo.com/en/docs/historical-weather-api> · licence: <https://open-meteo.com/en/licence> · pricing: <https://open-meteo.com/en/pricing>
- XEMA daily (datos.gob.es): <https://datos.gob.es/en/catalogo/a09002970-datos-meteorologicos-diarios-de-la-xema> · XEMA: <https://datos.gob.es/es/catalogo/a09002970-datos-meteorologicos-de-la-xema> · R `meteospain` Meteocat vignette: <https://search.r-project.org/CRAN/packages/meteospain/vignettes/meteocat.html>
- AEMET OpenData FAQ: <https://opendata.aemet.es/centrodedescargas/docs/FAQs220424.pdf> · `climaemet`: <https://search.r-project.org/CRAN/packages/climaemet/readme/README.html>
- PRO-ACT: <https://ncri1.partners.org/PROACT> · design paper: <https://pmc.ncbi.nlm.nih.gov/articles/PMC4404433>
- Answer ALS: <https://www.alzheimersdata.org/tech-help/support/answerals-dataset> · ALS Knowledge Portal: <https://blog.synapse.org/sagebio-blog-blog/2026/05/introducing-the-als-knowledge-portal-powering-the-next-breakthrough-in-als-research>
- IMSERSO SAAD (Jun 2026): <https://imserso.es/documents/20123/11151730/estsisaad_evolucion_20260630.pdf/e54bdcdf-54f9-0573-1422-a12085382afb> · SAAD panel note: <https://www.dsca.gob.es/es/comunicacion/notas-prensa/numero-personas-recibe-prestacion-dependencia-sube-casi-10-ano>
- Generalitat dependency reports: <https://social.bibliotecadigital.gencat.cat/handle/20.500.14622/207>
- Pla CURA €200: <https://www.3cat.cat/3catinfo/illa-compareix-despres-de-la-trobada-del-govern-aquest-cap-de-setmana/noticia-amp/3406397/> · <https://www.que.es/2026/06/09/ayuda-dependencia-cataluna-200-euros/>
- Fatigue scales: Kos 2006 <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC1579227/> · MFIS/FSS psychometrics <https://pubmed.ncbi.nlm.nih.gov/20345240/> · MFIS-5 Spain <https://pmc.ncbi.nlm.nih.gov/articles/PMC6843745>
- EQ-5D-5L Spain value set: <https://ora.ox.ac.uk/objects/uuid:4c14e478-60e1-49cf-83d5-4a40f571dbc1>
