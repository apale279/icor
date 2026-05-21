# SCHEMA DATABASE — INVESTIGATIO CORDIS
## Fonte: Nuovo_DB_ACC.xlsx + DB_VENOARTERIOSI_CARDIO.xlsx
## Verificato campo per campo contro i file originali.

---

## REGOLE ASSOLUTE PER CURSOR

1. **Non aggiungere nessun campo** non presente in questo file.
2. **Non rimuovere nessun campo** presente in questo file.
3. **Non rinominare nessun campo**. I nomi JavaScript sono esatti e definitivi.
4. **Non cambiare nessun tipo**. Se è `string` rimane `string`.
5. **Non cambiare la struttura Firestore**. I path sono esatti e definitivi.
6. **Typo corretti intenzionalmente**: `DOBUTAMIMNA` → `dose_dobutamina`, `OTA ARRIVO MSB` → `ora_arr_msb`. Non usare i nomi originali Excel.
7. Ogni campo con valore default `null` accetta `null` quando non compilato.

---

## STRUTTURA FIRESTORE — PATH ESATTI

```
/pazienti/{patientId}                                          ← documento radice PAZIENTE
/pazienti/{patientId}/anamnesi/{patientId}                           ← 1:1
/pazienti/{patientId}/arresto_cardiaco/{patientId}                   ← 1:1, solo se studio=ACC|ENTRAMBI
/pazienti/{patientId}/valutazione_ps/{patientId}                     ← 1:1, solo se studio=ACC|ENTRAMBI
/pazienti/{patientId}/valutazioni_lab/{autoId}                 ← 1:N, un doc per timepoint
/pazienti/{patientId}/valutazioni_vent/{autoId}                ← 1:N, un doc per timepoint
/pazienti/{patientId}/valutazioni_neuro/{autoId}               ← 1:N, un doc per timepoint
/pazienti/{patientId}/coronarografia/{autoId}                  ← 1:N, un doc per timepoint
/pazienti/{patientId}/infezioni/{autoId}                       ← 1:N
/pazienti/{patientId}/outcome/{patientId}                            ← 1:1
/pazienti/{patientId}/ecmo_run/{runId}                         ← 1:N, runId = {patient_id}_run_{n}
/pazienti/{patientId}/ecmo_run/{runId}/equipment/{autoId}      ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/cannule/{autoId}        ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/diagnosi/{runId}        ← 1:1 sotto run
/pazienti/{patientId}/ecmo_run/{runId}/ecls_care/{runId}       ← 1:1 sotto run
/pazienti/{patientId}/ecmo_run/{runId}/pre_ecls_support/{autoId} ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/pre_ecls/{runId}        ← 1:1 sotto run
/pazienti/{patientId}/ecmo_run/{runId}/assessment_24h/{runId}  ← 1:1 sotto run
/pazienti/{patientId}/ecmo_run/{runId}/cardiologia/{runId}     ← 1:1 sotto run
/pazienti/{patientId}/ecmo_run/{runId}/cath_lab/{autoId}       ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/chirurgia_cardiaca/{autoId} ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/procedure/{autoId}      ← 1:N sotto run
/pazienti/{patientId}/ecmo_run/{runId}/complicanze/{autoId}    ← 1:N sotto run
```

---

## VALORI TIMEPOINT — valori esatti ammessi

Il campo `timepoint` nelle collezioni `valutazioni_lab`, `valutazioni_vent`, `valutazioni_neuro`, `coronarografia` deve essere **esattamente** uno di questi valori stringa:

```
"AMMISSIONE"
"6-12H"
"DAY1"
"DAY2"
"DAY3"
"PRE-ECMO"
"24H-ECMO"
"ECPR-24H"
```

---

## COLLEZIONE 1 — PAZIENTE
**Path:** `/pazienti/{patientId}`
**Tipo:** documento radice, 1 per paziente

