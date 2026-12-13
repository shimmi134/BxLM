# Domain background: MS, fatigue, heat and triggers (plus ALS)

Use this file for pitch claims and for choosing model features. Each claim carries its source.
⚠️ = summarised from abstracts or secondary sources; check the original before putting it on a slide.

## 1. MS in 60 seconds
- MS is a chronic immune-mediated disease of the central nervous system. It damages myelin, so nerve conduction slows or blocks.
- Courses: relapsing-remitting (RRMS, most common at onset), secondary progressive (SPMS), primary progressive (PPMS).
- Disability is scored by a clinician on the **EDSS (0–10)**. The proposal's cost buckets are EDSS < 3 (mild) and EDSS > 6 (severe).
- Treatments have made relapses rarer. The proposal (citing the Bellvitge MS Unit) puts it at one every ~10 years against one every ~2 before.
  So the **daily burden is fatigue and pseudo-relapses**, not relapses.

## 2. Relapse vs pseudo-relapse: our safety boundary
- **True relapse:** new or worsening focal neurological deficits lasting **≥ 24 h**, without fever or infection. It needs clinical assessment.
- **Pseudo-relapse (pseudo-exacerbation):** a transient worsening of *existing* symptoms. Triggers include heat or a rise in core temperature
  (Uhthoff), **fever or infection (e.g. urinary infection)**, stress and fatigue. It resolves once the trigger is removed.
- **Uhthoff phenomenon** (StatPearls): a brief worsening (< 24 h) with a rise in core body temperature. Reported in **60–80%** of
  people with MS on heat exposure, and one study found 52%. A 2026 preprint warns that the prevalence figures are heterogeneous and rely
  heavily on self-report ⚠️.
- **Design implication:** the model *predicts* heat- and fatigue-driven bad days. If symptoms are **new or last more than 24 h**, or the person
  has a **fever or infection**, the app shows a **red flag and refers them to the clinical team** rather than giving a "risk score". Fever and
  infection are also confounders worth one quick yes/no input.

