# Open questions: ask the mentors and organisers

Tick these off and write the answers inline (with who answered and when).

## Data
- [ ] **Synthetic dataset schema:** which columns? Daily or several times a day? How many patients and how many days?
- [ ] **Target:** is there a ground-truth label (fatigue score, pseudo-relapse flag, "bad day")? How was it generated?
- [ ] "**Calibrated with a biomarker study**": which study? Can we cite it in the pitch?
  *Our guess (2026-12-11):* Moebus et al., iScience 2024 (doi:10.1016/j.isci.2024.108965, ETH Zurich wearable fatigue study). Its open
  counterpart is Zenodo 10497826. Ask: is the synthetic set modelled on that cohort, and may we use the Zenodo data as a real-data check?
- [ ] Slide 4, footnote ³ cites that same DOI for the climate review. Is the intended source Sisodiya et al., Lancet Neurol 2024? (Ask politely.)
- [ ] **Location:** does each synthetic patient have a municipality, postcode or coordinates to join weather? Which dates?
- [ ] **Historical weather file:** which source (Meteocat, AEMET, ERA5?), which stations, which variables, and does it include daylight hours?
- [ ] **Floodlight Open copy:** which files and version? Is there any country or region field, or timestamps only? (Public GPS was excluded.)
- [ ] Are there **expense / cost examples** for the hidden-cost part, or do we take values from the literature?
- [ ] Any MS patient or nurse available for a 10-minute user-feedback chat?
- [ ] **Voice:** which language do patients prefer (Catalan, Spanish, both)? Could anyone with mild dysarthria try the spoken check-in? (Owner: Sami)

## Scope and judging
- [x] **Judging criteria:** two, with no weights given. *Technology*: how technically impressive is it? *Challenge resolution*:
  does it solve the challenge, and could it really help? The organising team (Hackers@UPC) judges. Prize: €100 for the best
  project of each challenge, ours included ("Demà, millor").
  ([Devpost](https://bitsxlamarato-2026.devpost.com/), checked 2026-12-13)
- [x] **Deliverable format:**
  - **Submission:** a project page on Devpost. Submissions close **13 Dec 2026 at 12:00 (GMT+1)**; winners are announced at
    17:30.
  - **Presentation:** a presentation with a **live demo** at the assigned place. Slides with no real demo are not allowed.
  - **Prize eligibility:** only teams that present can win.

  Pitch length: not stated. ([rules](https://bitsxlamarato-2026.devpost.com/rules),
  [dates](https://bitsxlamarato-2026.devpost.com/details/dates))
- [ ] Do they expect all **three** parts (cross, learn, quantify) working, or is depth in one plus mock-ups for the others OK?
- [ ] Must the **ALS extension** be in the demo, or is the narrative enough?
- [ ] Any preferred format (app / watch / voice / chatbot / clinical dashboard)?
- [ ] Rules on using external APIs (Open-Meteo, LLMs) and on open-sourcing the result.

## Team decisions to record (in `docs/decisions.md`)
- [ ] Chosen format(s) and the primary user (patient, clinician or family).
- [ ] Target definition and model family.
- [ ] Who owns what (Sami, Marc, Miquel, Guillem). *Partly done 2026-12-12:* Sami owns voice; the watch part goes to a teammate (name TBD). The rest is open.