```javascript
{
  // Identificazione
  patient_id:           string,   // chiave Firestore, formato YYYY_NNN, generata automaticamente
  sdo:                  string,   // dato anagrafico — NON è più la chiave Firestore
  cognome:              string,
  nome:                 string,
  dn:                   string,   // data nascita formato ISO "YYYY-MM-DD"
  age:                  number,
  gender:               string,   // "M" | "F"
  anno:                 number,   // anno di ricovero

  // Dati clinici base
  peso:                 number,
  altezza:              number,
  bmi:                  number,

  // Studio e ECMO
  studio:               string,   // "ACC" | "ECMO" | "ENTRAMBI"
  ecpr:                 boolean,  // true se paziente ha avuto eCPR
  ecmo_lens:            string,
  numero_elso:          string,
  n_run:                number,   // numero di run ECMO totali

  // Accesso ospedaliero
  data_ingresso_h:      string,
  ora_ingresso_h:       string,
  data_ingresso_icu:    string,
  ora_ingresso_icu:     string,

  // Contatti
  tel:                  string,
  mail:                 string,

  // Gestione
  chi_ha_inserito:      string,
  verificato:           boolean,
  note:                 string,
  status:               string,   // "ricoverato" | "dimesso" | "deceduto"

  // Timestamps
  created_at:           timestamp,
  updated_at:           timestamp,
}
```

---

## COLLEZIONE 2 — ANAMNESI
**Path:** `/pazienti/{patientId}/anamnesi/{patientId}`
**Tipo:** 1:1

