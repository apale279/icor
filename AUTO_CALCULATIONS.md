# AUTO_CALCULATIONS.md
## Campi calcolati automaticamente dall'app — fonte di verità per Cursor

---

## REGOLE GENERALI OBBLIGATORIE

1. **L'app calcola, l'utente può sempre modificare.**
   Ogni campo in questo file viene pre-compilato automaticamente dall'app,
   ma il campo rimane editabile. L'utente può sovrascrivere il valore calcolato
   e il suo valore manuale viene salvato su Firestore senza essere mai
   sovrascritto dall'automazione.

2. **Gerarchia di priorità:**
   - Se il campo ha già un valore su Firestore → mostra quel valore (utente ha già modificato)
   - Se il campo è vuoto/null → calcola e pre-compila
   - Se l'utente modifica un campo pre-compilato → salva il valore manuale

3. **I calcoli non sovrascrivono mai un valore già salvato su Firestore.**
   Il calcolo avviene solo lato client, prima del salvataggio.
   Su Firestore viene sempre salvato il valore finale visibile nel campo.

4. **I campi DISPLAY (sezione B) non vengono mai salvati su Firestore.**
   Sono calcolati e mostrati in UI ma non fanno parte del documento Firestore.
   Non aggiungere questi campi agli oggetti salvati con setDoc/addDoc.

---

## SEZIONE A — CALCOLO SILENZIOSO
### Campi pre-compilati automaticamente, modificabili dall'utente

---

### A1 — PAZIENTE.age
```
CAMPO:     age (number)
DOVE:      documento /pazienti/{sdo}
FORMULA:   differenza in anni interi tra oggi e il campo dn
           age = Math.floor((oggi - new Date(dn)) / (365.25 * 24 * 60 * 60 * 1000))
TRIGGER:   - Ogni volta che si apre la scheda anagrafica del paziente
           - Se dn è vuoto o non valido: age rimane null
NOTA:      Non salvare age su Firestore se dn non è presente.
           Se l'utente inserisce manualmente age, salvare quel valore.
```

---

### A2 — PAZIENTE.bmi
```
CAMPO:     bmi (number)
DOVE:      documento /pazienti/{sdo}
FORMULA:   bmi = peso / ((altezza / 100) ** 2)
           Arrotondare a 1 decimale: Math.round(bmi * 10) / 10
TRIGGER:   - Quando peso o altezza vengono compilati nella sezione Anagrafica
           - Se uno dei due è assente o zero: bmi rimane null
NOTA:      Mostrare il valore calcolato nel campo con stile visivamente
           distinto (es. sfondo leggermente colorato) finché l'utente
           non lo modifica manualmente.
```

---

### A3 — PAZIENTE.anno
```
CAMPO:     anno (number)
DOVE:      documento /pazienti/{sdo}
FORMULA:   anno = new Date(data_ingresso_icu).getFullYear()
           Se data_ingresso_icu è vuota: usare data_ingresso_h
           Se entrambe vuote: anno rimane null
TRIGGER:   - Quando data_ingresso_icu o data_ingresso_h vengono compilate
           - Al salvataggio della sezione Anagrafica
```

---

### A4 — PAZIENTE.status
```
CAMPO:     status (string)
DOVE:      documento /pazienti/{sdo}
VALORI:    "ricoverato" | "dimesso" | "deceduto"
FORMULA:
  SE date_of_death è compilata (non vuota, non null)
    → status = "deceduto"
  ALTRIMENTI SE alive_icu = "Alive at discharge"
    → status = "dimesso"
  ALTRIMENTI
    → status = "ricoverato"
TRIGGER:   - Quando si salva la sezione Outcome
           - Aggiornare il documento radice /pazienti/{sdo} con il nuovo status
NOTA:      Questo aggiornamento è silenzioso — non mostrare toast.
           Avviene in background dopo il salvataggio dell'Outcome.
```

---

### A5 — PAZIENTE.n_run
```
CAMPO:     n_run (number)
DOVE:      documento /pazienti/{sdo}
FORMULA:   n_run = numero di documenti presenti in /pazienti/{sdo}/ecmo_run/
TRIGGER:   - Ogni volta che viene creato un nuovo run ECMO (saveEcmoRun)
           - Aggiornare il documento radice con updatePaziente(sdo, { n_run: count })
NOTA:      Usare getCollection(paths.ecmoRunCollection(sdo)) e contare i risultati.
```

---

