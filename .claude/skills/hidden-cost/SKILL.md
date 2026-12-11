---
name: hidden-cost
description: Background for the "hidden cost" (cost ocult) part of the MS/ALS hackathon challenge, covering the Spanish/Catalan dependency benefit process (Llei 39/2006, grades, PIA, Pla CURA), waiting times, MS/ALS cost-of-illness figures, informal-care valuation and how to define a per-person out-of-pocket metric. Use when designing the cost calculator or dashboard, choosing cost parameters, or writing pitch claims about costs and waiting lists.
---

# Hidden cost (R4)

Full notes with sources: `docs/04-hidden-cost.md`. The organisers' own figures are in `docs/01-challenge-brief.md`.

## The metric the organisers suggest
Expense log (therapies, transport, material, informal care) + **benefit application date** + **resolution date** →
**out-of-pocket cost borne before the aid arrives**. It is per person and aggregable for public policy, and it also measures whether the Pla CURA 60-day target is met.

## Process (simplified)
Application (Llei 39/2006) → assessment → **grade** (I/II/III; Catalonia added **III+** in 2026) → **PIA** (which benefit) → payment.
The legal maximum is 180 days. **Catalonia's average is 261 days**. 80,827 people are waiting (30.4% of Spain). 6,976 died waiting in Jan–Sep 2026 (proposal's figures).
Pla CURA: 60-day target and a provisional €200/month for grade III while waiting ⚠️. IMSERSO separates *application→grade* from
*application→benefit*, so state which wait you measure.

## Cost figures (cite them, don't invent)
- MS per person per year in Spain: **€10,486 (EDSS < 3) to €27,217 (EDSS > 6)**. €1,400 M/yr nationally. 44% of informal carers are family.
  Families pay **€7,000–18,000/yr** (proposal).
- ALS 24-hour care: **€14,000–15,000/month**. State cap €9,859. Catalan grade III+ top-up of up to €4,929.5 (proposal).
- Literature ⚠️: informal care runs from ~€593/yr (EDSS 0–1) to ~€34,228/yr (EDSS 8–9) (Kobelt 2006). Baix Llobregat mean €24,272/yr (Gubieras 2006).
  SPMS ~€41,500/yr (DISCOVER 2025).
- Informal care hours are valued by the **replacement cost method** (hours × a professional carer's wage). Example rates are €7.67–12.71/h (2008 prices).
  Make the hourly rate an **editable, cited parameter**.

## Design guidance
- Show cash spent and the **imputed** informal-care value separately.
- Use "cash-flow burden while waiting" (what families feel), and note any arrears paid later.
- Companion metrics: days waited vs 180 and vs 60; cost per day of delay.
- Effortless capture: recurring expenses set once, a receipt photo, quick categories.
- Policy aggregates only from **opt-in, anonymised** data, with granular consent.
