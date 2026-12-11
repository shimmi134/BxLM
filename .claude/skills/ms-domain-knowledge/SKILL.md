---
name: ms-domain-knowledge
description: Clinical and scientific background for the MS/ALS hackathon project, with sources, covering relapse vs pseudo-relapse, the Uhthoff phenomenon and heat sensitivity, evidence on temperature/humidity/pressure and MS symptoms, fatigue dynamics and triggers (sleep, stress, exertion), seasonality, how ALS differs, plus interpretable-modelling, evaluation, privacy (GDPR) and MDR/AI Act notes. Use when choosing model features or targets, writing pitch claims, explaining why a trigger matters, designing safety red flags, or answering clinical or regulatory questions.
---

# MS / ALS domain knowledge

Details and citations: `docs/03-domain-background.md` (clinical) and `docs/05-modelling-and-design.md` (modelling, privacy,
regulation). Claims marked ⚠️ there come from abstracts; tell the teammate to check the original before putting them on slides.

## Must-know facts
- **Pseudo-relapse vs relapse:** a pseudo-relapse is a transient worsening of existing symptoms (heat, fever or infection, stress,
  fatigue) that resolves when the trigger goes. A true relapse means new deficits lasting ≥ 24 h without fever or infection, and needs a clinician.
  **Our model predicts the first and red-flags the second** (new symptoms, > 24 h, or fever → refer).
- **Uhthoff:** worsening with a rise in core temperature, in 60–80% of people with MS (StatPearls; prevalence estimates are heterogeneous).
  The mechanism is conduction block in demyelinated axons, driven by *core* temperature. Whether skin temperature alone triggers it is unknown
  (Christogianni 2018). Cold intolerance also exists.
- **Evidence that heat matters:** warmer days bring worse cognition within patients (Leavitt, *Neurology* 2012). Fatigue is higher in summer and related to
  outdoor temperature (Grothe 2022 ⚠️). In elevateMS, local temperature was associated with smartphone test performance and heat was the top
  self-reported trigger (52.3%). Temperature **variability** (SD) was the strongest correlate of 533,066 MS clinic visits, and temperature × humidity
  also mattered (Chacko 2021, PMC8199586), which supports "sudden changes". **Tropical nights** (Tmin > 20 °C) were linked to MRI activity in
  Castellón (OR 1.06 per night/month; Romero del Rincón, *MSARD* 2024; PDF in the repo root). That is real disease activity, so cite it for "heat
  matters", not as pseudo-relapse evidence.
- **Wearables predict fatigue:** Moebus et al., *iScience* 2024 (doi:10.1016/j.isci.2024.108965). Interpretable GAMs on arm-sensor activity, HR,
  ANS signals and weather predicted momentary fatigue (51 MS + 23 controls, >3,700 ratings). It is likely the brief's "biomarker study".
  **The brief mis-cites this DOI as a climate review**; the climate claim is Sisodiya et al., *Lancet Neurol* 2024.
- **Humidity and pressure:** weak and conflicting evidence. Keep them as candidate features and let personal models decide. That is a pitch
  argument *for* personalisation.
- **Fatigue dynamics:** it varies day to day, peaks in the late afternoon and is linked to exertion (EMA studies). Self-reported triggers: heat > stress > late bedtime.
- **Seasonality:** relapses peak in early spring and dip in autumn, depending on latitude (Spelman, *Ann Neurol* 2014).
- **ALS:** Uhthoff is an MS phenomenon. For ALS the prediction shifts to **functional decline and support needs** (ALSFRS-R, adapted Barthel,
  EQ-5D-5L), and the interface shifts to **voice or watch** (loss of hand function).

## Modelling guidance (options, not decisions)
- Next-day "bad day" risk per person. Cold start from a population model, then personalise with mixed-effects or Bayesian per-person slopes.
- Glass-box first: (mixed) logistic regression, GAM/EBM, small rule lists. SHAP-on-black-box conflicts with "no black boxes".
- Explanations as words from the top contributions ("+8 °C rise, little sleep"). Show uncertainty and the "still learning" state.
- Evaluate with **time-based splits**, compare against persistence and average baselines, check calibration and false-alarm rate, and plot the cold-start curve.
- Synthetic data caveat: the model may just rediscover the generator's rules.

## Privacy and regulation
- GDPR Art. 9 + Spain's LOPDGDD (LO 3/2018). Use coarse location only (municipality), granular revocable consent, encryption, pseudonymous IDs,
  and k-anonymous aggregates.
- Health prediction software may be an MDR medical device (Rule 11, usually Class IIa+) and then also falls under the AI Act ⚠️. Frame the tool as
  self-management with the clinician in the loop. This is not legal advice.

Never invent statistics; add new findings with sources to the docs files.