## 3. Heat and temperature: the evidence
| Finding | Source |
|---|---|
| The main mechanism is temperature-dependent slowing or blocking of conduction in demyelinated axons, driven by **core** temperature. Skin temperature may contribute; it is **unclear whether skin temperature alone triggers symptoms** (the proposal's "limit") | Christogianni, Bibb, … Filingeri, *Temperature* 2018;5(3):208–223 (PMC6205043) |
| People with MS can also be **cold-intolerant**. Discomfort and fatigue may drive heat and cold intolerance even without impaired thermoregulation | Same group, 2023 climate-chamber study (Physiol Behav) ⚠️ |
| **Warmer outdoor temperature was associated with worse cognition** (processing speed, memory) within the same patients (longitudinal n = 45, r = −0.39); no such effect in controls | Leavitt et al., *Neurology* 2012;78(13):964–8 |
| **Fatigue was higher in summer than in winter** and was significantly related to outdoor temperature (258 patients, 572 visits) | Grothe et al., *Front Neurol* 2022 ⚠️ |
| In a real-world smartphone study, **local temperature was associated with performance** on finger tapping, DSST and finger-to-nose. The **most reported trigger was high ambient temperature (52.3%)**, ahead of stress and late bedtime | elevateMS, Pratap et al., *JMIR mHealth uHealth* 2020;8(10):e22108 |
| **Case-crossover study of 533,066 MS clinic visits** (US veterans, 2010–2013, NOAA/NCDC weather, 8 climate zones). Daily weather was computed from stations within 0.75° of each clinic, with lags of **up to 30 days**. Visits were **9% more likely in March–October** than in winter (OR 1.089, 95% CI 1.076–1.103). The **standard deviation of temperature (variability)** was the strongest predictor nationally and regionally, and **temperature × humidity** (a heat-index proxy) was also significant. This supports "sudden temperature changes". Data confidential | Chacko, Patel, Galor & Kumar, *Int J Environ Res Public Health* 2021;18(11):5962, doi:10.3390/ijerph18115962 (PMC8199586) |
| **Tropical nights** (days with minimum temperature above 20 °C) were associated with **MRI inflammatory activity** (gadolinium-enhancing lesions) on the Spanish Mediterranean coast: **OR 1.06 per tropical night/month** (95% CI 1.03–1.10, p = 0.001), adjusted for age, sex and disease duration. Activity was non-uniform across months (χ² = 25.457, p = 0.008), peaking in July (31.3% of MRIs) and August (46.2%). **No association** with mean temperature, pressure, rain or UVB. Retrospective: 51 RRMS patients, 238 MRIs, 2012–2016, monthly AEMET data from the Castellón/Almassora station. ⚠️ Note: this is *real* disease activity (relapse territory), not pseudo-relapses | Romero del Rincón et al., *Mult Scler Relat Disord* 2024;92:106164, [doi:10.1016/j.msard.2024.106164](https://doi.org/10.1016/j.msard.2024.106164). The PDF is not in the repo (publisher copyright, all rights reserved) |
| Climate change affects the incidence and severity of many nervous-system conditions, especially through temperature extremes. This is **probably the real source** of the brief's "climate angle" statement (see the correction below) | Sisodiya et al., *Lancet Neurol* 2024 (PubMed 38760101) |
| **Perceived fatigue predicted from an arm-worn wearable**: 51 MS + 23 controls, two weeks, more than 5 VAS ratings a day (>3,700 ratings). **Interpretable GAMs** on per-participant-normalised signals. Physical activity, heart rate and sympathetic/parasympathetic activity (awake and asleep) relate to fatigue. Predictors also included daily routine and **weather**. MS state fatigue is harder to model, partly because of autonomic (ANS) dysfunction. **This is the brief's citation ³ on slide 4** and very likely the "biomarker study" behind the synthetic dataset | Moebus, Gashi, Hilty, Oldrati, PHRT consortium, Holz, *iScience* 2024;27(2):108965, doi:10.1016/j.isci.2024.108965 (PMC10867654) |

> **Correction to the brief (slide 4, footnote ³):** the brief attributes the "climate angle" (global warming worsens MS, stroke, epilepsy,
> Alzheimer's, Parkinson's) and the "skin temperature" limit to *Moebus et al., iScience 27, 108965*. That DOI is actually the **wearable
> fatigue-biomarker study** above, not a climate review. The climate statement matches Sisodiya et al., *Lancet Neurol* 2024, and the
> skin-vs-core temperature limit matches Christogianni et al. 2018. Cite the right papers in our pitch, and mention it to the mentors politely.
| Relapses follow a **seasonal** cycle that peaks in early spring and dips in autumn, and the cycle depends on latitude (32,762 relapses, 9,811 patients, 30 countries) | Spelman et al., *Ann Neurol* 2014;76(6):880–890 (MSBase) |

## 4. Humidity and barometric pressure: weak and mixed evidence
- Polish retrospective study (80 patients): high temperature, **low humidity** and **variable pressure** went with relapses ⚠️.
- Miami VA study (Chacko et al. 2021, see §3): more MS clinic visits in warmer months. The **temperature × humidity** interaction was significant, though temperature *variability* mattered most.
- Castellón MRI study (Romero del Rincón 2024, see §3): **no** association between MRI activity and monthly pressure, rain or UVB.
- Iranian study (~2,000 patients): humidity and temperature were **not** significantly related to clinic visits ⚠️.
- The barometric-pressure mechanism is speculative.
- **Implication:** include humidity, pressure and daylight as *candidate* features (the proposal asks for them). Let each person's model
  decide whether they matter, and say honestly in the pitch that the population evidence is weak. That is exactly why a
  **personal** model adds value.

## 5. Personal factors: fatigue dynamics
| Finding | Source |
|---|---|
| EMA with 6 prompts a day over 4 weekdays (38 RRMS + 38 controls): fatigue highest in RRMS, **peaking late afternoon**, and linked to **physical exertion** (in controls, to poor sleep) | Powell, Liossi, Moss-Morris et al., *J Behav Med* 2017 (PMC5613039) |
| 7-day home EMA: **significant day-to-day variability** in fatigue and other symptoms, which supports momentary or daily measurement | Kratz, Murphy & Braley (PMC5660933) ⚠️ |
| 3-week EMA, 45 people with MS, 4 prompts a day | Chen et al., *Front Med* 2023 ⚠️ |
| Most fatigue questionnaires are **retrospective**; momentary smartphone measurement is the alternative | Block, Bove & Nourbakhsh, *Front Neurol* 2022 (review) ⚠️ |
| Self-reported triggers in elevateMS: heat > **stress** > **late bedtime** | Pratap et al. 2020 |

**Feature ideas from this:** last night's sleep (hours and quality), yesterday's exertion/activity, stress, yesterday's fatigue (persistence),
time of day (if intra-day), menstrual cycle (some people report it; optional ⚠️), infection or fever (red-flag input).

## 6. Measuring fatigue (what to ask, in seconds)
- **Daily:** a single item "How tired are you today?" on 0–10. It is quick, but validation as a *daily* measure is limited (Kos 2006 VAS is the nearest).
- **Periodically (weekly or monthly):** **MFIS-5** (Spanish-validated, α = 0.90) to anchor the daily item to a validated scale.
- FSS and MFIS correlate only at r = 0.66 (they measure partly different things) and respond poorly to change, which is another argument for daily data.
- Passive capture (no effort): steps and activity, and sleep duration, from the phone or a watch (HealthKit / Health Connect / wearables).

## 7. ALS: what changes when scaling
- ALS progresses fast and destroys motor neurons. Function is measured with **ALSFRS-R** (12 items, 0–48). Survival is typically a few years from onset.
- Heat sensitivity (Uhthoff) is an **MS** phenomenon, so **for ALS the "predict" part shifts** from heat-triggered bad days to
  **anticipating functional decline and support needs** (ALSFRS-R self-report, adapted Barthel, EQ-5D-5L). The proposal flags this ("especially relevant in fast-progressing diseases like ALS").
- **Interaction:** hand function is lost early in many patients, which means a **voice assistant or smartwatch** rather than a touchscreen form (proposal slide 10).
- **Costs:** 24-hour care costs €14,000–15,000/month in Catalonia. About 200 people are in grade III+ (extreme dependency). Waiting for aid is critical because of the short life expectancy.
- Data for the story: PRO-ACT (ALSFRS-R trajectories). See `02-datasets.md`.

## Sources
- StatPearls, Uhthoff: <https://www.ncbi.nlm.nih.gov/books/NBK470244/> · prevalence-caution preprint: <https://www.preprints.org/manuscript/202606.1237>
- Christogianni 2018: <https://pmc.ncbi.nlm.nih.gov/articles/PMC6205043> · 2023 chamber study: <https://eprints.soton.ac.uk/478567/>
- Leavitt 2012: <https://pubmed.ncbi.nlm.nih.gov/22402861/> · <https://pmc.ncbi.nlm.nih.gov/articles/PMC3310313>
- Front Neurol 2022 entry (seasonal fatigue / fatigue measurement; match it to Grothe or Block before citing): <https://doaj.org/article/5952a69ae00742b795a1039d46e18a84>
- elevateMS: <https://pmc.ncbi.nlm.nih.gov/articles/PMC7655470>
- Heat exposure & MS (temperature SD), Chacko et al. 2021: <https://pmc.ncbi.nlm.nih.gov/articles/PMC8199586/> · doi:10.3390/ijerph18115962
- Tropical nights & MRI activity, Romero del Rincón et al. 2024: <https://doi.org/10.1016/j.msard.2024.106164> (PDF in the repo root)
- Wearable fatigue biomarkers, Moebus et al. 2024: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10867654/> · open data: <https://zenodo.org/records/10497826>
- Lancet Neurology 2024: <https://pubmed.ncbi.nlm.nih.gov/38760101/>
- Spelman 2014: <https://cris.maastrichtuniversity.nl/en/publications/seasonal-variation-of-relapse-rate-in-multiple-sclerosis-is-latit/>
- Humidity/pressure: <https://www.mdpi.com/2077-0383/14/22/7960> · <https://www.publichealth.med.miami.edu/news/news-releases/2021/researcher-examines-extreme-heat-multiple-sclerosis-link/index.html> · <https://pmc.ncbi.nlm.nih.gov/articles/PMC2988761>
- EMA fatigue: <https://pmc.ncbi.nlm.nih.gov/articles/PMC5613039> · <https://pmc.ncbi.nlm.nih.gov/articles/PMC5660933> · <https://www.frontiersin.org/journals/medicine/articles/10.3389/fmed.2022.1049686/pdf>
