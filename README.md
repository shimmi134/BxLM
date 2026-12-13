# El meu dia amb EM

Team BxLM's project for **bitsxlaMarató 2026**, challenge **"Demà, millor · El meu dia amb EM"** (Hospital del Mar Research
Institute, SDHEd and Escola Superior d'Infermeria del Mar, UPF).

A mobile app for people with multiple sclerosis (MS). It asks for a few seconds of input a day, forecasts tomorrow's fatigue
from the person's own pattern and the weather where they live, explains why, and adds up the hidden cost families pay while
they wait for dependency benefits. The UI is in Catalan.

## What the challenge asks, and where it is

| Requirement | In the app |
|---|---|
| **R1** Effortless daily capture | **Avui**: four 0–10 sliders and one yes/no question, or answered by voice. On Android the watch (Health Connect) fills in sleep and activity. Daily reminder at 20:00 |
| **R2** Environment | Tomorrow's temperature for the person's rounded location (Open-Meteo): heat, cold and sudden changes |
| **R3** Personal prediction with reasons | **Demà**: tomorrow's expected fatigue and the reasons behind it. **Historial**: what affects this person, how much, and how sure the model is, plus a PDF for the clinical team |
| **R4** Hidden cost | **Cost**: out-of-pocket spending while waiting for the benefit, and days waited compared with the Pla Cura target of 60 days |
| Scope rule | Predicts high-fatigue days (possible pseudo-relapses). A possible real relapse (new symptoms, or symptoms lasting > 24 h) is never predicted: the app refers the person to the clinical team |
| Privacy and interpretability | Data stays on the phone, encrypted. Consent is granular and can be withdrawn, and the person can export or erase everything. The model is a weighted sum in fatigue points, with no black box |

## The model

A Bayesian linear regression of next-day fatigue on six factors: heat, cold, sudden temperature change, sleep, stress and
physical activity, plus the previous day's fatigue. The starting weights come from an open MS dataset (ETH Zurich), and each
person's weights update every day on the phone. It is trained in [`model/`](model/) (Python) and runs in the app from
[`mobile/src/lib/risk-model.ts`](mobile/src/lib/risk-model.ts). Design, data and results: [`docs/07-risk-model.md`](docs/07-risk-model.md).
Ambient temperature is only a proxy for body temperature.

## Privacy (GDPR, health data)

- **Encryption:** everything is saved encrypted on the device (AES-256-GCM, key in Keychain/Keystore).
- **What leaves the phone:** only the rounded location, sent to the weather service.
- **Consent:** asked on first launch, one choice per use, with the privacy notice. The text accepted is saved.
- **Export and erase:** Configuració › Privacitat.

Details: [`mobile/README.md`](mobile/README.md#privacy).

## Run it

```bash
cd mobile
npm install
npx expo start          # scan the QR with Expo Go (Android or iOS)
npx expo start --web    # or in the browser
```

Voice and the watch need a development build (`npx expo run:android`); everything else works in Expo Go. To try it with data,
turn on the simulated patient in Historial (shown as "Dades d'exemple").

Checks:

```bash
npx tsc --noEmit
npx expo lint
npm run test:encryption
npm run test:voice
```

## Repository

| Folder | What is in it |
|---|---|
| [`mobile/`](mobile/) | The Expo app (React Native, TypeScript). Start with [`mobile/README.md`](mobile/README.md) |
| [`model/`](model/) | Training of the starting weights (Python) and a parity check with the app's TypeScript |
| [`docs/`](docs/) | Challenge brief in English, datasets, clinical background, hidden cost, model, wearables, voice, and the team's decisions ([index](docs/README.md)) |
| [`PropostaBitsEM.pdf`](PropostaBitsEM.pdf) | The official challenge brief (Catalan) |

## Team

Sami, Marc, Miquel and Guillem.