### A6 — OUTCOME.days_icu
```
CAMPO:     days_icu (number)
DOVE:      documento /pazienti/{sdo}/outcome/{sdo}
FORMULA:   days_icu = Math.floor(
             (new Date(icu_discharge_date) - new Date(data_ingresso_icu))
             / (1000 * 60 * 60 * 24)
           )
TRIGGER:   - Quando icu_discharge_date viene compilata nella sezione Outcome
           - Richiede data_ingresso_icu da PAZIENTE (già caricato in getPazienteCompleto)
           - Se uno dei due valori è assente: days_icu rimane null
```

---

### A7 — OUTCOME.days_hosp
```
CAMPO:     days_hosp (number)
DOVE:      documento /pazienti/{sdo}/outcome/{sdo}
FORMULA:   days_hosp = Math.floor(
             (new Date(hosp_discharge_date) - new Date(data_ingresso_h))
             / (1000 * 60 * 60 * 24)
           )
TRIGGER:   - Quando hosp_discharge_date viene compilata nella sezione Outcome
           - Richiede data_ingresso_h da PAZIENTE
           - Se uno dei due valori è assente: days_hosp rimane null
```

---

### A8 — OUTCOME.tc_lt24h
```
CAMPO:     tc_lt24h (boolean)
DOVE:      documento /pazienti/{sdo}/outcome/{sdo}
FORMULA:   diffOre = (new Date(tc_data1) - new Date(data_ingresso_icu)) / (1000 * 60 * 60)
           tc_lt24h = diffOre < 24
TRIGGER:   - Quando tc_data1 viene compilata nella sezione Outcome
           - Richiede data_ingresso_icu da PAZIENTE
           - Se tc_data1 è assente: tc_lt24h rimane false (default)
NOTA:      Mostrare il valore calcolato nel campo con stile distinto.
           L'utente può cambiarlo manualmente se il calcolo non è corretto.
```

---

### A9 — OUTCOME.tc_lt48h
```
CAMPO:     tc_lt48h (boolean)
DOVE:      documento /pazienti/{sdo}/outcome/{sdo}
FORMULA:   diffOre = (new Date(tc_data1) - new Date(data_ingresso_icu)) / (1000 * 60 * 60)
           tc_lt48h = diffOre < 48
TRIGGER:   - Quando tc_data1 viene compilata nella sezione Outcome
           - Richiede data_ingresso_icu da PAZIENTE
           - Calcolato insieme a tc_lt24h (stesso trigger)
```

---

### A10 — OUTCOME.alive_icu (suggerimento con conferma)
```
CAMPO:     alive_icu (string)
DOVE:      documento /pazienti/{sdo}/outcome/{sdo}
FORMULA:
  SE date_of_death è compilata
     AND (icu_discharge_date è vuota
          OR new Date(date_of_death) <= new Date(icu_discharge_date))
    → valore suggerito = "Dead at discharge"
  ALTRIMENTI SE icu_discharge_date è compilata
    → valore suggerito = "Alive at discharge"
TRIGGER:   - Quando date_of_death o icu_discharge_date vengono compilate
COMPORTAMENTO UI:
  A differenza degli altri campi silenziosi, questo mostra un banner
  discreto sotto il campo con testo:
  "Valore suggerito in base alle date: [valore]. Confermi?"
  con pulsanti [Usa questo valore] [Inserisci manualmente]
  Se l'utente clicca "Usa questo valore" → pre-compila il campo.
  Se clicca "Inserisci manualmente" → il campo rimane vuoto e modificabile.
```

---

### A11 — ECMO_RUN.ecpr_flag (auto-sync)
```
CAMPO:     ecpr_flag (boolean)
DOVE:      documento /pazienti/{sdo}/ecmo_run/{runId}
FORMULA:   ecpr_flag = valore di ARRESTO_CARDIACO.ecpr
TRIGGER:   - Quando viene creato un nuovo run ECMO con saveEcmoRun()
           - Se ARRESTO_CARDIACO.ecpr = true → il run viene creato con ecpr_flag = true
           - Se il paziente non ha ARRESTO_CARDIACO → ecpr_flag = false
IMPLEMENTAZIONE:
  In saveEcmoRun(sdo, runN, data):
    1. Leggere ARRESTO_CARDIACO con getDoc(paths.arrestoCardiaco(sdo))
    2. Se esiste e .ecpr === true → aggiungere ecpr_flag: true ai dati del run
    3. Se non esiste o .ecpr !== true → ecpr_flag: false
  Questo sync avviene silenziosamente, senza toast e senza input utente.
NOTA:      L'utente può comunque modificare ecpr_flag manualmente
           nella sezione ECMO Run dopo la creazione.
```