```javascript
{
  // Charlson Comorbidity Index — tutti boolean
  prior_mi:             boolean,
  chf:                  boolean,
  irc:                  boolean,
  peripheral_vasc:      boolean,
  cerebrovascular:      boolean,
  dementia:             boolean,
  copd:                 boolean,
  connective_tis:       boolean,
  peptic_dis:           boolean,
  liver_dis:            boolean,
  diabete:              boolean,
  hemiplegia:           boolean,
  solid_tumor:          boolean,
  leukemia:             boolean,
  linphoma:             boolean,
  aids:                 boolean,

  // Fragilità e stile di vita
  frailty:              string,   // "1 - Very Fit" ... "7 - Severely Frail"
  smoke:                string,   // "Mai fumato" | "Ex fumatore" | "Fumatore attivo"
  illicit_drug:         boolean,
  istruction:           string,
  employment:           string,
  employment_disc:      string,
  live_alone:           boolean,

  // Farmaci cronici — tutti boolean
  asa:                  boolean,
  p2y12:                boolean,
  betablock:            boolean,
  acei:                 boolean,
  arb:                  boolean,
  aed:                  boolean,
  immunosop:            boolean,

  // Campi ECPR_ANAMNESI (VA DB) — tutti string
  precip_cardiac:       string,
  ev_ant_cardiac:       string,
  ev_ant_noncardiac:    string,
  ev_ant_neuro:         string,
  ev_ant_toxic:         string,
  comorbid_cardiac:     string,
  comorbid_noncardiac:  string,
  comorbid_neuro:       string,
  comorbid_toxic:       string,
  comorbid_infect:      string,
  comorbid_other:       string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 3 — ARRESTO_CARDIACO
**Path:** `/pazienti/{patientId}/arresto_cardiaco/{patientId}`
**Tipo:** 1:1 — solo se `studio` = "ACC" o "ENTRAMBI"
**Fonte:** Pre-H (ACC DB) + ECPR ACC + ECPR INCANULAMENTO (VA DB)

```javascript
{
  // Dati evento (Pre-H)
  tipo:                 string,   // "OHCA" | "IHCA"
  acc_date:             string,
  acc_ora:              string,
  altri_arr_24h:        boolean,
  testimoniato:         boolean,
  acc_location:         string,
  location_ohca:        string,
  location_ihca:        string,
  citta:                string,
  indirizzo:            string,
  piano:                string,

  // Ritmi
  ritmo_msb:            string,
  ritmo_msa:            string,
  ritmo_finale:         string,

  // RCP
  bs_cpr:               boolean,
  lucas:                boolean,
  mce_mecc:             boolean,
  bystanders_cpr:       boolean,
  bystanders_pad:       boolean,
  no_flow:              number,
  low_flow:             number,
  rosc:                 boolean,
  rosc_intercorrenti:   boolean,

  // Tempi
  ems_on_scene:         string,
  ora_arr_msb:          string,   // NB: typo originale "OTA ARRIVO MSB" corretto
  arrivo_msa:           string,
  inizio_cpr:           string,
  arrivo_ps:            string,
  trasporto:            string,

  // Trattamenti
  iot:                  boolean,
  shock_dae:            boolean,
  shock_msa:            boolean,
  adrenalina_n:         number,
  amiodarone:           boolean,
  altro_farmaci:        string,
  ecpr:                 boolean,
  iabp:                 boolean,

  // ECPR INCANULAMENTO
  ora_inizio_incan:     string,
  ritmo_arrivo:         string,
  etco2:                number,
  map_val:              number,
  nirs:                 number,
  sign_of_life:         boolean,
  location_cannulation: string,
  ecmo_start_time:      string,
  rosc_pre_ecmo:        boolean,
  pulse_pre_ecmo:       boolean,
  first_ega_date:       string,
  first_ega_time:       string,
  ega_ph:               number,
  ega_po2:              number,
  ega_pco2:             number,
  ega_hco3:             number,
  ega_lac:              number,
  ega_be:               number,
  ega_hb:               number,
  ega_ht:               number,
  ega_o2hb:             number,
  ega_venosa:           boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 4 — VALUTAZIONE_PS
**Path:** `/pazienti/{patientId}/valutazione_ps/{patientId}`
**Tipo:** 1:1 — solo se `studio` = "ACC" o "ENTRAMBI"

```javascript
{
  causa_acc:            string,
  causa_acc_disc:       string,
  stemi:                boolean,
  nstemi:               boolean,
  cacg:                 boolean,
  esito_cacg:           string,
  pci:                  boolean,
  cch:                  boolean,
  iabp:                 boolean,
  ecmo_ps:              boolean,
  luogo_pos_ecmo:       string,

  // Laboratorio PS
  hb:                   number,
  lac:                  number,
  dimero:               number,
  fbg:                  number,
  inr:                  number,
  pttr:                 number,
  wbc:                  number,
  n_val:                number,
  l_val:                number,
  mono:                 number,
  plt:                  number,
  pcr:                  number,
  pct:                  number,
  crea:                 number,
  bili:                 number,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 5 — VALUTAZIONI_LAB
**Path:** `/pazienti/{patientId}/valutazioni_lab/{autoId}`
**Tipo:** 1:N — un documento per timepoint
**Fonte:** Ammissione + 6-12H + DAY1 + DAY2 + DAY3 (ACC) + PRE-ECLS + 24HRS ECLS (VA)

```javascript
{
  timepoint:            string,   // OBBLIGATORIO — vedi valori ammessi sopra
  run_id:               string,   // null se non in ECMO, altrimenti "{patient_id}_run_{n}"

  // EGA
  ega_date:             string,
  ega_time:             string,
  ph:                   number,
  pao2:                 number,
  paco2:                number,
  fio2:                 number,
  pf:                   number,
  hco3:                 number,
  be:                   number,
  so2:                  number,
  ht:                   number,
  hb:                   number,

  // Emoglobine (presenti in Ammissione e DAY1, null negli altri)
  fo2hb:                number,
  fcohb:                number,
  fmethb:               number,
  fhhb:                 number,
  o2hb:                 number,   // presente anche in PRE-ECLS e 24HRS ECLS

  // Elettroliti
  na:                   number,
  k:                    number,
  ca:                   number,
  cl:                   number,
  anion_gap:            number,
  osm:                  number,
  glu:                  number,

  // Metaboliti
  lac:                  number,

  // Coagulazione
  dimero:               number,
  fbg:                  number,
  inr:                  number,
  pttr:                 number,

  // Emocromo
  wbc:                  number,
  n_val:                number,
  l_val:                number,
  mono:                 number,
  plt:                  number,
  pcr:                  number,
  pct:                  number,

  // Funzione d'organo
  crea:                 number,
  urea:                 number,
  bili:                 number,

  // Solo DAY1
  cto2:                 number,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 6 — VALUTAZIONI_VENT
**Path:** `/pazienti/{patientId}/valutazioni_vent/{autoId}`
**Tipo:** 1:N — un documento per timepoint

```javascript
{
  timepoint:            string,   // OBBLIGATORIO
  run_id:               string,

  vent_date:            string,
  vent_time:            string,
  mod_vent:             string,
  vt:                   number,
  fr:                   number,
  peep:                 number,
  plat:                 number,
  picco:                number,
  crs:                  number,

  // Solo se in ECMO
  fio2_ecmo:            number,
  gas_flow_ecmo:        number,
  pmedie:               number,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 7 — VALUTAZIONI_NEURO
**Path:** `/pazienti/{patientId}/valutazioni_neuro/{autoId}`
**Tipo:** 1:N — un documento per timepoint

```javascript
{
  timepoint:            string,   // OBBLIGATORIO

  // Stato
  exitus:               boolean,
  saps2:                number,   // solo DAY1, null altrimenti

  // Parametri
  temp:                 number,
  dissedazione:         boolean,
  enolasi:              number,
  npi_dx:               number,
  npi_sx:               number,
  corneale:             string,   // "PRESENTE" | "ASSENTE" | "NON TEST."
  carenale:             string,   // "PRESENTE" | "ASSENTE" | "NON TEST."
  fmt:                  string,   // "PRESENTE" | "ASSENTE" | "NON ESEGUITO"
  n20:                  string,   // "PRESENTE" | "ASSENTE" | "NON ESEGUITO"

  // GCS
  gcs_e:                string,
  gcs_v:                string,
  gcs_m:                string,

  // ECPR 24H (solo timepoint "ECPR-24H", null altrimenti)
  eeg_continuo:         boolean,
  ct:                   boolean,
  rm:                   boolean,
  t_target:             string,
  t_ingresso:           number,
  t_max:                number,
  t_min:                number,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 8 — CORONAROGRAFIA
**Path:** `/pazienti/{patientId}/coronarografia/{autoId}`
**Tipo:** 1:N — un documento per timepoint
**Fonte:** presente in 6-12H, DAY1, DAY2, DAY3 (ACC DB)

```javascript
{
  timepoint:            string,   // OBBLIGATORIO
  cacg:                 boolean,
  esito_cacg:           string,
  pci:                  boolean,
  cch:                  boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 9 — INFEZIONI
**Path:** `/pazienti/{patientId}/infezioni/{autoId}`
**Tipo:** 1:N

```javascript
{
  run_id:               string,   // null se non legata a un run ECMO
  data_infezione:       string,
  timing_esatto:        string,
  sito:                 string,
  tipo_organismo:       string,
  organismo:            string,
  tipo_clinico:         string,   // "VAP"|"UTI"|"CRBS"|"CNS"|"SOFT TISSUE"|"ALTRO"
  mdr_pos:              boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 10 — OUTCOME
**Path:** `/pazienti/{patientId}/outcome/{patientId}`
**Tipo:** 1:1
**Fonte:** Outcome (ACC) + OUTCOME (VA)

```javascript
{
  // Dimissione ICU
  alive_icu:            string,   // "Alive at discharge" | "Dead at discharge"
  icu_discharge_date:   string,
  icu_discharge_time:   string,
  days_icu:             number,
  dimissione_icu_loc:   string,

  // Dimissione ospedaliera
  hosp_discharge_date:  string,
  hosp_discharge_time:  string,
  days_hosp:            number,
  dimissione_osp_loc:   string,

  // ECMO e ventilazione
  dimesso_in_ecmo:      boolean,
  estubato:             boolean,
  data_estubazione:     string,
  estubazione_esito:    string,
  discontinuation:      string,   // motivo stop ECMO

  // Neuroimaging
  tc_eseguita:          boolean,
  tc_lt24h:             boolean,
  tc_lt48h:             boolean,
  tc_data1:             string,
  tc_data2:             string,
  tc_esito:             string,
  rmn_eseguita:         boolean,
  rmn_data1:            string,
  rmn_esito:            string,
  nse_max:              number,

  // Prognostication
  death_pre_prog:       boolean,
  incomplete_prog:      boolean,
  death_after_prog:     boolean,

  // Decesso
  death_cause:          string,
  date_of_death:        string,
  ora_decesso:          string,
  brain_death:          boolean,
  sosp_cure:            boolean,
  altra_causa:          boolean,
  altro_causa_desc:     string,

  // Donazione
  donation:             boolean,
  donation_type:        string,
  donation_tessuti:     boolean,

  // Infezioni (ACC DB — flag aggregati)
  infections_flag:      boolean,
  vap:                  boolean,
  uti:                  boolean,
  crbs:                 boolean,
  cns_infect:           boolean,
  soft_tissue:          boolean,
  mdr_pos:              boolean,

  // CPC follow-up
  cpc_discharge:        string,
  cpc_1m:               string,
  cpc_3m:               string,
  cpc_6m:               string,
  cpc_12m:              string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 11 — ECMO_RUN
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}`
**Tipo:** 1:N — runId = `{patient_id}_run_{n}` es: "2025_001_run_1"

```javascript
{
  run_id:               string,   // es: "2025_001_run_1"
  run_n:                number,   // numero progressivo: 1, 2, 3...
  start_date:           string,
  start_time:           string,
  end_date:             string,
  end_time:             string,
  mode:                 string,   // "VA" | "VV" | "VAV" | "VVA" | "RVAD" | "LVAD"
  data_conv:            string,
  modo_conv:            string,
  ecpr_flag:            boolean,  // CRITICO: true se questo run è stato avviato per eCPR
  postcardiotomico:     boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 12 — ECMO_EQUIPMENT
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/equipment/{autoId}`
**Tipo:** 1:N sotto run

```javascript
{
  circuit_n:            number,
  start_date:           string,
  start_time:           string,
  end_date:             string,
  end_time:             string,
  heat_exch:            string,
  membran_lung:         string,
  pump:                 string,
  reason_change:        string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 13 — ECMO_CANNULE
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/cannule/{autoId}`
**Tipo:** 1:N sotto run

```javascript
{
  aim:                  string,   // "DRAINAGE" | "RETURN"
  vaso:                 string,
  fr:                   number,
  manufacturer:         string,
  cannula:              string,
  percutaneous:         boolean,
  pre_existing:         boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 14 — ECMO_DIAGNOSI
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/diagnosi/{runId}`
**Tipo:** 1:1 sotto run

```javascript
{
  diag1:                string,   // codice ICD + descrizione
  diag2:                string,
  diag3:                string,
  diag4:                string,
  aim:                  string,   // "ECPR" | "CARDIAC" | "PULMONARY" | altro

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 15 — ECLS_CARE
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/ecls_care/{runId}`
**Tipo:** 1:1 sotto run

```javascript
{
  unita_ass:            string,
  conn_so_cath:         boolean,
  enteral_feed:         boolean,
  start_feed:           string,
  mob_day7:             string,
  mob_max:              string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 16 — PRE_ECLS_SUPPORT
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/pre_ecls_support/{autoId}`
**Tipo:** 1:N sotto run — ogni farmaco/supporto è un documento separato
**Fonte:** PRE-ECLS SUPPORT (VA DB)

```javascript
{
  support:              string,   // es: "604 Norepinephrine", "709 Vasopressin"

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 17 — PRE_ECLS
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/pre_ecls/{runId}`
**Tipo:** 1:1 sotto run
**Fonte:** PRE-ECLS ASSESSMENT (VA DB)

```javascript
{
  // EGA pre-ECLS
  ega_date:             string,
  ega_time:             string,
  ph:                   number,
  po2:                  number,
  pco2:                 number,
  hco3:                 number,
  lac:                  number,
  be:                   number,
  hb:                   number,
  ht:                   number,
  o2hb:                 number,

  // Ventilazione pre-ECLS
  vent_date:            string,
  vent_time:            string,
  type_vent:            string,
  rr:                   number,
  peep:                 number,
  pmedie:               number,
  ppicco:               number,
  pplat:                number,
  tv:                   number,

  // Emodinamica pre-ECLS
  hemo_date:            string,
  hemo_time:            string,
  pas:                  number,
  pad:                  number,
  pam:                  number,
  svo2:                 number,
  co:                   number,
  ci:                   number,
  paop:                 number,
  paps:                 number,
  papd:                 number,
  papm:                 number,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 18 — ASSESSMENT_24H
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/assessment_24h/{runId}`
**Tipo:** 1:1 sotto run
**Fonte:** 24HRS ECLS ASSESSMENT (VA DB)

```javascript
{
  // EGA 24h ECLS
  ega_date:             string,
  ega_time:             string,
  ph:                   number,
  po2:                  number,
  pco2:                 number,
  hco3:                 number,
  lac:                  number,
  be:                   number,
  hb:                   number,
  ht:                   number,
  o2hb:                 number,
  fio2:                 number,   // presente solo in 24HRS, non in PRE-ECLS

  // Ventilazione 24h
  vent_date:            string,
  vent_time:            string,
  type_vent:            string,
  rr:                   number,
  peep:                 number,
  pmedie:               number,
  ppicco:               number,
  pplat:                number,
  tv:                   number,

  // Emodinamica 24h
  hemo_date:            string,
  hemo_time:            string,
  pas:                  number,
  pad:                  number,
  pam:                  number,
  svo2:                 number,
  co:                   number,
  ci:                   number,
  paop:                 number,
  paps:                 number,
  papd:                 number,
  papm:                 number,

  // Blood flow ECMO (solo 24HRS)
  bf_4hr:               number,
  bf_24hr:              number,
  unit:                 string,
  proc_ecls:            string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 19 — CARDIOLOGIA
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/cardiologia/{runId}`
**Tipo:** 1:1 sotto run
**Fonte:** CARDIAC (VA DB)

```javascript
{
  // Status emodinamico
  nyha_adm:             string,
  scai_adm:             string,
  scai_pre:             string,

  // Vasopressori pre-ECMO (dosi)
  dose_dopamina:        number,   // NB: Excel aveva typo "DOBUTAMIMNA" per dobutamina
  dose_dobutamina:      number,
  dose_adrenalina:      number,
  dose_vasopressina:    number,
  dose_noradren:        number,
  vis:                  number,

  // Coronarografia pre-ECMO
  cath_pre:             boolean,
  cath_data:            string,
  cath_time:            string,
  cath_aim:             string,
  lmca:                 string,
  lad:                  string,
  rca:                  string,
  cx:                   string,
  diagonal:             string,
  pda:                  string,

  // Evento precipitante e tipo cardiopatia
  ev_precipitante:      string,
  pulm_edema:           boolean,
  pulm_hypert:          boolean,
  pulm_embolis:         boolean,
  tamponade:            boolean,
  ima:                  boolean,
  low_co:               boolean,
  arrhytmia:            boolean,
  hypoxia:              boolean,
  card_isch:            boolean,
  card_nonisch:         boolean,
  tipo_card:            string,
  endocardite:          boolean,
  miocardite:           boolean,
  sconosciuta:          boolean,
  location:             string,
  ecls_cannulation:     string,

  // Unloading LV
  unloading_lv:         boolean,
  unloading_proc:       string,
  date_unloading:       string,
  time_unloading:       string,
  rationale_unload:     string,
  cardiac_surgery_flag: boolean,
  proc_cath_lab:        string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 20 — CATH_LAB
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/cath_lab/{autoId}`
**Tipo:** 1:N sotto run
**Fonte:** CATH DURING ECMO (VA DB)

```javascript
{
  cath_during:          boolean,
  cath_after:           boolean,
  data:                 string,
  time:                 string,
  aim:                  string,
  lmca:                 string,
  lad:                  string,
  rca:                  string,
  cx:                   string,
  diagonal:             string,
  pda:                  string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 21 — CHIRURGIA_CARDIACA
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/chirurgia_cardiaca/{autoId}`
**Tipo:** 1:N sotto run
**Fonte:** CARDIAC SURGERY PROCEDURES (VA DB)

```javascript
{
  proc:                 string,
  date:                 string,
  time:                 string,
  cpb:                  boolean,
  cpb_runs:             number,
  time_clamp:           number,
  time_cpb:             number,
  open_sternum:         boolean,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 22 — ECMO_PROCEDURE
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/procedure/{autoId}`
**Tipo:** 1:N sotto run
**Fonte:** PROCEDURES (VA DB)

```javascript
{
  procedura:            string,   // codice ELSO + descrizione
  data:                 string,
  ora:                  string,
  timing_esatto:        string,

  updated_at:           timestamp,
}
```

---

## COLLEZIONE 23 — ECMO_COMPLICANZE
**Path:** `/pazienti/{patientId}/ecmo_run/{runId}/complicanze/{autoId}`
**Tipo:** 1:N sotto run
**Fonte:** COMPLICANZE (VA DB)

```javascript
{
  complication:         string,   // codice ELSO + descrizione
  data:                 string,
  timing_esatto:        string,

  updated_at:           timestamp,
}
```

---

## RIEPILOGO CONTEGGIO CAMPI

| # | Collezione | Campi | Tipo |
|---|-----------|-------|------|
| 1 | PAZIENTE | 28 | radice |
| 2 | ANAMNESI | 42 | 1:1 |
| 3 | ARRESTO_CARDIACO | 60 | 1:1 |
| 4 | VALUTAZIONE_PS | 27 | 1:1 |
| 5 | VALUTAZIONI_LAB | 43 | 1:N timepoint |
| 6 | VALUTAZIONI_VENT | 15 | 1:N timepoint |
| 7 | VALUTAZIONI_NEURO | 23 | 1:N timepoint |
| 8 | CORONAROGRAFIA | 6 | 1:N timepoint |
| 9 | INFEZIONI | 9 | 1:N |
| 10 | OUTCOME | 50 | 1:1 |
| 11 | ECMO_RUN | 12 | 1:N |
| 12 | ECMO_EQUIPMENT | 10 | 1:N sotto run |
| 13 | ECMO_CANNULE | 8 | 1:N sotto run |
| 14 | ECMO_DIAGNOSI | 6 | 1:1 sotto run |
| 15 | ECLS_CARE | 7 | 1:1 sotto run |
| 16 | PRE_ECLS_SUPPORT | 2 | 1:N sotto run |
| 17 | PRE_ECLS | 33 | 1:1 sotto run |
| 18 | ASSESSMENT_24H | 38 | 1:1 sotto run |
| 19 | CARDIOLOGIA | 44 | 1:1 sotto run |
| 20 | CATH_LAB | 12 | 1:N sotto run |
| 21 | CHIRURGIA_CARDIACA | 9 | 1:N sotto run |
| 22 | ECMO_PROCEDURE | 5 | 1:N sotto run |
| 23 | ECMO_COMPLICANZE | 4 | 1:N sotto run |
| **TOTALE** | | **493** | |

---

## PATIENT ID — Identificatore anonimo

Formato: YYYY_NNN
  YYYY = anno di ricovero (4 cifre)
  NNN  = numero sequenziale dell'anno (3 cifre, zero-padding da 001)

Esempi: 2025_001, 2025_002, 2026_001

Regole:
- Il contatore riparte da 001 ogni anno
- Il patient_id non cambia mai dopo la creazione
- Il patient_id NON contiene informazioni cliniche (no studio, no diagnosi)
- La SDO rimane nel documento come campo anagrafico ma non è la chiave Firestore
- Il path Firestore è sempre /pazienti/{patient_id}

Contatore Firestore:
  Path: /counters/patients_{YYYY}
  Campo: last_n (number)
  Meccanismo: transaction atomica — impossibile generare duplicati

runId:
  Formato aggiornato: {patient_id}_run_{n}
  Esempio: 2025_001_run_1

---

## NOTE TECNICHE PER CURSOR

### Valori default per `createEmptyDocument()`
- `string` → `""`
- `number` → `null`
- `boolean` → `false`
- `timestamp` → `null`

### runId
Sempre costruito come: `${patient_id}_run_${run_n}` — es: `"2025_001_run_1"`

### Regola timepoint
I campi specifici di un solo timepoint (es. `saps2` solo DAY1, `cto2` solo DAY1, campi ECPR-24H solo ECPR-24H) vanno sempre salvati come `null` quando il timepoint non li prevede. **Non creare collection separate per ogni timepoint.**

### Regola studio
- Se `studio = "ACC"`: creare `arresto_cardiaco` e `valutazione_ps`. Non creare `ecmo_run`.
- Se `studio = "ECMO"`: creare `ecmo_run`. Non creare `arresto_cardiaco` né `valutazione_ps`.
- Se `studio = "ENTRAMBI"`: creare tutto.

### Regola ecpr
- Se `ecpr = true`: il run ECMO collegato ha `ecpr_flag = true`.
- I campi ECPR_INCANULAMENTO sono dentro `arresto_cardiaco`, non in una collection separata.
