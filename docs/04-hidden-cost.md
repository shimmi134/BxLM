# The hidden cost (*cost ocult*): R4 background

Goal from the proposal: turn **expenses + benefit application date + resolution date** into **one number**, the
out-of-pocket cost borne before the aid arrives. It should be **per person** and **aggregable** for public policy.

## 1. How the Spanish/Catalan dependency process works (simplified)
1. **Application** (*sol·licitud*) for recognition of dependency (Llei 39/2006, the "Ley de Dependencia"). In Catalonia this
   goes through social services. Procedure: <https://tramits.gencat.cat/ca/tramits/tramits-temes/Reconeixement-de-la-situacio-de-dependencia>
2. **Assessment and grade resolution:** Grade I (moderate), II (severe), III (great dependency). Since 2026 Catalonia also has **III+** (extreme).
3. **PIA** (*Programa Individual d'Atenció*): decides *which* benefit, e.g. a service, a cash benefit for a non-professional
   (family) carer, a cash benefit linked to a service, or personal assistance.
4. **Benefit paid** (sometimes with arrears).
- The legal maximum is **180 days** from application to resolution. In Catalonia the average was **261 days** (proposal, citing the Observatorio, Oct 2026).
  The national average *management time* was **349 days** in Oct 2025 (SAAD panel). ⚠️ Definitions differ: IMSERSO separates
  *application → grade* from *application → benefit*. Say which one you use.
- **Pla CURA** (2026): target of 60 days. A provisional **€200/month** for grade III while waiting, which can't be combined with other dependency benefits ⚠️ (press).

## 2. Figures to calibrate a calculator (cite them; don't invent)
### From the proposal
- MS annual cost per person, Spain: **€10,486 (EDSS < 3) to €27,217 (EDSS > 6)**. Total **€1,400 M/yr**. **44%** of informal carers are family.
  (Ministerio de Sanidad 2025, *Documento de Consenso EM 2024*.)
- Families pay **€7,000–18,000/yr** depending on the phase (Sociedad Española de Neurología, Dec 2025).
- ALS 24-hour care: **€14,000–15,000/month**. State cap €9,859/month. Catalan top-up of up to €4,929.5/month for ~200 people in grade III+ (Decret llei 1/2026).
- Expense categories on slide 5: **physiotherapy and supervised training · transport · home adaptations and material · informal care hours**.

### From the cost-of-illness literature (Spain) ⚠️ numbers from abstracts; check before slides
| Study | Key numbers |
|---|---|
| Kobelt et al. 2006, European study, Spanish arm (n = 1,848) | Informal care rises from ~**€593/yr at EDSS 0–1** to ~**€34,228/yr at EDSS 8–9** |
| Gubieras et al. 2006, Baix Llobregat (Catalonia) | Mean **€24,272**/patient/yr, from €14,327 (EDSS 0) to €52,841 (EDSS > 7.5) |
| Sicras-Mainar et al. 2017, Asturias + Catalonia (EHR) | Mean **€30,050**/patient/yr. EDSS and time since diagnosis predict cost |
| García-Domínguez et al. 2019, low disability | Large indirect and informal care costs **even with low disability** |
| Oreja-Guevara et al. 2025, DISCOVER (SPMS) | ~**€41,500**/patient/yr, more than half indirect (~€21,400) |

### Valuing informal care hours
- The standard in Spain is the **replacement (proxy-good) cost method**: hours × the hourly wage of a professional carer.
  Alternatives are opportunity cost (the carer's lost wage) and contingent valuation/willingness to pay, which gives much lower values (CUIDARSE study).
- Example hourly rates used in Spanish studies: **€7.67/h to €12.71/h** (stroke informal care study, 2008 prices).
  ⇒ Make the hourly rate an **explicit, editable parameter** with a cited default, and update it to current wages (e.g. the reference salary for home-care workers) ⚠️.

## 3. Metric design notes (no code yet)
- **Core metric:** `OOP_before_aid = Σ expenses between the application date and the resolution date (or today, if still waiting)`.
  It can be split by category, including **informal care hours × hourly rate** as an *imputed* cost shown separately from cash spent.
- **Companion metrics:** days waited vs 180 (legal) and vs 60 (Pla CURA target). Cost per day of delay. Share of household income (optional, sensitive).
- **Aggregation for policy:** median and percentiles of OOP by grade, disease (MS/ALS) and region, all **anonymised** and **opt-in** (granular consent).
- **Retroactive payments:** some benefits pay arrears after resolution. Decide whether the metric is "cash-flow burden while waiting" (recommended:
  that is what families feel) or "net of arrears".
- **Effortless capture:** a photo of the receipt, a recurring expense set once (e.g. a weekly physio session), and quick-add categories.
  The informal care log can be "same as usual", toggled once per week.
- **Who uses it:** families (calculator), patient associations such as FEM, and policy makers (aggregates), plus a clinical summary if useful.

## Sources
- Kobelt 2006: <https://link.springer.com/doi/10.1007/s10198-006-0381-y>
- Gubieras 2006 (Baix Llobregat): <https://pmc.ncbi.nlm.nih.gov/articles/PMC1635420>
- Sicras-Mainar 2017: <https://link.springer.com/doi/10.1186/s12913-017-2807-x>
- García-Domínguez 2019: <https://pmc.ncbi.nlm.nih.gov/articles/PMC6528334>
- Oreja-Guevara 2025 (DISCOVER): <https://diposit.ub.edu/dspace/bitstream/2445/221673/1/s12913-025-12592-1.pdf>
- Informal care valuation, stroke (Spain): <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4234016/> · CUIDARSE: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6529156/> · Alzheimer 2021 update: <https://link.springer.com/article/10.1007/s10198-024-01713-y>
- IMSERSO SAAD indicators: <https://imserso.es/documents/20123/11151730/estsisaad_evolucion_20260630.pdf/e54bdcdf-54f9-0573-1422-a12085382afb>
- Catalonia waiting-list coverage: <https://www.3cat.cat/3catinfo/el-tap-de-la-dependencia-quasi-60000-persones-esperen-la-valoracio-a-catalunya/noticia/3365025/> · <https://www.eldebate.com/economia/20260721/cataluna-concentra-casi-tercio-lista-espera-dependencia-espana-82000-personas-aun-limbo_441482.html>