---

## SEZIONE B — DISPLAY CALCOLATO
### Valori mostrati in UI ma NON salvati su Firestore

---

### B1 — Età del paziente (display nella topbar)
```
MOSTRA IN:  Topbar del paziente, accanto a nome e SDO
FORMULA:    Stesso calcolo di A1 (age)
FORMATO:    "63 anni"
NOTA:       Se age è già salvato su Firestore usa quello.
            Altrimenti calcola da dn al volo.
            Non salvare questo valore — è già gestito da A1.
```

---

### B2 — Durata run ECMO
```
MOSTRA IN:  Pill del selettore run ECMO, accanto al numero run
            Esempio: "Run 1  ·  4g 14h"  oppure  "Run 1  ·  in corso"
FORMULA:
  SE end_date e end_time sono presenti:
    durata = (new Date(end_date + 'T' + end_time)) -
             (new Date(start_date + 'T' + start_time))
    giorni = Math.floor(durata / (1000*60*60*24))
    ore    = Math.floor((durata % (1000*60*60*24)) / (1000*60*60))
    mostrare: "{giorni}g {ore}h"
  SE end_date è assente:
    mostrare: "in corso"
NON SALVARE su Firestore.
```

---

### B3 — Durata CPR totale
```
MOSTRA IN:  Sezione Arresto Cardiaco, come riga di riepilogo
            sotto i campi no_flow e low_flow
FORMULA:    totale_cpr = (no_flow || 0) + (low_flow || 0)
FORMATO:    "Durata CPR totale: {totale_cpr} min"
            Se entrambi zero o null: non mostrare nulla
NON SALVARE su Firestore.
```

---

### B4 — Data EGA suggerita per timepoint
```
MOSTRA IN:  Campo ega_date nelle sezioni Ammissione, 6-12H, DAY1, DAY2, DAY3
            come placeholder o valore pre-compilato
FORMULA:
  data_base = data_ingresso_icu del paziente (già caricata)
  AMMISSIONE → data_base + 0 giorni  (stessa data ingresso)
  6-12H      → data_base + 0 giorni  (stessa data ingresso, ora diversa)
  DAY1       → data_base + 1 giorno
  DAY2       → data_base + 2 giorni
  DAY3       → data_base + 3 giorni
COMPORTAMENTO:
  - Se ega_date è già salvato su Firestore: mostrare quel valore
  - Se ega_date è vuoto: pre-compilare con la data suggerita
  - Il campo rimane editabile
  - Il valore suggerito viene salvato se l'utente non lo cambia
  (Questo è l'unico campo DISPLAY che può diventare SALVATO
   se l'utente non lo modifica prima di cliccare Salva)
```

---

### B5 — P/F ratio (display accanto ai campi pao2 e fio2)
```
MOSTRA IN:  Sezione valutazioni lab (tutti i timepoint),
            come etichetta accanto o sotto i campi pao2 e fio2
FORMULA:    pf_calcolato = pao2 / fio2
            Arrotondare a intero: Math.round(pf_calcolato)
FORMATO:    Piccolo badge colorato accanto al campo P/F:
            "= {valore}" in verde se > 300, giallo se 200-300, rosso se < 200
COMPORTAMENTO:
  - Aggiorna in tempo reale mentre l'utente digita pao2 e fio2
  - Se il campo pf è già compilato dall'utente: mostrare entrambi
    (il calcolato come riferimento, il salvato come valore del campo)
  - Se pf è vuoto: il valore calcolato viene pre-compilato nel campo
NON SALVARE il calcolato se l'utente ha già inserito un valore manuale in pf.
```

---

### B6 — VIS score (display accanto ai vasopressori)
```
MOSTRA IN:  Sezione Cardiologia, come riga di riepilogo
            sotto i campi delle dosi vasopressori
FORMULA:    vis = dose_dopamina
                + dose_dobutamina
                + (dose_adrenalina * 100)
                + (dose_noradren * 100)
                + (dose_vasopressina * 10000)
            Usare 0 per i campi vuoti/null
FORMATO:    "VIS calcolato: {valore}"
            Colorazione: verde < 10, giallo 10-40, rosso > 40
COMPORTAMENTO:
  - Aggiorna in tempo reale
  - Se il campo vis è già compilato dall'utente: mostrare entrambi
    (calcolato come riferimento, manuale come valore del campo)
  - Se vis è vuoto: pre-compilare con il valore calcolato
```

---

