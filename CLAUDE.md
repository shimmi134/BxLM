# BxLM: bitsxlaMarató 2026 hackathon project

Team of four: **Sami, Marc, Miquel, Guillem**. Each runs their own Claude on this repo, and this file plus `.claude/skills/` and
`docs/` are how those Claudes share context. Keep them up to date.

## The challenge (one-screen summary)
- Challenge **"Demà, millor · El meu dia amb EM"** ("Tomorrow, better · My day with MS"), proposed by Hospital del Mar
  Research Institute + SDHEd + Escola Superior d'Infermeria del Mar (UPF), for **bitsxlaMarató**. La Marató de 3Cat 2026 is about
  neurodegenerative and neuromuscular diseases.
- The official brief is [`PropostaBitsEM.pdf`](PropostaBitsEM.pdf) (Catalan). The English summary is in [`docs/01-challenge-brief.md`](docs/01-challenge-brief.md).
- **Goal:** design a solution, in any format (app, watch, voice, chatbot, clinical dashboard), that **(1) crosses** each person's daily
  symptoms with their environment, **(2) learns** each patient's individual pattern and **explains** it, and **(3) quantifies** the hidden
  out-of-pocket cost families bear while waiting for dependency benefits. Start with **multiple sclerosis (MS)**; make it **scalable to ALS**.
- **Requirements:** R1 effortless daily capture (seconds) · R2 environment (temperature, sudden changes, humidity, pressure, daylight
  where the person lives) · R3 personal risk prediction with reasons, no black boxes · R4 make the hidden cost visible.
- **Scope rule:** predict **pseudo-relapses and fatigue** (< 24 h, heat or trigger-driven). **Real relapses** (> 24 h, new lesion) are out of
  scope: the solution **warns and refers to the clinical team**.
- **Non-negotiables:** privacy by design (encryption, granular consent, GDPR Art. 9) and interpretable models.
- **Data from the organisers:** a synthetic dataset (main challenge), Floodlight Open from Roche (extra challenge), historical weather.

## Where knowledge lives
- `docs/README.md` is the index. `docs/01…09` cover the brief, datasets, clinical background, hidden cost, modelling/design, open questions, the risk model,
  wearable integration (Garmin → Health Connect) and voice capture of the daily values.
- `docs/decisions.md` is the team decisions log. Read it before proposing something already decided.
- Project skills (auto-loaded by Claude Code): `challenge-brief`, `ms-datasets`, `ms-domain-knowledge`, `hidden-cost`, `wearables-health-connect`, `voice-capture`.

## Working rules for Claude in this repo
- **Current phase (2026-12-12): first prototype.** `mobile/` holds an Expo app (4 tabs: check-in, tomorrow's forecast,
  triggers + PDF, hidden cost; on Android the watch fills in sleep and activity via Health Connect, `mobile/src/lib/health/`; daily reminder at 20:00); read `mobile/README.md` and `mobile/AGENTS.md` before touching it. The risk model is trained in
  `model/` (Python) and runs in the app from `mobile/src/lib/risk-model.ts` (see `docs/07-risk-model.md`). Ask the teammate before starting new code.
- **Every number needs a source.** Use the figures and citations in `docs/`; never invent statistics. Mark anything unverified with ⚠️.
- Respect the scope rule above. Never present the tool as diagnosing relapses; ambient temperature is only a *proxy* for core temperature.
- When you learn something new and useful (dataset schema, mentor answers, new papers), **write it into the matching `docs/` file** with
  a link, and tick or answer items in `docs/06-open-questions.md`. Team decisions go into `docs/decisions.md`.
- The brief is in Catalan; the team docs are in English. Use the glossary in `docs/01-challenge-brief.md`.
- Never commit API keys (AEMET, Meteocat) or any real personal health data.
