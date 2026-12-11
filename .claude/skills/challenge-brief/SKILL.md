---
name: challenge-brief
description: Context for the bitsxlaMarató 2026 challenge "Demà, millor · El meu dia amb EM" (MS symptom prediction + hidden cost of waiting for dependency benefits). Use whenever a teammate asks what the challenge requires, whether an idea is in scope, how to frame or pitch the solution, what formats are allowed, what the non-negotiables are, or needs a Catalan term from the brief translated.
---

# Challenge brief: "Demà, millor · El meu dia amb EM"

Full English summary: `docs/01-challenge-brief.md`. Original: `PropostaBitsEM.pdf` (Catalan, 15 slides). Read the summary
file before answering detailed questions; the essentials are below.

## What to build
A solution in **any format** (mobile app, smartwatch, voice assistant, chatbot, clinical dashboard) that covers all three:
1. **Cross** each person's daily symptoms with their environment, systematically.
2. **Learn** each patient's individual pattern and **explain** it.
3. **Quantify** the out-of-pocket cost families bear **while waiting for dependency benefits**.

Start with **multiple sclerosis**; it must be **scalable to ALS**.

## Four requirements
- **R1:** effortless daily capture of fatigue, sleep, stress and activity. *More than a few seconds and people drop it.*
- **R2:** environment where each person lives: temperature, sudden changes, humidity, pressure, daylight hours.
- **R3:** predict personal risk **and say why**. No black boxes.
- **R4:** make the hidden cost visible: expenses plus benefit wait time, i.e. what the family pays before aid arrives.

## Scope rule (always apply)
- **Predict:** pseudo-relapses (Uhthoff, < 24 h, settle when the body cools, no new damage) and fatigue.
- **Do not predict:** real relapses (> 24 h, new inflammatory lesion). The solution **warns and refers to the clinical team**.
- Ambient temperature is a **proxy** for core temperature. Do not claim skin or ambient temperature *causes* symptoms.

## Non-negotiables
- **Privacy by design:** encryption, explicit **granular** consent for research use, GDPR (health data is an Art. 9 special category).
- **Interpretable models:** every prediction shows its factors; patient and clinician understand the alert.

## Data given on day one
Synthetic dataset (**main challenge**) · Floodlight Open, Roche (**extra challenge**) · historical weather (environment). See the `ms-datasets` skill.
The "biomarker study" behind the synthetic set is probably Moebus et al., iScience 2024 (ETH Zurich wearable fatigue study, open data on Zenodo
10497826). Note that the brief's slide 4 footnote ³ uses that DOI for a climate review, which is a mis-citation (see `docs/03-domain-background.md` §3).

## The organisers' example (not the required answer)
`TOMORROW · High fatigue risk · Reasons: +8 °C rise, little sleep`. Alternatives they name: screenless voice or watch (ALS, low hand
mobility), a clinician dashboard of triggers between visits, a family hidden-cost calculator. Extension: EQ-5D-5L and adapted Barthel self-report.

## Pitch framing (slide 14–15)
Benefits for the **patient** (anticipation, own triggers, objective data at visits), **clinicians** (longitudinal record), **research**
(population base of triggers, climate/heat evidence) and the **system** (hidden cost, shorter benefit deadlines). Tagline:
**Predict personal risk · Explain the reasons · Count the hidden cost.**

## Before answering
- Check `docs/decisions.md` for what the team already decided, and `docs/06-open-questions.md` for mentor answers.
- Cite numbers only from `docs/` with their source; don't invent figures.
