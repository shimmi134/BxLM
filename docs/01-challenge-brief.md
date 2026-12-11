# Challenge brief — "Demà, millor · El meu dia amb EM"

English summary of the official proposal [`PropostaBitsEM.pdf`](../PropostaBitsEM.pdf) (15 slides, in Catalan).
Everything below comes from that PDF unless marked otherwise. Figures are quoted as the
organisers gave them, with their own sources.

- **Event:** bitsxlaMarató hackathon, tied to La Marató de 3Cat 2026 (35th edition, Sunday 13 Dec 2026),
  which is dedicated to neurodegenerative and neuromuscular diseases. *(3Cat, not the PDF)*
- **Challenge owners:** Hospital del Mar Research Institute (Barcelona), SDHEd (Social Determinants and
  Health Education Research Group), Hospital del Mar Escola Superior d'Infermeria (attached to UPF).
- **Title:** *Demà, millor* ("Tomorrow, better"). *El meu dia amb EM* ("My day with MS").
- **Subtitle:** Predict symptoms and make visible the hidden cost of neurodegenerative diseases.
- **Diseases:** Multiple sclerosis (MS, *EM* in Catalan) first, then ALS (*ELA*) and other neurodegenerative diseases.

## The problem in one paragraph

Disease-modifying treatments mean MS relapses are now rare (organisers: "before, one relapse every
2 years; today, one every 10"). More and more people live with MS for decades with little disability. For them,
the everyday problem is **fatigue and pseudo-relapses (*pseudobrots*)**, which they cannot anticipate.
These depend on the **environment** (sudden temperature changes, heatwaves, the first cold days) and on
**personal factors** (sleep, stress, physical activity). Separately, while families wait for public
dependency benefits (*ajuts a la dependència*), they pay the disease's costs themselves, and
**nobody counts that cost**.

## Key numbers from the proposal (with their sources)

| Figure | Value | Source cited in PDF |
|---|---|---|
| People with MS in Catalonia (2024) | 11,736 (7,890 women, 3,846 men: 2 in 3 are women) | Dept. de Salut 2024 (3Cat; FEM, DetectEM 2026) |
| New MS diagnoses in Catalonia, 2024 | 417 | same |
| People with MS in Spain | 58,510 | Ministeri de Sanitat 2025 |
| People with ALS in Catalonia | ≈800; 140 new/year; ≈200 in extreme dependency (grade III+) | Generalitat / ACN, Mar 2026 |
| MS patients with Uhthoff phenomenon (heat worsening) | 60–80% | StatPearls; Davis et al. (PubMed 30459034) |
| Annual cost per person with MS, Spain | €10,486 (mild, EDSS < 3) to €27,217 (severe, EDSS > 6) | Ministeri de Sanitat 2025 (Documento de Consenso EM 2024) |
| Annual cost of MS in Spain | €1,400 M | same |
| Informal carers who are family | 44% | same |
| What families pay per year | €7,000–18,000 depending on the phase | Sociedad Española de Neurología, Dec 2025 |
| 24-hour ALS care in Catalonia | €14,000–15,000/month. State law covers up to €9,859/month. Since March 2026 Catalonia adds up to €4,929.5 for ~200 people in grade III+ | Govern, Decret llei 1/2026 |
| People in Catalonia who died waiting for dependency aid, Jan–Sep 2026 | 6,976 (≈25/day) | Observatori Estatal de la Dependència, Oct 2026 |
| Catalan dependency waiting list | 80,827 people, 30.4% of all of Spain (May 2026) | Assoc. Directors i Gerents de Serveis Socials, Jun 2026 |
| Average wait | 261 days, against a legal maximum of 180 | Observatori, Oct 2026 |
| Government target (Pla Cura) | 60 days | Govern, Pla Cura 2026 |

## Pseudo-relapse vs real relapse: the core scoping rule (slide 4)

| | Pseudo-relapse (Uhthoff) | Real relapse |
|---|---|---|
| Duration | **< 24 h** | **> 24 h** |
| Cause | Rise in core body temperature | New inflammatory lesion |
| Damage | No new MS damage | New damage |
| **Role in our solution** | **Anticipable with environmental data: this is what the solution must PREDICT** | **Out of scope for the model: the solution WARNS and REFERS the person to the clinical team** |

Two caveats from the organisers that the model has to respect:
- **Climate angle:** a recent review links global warming to worsening MS, stroke, epilepsy, Alzheimer's
  and Parkinson's (Moebus et al., *iScience* 27, 108965, 2024, doi:10.1016/j.isci.2024.108965).
  ⚠️ *Our check:* that DOI is actually Moebus et al.'s **wearable fatigue-biomarker study** (ETH Zurich), not a climate review. The climate
  claim matches Sisodiya et al., *Lancet Neurol* 2024. See `03-domain-background.md` §3.
- **Limit:** ambient temperature is only a *proxy* for core body temperature. It is not yet known whether
  a change in skin temperature alone triggers the worsening. Do not over-claim causality.

## The gap: no tool does these three things today (slide 8)

1. **Cross** (*Creuar*) each person's daily symptoms with their environment, systematically.
2. **Learn** (*Aprendre*) each patient's individual pattern.
3. **Quantify** (*Quantificar*) the real cost people bear while they wait for benefits.

> **The challenge:** design a solution, in any format you like, that covers all three. Start with MS and
> make it scalable to ALS.

## The four requirements (slide 9): "anticipate, explain and count"

| # | Requirement | Detail |
|---|---|---|
| R1 | **Effortless daily capture** | Fatigue, sleep, stress, activity. *If it takes more than a few seconds, people stop doing it.* |
| R2 | **Cross with the environment** | Temperature, sudden changes, humidity, pressure and daylight hours **where each person lives**. |
| R3 | **Learn the pattern and explain it** | Predict each person's risk and **give the reasons**. No black boxes. |
| R4 | **Make the hidden cost visible** | Expenses and waiting time for benefits: what the family pays before the aid arrives. |

**Possible formats:** mobile app, smartwatch, voice assistant, chatbot, dashboard for professionals.

## Example given (slide 10): "an example, not the answer"

A phone app that warns the day before:
`TOMORROW · High fatigue risk · Reasons: +8 °C rise, little sleep`.

Equally valid alternatives:
- **Screenless:** a voice assistant or smartwatch alert for people with little hand mobility, as happens in ALS.
- **For the clinical team:** a dashboard summarising each patient's progress between visits and their triggers.
- **For families and organisations:** a hidden-cost calculator that compares spending with the days spent waiting for benefits.

## Hidden-cost idea (slide 11)

Inputs:
- **Expense log:** therapies, transport, material, informal care.
- **Application date:** when the benefits were requested.
- **Resolution date:** when the benefits arrive.

→ **Output:** out-of-pocket cost borne before the aid arrives. It is a per-person metric that can be
aggregated for public policy. (Slide 7 adds: it would measure, person by person, whether the 60-day target is met.)

**Extension idea:** functional status with validated self-reported scales (**EQ-5D-5L**, **adapted Barthel**)
to anticipate support needs. This matters especially in fast-progressing diseases like ALS.

## Data provided from day one (slide 12)

| Source | Contents | Use in the hackathon |
|---|---|---|
| **Synthetic dataset** | Calibrated with the literature (a biomarker study, probably Moebus et al. 2024, whose open data is on Zenodo; see `02-datasets.md` §1.3) and the real experience of one patient | **Main challenge** |
| **Floodlight Open (Roche)** | Real open data from people with MS | **Extra challenge** |
| **Historical weather** | Real temperature, humidity, pressure and daylight hours | **Environmental context for the model** |

Details and extra sources: [`02-datasets.md`](02-datasets.md).

## Two non-negotiable design principles (slide 13)

**Privacy by design**
- Data encryption.
- Explicit, **granular** consent for research use.
- GDPR compliance: health data is a *special category* (Art. 9).

**Interpretable models**
- Every prediction shows the factors that cause it.
- No black boxes: both patient and professional understand the alert.
- Clinical trust depends on being able to explain the model.

## Who benefits (slide 14): pitch framing

- **Patient:** moves from uncertainty to anticipation, learns their own triggers, and arrives at the clinic with objective data rather than memories.
- **Clinicians:** a real longitudinal record between visits, for finer adjustment of physiotherapy, fatigue management and treatment.
- **Research:** a population base of environmental and personal triggers that scales to other diseases, plus evidence on the impact of climate change and heat.
- **System and public policy:** quantifies the real, hidden cost of the disease, and gives evidence to shorten benefit deadlines and plan dependency resources.

## Closing line (slide 15)

> Build solutions that **anticipate the bad days** and **make visible the cost families pay today**.
> **Predict personal risk · Explain the reasons · Count the hidden cost.**

## Glossary (Catalan → English)

| Catalan | English |
|---|---|
| EM (esclerosi múltiple) | MS (multiple sclerosis) |
| ELA (esclerosi lateral amiotròfica) | ALS (amyotrophic lateral sclerosis) |
| brot | relapse |
| pseudobrot | pseudo-relapse / pseudo-exacerbation |
| fatiga | fatigue |
| onada de calor | heatwave |
| primers freds | first cold days of the season |
| ajuts a la dependència | dependency (long-term care) benefits, Llei 39/2006 |
| grau III / III+ | dependency grade III (severe), III+ (extreme, new Catalan tier) |
| PIA (Programa Individual d'Atenció) | individual care plan that sets which benefit you get |
| sol·licitud / resolució | application / resolution (decision) |
| cures informals | informal (unpaid, usually family) care |
| cost ocult | hidden cost |
| Pla Cura | Catalan government plan to cut the dependency wait to 60 days |