### B7 — PAM (display accanto a PAS e PAD)
```
MOSTRA IN:  Sezione PRE_ECLS e ASSESSMENT_24H,
            come badge accanto al campo pam
FORMULA:    pam_calcolato = Math.round((pas + 2 * pad) / 3)
FORMATO:    "= {valore} mmHg"
COMPORTAMENTO:
  - Aggiorna in tempo reale mentre l'utente digita pas e pad
  - Se pam è già compilato: mostrare calcolato come riferimento
  - Se pam è vuoto: pre-compilare con il valore calcolato
```

---

## SEZIONE C — INDICATORE VISIVO "CAMPO CALCOLATO"

Tutti i campi pre-compilati automaticamente (sezione A e B4)
devono mostrare un indicatore visivo che distingue il valore calcolato
da quello inserito manualmente dall'utente.

```
IMPLEMENTAZIONE SUGGERITA:
  - Campo pre-compilato automaticamente (non ancora modificato):
    bordo sinistro 3px color #4f86c6 (blu tenue)
    piccola icona "⚡" o "=" a sinistra della label
    tooltip al hover: "Valore calcolato automaticamente — puoi modificarlo"

  - Dopo che l'utente modifica il valore:
    bordo sinistro torna al default (#e2e0d8)
    icona sparisce
    il valore viene trattato come inserito manualmente

  - Implementare con un flag locale nello stato React:
    autoFilledFields: Set<string>
    Quando si pre-compila un campo: aggiungere il suo key al Set
    Quando l'utente modifica il campo: rimuoverlo dal Set
    Usare il Set per applicare lo stile condizionale
```

---

## RIEPILOGO IMPLEMENTAZIONE

### Dove implementare i calcoli

```
src/services/auto-calculations.js   ← NUOVO FILE da creare

Esportare queste funzioni:

calculateAge(dn)
  → number | null

calculateBmi(peso, altezza)
  → number | null

calculateAnno(data_ingresso_icu, data_ingresso_h)
  → number | null

calculateStatus(date_of_death, alive_icu)
  → "ricoverato" | "dimesso" | "deceduto"

calculateDaysIcu(data_ingresso_icu, icu_discharge_date)
  → number | null

calculateDaysHosp(data_ingresso_h, hosp_discharge_date)
  → number | null

calculateTcTiming(data_ingresso_icu, tc_data1)
  → { tc_lt24h: boolean, tc_lt48h: boolean } | null

suggestAliveIcu(date_of_death, icu_discharge_date)
  → "Alive at discharge" | "Dead at discharge" | null

calculateRunDuration(start_date, start_time, end_date, end_time)
  → { giorni: number, ore: number, inCorso: boolean }

calculateCprTotal(no_flow, low_flow)
  → number | null

suggestEgaDate(timepoint, data_ingresso_icu)
  → string | null   (formato ISO "YYYY-MM-DD")

calculatePF(pao2, fio2)
  → number | null

calculateAnionGap(na, cl, hco3)
  → number | null

calculateOsm(na, glu, urea)
  → number | null

calculatePam(pas, pad)
  → number | null

calculateVis(dopamina, dobutamina, adrenalina, noradren, vasopressina)
  → number | null
```

### Dove chiamare i calcoli in PatientDB.jsx

```
A1 age          → in loadSectionFormData() per sezione "anagrafica"
A2 bmi          → in onChange quando peso o altezza cambiano
A3 anno         → in onChange quando data_ingresso_icu o data_ingresso_h cambiano
A4 status       → in handleSave() dopo salvataggio sezione "outcome"
A5 n_run        → in saveEcmoRun() dopo creazione run
A6 days_icu     → in onChange quando icu_discharge_date cambia
A7 days_hosp    → in onChange quando hosp_discharge_date cambia
A8 tc_lt24h     → in onChange quando tc_data1 cambia
A9 tc_lt48h     → in onChange quando tc_data1 cambia (stesso trigger di A8)
A10 alive_icu   → in onChange quando date_of_death o icu_discharge_date cambiano
A11 ecpr_flag   → dentro saveEcmoRun() prima di chiamare Firestore

B2 durata run   → calcolato nel componente selettore run, non nel form
B3 durata CPR   → calcolato nel componente sezione Arresto, non nel form
B4 ega_date     → in loadSectionFormData() per sezioni ammissione/6-12h/day1/day2/day3
B5 P/F display  → in onChange quando pao2 o fio2 cambiano
B6 VIS display  → in onChange quando qualsiasi dose vasopressore cambia
B7 PAM display  → in onChange quando pas o pad cambiano
```
