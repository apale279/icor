import { useState } from "react";

// ─── MOCK DATA ────────────────────────────────────────────────────────────────
const MOCK_PATIENTS = [
  { id:"2125001984", cognome:"Lambrughi", nome:"Marco", dn:"13/08/1961", age:63, gender:"M",
    studio:"ENTRAMBI", ecpr:true, admissionDate:"16/01/2025", lastUpdate:"DAY 3", status:"ricoverato",
    ecmoRuns:1,
    sections:{ anagrafica:true, anamnesi:true, arresto:true, ps:true, ammissione:true,
               "6-12h":true, day1:true, day2:true, day3:false, ecmo_run:true, ecmo_equipment:false,
               ecmo_cannule:false, ecmo_diagnosi:false, ecmo_care:false, pre_ecls:false,
               "24h_ecls":false, cardiologia:false, cath_lab:false, chir_cardiaca:false,
               ecpr_anamnesi:true, ecpr_acc:true, ecpr_incan:false, ecpr_24h:false, outcome:false } },
  { id:"2125002416", cognome:"Corradone", nome:"Simone", dn:"05/08/1982", age:42, gender:"M",
    studio:"ACC", ecpr:false, admissionDate:"18/01/2025", lastUpdate:"DAY 2", status:"ricoverato",
    ecmoRuns:0,
    sections:{ anagrafica:true, anamnesi:true, arresto:true, ps:true, ammissione:true,
               "6-12h":true, day1:true, day2:false, day3:false, ecmo_run:false, ecmo_equipment:false,
               ecmo_cannule:false, ecmo_diagnosi:false, ecmo_care:false, pre_ecls:false,
               "24h_ecls":false, cardiologia:false, cath_lab:false, chir_cardiaca:false,
               ecpr_anamnesi:false, ecpr_acc:false, ecpr_incan:false, ecpr_24h:false, outcome:false } },
  { id:"2124018611", cognome:"Curto", nome:"Roberto", dn:"22/05/1963", age:61, gender:"M",
    studio:"ECMO", ecpr:false, admissionDate:"01/01/2024", lastUpdate:"Outcome", status:"dimesso",
    ecmoRuns:1,
    sections:{ anagrafica:true, anamnesi:true, arresto:false, ps:false, ammissione:true,
               "6-12h":true, day1:true, day2:true, day3:true, ecmo_run:true, ecmo_equipment:true,
               ecmo_cannule:true, ecmo_diagnosi:true, ecmo_care:true, pre_ecls:true,
               "24h_ecls":true, cardiologia:true, cath_lab:false, chir_cardiaca:true,
               ecpr_anamnesi:false, ecpr_acc:false, ecpr_incan:false, ecpr_24h:false, outcome:true } },
  { id:"2123023299", cognome:"Beatrice", nome:"Gerardina", dn:"26/12/1952", age:71, gender:"F",
    studio:"ENTRAMBI", ecpr:true, admissionDate:"01/01/2024", lastUpdate:"Outcome", status:"deceduto",
    ecmoRuns:1,
    sections:{ anagrafica:true, anamnesi:true, arresto:true, ps:true, ammissione:true,
               "6-12h":true, day1:true, day2:true, day3:true, ecmo_run:true, ecmo_equipment:true,
               ecmo_cannule:true, ecmo_diagnosi:true, ecmo_care:true, pre_ecls:true,
               "24h_ecls":true, cardiologia:true, cath_lab:true, chir_cardiaca:false,
               ecpr_anamnesi:true, ecpr_acc:true, ecpr_incan:true, ecpr_24h:true, outcome:true } },
];

// ─── SECTION DEFINITIONS ──────────────────────────────────────────────────────
const ALL_SECTIONS = [
  // BASE
  { key:"anagrafica",    label:"Anagrafica",    group:"base",    icon:"👤" },
  { key:"anamnesi",      label:"Anamnesi",      group:"base",    icon:"📋" },
  // ARRESTO
  { key:"arresto",       label:"Pre-H / ACC",   group:"arresto", icon:"⚡", onlyStudy:["ACC","ENTRAMBI"] },
  { key:"ps",            label:"PS",            group:"arresto", icon:"🏥", onlyStudy:["ACC","ENTRAMBI"] },
  // ECPR specifico
  { key:"ecpr_anamnesi", label:"ECPR Anamnesi", group:"ecpr",    icon:"🧬", onlyEcpr:true },
  { key:"ecpr_acc",      label:"ECPR ACC",      group:"ecpr",    icon:"💥", onlyEcpr:true },
  { key:"ecpr_incan",    label:"ECPR Incann.",  group:"ecpr",    icon:"🔌", onlyEcpr:true },
  { key:"ecpr_24h",      label:"ECPR 24h",      group:"ecpr",    icon:"🕐", onlyEcpr:true },
  // TIMEPOINTS
  { key:"ammissione",    label:"Ammissione",    group:"time",    icon:"📊" },
  { key:"6-12h",         label:"6–12h",         group:"time",    icon:"📊" },
  { key:"day1",          label:"Day 1",         group:"time",    icon:"📊" },
  { key:"day2",          label:"Day 2",         group:"time",    icon:"📊" },
  { key:"day3",          label:"Day 3",         group:"time",    icon:"📊" },
  // ECMO
  { key:"ecmo_run",      label:"ECMO Run",      group:"ecmo",    icon:"🔄", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"pre_ecls",      label:"Pre-ECLS",      group:"ecmo",    icon:"📈", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"24h_ecls",      label:"24h ECLS",      group:"ecmo",    icon:"📈", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"ecmo_equipment",label:"Equipment",     group:"ecmo",    icon:"🔧", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"ecmo_cannule",  label:"Cannule",       group:"ecmo",    icon:"🩺", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"ecmo_diagnosi", label:"Diagnosi ECMO", group:"ecmo",    icon:"📑", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"ecmo_care",     label:"ECLS Care",     group:"ecmo",    icon:"🏥", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"cardiologia",   label:"Cardiologia",   group:"ecmo",    icon:"❤️", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"cath_lab",      label:"Cath Lab",      group:"ecmo",    icon:"🫀", onlyStudy:["ECMO","ENTRAMBI"] },
  { key:"chir_cardiaca", label:"Chir. Card.",   group:"ecmo",    icon:"🔪", onlyStudy:["ECMO","ENTRAMBI"] },
  // OUTCOME
  { key:"outcome",       label:"Outcome",       group:"outcome", icon:"📊" },
];

const GROUP_LABELS = {
  base:    "Dati base",
  arresto: "Arresto cardiaco",
  ecpr:    "ECPR",
  time:    "Valutazioni seriali",
  ecmo:    "ECMO",
  outcome: "Outcome",
};

// ─── LAB BLOCK COMPLETO (riutilizzato in tutti i timepoint) ──────────────────
const LAB_EGA_FIELDS = [
  { key:"ega_date",  label:"Data EGA",     type:"date" },
  { key:"ega_time",  label:"Ora EGA",      type:"time" },
  { key:"ph",        label:"pH",           type:"number" },
  { key:"pao2",      label:"PaO2 (mmHg)",  type:"number" },
  { key:"paco2",     label:"PaCO2 (mmHg)", type:"number" },
  { key:"fio2",      label:"FiO2",         type:"number" },
  { key:"pf",        label:"P/F ratio",    type:"number" },
  { key:"hco3",      label:"HCO3",         type:"number" },
  { key:"be",        label:"BE",           type:"number" },
  { key:"so2",       label:"SO2 (%)",      type:"number" },
  { key:"ht",        label:"Ht (%)",       type:"number" },
  { key:"hb",        label:"HB (g/dL)",    type:"number" },
  { key:"fo2hb",     label:"FO2-HB",       type:"number" },
  { key:"fcohb",     label:"FCO-HB",       type:"number" },
  { key:"fmethb",    label:"FMET-HB",      type:"number" },
  { key:"fhhb",      label:"FH-HB",        type:"number" },
  { key:"na",        label:"Na (mEq/L)",   type:"number" },
  { key:"k",         label:"K (mEq/L)",    type:"number" },
  { key:"ca",        label:"Ca (mmol/L)",  type:"number" },
  { key:"cl",        label:"Cl (mEq/L)",   type:"number" },
  { key:"anion_gap", label:"Anion Gap",    type:"number" },
  { key:"osm",       label:"Osmolarità",   type:"number" },
  { key:"glu",       label:"Glicemia",     type:"number" },
  { key:"lac",       label:"Lattato (mmol/L)", type:"number" },
  { key:"dimero",    label:"D-Dimero",     type:"number" },
  { key:"fbg",       label:"Fibrinogeno",  type:"number" },
  { key:"inr",       label:"INR",          type:"number" },
  { key:"pttr",      label:"PTTr",         type:"number" },
  { key:"wbc",       label:"WBC (10³/μL)", type:"number" },
  { key:"n",         label:"Neutrofili (%)", type:"number" },
  { key:"l",         label:"Linfociti (%)", type:"number" },
  { key:"mono",      label:"Monociti (%)", type:"number" },
  { key:"plt",       label:"PLT (10³/μL)", type:"number" },
  { key:"pcr",       label:"PCR (mg/L)",   type:"number" },
  { key:"pct",       label:"PCT (ng/mL)",  type:"number" },
  { key:"crea",      label:"Creatinina (mg/dL)", type:"number" },
  { key:"urea",      label:"Urea (mg/dL)", type:"number" },
  { key:"bili",      label:"Bilirubina tot (mg/dL)", type:"number" },
];

const VENT_FIELDS = [
  { key:"vent_date",   label:"Data parametri",   type:"date" },
  { key:"vent_time",   label:"Ora parametri",    type:"time" },
  { key:"mod_vent",    label:"Modalità vent.",   type:"select", options:["VC","PC","PS","CPAP","HFNO","NIV","SPONTANEO"] },
  { key:"vt",          label:"VT (mL)",          type:"number" },
  { key:"fr",          label:"FR (atti/min)",    type:"number" },
  { key:"peep",        label:"PEEP (cmH2O)",     type:"number" },
  { key:"plat",        label:"Plateau (cmH2O)",  type:"number" },
  { key:"picco",       label:"Picco (cmH2O)",    type:"number" },
  { key:"crs",         label:"CRS (mL/cmH2O)",  type:"number" },
  { key:"fio2_ecmo",   label:"FiO2 ECMO",        type:"number" },
  { key:"gas_flow_ecmo",label:"Gas Flow ECMO (L/min)", type:"number" },
  { key:"pmedie",      label:"P medie (ECMO)",   type:"number" },
];

const NEURO_FIELDS = [
  { key:"temp",        label:"Temperatura (°C)", type:"number" },
  { key:"dissedazione",label:"Dissedazione",     type:"bool" },
  { key:"enolasi",     label:"NSE/Enolasi (ng/mL)", type:"number" },
  { key:"npi_dx",      label:"NPI destro (mm)",  type:"number" },
  { key:"npi_sx",      label:"NPI sinistro (mm)", type:"number" },
  { key:"corneale",    label:"Rifl. corneale",   type:"select", options:["PRESENTE","ASSENTE","NON TEST."] },
  { key:"carenale",    label:"Rifl. carenale",   type:"select", options:["PRESENTE","ASSENTE","NON TEST."] },
  { key:"fmt",         label:"FMT",              type:"select", options:["PRESENTE","ASSENTE","NON ESEGUITO"] },
  { key:"n20",         label:"N20 SSEP",         type:"select", options:["PRESENTE","ASSENTE","NON ESEGUITO"] },
  { key:"gcs_e",       label:"GCS – Occhi",      type:"select", options:["E1 – Nessuna","E2 – Al dolore","E3 – Al comando","E4 – Spontanea"] },
  { key:"gcs_v",       label:"GCS – Verbale",    type:"select", options:["V1 – Nessuna","V2 – Suoni","V3 – Parole","V4 – Confuso","V5 – Orientato"] },
  { key:"gcs_m",       label:"GCS – Motorio",    type:"select", options:["M1 – Nessuna","M2 – Estensione","M3 – Flessione","M4 – Retrazione","M5 – Localizza","M6 – Comandi"] },
];

const CACG_FIELDS = [
  { key:"cacg",        label:"CACG eseguita",    type:"bool" },
  { key:"esito_cacg",  label:"Esito CACG",       type:"text" },
  { key:"pci",         label:"PCI",              type:"bool" },
  { key:"cch",         label:"CCH",              type:"bool" },
];

const HEMO_FIELDS = [
  { key:"hemo_date",   label:"Data emodinamica", type:"date" },
  { key:"hemo_time",   label:"Ora emodinamica",  type:"time" },
  { key:"pas",         label:"PAS (mmHg)",       type:"number" },
  { key:"pad",         label:"PAD (mmHg)",       type:"number" },
  { key:"pam",         label:"PAM (mmHg)",       type:"number" },
  { key:"svo2",        label:"SVO2 (%)",         type:"number" },
  { key:"co",          label:"CO (L/min)",       type:"number" },
  { key:"ci",          label:"CI (L/min/m²)",    type:"number" },
  { key:"paop",        label:"PAOP (mmHg)",      type:"number" },
  { key:"paps",        label:"PAPs (mmHg)",      type:"number" },
  { key:"papd",        label:"PAPd (mmHg)",      type:"number" },
  { key:"papm",        label:"PAPm (mmHg)",      type:"number" },
];

// ─── FORM FIELDS PER SEZIONE ─────────────────────────────────────────────────
const SECTION_FORMS = {
  anagrafica: {
    title:"Anagrafica Paziente",
    subsections:[
      { title:"Identificazione", fields:[
        { key:"sdo",    label:"SDO",             type:"text" },
        { key:"cognome",label:"Cognome",          type:"text" },
        { key:"nome",   label:"Nome",             type:"text" },
        { key:"dn",     label:"Data di nascita",  type:"date" },
        { key:"age",    label:"Età (calcolata)",  type:"number" },
        { key:"gender", label:"Sesso",            type:"select", options:["M","F"] },
        { key:"anno",   label:"Anno ricovero",    type:"number" },
      ]},
      { title:"Dati clinici", fields:[
        { key:"peso",   label:"Peso (kg)",        type:"number" },
        { key:"altezza",label:"Altezza (cm)",     type:"number" },
        { key:"bmi",    label:"BMI",              type:"number" },
        { key:"studio", label:"Studio",           type:"select", options:["ACC","ECMO","ENTRAMBI"] },
        { key:"ecmo_lens",    label:"ECMO LENS",   type:"text" },
        { key:"numero_elso",  label:"N° ELSO",     type:"text" },
        { key:"n_run",        label:"N° Run ECMO", type:"number" },
      ]},
      { title:"Accesso / Contatti", fields:[
        { key:"data_ingresso_h",   label:"Data ingresso ospedale", type:"date" },
        { key:"ora_ingresso_h",    label:"Ora ingresso ospedale",  type:"time" },
        { key:"data_ingresso_icu", label:"Data ingresso ICU",      type:"date" },
        { key:"ora_ingresso_icu",  label:"Ora ingresso ICU",       type:"time" },
        { key:"tel",    label:"Telefono",         type:"text" },
        { key:"mail",   label:"Email",            type:"text" },
        { key:"chi_ha_inserito", label:"Inserito da", type:"text" },
        { key:"verificato",      label:"Verificato",  type:"bool" },
        { key:"note",   label:"Note",             type:"text" },
      ]},
    ]
  },

  anamnesi: {
    title:"Anamnesi & Comorbidità",
    subsections:[
      { title:"Charlson Comorbidity Index", fields:[
        { key:"prior_mi",        label:"Prior MI",                    type:"bool" },
        { key:"chf",             label:"CHF (Scompenso cardiaco)",    type:"bool" },
        { key:"irc",             label:"IRC (Insufficienza renale)",  type:"bool" },
        { key:"peripheral_vasc", label:"Vasculopatia periferica",     type:"bool" },
        { key:"cerebrovascular", label:"Malattia cerebrovascolare",   type:"bool" },
        { key:"dementia",        label:"Demenza",                     type:"bool" },
        { key:"copd",            label:"BPCO",                        type:"bool" },
        { key:"connective_tis",  label:"Malattia connettivo",         type:"bool" },
        { key:"peptic_dis",      label:"Ulcera peptica",              type:"bool" },
        { key:"liver_dis",       label:"Malattia epatica",            type:"bool" },
        { key:"diabete",         label:"Diabete",                     type:"bool" },
        { key:"hemiplegia",      label:"Emiplegia",                   type:"bool" },
        { key:"solid_tumor",     label:"Tumore solido",               type:"bool" },
        { key:"leukemia",        label:"Leucemia",                    type:"bool" },
        { key:"linphoma",        label:"Linfoma",                     type:"bool" },
        { key:"aids",            label:"AIDS",                        type:"bool" },
      ]},
      { title:"Fragilità & Stile di vita", fields:[
        { key:"frailty",         label:"Frailty Scale",               type:"select", options:["1 – Very Fit","2 – Fit","3 – Managing Well","4 – Vulnerable","5 – Mildly Frail","6 – Moderately Frail","7 – Severely Frail"] },
        { key:"smoke",           label:"Fumo",                        type:"select", options:["Mai fumato","Ex fumatore","Fumatore attivo"] },
        { key:"illicit_drug",    label:"Droghe illecite",             type:"bool" },
        { key:"istruction",      label:"Livello istruzione",          type:"select", options:["Nessuno","Elementare","Media","Superiore","Laurea"] },
        { key:"employment",      label:"Occupazione",                 type:"select", options:["Occupato","Disoccupato","Pensionato","Altro"] },
        { key:"employment_disc", label:"Occupazione (descrizione)",   type:"text" },
        { key:"live_alone",      label:"Vive solo",                   type:"bool" },
      ]},
      { title:"Farmaci cronici", fields:[
        { key:"asa",       label:"ASA",          type:"bool" },
        { key:"p2y12",     label:"P2Y12",        type:"bool" },
        { key:"betablock", label:"Betabloccante", type:"bool" },
        { key:"acei",      label:"ACEi",         type:"bool" },
        { key:"arb",       label:"ARB",          type:"bool" },
        { key:"aed",       label:"AED",          type:"bool" },
        { key:"immunosop", label:"Immunosoppressori", type:"bool" },
      ]},
      { title:"Anamnesi ECPR (eventi precedenti)", fields:[
        { key:"precip_cardiac",    label:"Precipitating event (cardiac)",      type:"text" },
        { key:"ev_ant_cardiac",    label:"Eventi antecedenti >4h (cardiac)",   type:"text" },
        { key:"ev_ant_noncardiac", label:"Eventi antecedenti >4h (non-cardiac)", type:"text" },
        { key:"ev_ant_neuro",      label:"Eventi antecedenti >4h (neuro)",     type:"text" },
        { key:"ev_ant_toxic",      label:"Eventi antecedenti >4h (toxic)",     type:"text" },
        { key:"comorbid_cardiac",  label:"Co-morbid (cardiac)",                type:"text" },
        { key:"comorbid_noncardiac",label:"Co-morbid (non-cardiac)",           type:"text" },
        { key:"comorbid_neuro",    label:"Co-morbid (neurological)",           type:"text" },
        { key:"comorbid_toxic",    label:"Co-morbid (toxic-metabolic)",        type:"text" },
        { key:"comorbid_infect",   label:"Co-morbid (infection)",              type:"text" },
        { key:"comorbid_other",    label:"Co-morbid (other)",                  type:"text" },
      ]},
    ]
  },

  arresto: {
    title:"Pre-Ospedaliero & Arresto Cardiaco",
    subsections:[
      { title:"Dati evento", fields:[
        { key:"tipo",       label:"Tipo arresto",   type:"select", options:["OHCA","IHCA"] },
        { key:"acc_date",   label:"Data arresto",   type:"date" },
        { key:"acc_ora",    label:"Ora arresto",    type:"time" },
        { key:"altri_arr",  label:"Altri arresti nelle 24h precedenti", type:"bool" },
        { key:"testimoniato",label:"Testimoniato",  type:"bool" },
        { key:"acc_location",label:"Luogo arresto", type:"select", options:["0 – Casa/Abitazione","1 – Luogo pubblico","2 – Ambulanza","3 – PS","4 – ICU","5 – Reparto","6 – Altro"] },
        { key:"location_ohca",label:"Location OHCA", type:"text" },
        { key:"location_ihca",label:"Location IHCA", type:"text" },
        { key:"citta",      label:"Città",          type:"text" },
        { key:"indirizzo",  label:"Indirizzo",      type:"text" },
        { key:"piano",      label:"Piano",          type:"text" },
      ]},
      { title:"Ritmo & RCP", fields:[
        { key:"ritmo_msb",   label:"Ritmo presentazione MSB", type:"select", options:["FV","TV senza polso","PEA","Asistolia","Ritmo organizzato","Sconosciuto"] },
        { key:"ritmo_msa",   label:"Ritmo presentazione MSA", type:"select", options:["FV","TV senza polso","PEA","Asistolia","Ritmo organizzato","Sconosciuto"] },
        { key:"ritmo_finale",label:"Ritmo finale",            type:"select", options:["FV","TV senza polso","PEA","Asistolia","Ritmo organizzato"] },
        { key:"bs_cpr",      label:"BS-CPR (bystander)",      type:"bool" },
        { key:"lucas",       label:"LUCAS",                   type:"bool" },
        { key:"mce_mecc",    label:"MCE meccanico",           type:"bool" },
        { key:"bystanders_pad",label:"Bystanders PAD",        type:"bool" },
        { key:"no_flow",     label:"No Flow (min)",           type:"number" },
        { key:"low_flow",    label:"Low Flow (min)",          type:"number" },
        { key:"rosc",        label:"ROSC",                    type:"bool" },
        { key:"rosc_intercorrenti",label:"ROSC intercorrenti",type:"bool" },
      ]},
      { title:"Tempi MSB/MSA", fields:[
        { key:"ems_on_scene",  label:"EMS on scene",        type:"time" },
        { key:"ora_arr_msb",   label:"Ora arrivo MSB",      type:"time" },
        { key:"arrivo_msa",    label:"Arrivo MSA",          type:"time" },
        { key:"inizio_cpr",    label:"Inizio CPR",          type:"time" },
        { key:"arrivo_ps",     label:"Arrivo in PS",        type:"time" },
        { key:"trasporto",     label:"Trasporto",           type:"select", options:["ALS","BLS","Elicottero","Privato","Altro"] },
      ]},
      { title:"Trattamenti MSB/MSA", fields:[
        { key:"iot",           label:"IOT",                 type:"bool" },
        { key:"shock_dae",     label:"Shock DAE",           type:"bool" },
        { key:"shock_msa",     label:"Shock MSA",           type:"bool" },
        { key:"adrenalina_n",  label:"Adrenalina (n. somm.)", type:"number" },
        { key:"amiodarone",    label:"Amiodarone",          type:"bool" },
        { key:"altro_farmaci", label:"Altro farmaci",       type:"text" },
        { key:"ecpr",          label:"eCPR (ECMO per arresto)", type:"bool" },
        { key:"iabp",          label:"IABP",                type:"bool" },
      ]},
    ]
  },

  ps: {
    title:"Pronto Soccorso",
    subsections:[
      { title:"Diagnosi & Interventistica", fields:[
        { key:"causa_acc",       label:"Causa arresto",      type:"select", options:["Cardiaca ischemica","Cardiaca non ischemica","Respiratoria","Neurologica","Tossica","Sconosciuta"] },
        { key:"causa_acc_disc",  label:"Causa (descrizione)",type:"text" },
        { key:"stemi",           label:"STEMI",              type:"bool" },
        { key:"nstemi",          label:"NSTEMI",             type:"bool" },
        { key:"cacg",            label:"CACG in PS",         type:"bool" },
        { key:"esito_cacg",      label:"Esito CACG",         type:"text" },
        { key:"pci",             label:"PCI",                type:"bool" },
        { key:"cch",             label:"CCH",                type:"bool" },
        { key:"iabp",            label:"IABP",               type:"bool" },
        { key:"ecmo_ps",         label:"ECMO in PS",         type:"bool" },
        { key:"luogo_pos_ecmo",  label:"Luogo posizionamento ECMO", type:"text" },
      ]},
      { title:"Laboratorio PS", fields:[
        { key:"hb",    label:"HB (g/dL)",         type:"number" },
        { key:"lac",   label:"Lattato (mmol/L)",  type:"number" },
        { key:"dimero",label:"D-Dimero",           type:"number" },
        { key:"fbg",   label:"Fibrinogeno",        type:"number" },
        { key:"inr",   label:"INR",                type:"number" },
        { key:"pttr",  label:"PTTr",               type:"number" },
        { key:"wbc",   label:"WBC (10³/μL)",       type:"number" },
        { key:"n",     label:"Neutrofili (%)",     type:"number" },
        { key:"l",     label:"Linfociti (%)",      type:"number" },
        { key:"mono",  label:"Monociti (%)",       type:"number" },
        { key:"plt",   label:"PLT (10³/μL)",       type:"number" },
        { key:"pcr",   label:"PCR (mg/L)",         type:"number" },
        { key:"pct",   label:"PCT (ng/mL)",        type:"number" },
        { key:"crea",  label:"Creatinina (mg/dL)", type:"number" },
        { key:"bili",  label:"Bilirubina (mg/dL)", type:"number" },
      ]},
    ]
  },

  ecpr_anamnesi: {
    title:"ECPR – Anamnesi Specifica",
    subsections:[
      { title:"Evento precipitante & comorbidità ECPR", fields:[
        { key:"precip_cardiac",     label:"Precipitating event (cardiac)",       type:"text" },
        { key:"ev_ant_cardiac",     label:"Ev. antecedenti >4h (cardiac)",       type:"text" },
        { key:"ev_ant_noncardiac",  label:"Ev. antecedenti >4h (non-cardiac)",   type:"text" },
        { key:"ev_ant_neuro",       label:"Ev. antecedenti >4h (neuro)",         type:"text" },
        { key:"ev_ant_toxic",       label:"Ev. antecedenti >4h (toxic)",         type:"text" },
        { key:"comorbid_cardiac",   label:"Co-morbid (cardiac)",                 type:"text" },
        { key:"comorbid_noncardiac",label:"Co-morbid (non-cardiac)",             type:"text" },
        { key:"comorbid_neuro",     label:"Co-morbid (neurological)",            type:"text" },
        { key:"comorbid_toxic",     label:"Co-morbid (toxic-metabolic)",         type:"text" },
        { key:"comorbid_infect",    label:"Co-morbid (infection)",               type:"text" },
        { key:"comorbid_other",     label:"Co-morbid (other)",                   type:"text" },
      ]}
    ]
  },

  ecpr_acc: {
    title:"ECPR – Dati Arresto Cardiaco (VA DB)",
    subsections:[
      { title:"Evento", fields:[
        { key:"tipo",          label:"Tipo",            type:"select", options:["OHCA","IHCA"] },
        { key:"altri_arr_24h", label:"Altri arresti 24h precedenti", type:"bool" },
        { key:"testimoniato",  label:"Testimoniato",    type:"bool" },
        { key:"location_ohca", label:"Location OHCA",   type:"text" },
        { key:"location_ihca", label:"Location IHCA",   type:"text" },
        { key:"ems_on_scene",  label:"EMS on scene",    type:"bool" },
        { key:"bystanders_cpr",label:"Bystanders CPR",  type:"bool" },
        { key:"bystanders_pad",label:"Bystanders PAD",  type:"bool" },
        { key:"citta",         label:"Città",           type:"text" },
        { key:"indirizzo",     label:"Indirizzo",       type:"text" },
        { key:"piano",         label:"Piano",           type:"text" },
        { key:"acc_date",      label:"Data ACC",        type:"date" },
        { key:"acc_ora",       label:"Ora ACC",         type:"time" },
      ]},
      { title:"Ritmi & Tempi", fields:[
        { key:"ora_arr_msb",    label:"Ora arrivo MSB",  type:"time" },
        { key:"arrivo_msa",     label:"Arrivo MSA",      type:"time" },
        { key:"inizio_cpr",     label:"Inizio CPR",      type:"time" },
        { key:"ritmo_msb",      label:"Ritmo MSB",       type:"text" },
        { key:"ritmo_msa",      label:"Ritmo MSA",       type:"text" },
        { key:"ritmo_finale",   label:"Ritmo finale",    type:"text" },
        { key:"iot",            label:"IOT",             type:"bool" },
        { key:"shock_dae",      label:"Shock DAE",       type:"bool" },
        { key:"shock_msa",      label:"Shock MSA",       type:"bool" },
        { key:"adrenalina",     label:"Adrenalina (n.somm.)", type:"number" },
        { key:"amiodarone",     label:"Amiodarone",      type:"bool" },
        { key:"altro_farmaci",  label:"Altro farmaci",   type:"text" },
        { key:"rosc_interc",    label:"ROSC intercorrenti", type:"bool" },
        { key:"mce_mecc",       label:"MCE meccanico",   type:"bool" },
        { key:"trasporto",      label:"Trasporto",       type:"text" },
        { key:"arrivo_ps",      label:"Arrivo in PS",    type:"time" },
      ]},
    ]
  },

  ecpr_incan: {
    title:"ECPR – Incanulamento",
    subsections:[
      { title:"Dati incanulamento", fields:[
        { key:"ora_inizio_incan",   label:"Ora inizio incanulamento", type:"time" },
        { key:"ritmo_arrivo",       label:"Ritmo all'arrivo",         type:"text" },
        { key:"etco2",              label:"ETCO2",                    type:"number" },
        { key:"map",                label:"MAP (mmHg)",               type:"number" },
        { key:"nirs",               label:"NIRS (%)",                 type:"number" },
        { key:"sign_of_life",       label:"Sign of Life",             type:"bool" },
        { key:"location_cannulation",label:"Location cannulazione",   type:"text" },
        { key:"ecmo_start_time",    label:"ECMO Start Time",          type:"time" },
        { key:"rosc_pre_ecmo",      label:"ROSC pre-ECMO",            type:"bool" },
        { key:"pulse_pre_ecmo",     label:"Polso pre-ECMO",           type:"bool" },
      ]},
      { title:"Prima EGA all'incanulamento", fields:[
        { key:"first_ega_date", label:"Data 1a EGA", type:"date" },
        { key:"first_ega_time", label:"Ora 1a EGA",  type:"time" },
        { key:"ph",    label:"pH",           type:"number" },
        { key:"po2",   label:"pO2 (mmHg)",   type:"number" },
        { key:"pco2",  label:"pCO2 (mmHg)",  type:"number" },
        { key:"hco3",  label:"HCO3",         type:"number" },
        { key:"lac",   label:"Lattato",      type:"number" },
        { key:"be",    label:"BE",           type:"number" },
        { key:"hb",    label:"Hb (g/dL)",    type:"number" },
        { key:"ht",    label:"HT (%)",       type:"number" },
        { key:"o2hb",  label:"O2Hb (%)",     type:"number" },
        { key:"ega_venosa",label:"EGA venosa", type:"bool" },
      ]},
    ]
  },

  ecpr_24h: {
    title:"ECPR – 24 ore",
    subsections:[
      { title:"Monitoraggio neurologico precoce", fields:[
        { key:"eeg_continuo", label:"EEG continuo",   type:"bool" },
        { key:"ct",           label:"CT eseguita",    type:"bool" },
        { key:"rm",           label:"RM eseguita",    type:"bool" },
        { key:"t_target",     label:"T target (°C)",  type:"text" },
        { key:"t_ingresso",   label:"T ingresso (°C)", type:"number" },
        { key:"t_max",        label:"T max (°C)",     type:"number" },
        { key:"t_min",        label:"T min (°C)",     type:"number" },
      ]},
    ]
  },

  ammissione: {
    title:"Valutazione all'Ammissione ICU",
    subsections:[
      { title:"Date / Ora", fields:[
        { key:"admission_date", label:"Data ammissione ICU", type:"date" },
        { key:"admission_time", label:"Ora ammissione ICU",  type:"time" },
      ]},
      { title:"EGA & Laboratorio", fields: LAB_EGA_FIELDS },
      { title:"Ventilazione", fields: VENT_FIELDS },
    ]
  },

  "6-12h": {
    title:"Valutazione 6–12 ore",
    subsections:[
      { title:"Stato", fields:[
        { key:"exitus", label:"Exitus in questa finestra", type:"bool" },
      ]},
      { title:"EGA & Laboratorio", fields: LAB_EGA_FIELDS },
      { title:"Ventilazione", fields: VENT_FIELDS },
      { title:"Neurologia", fields: NEURO_FIELDS },
      { title:"Coronarografia", fields: CACG_FIELDS },
    ]
  },

  day1: {
    title:"Day 1",
    subsections:[
      { title:"Stato", fields:[
        { key:"exitus",  label:"Exitus",       type:"bool" },
        { key:"saps2",   label:"SAPS-II score", type:"number" },
        { key:"cto2",    label:"cTO2",          type:"number" },
      ]},
      { title:"EGA & Laboratorio", fields: LAB_EGA_FIELDS },
      { title:"Ventilazione", fields: VENT_FIELDS },
      { title:"Neurologia", fields: NEURO_FIELDS },
      { title:"Coronarografia", fields: CACG_FIELDS },
    ]
  },

  day2: {
    title:"Day 2",
    subsections:[
      { title:"Stato", fields:[{ key:"exitus", label:"Exitus", type:"bool" }] },
      { title:"EGA & Laboratorio", fields: LAB_EGA_FIELDS },
      { title:"Ventilazione", fields: VENT_FIELDS },
      { title:"Neurologia", fields: NEURO_FIELDS },
      { title:"Coronarografia", fields: CACG_FIELDS },
    ]
  },

  day3: {
    title:"Day 3",
    subsections:[
      { title:"Stato", fields:[{ key:"exitus", label:"Exitus", type:"bool" }] },
      { title:"EGA & Laboratorio", fields: LAB_EGA_FIELDS },
      { title:"Ventilazione", fields: VENT_FIELDS },
      { title:"Neurologia", fields: NEURO_FIELDS },
      { title:"Coronarografia", fields: CACG_FIELDS },
    ]
  },

  ecmo_run: {
    title:"ECMO – Run",
    subsections:[
      { title:"Dati run", fields:[
        { key:"run_n",          label:"N° Run",             type:"number" },
        { key:"start_date",     label:"Data inizio",        type:"date" },
        { key:"start_time",     label:"Ora inizio",         type:"time" },
        { key:"end_date",       label:"Data fine",          type:"date" },
        { key:"end_time",       label:"Ora fine",           type:"time" },
        { key:"mode",           label:"Modalità",           type:"select", options:["VA","VV","VAV","VVA","RVAD","LVAD"] },
        { key:"data_conv",      label:"Data conversione",   type:"date" },
        { key:"modo_conv",      label:"Modo conversione",   type:"text" },
        { key:"ecpr_flag",      label:"Run per eCPR",       type:"bool" },
        { key:"postcardiotomico",label:"Post-cardiotomico", type:"bool" },
      ]},
    ]
  },

  pre_ecls: {
    title:"Pre-ECLS Assessment",
    subsections:[
      { title:"EGA pre-ECLS", fields:[
        { key:"ega_date", label:"Data EGA",  type:"date" },
        { key:"ega_time", label:"Ora EGA",   type:"time" },
        { key:"ph",  label:"pH",        type:"number" },
        { key:"po2", label:"pO2",       type:"number" },
        { key:"pco2",label:"pCO2",      type:"number" },
        { key:"hco3",label:"HCO3",      type:"number" },
        { key:"lac", label:"Lattato",   type:"number" },
        { key:"be",  label:"BE",        type:"number" },
        { key:"hb",  label:"Hb",        type:"number" },
        { key:"ht",  label:"HT",        type:"number" },
        { key:"o2hb",label:"O2Hb",      type:"number" },
      ]},
      { title:"Ventilazione pre-ECLS", fields:[
        { key:"vent_date",  label:"Data parametri",   type:"date" },
        { key:"vent_time",  label:"Ora parametri",    type:"time" },
        { key:"type_vent",  label:"Tipo ventilazione", type:"text" },
        { key:"rr",         label:"RR",               type:"number" },
        { key:"peep",       label:"PEEP",             type:"number" },
        { key:"pmedie",     label:"P medie",          type:"number" },
        { key:"ppicco",     label:"P picco",          type:"number" },
        { key:"pplat",      label:"P plateau",        type:"number" },
        { key:"tv",         label:"TV (mL)",          type:"number" },
      ]},
      { title:"Emodinamica pre-ECLS", fields: HEMO_FIELDS },
    ]
  },

  "24h_ecls": {
    title:"24h ECLS Assessment",
    subsections:[
      { title:"EGA 24h ECLS", fields:[
        { key:"ega_date", label:"Data EGA",  type:"date" },
        { key:"ega_time", label:"Ora EGA",   type:"time" },
        { key:"ph",  label:"pH",        type:"number" },
        { key:"po2", label:"pO2",       type:"number" },
        { key:"pco2",label:"pCO2",      type:"number" },
        { key:"hco3",label:"HCO3",      type:"number" },
        { key:"lac", label:"Lattato",   type:"number" },
        { key:"be",  label:"BE",        type:"number" },
        { key:"hb",  label:"Hb",        type:"number" },
        { key:"ht",  label:"HT",        type:"number" },
        { key:"o2hb",label:"O2Hb",      type:"number" },
        { key:"fio2",label:"FiO2",      type:"number" },
      ]},
      { title:"Ventilazione 24h", fields:[
        { key:"vent_date", label:"Data",    type:"date" },
        { key:"vent_time", label:"Ora",     type:"time" },
        { key:"type_vent", label:"Tipo",    type:"text" },
        { key:"rr",        label:"RR",      type:"number" },
        { key:"peep",      label:"PEEP",    type:"number" },
        { key:"pmedie",    label:"P medie", type:"number" },
        { key:"ppicco",    label:"P picco", type:"number" },
        { key:"pplat",     label:"P plateau",type:"number" },
        { key:"tv",        label:"TV (mL)", type:"number" },
      ]},
      { title:"Emodinamica 24h", fields:[
        ...HEMO_FIELDS,
        { key:"bf_4hr",  label:"BF – 4hr",   type:"number" },
        { key:"bf_24hr", label:"BF – 24hr",  type:"number" },
        { key:"unit",    label:"Unità BF",   type:"text" },
        { key:"proc_ecls",label:"Procedural ECLS", type:"text" },
      ]},
    ]
  },

  ecmo_equipment: {
    title:"ECMO – Equipment / Circuiti",
    subsections:[
      { title:"Circuito", fields:[
        { key:"circuit_n",    label:"N° circuito",       type:"number" },
        { key:"start_date",   label:"Data inizio",       type:"date" },
        { key:"start_time",   label:"Ora inizio",        type:"time" },
        { key:"end_date",     label:"Data fine",         type:"date" },
        { key:"end_time",     label:"Ora fine",          type:"time" },
        { key:"heat_exch",    label:"Heat exchanger",    type:"text" },
        { key:"membran_lung", label:"Membrana ossigenante", type:"text" },
        { key:"pump",         label:"Pompa",             type:"select", options:["PLS","HLS","CARDIOHELP","ROTAFLOW","CENTRIMAG","ALTRO"] },
        { key:"reason_change",label:"Motivo cambio",     type:"text" },
      ]},
    ]
  },

  ecmo_cannule: {
    title:"ECMO – Cannule",
    subsections:[
      { title:"Cannula drenaggio", fields:[
        { key:"aim_d",         label:"AIM",          type:"select", options:["DRAINAGE","RETURN"] },
        { key:"vaso_d",        label:"Vaso",         type:"text" },
        { key:"fr_d",          label:"Fr (gauge)",   type:"number" },
        { key:"manuf_d",       label:"Produttore",   type:"text" },
        { key:"cannula_d",     label:"Modello",      type:"text" },
        { key:"percutaneous_d",label:"Percutanea",   type:"bool" },
        { key:"preexisting_d", label:"Pre-esistente", type:"bool" },
      ]},
      { title:"Cannula ritorno", fields:[
        { key:"aim_r",         label:"AIM",          type:"select", options:["DRAINAGE","RETURN"] },
        { key:"vaso_r",        label:"Vaso",         type:"text" },
        { key:"fr_r",          label:"Fr (gauge)",   type:"number" },
        { key:"manuf_r",       label:"Produttore",   type:"text" },
        { key:"cannula_r",     label:"Modello",      type:"text" },
        { key:"percutaneous_r",label:"Percutanea",   type:"bool" },
        { key:"preexisting_r", label:"Pre-esistente", type:"bool" },
      ]},
    ]
  },

  ecmo_diagnosi: {
    title:"ECMO – Diagnosi",
    subsections:[
      { title:"Diagnosi ELSO", fields:[
        { key:"diag1",label:"Diagnosi principale (ICD)", type:"text" },
        { key:"diag2",label:"Diagnosi 2",               type:"text" },
        { key:"diag3",label:"Diagnosi 3",               type:"text" },
        { key:"diag4",label:"Diagnosi 4",               type:"text" },
        { key:"aim",  label:"AIM (ECPR / CARDIAC / …)", type:"text" },
      ]},
    ]
  },

  ecmo_care: {
    title:"ECLS Care",
    subsections:[
      { title:"Assistenza & mobilizzazione", fields:[
        { key:"unita_ass",     label:"Unità assistenza",      type:"select", options:["ADULT CARDIAC ICU","MEDICAL ICU","SURGICAL ICU","PEDIATRIC ICU","OR","ALTRO"] },
        { key:"conn_so_cath",  label:"Connessione SO/CathLab",type:"bool" },
        { key:"enteral_feed",  label:"Nutrizione enterale",   type:"bool" },
        { key:"start_feed",    label:"Data inizio nutrizione", type:"date" },
        { key:"mob_day7",      label:"Mobilizzazione Day7",   type:"select", options:["0 – Nessuna","1 – Sitting in bed","2 – Standing","3 – Walking","4 – Full mobility"] },
        { key:"mob_max",       label:"Mobilizzazione max",    type:"select", options:["0 – Nessuna","1 – Sitting in bed","2 – Standing","3 – Walking","4 – Full mobility"] },
      ]},
    ]
  },

  cardiologia: {
    title:"Cardiologia",
    subsections:[
      { title:"Status emodinamico", fields:[
        { key:"nyha_adm",    label:"NYHA all'ammissione",  type:"select", options:["I","II","III","IV"] },
        { key:"scai_adm",    label:"SCAI ammissione",      type:"select", options:["A – At risk","B – Beginning CS","C – Classic CS","D – Deteriorating","E – Extremis"] },
        { key:"scai_pre",    label:"SCAI pre-ECMO",        type:"select", options:["A – At risk","B – Beginning CS","C – Classic CS","D – Deteriorating","E – Extremis"] },
      ]},
      { title:"Vasopressori pre-ECMO (dose μg/kg/min)", fields:[
        { key:"dopamina",    label:"Dopamina",             type:"number" },
        { key:"dobutamina",  label:"Dobutamina",           type:"number" },
        { key:"adrenalina",  label:"Adrenalina",           type:"number" },
        { key:"vasopressina",label:"Vasopressina (UI/kg/min)", type:"number" },
        { key:"noradren",    label:"Noradrenalina",        type:"number" },
        { key:"vis",         label:"VIS score pre-ECMO",   type:"number" },
      ]},
      { title:"Coronarografia pre-ECMO", fields:[
        { key:"cath_pre",    label:"CACG pre-ECMO",        type:"bool" },
        { key:"cath_data",   label:"Data",                 type:"date" },
        { key:"cath_time",   label:"Ora",                  type:"time" },
        { key:"cath_aim",    label:"AIM",                  type:"text" },
        { key:"lmca",        label:"LMCA",                 type:"text" },
        { key:"lad",         label:"LAD",                  type:"text" },
        { key:"rca",         label:"RCA",                  type:"text" },
        { key:"cx",          label:"Cx",                   type:"text" },
        { key:"diagonal",    label:"Diagonal",             type:"text" },
        { key:"pda",         label:"PDA",                  type:"text" },
      ]},
      { title:"Tipo di cardiopatia", fields:[
        { key:"ev_precipitante",   label:"Evento precipitante",       type:"text" },
        { key:"pulm_edema",        label:"Edema polmonare",           type:"bool" },
        { key:"pulm_hypert",       label:"Ipertensione polmonare",    type:"bool" },
        { key:"pulm_embolis",      label:"Embolia polmonare",         type:"bool" },
        { key:"tamponade",         label:"Tamponamento",              type:"bool" },
        { key:"ima",               label:"IMA",                       type:"bool" },
        { key:"low_co",            label:"Low CO",                    type:"bool" },
        { key:"arrhytmia",         label:"Aritmia",                   type:"bool" },
        { key:"hypoxia",           label:"Ipossia",                   type:"bool" },
        { key:"card_isch",         label:"Cardiopatia ischemica",     type:"bool" },
        { key:"card_nonisch",      label:"Cardiopatia non-ischemica", type:"bool" },
        { key:"tipo_card",         label:"Tipo cardiopatia",          type:"text" },
        { key:"endocardite",       label:"Endocardite",               type:"bool" },
        { key:"miocardite",        label:"Miocardite",                type:"bool" },
        { key:"sconosciuta",       label:"Sconosciuta",               type:"bool" },
        { key:"location",          label:"Location",                  type:"text" },
        { key:"ecls_cannulation",  label:"ECLS cannulation type",     type:"text" },
      ]},
      { title:"Unloading LV", fields:[
        { key:"unloading_lv",      label:"Unloading LV",             type:"bool" },
        { key:"unloading_proc",    label:"Procedura",                 type:"text" },
        { key:"date_unloading",    label:"Data",                      type:"date" },
        { key:"time_unloading",    label:"Ora",                       type:"time" },
        { key:"rationale_unload",  label:"Rationale",                 type:"text" },
        { key:"cardiac_surgery_flag",label:"Chirurgia cardiaca",      type:"bool" },
        { key:"proc_cath_lab",     label:"Procedura Cath Lab",        type:"text" },
      ]},
    ]
  },

  cath_lab: {
    title:"Cath Lab durante/dopo ECMO",
    subsections:[
      { title:"Coronarografia", fields:[
        { key:"cath_during",  label:"Cath durante ECMO",  type:"bool" },
        { key:"cath_after",   label:"Cath dopo ECMO",     type:"bool" },
        { key:"data",         label:"Data",               type:"date" },
        { key:"time",         label:"Ora",                type:"time" },
        { key:"aim",          label:"AIM",                type:"select", options:["DIAGNOSTIC","PCI","ALTRO"] },
        { key:"lmca",         label:"LMCA",               type:"text" },
        { key:"lad",          label:"LAD",                type:"text" },
        { key:"rca",          label:"RCA",                type:"text" },
        { key:"cx",           label:"Cx",                 type:"text" },
        { key:"diagonal",     label:"Diagonal",           type:"text" },
        { key:"pda",          label:"PDA",                type:"text" },
      ]},
    ]
  },

  chir_cardiaca: {
    title:"Chirurgia Cardiaca",
    subsections:[
      { title:"Procedura chirurgica", fields:[
        { key:"proc",        label:"Procedura (codice/descrizione)", type:"text" },
        { key:"date",        label:"Data",                          type:"date" },
        { key:"time",        label:"Ora",                           type:"time" },
        { key:"cpb",         label:"CPB",                           type:"bool" },
        { key:"cpb_runs",    label:"CPB Runs",                      type:"number" },
        { key:"time_clamp",  label:"Time clamp (min)",              type:"number" },
        { key:"time_cpb",    label:"Time CPB (min)",                type:"number" },
        { key:"open_sternum",label:"Open sternum",                  type:"bool" },
      ]},
    ]
  },

  outcome: {
    title:"Outcome",
    subsections:[
      { title:"Dimissione ICU / Ospedale", fields:[
        { key:"alive_icu",         label:"Vivo alla dimissione ICU",    type:"select", options:["Alive at discharge","Dead at discharge"] },
        { key:"icu_discharge_date",label:"Data dimissione ICU",         type:"date" },
        { key:"icu_discharge_time",label:"Ora dimissione ICU",          type:"time" },
        { key:"days_icu",          label:"Giorni in ICU (calcolati)",   type:"number" },
        { key:"dimissione_icu_loc",label:"Destinazione dimissione ICU", type:"text" },
        { key:"hosp_discharge_date",label:"Data dimissione ospedaliera",type:"date" },
        { key:"hosp_discharge_time",label:"Ora dimissione ospedaliera", type:"time" },
        { key:"days_hosp",         label:"Giorni ricovero (calcolati)", type:"number" },
        { key:"dimissione_osp_loc",label:"Destinazione dimissione OSP", type:"text" },
        { key:"dimesso_in_ecmo",   label:"Dimesso in ECMO",             type:"bool" },
        { key:"estubato",          label:"Estubato",                    type:"bool" },
        { key:"data_estubazione",  label:"Data estubazione",            type:"date" },
        { key:"estubazione_esito", label:"Esito estubazione",           type:"text" },
        { key:"discontinuation",   label:"Discontinuation reason (ECMO)", type:"select", options:["0 – Unknown","1 – Expected Recovery","2 – Poor Prognosis → Death","3 – Procedural weaning","4 – Other"] },
      ]},
      { title:"Neuroimaging", fields:[
        { key:"tc_eseguita",    label:"TC cerebrale eseguita",    type:"bool" },
        { key:"tc_lt24h",       label:"Prima TC < 24h",           type:"bool" },
        { key:"tc_lt48h",       label:"Prima TC < 48h",           type:"bool" },
        { key:"tc_data1",       label:"Data prima TC",            type:"date" },
        { key:"tc_data2",       label:"Data seconda TC",          type:"date" },
        { key:"tc_esito",       label:"Esito TC",                 type:"text" },
        { key:"rmn_eseguita",   label:"RMN cerebrale eseguita",   type:"bool" },
        { key:"rmn_data1",      label:"Data prima RMN",           type:"date" },
        { key:"rmn_esito",      label:"Esito RMN",                type:"text" },
        { key:"nse_max",        label:"NSE max (ng/mL)",          type:"number" },
      ]},
      { title:"Prognostication & Decesso", fields:[
        { key:"death_pre_prog",    label:"Morte pre-prognostication",  type:"bool" },
        { key:"incomplete_prog",   label:"Prognostication incompleta", type:"bool" },
        { key:"death_after_prog",  label:"Morte post-prognostication", type:"bool" },
        { key:"death_cause",       label:"Causa morte",                type:"select", options:["1 – Cardiac","2 – Other cause","3 – Neurological","4 – Withdrawal","5 – Unknown"] },
        { key:"date_of_death",     label:"Data decesso",               type:"date" },
        { key:"ora_decesso",       label:"Ora decesso",                type:"time" },
        { key:"brain_death",       label:"Brain death",                type:"bool" },
        { key:"sosp_cure",         label:"Sospensione cure",           type:"bool" },
        { key:"altra_causa",       label:"Altra causa",                type:"bool" },
        { key:"altro_causa_desc",  label:"Descrizione altra causa",    type:"text" },
      ]},
      { title:"Donazione", fields:[
        { key:"donation",        label:"Donazione organi",         type:"bool" },
        { key:"donation_type",   label:"Tipo donazione organi",    type:"select", options:["DBD","cDCD – Maastricht 3","DCD – Maastricht 4","Altro"] },
        { key:"donation_tessuti",label:"Donazione tessuti",        type:"bool" },
      ]},
      { title:"Infezioni (ACC)", fields:[
        { key:"infections_flag", label:"Infezioni",       type:"bool" },
        { key:"vap",             label:"VAP",             type:"bool" },
        { key:"uti",             label:"UTI",             type:"bool" },
        { key:"crbs",            label:"CR-BS",           type:"bool" },
        { key:"cns_infect",      label:"CNS infection",   type:"bool" },
        { key:"soft_tissue",     label:"Soft tissue inf.",type:"bool" },
        { key:"mdr_pos",         label:"MDR positivo",    type:"bool" },
      ]},
      { title:"Outcome neurologico (CPC)", fields:[
        { key:"cpc_discharge", label:"CPC alla dimissione", type:"select", options:["1 – Good Cerebral Performance","2 – Moderate Disability","3 – Severe Disability","4 – Vegetative State","5 – Death"] },
        { key:"cpc_1m",  label:"CPC 1 mese",   type:"select", options:["1 – GCP","2 – Mod. Disab.","3 – Sev. Disab.","4 – Vegetative","5 – Death","Non valutato"] },
        { key:"cpc_3m",  label:"CPC 3 mesi",   type:"select", options:["1 – GCP","2 – Mod. Disab.","3 – Sev. Disab.","4 – Vegetative","5 – Death","Non valutato"] },
        { key:"cpc_6m",  label:"CPC 6 mesi",   type:"select", options:["1 – GCP","2 – Mod. Disab.","3 – Sev. Disab.","4 – Vegetative","5 – Death","Non valutato"] },
        { key:"cpc_12m", label:"CPC 12 mesi",  type:"select", options:["1 – GCP","2 – Mod. Disab.","3 – Sev. Disab.","4 – Vegetative","5 – Death","Non valutato"] },
      ]},
    ]
  },
};

// ─── STYLES ───────────────────────────────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#f5f4f0; --surface:#ffffff; --surface2:#f0efe9; --border:#e2e0d8;
    --border-strong:#c8c5bb; --text:#1a1916; --text-mid:#6b6860; --text-dim:#a09d97;
    --green:#2d6a4f; --green-bg:#eaf4ef; --red:#9b1c1c; --red-bg:#fdf2f2;
    --orange:#92400e; --orange-bg:#fffbeb; --blue:#1e3a8a; --blue-bg:#eff6ff;
    --ecmo:#5b21b6; --ecmo-bg:#f5f3ff; --ecpr:#9f1239; --ecpr-bg:#fff1f2;
  }
  body { font-family:'DM Sans',sans-serif; background:var(--bg); color:var(--text); }
  .app { display:flex; height:100vh; overflow:hidden; }

  /* SIDEBAR */
  .sidebar { width:300px; min-width:300px; background:var(--surface); border-right:1px solid var(--border); display:flex; flex-direction:column; overflow:hidden; }
  .sidebar-header { padding:20px 18px 14px; border-bottom:1px solid var(--border); }
  .sidebar-logo { font-family:'Syne',sans-serif; font-size:0.65rem; font-weight:800; letter-spacing:0.22em; text-transform:uppercase; color:var(--text-dim); margin-bottom:10px; }
  .sidebar-title { font-family:'Syne',sans-serif; font-size:1.2rem; font-weight:700; color:var(--text); }
  .sidebar-stats { display:flex; gap:14px; margin-top:10px; flex-wrap:wrap; }
  .stat-pill { font-size:0.68rem; font-weight:500; color:var(--text-mid); display:flex; align-items:center; gap:5px; }
  .stat-dot { width:6px; height:6px; border-radius:50%; }
  .sidebar-search { padding:10px 18px; border-bottom:1px solid var(--border); }
  .search-input { width:100%; padding:7px 11px; border:1px solid var(--border); border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.8rem; background:var(--surface2); color:var(--text); outline:none; transition:border-color 0.15s; }
  .search-input:focus { border-color:var(--border-strong); background:white; }
  .search-input::placeholder { color:var(--text-dim); }
  .patient-list { flex:1; overflow-y:auto; padding:6px 0; }
  .patient-list::-webkit-scrollbar { width:3px; }
  .patient-list::-webkit-scrollbar-thumb { background:var(--border); border-radius:4px; }
  .patient-item { padding:10px 18px; cursor:pointer; border-left:3px solid transparent; transition:all 0.12s; }
  .patient-item:hover { background:var(--surface2); }
  .patient-item.active { background:var(--surface2); border-left-color:var(--text); }
  .patient-name { font-family:'Syne',sans-serif; font-size:0.85rem; font-weight:700; color:var(--text); margin-bottom:4px; }
  .patient-meta { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .patient-age { font-size:0.68rem; color:var(--text-mid); }
  .badge { font-size:0.56rem; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; padding:2px 6px; border-radius:3px; white-space:nowrap; }
  .badge-acc { background:var(--blue-bg); color:var(--blue); }
  .badge-ecmo { background:var(--ecmo-bg); color:var(--ecmo); }
  .badge-both { background:#fff7ed; color:#c05621; }
  .badge-ecpr { background:var(--ecpr-bg); color:var(--ecpr); }
  .badge-alive { background:var(--green-bg); color:var(--green); }
  .badge-dead { background:var(--red-bg); color:var(--red); }
  .badge-rec { background:var(--orange-bg); color:var(--orange); }
  .prog-bar { margin-top:6px; display:flex; gap:2px; }
  .prog-dot { height:3px; border-radius:2px; flex:1; background:var(--border); }
  .prog-dot.done { background:var(--text); }
  .prog-dot.ecmo-done { background:var(--ecmo); }
  .prog-dot.ecpr-done { background:var(--ecpr); }
  .prog-dot.out-done { background:var(--green); }
  .add-btn { margin:10px 18px; padding:9px; background:var(--text); color:white; border:none; border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px; transition:opacity 0.15s; }
  .add-btn:hover { opacity:0.85; }

  /* MAIN */
  .main { flex:1; display:flex; flex-direction:column; overflow:hidden; }
  .topbar { padding:18px 28px 14px; border-bottom:1px solid var(--border); background:var(--surface); display:flex; align-items:flex-start; justify-content:space-between; }
  .pt-name { font-family:'Syne',sans-serif; font-size:1.45rem; font-weight:800; color:var(--text); }
  .pt-sub { font-size:0.74rem; color:var(--text-mid); margin-top:5px; display:flex; gap:10px; flex-wrap:wrap; }
  .header-badges { display:flex; gap:5px; margin-top:7px; flex-wrap:wrap; }
  .save-btn { padding:8px 18px; background:var(--text); color:white; border:none; border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.78rem; font-weight:500; cursor:pointer; transition:opacity 0.15s; white-space:nowrap; flex-shrink:0; }
  .save-btn:hover { opacity:0.8; }

  /* SECTION NAV — two rows */
  .section-nav-wrap { background:var(--surface); border-bottom:1px solid var(--border); }
  .section-group-row { display:flex; gap:0; padding:0 28px; overflow-x:auto; }
  .section-group-row::-webkit-scrollbar { display:none; }
  .group-label { font-size:0.58rem; letter-spacing:0.14em; text-transform:uppercase; color:var(--text-dim); padding:6px 14px 0; font-family:'Syne',sans-serif; white-space:nowrap; font-weight:700; border-right:1px solid var(--border); display:flex; align-items:flex-end; }
  .group-label:last-child { border-right:none; }
  .group-tabs { display:flex; }
  .section-tab { padding:9px 13px; font-size:0.74rem; font-weight:500; color:var(--text-dim); cursor:pointer; border-bottom:2px solid transparent; white-space:nowrap; transition:all 0.12s; display:flex; align-items:center; gap:5px; background:none; border-top:none; border-left:none; border-right:none; font-family:'DM Sans',sans-serif; }
  .section-tab:hover { color:var(--text); }
  .section-tab.active { color:var(--text); border-bottom-color:var(--text); }
  .section-tab.ecmo-tab.active { color:var(--ecmo); border-bottom-color:var(--ecmo); }
  .section-tab.ecpr-tab.active { color:var(--ecpr); border-bottom-color:var(--ecpr); }
  .section-tab.out-tab.active { color:var(--blue); border-bottom-color:var(--blue); }
  .tab-dot { width:5px; height:5px; border-radius:50%; background:var(--border); flex-shrink:0; }
  .tab-dot.filled { background:var(--green); }
  .tab-dot.ecmo-f { background:var(--ecmo); }
  .tab-dot.ecpr-f { background:var(--ecpr); }
  .tab-dot.out-f { background:var(--blue); }

  /* FORM */
  .form-area { flex:1; overflow-y:auto; padding:24px 28px 48px; background:var(--bg); }
  .form-area::-webkit-scrollbar { width:5px; }
  .form-area::-webkit-scrollbar-thumb { background:var(--border); border-radius:4px; }
  .sub-title { font-family:'Syne',sans-serif; font-size:0.78rem; font-weight:700; color:var(--text-mid); text-transform:uppercase; letter-spacing:0.1em; margin:20px 0 10px; display:flex; align-items:center; gap:10px; }
  .sub-title:first-child { margin-top:0; }
  .sub-line { flex:1; height:1px; background:var(--border); }
  .fields-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:10px; margin-bottom:4px; }
  .field-card { background:var(--surface); border:1px solid var(--border); border-radius:7px; padding:12px 14px; transition:border-color 0.12s; }
  .field-card:focus-within { border-color:var(--border-strong); }
  .field-label { font-size:0.66rem; font-weight:500; color:var(--text-mid); letter-spacing:0.04em; margin-bottom:5px; text-transform:uppercase; }
  .field-input { width:100%; border:none; outline:none; font-family:'DM Sans',sans-serif; font-size:0.85rem; color:var(--text); background:transparent; }
  .field-select { width:100%; border:none; outline:none; font-family:'DM Sans',sans-serif; font-size:0.85rem; color:var(--text); background:transparent; cursor:pointer; appearance:none; }
  .bool-toggle { display:flex; gap:6px; margin-top:2px; }
  .bool-btn { flex:1; padding:4px 0; border-radius:3px; border:1px solid var(--border); font-size:0.72rem; font-weight:500; cursor:pointer; transition:all 0.12s; font-family:'DM Sans',sans-serif; background:var(--surface2); color:var(--text-mid); }
  .bool-btn.yes.active { background:var(--green-bg); border-color:var(--green); color:var(--green); }
  .bool-btn.no.active { background:var(--red-bg); border-color:var(--red); color:var(--red); }

  /* EMPTY */
  .empty-state { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; color:var(--text-dim); gap:10px; }
  .empty-icon { font-size:2.2rem; opacity:0.25; }
  .empty-label { font-family:'Syne',sans-serif; font-size:0.95rem; font-weight:600; }
  .empty-sub { font-size:0.76rem; opacity:0.6; text-align:center; }

  /* MODAL */
  .modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.28); display:flex; align-items:center; justify-content:center; z-index:100; backdrop-filter:blur(2px); }
  .modal { background:var(--surface); border-radius:10px; padding:24px 28px; width:400px; box-shadow:0 20px 60px rgba(0,0,0,0.15); }
  .modal-title { font-family:'Syne',sans-serif; font-size:1rem; font-weight:700; margin-bottom:18px; }
  .modal-fields { display:flex; flex-direction:column; gap:10px; }
  .modal-field label { display:block; font-size:0.68rem; font-weight:500; color:var(--text-mid); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:3px; }
  .modal-field input, .modal-field select { width:100%; padding:8px 11px; border:1px solid var(--border); border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.83rem; color:var(--text); background:var(--surface2); outline:none; }
  .modal-field input:focus, .modal-field select:focus { border-color:var(--border-strong); background:white; }
  .modal-actions { display:flex; gap:8px; margin-top:20px; justify-content:flex-end; }
  .btn-cancel { padding:8px 16px; border:1px solid var(--border); border-radius:5px; background:transparent; font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; color:var(--text-mid); }
  .btn-confirm { padding:8px 16px; border:none; border-radius:5px; background:var(--text); color:white; font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; }
  .toast { position:fixed; bottom:20px; right:20px; background:var(--text); color:white; padding:9px 16px; border-radius:7px; font-size:0.78rem; font-weight:500; font-family:'DM Sans',sans-serif; box-shadow:0 4px 20px rgba(0,0,0,0.18); animation:slideUp 0.2s ease; z-index:200; }
  @keyframes slideUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
`;

// ─── COMPONENTS ───────────────────────────────────────────────────────────────
function StudioBadge({ studio }) {
  if (studio==="ACC")      return <span className="badge badge-acc">ACC</span>;
  if (studio==="ECMO")     return <span className="badge badge-ecmo">ECMO</span>;
  if (studio==="ENTRAMBI") return <span className="badge badge-both">ACC+ECMO</span>;
  return null;
}
function StatusBadge({ status }) {
  if (status==="ricoverato") return <span className="badge badge-rec">Ricoverato</span>;
  if (status==="dimesso")    return <span className="badge badge-alive">Dimesso</span>;
  if (status==="deceduto")   return <span className="badge badge-dead">Deceduto</span>;
  return null;
}

function BoolField({ value, onChange }) {
  return (
    <div className="bool-toggle">
      <button className={`bool-btn yes${value===true?" active":""}`} onClick={()=>onChange(value===true?null:true)}>Sì</button>
      <button className={`bool-btn no${value===false?" active":""}`} onClick={()=>onChange(value===false?null:false)}>No</button>
    </div>
  );
}

function SectionForm({ sectionKey, data, onChange }) {
  const cfg = SECTION_FORMS[sectionKey];
  if (!cfg) return <div style={{padding:20,color:"#999"}}>Sezione in costruzione.</div>;
  return (
    <div>
      {cfg.subsections.map(sub => (
        <div key={sub.title}>
          <div className="sub-title"><span>{sub.title}</span><div className="sub-line"/></div>
          <div className="fields-grid">
            {sub.fields.map(f => (
              <div className="field-card" key={f.key}>
                <div className="field-label">{f.label}</div>
                {f.type==="bool" && <BoolField value={data[f.key]??null} onChange={v=>onChange(f.key,v)} />}
                {f.type==="select" && (
                  <select className="field-select" value={data[f.key]??""} onChange={e=>onChange(f.key,e.target.value)}>
                    <option value="">— seleziona —</option>
                    {f.options.map(o=><option key={o} value={o}>{o}</option>)}
                  </select>
                )}
                {(f.type==="number"||f.type==="text"||f.type==="date"||f.type==="time") && (
                  <input className="field-input" type={f.type} step={f.type==="number"?"any":undefined}
                    placeholder={f.type==="number"?"—":""} value={data[f.key]??""} onChange={e=>onChange(f.key,e.target.value)} />
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function getVisibleSections(patient) {
  return ALL_SECTIONS.filter(s => {
    if (s.onlyStudy && !s.onlyStudy.includes(patient.studio)) return false;
    if (s.onlyEcpr && !patient.ecpr) return false;
    return true;
  });
}

function ProgressBar({ patient }) {
  const vis = getVisibleSections(patient);
  return (
    <div className="prog-bar">
      {vis.map(s => {
        const done = patient.sections[s.key];
        let cls = "prog-dot";
        if (done && s.group==="ecmo")    cls += " ecmo-done";
        else if (done && s.group==="ecpr")   cls += " ecpr-done";
        else if (done && s.group==="outcome") cls += " out-done";
        else if (done) cls += " done";
        return <div key={s.key} className={cls}/>;
      })}
    </div>
  );
}

// Group sections for nav display
function groupSections(visible) {
  const groups = {};
  visible.forEach(s => {
    if (!groups[s.group]) groups[s.group] = [];
    groups[s.group].push(s);
  });
  return groups;
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [patients, setPatients] = useState(MOCK_PATIENTS);
  const [selectedId, setSelectedId] = useState(null);
  const [activeSection, setActiveSection] = useState("anagrafica");
  const [formData, setFormData] = useState({});
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [toast, setToast] = useState(false);
  const [newPt, setNewPt] = useState({cognome:"",nome:"",dn:"",gender:"M",studio:"ACC",ecpr:false});

  const selected = patients.find(p=>p.id===selectedId);
  const filtered = patients.filter(p=>`${p.cognome} ${p.nome}`.toLowerCase().includes(search.toLowerCase())||p.id.includes(search));
  const visibleSections = selected ? getVisibleSections(selected) : [];
  const grouped = groupSections(visibleSections);
  const completedCount = selected ? visibleSections.filter(s=>selected.sections[s.key]).length : 0;

  const handleSelect = p => { setSelectedId(p.id); setActiveSection("anagrafica"); setFormData({}); };
  const handleFieldChange = (key,val) => setFormData(prev=>({...prev,[key]:val}));
  const handleSave = () => {
    if (!selected) return;
    setPatients(prev=>prev.map(p=>{
      if (p.id!==selectedId) return p;
      return {...p, sections:{...p.sections,[activeSection]:true}, lastUpdate:ALL_SECTIONS.find(s=>s.key===activeSection)?.label??activeSection};
    }));
    setToast(true); setTimeout(()=>setToast(false),2000);
  };
  const handleAddPatient = () => {
    if (!newPt.cognome||!newPt.nome) return;
    const id = String(Date.now());
    const sections = Object.fromEntries(ALL_SECTIONS.map(s=>[s.key,false]));
    setPatients(prev=>[...prev,{id,...newPt,age:0,status:"ricoverato",admissionDate:new Date().toLocaleDateString("it-IT"),lastUpdate:"—",ecmoRuns:0,sections}]);
    setShowModal(false); setNewPt({cognome:"",nome:"",dn:"",gender:"M",studio:"ACC",ecpr:false});
    setSelectedId(id); setActiveSection("anagrafica");
  };

  const dotClass = (s, done) => {
    if (!done) return "tab-dot";
    if (s.group==="ecmo")    return "tab-dot ecmo-f";
    if (s.group==="ecpr")    return "tab-dot ecpr-f";
    if (s.group==="outcome") return "tab-dot out-f";
    return "tab-dot filled";
  };
  const tabClass = (s, isActive) => {
    let c = "section-tab";
    if (s.group==="ecmo")    c += " ecmo-tab";
    if (s.group==="ecpr")    c += " ecpr-tab";
    if (s.group==="outcome") c += " out-tab";
    if (isActive) c += " active";
    return c;
  };

  return (
    <>
      <style>{css}</style>
      <div className="app">
        {/* SIDEBAR */}
        <div className="sidebar">
          <div className="sidebar-header">
            <div className="sidebar-logo">INVESTIGATIO CORDIS</div>
            <div className="sidebar-title">Pazienti Attivi</div>
            <div className="sidebar-stats">
              <div className="stat-pill"><div className="stat-dot" style={{background:"#f59e0b"}}/>{patients.filter(p=>p.status==="ricoverato").length} ricoverati</div>
              <div className="stat-pill"><div className="stat-dot" style={{background:"#6ee7b7"}}/>{patients.filter(p=>p.status==="dimesso").length} dimessi</div>
            </div>
          </div>
          <div className="sidebar-search">
            <input className="search-input" placeholder="Cerca paziente o SDO…" value={search} onChange={e=>setSearch(e.target.value)}/>
          </div>
          <div className="patient-list">
            {filtered.map(p=>(
              <div key={p.id} className={`patient-item${selectedId===p.id?" active":""}`} onClick={()=>handleSelect(p)}>
                <div className="patient-name">{p.cognome} {p.nome}</div>
                <div className="patient-meta" style={{marginBottom:3}}>
                  <span className="patient-age">{p.age}a · {p.gender} · {p.admissionDate}</span>
                </div>
                <div className="patient-meta">
                  <StudioBadge studio={p.studio}/>
                  {p.ecpr && <span className="badge badge-ecpr">eCPR</span>}
                  <StatusBadge status={p.status}/>
                </div>
                <ProgressBar patient={p}/>
              </div>
            ))}
          </div>
          <button className="add-btn" onClick={()=>setShowModal(true)}>
            <span style={{fontSize:"1rem",lineHeight:1}}>+</span> Nuovo paziente
          </button>
        </div>

        {/* MAIN */}
        <div className="main">
          {!selected ? (
            <div className="empty-state">
              <div className="empty-icon">🫀</div>
              <div className="empty-label">Seleziona un paziente</div>
              <div className="empty-sub">Scegli dalla lista o aggiungi un nuovo caso.</div>
            </div>
          ) : (
            <>
              <div className="topbar">
                <div>
                  <div className="pt-name">{selected.cognome} {selected.nome}</div>
                  <div className="pt-sub">
                    <span>SDO {selected.id}</span><span>·</span>
                    <span>Nato/a {selected.dn}</span><span>·</span>
                    <span>{selected.age} anni</span><span>·</span>
                    <span style={{fontWeight:500}}>Ultimo: {selected.lastUpdate}</span>
                  </div>
                  <div className="header-badges">
                    <StudioBadge studio={selected.studio}/>
                    {selected.ecpr && <span className="badge badge-ecpr">eCPR</span>}
                    <StatusBadge status={selected.status}/>
                    <span className="badge" style={{background:"#f1f0eb",color:"var(--text-mid)"}}>{completedCount}/{visibleSections.length} sezioni</span>
                  </div>
                </div>
                <button className="save-btn" onClick={handleSave}>Salva sezione</button>
              </div>

              {/* NAV grouped by category */}
              <div className="section-nav-wrap">
                <div className="section-group-row">
                  {Object.entries(grouped).map(([grp, secs]) => (
                    <div key={grp} style={{display:"flex",alignItems:"stretch"}}>
                      <div className="group-label">{GROUP_LABELS[grp]||grp}</div>
                      <div className="group-tabs">
                        {secs.map(s => (
                          <button key={s.key} className={tabClass(s, activeSection===s.key)} onClick={()=>setActiveSection(s.key)}>
                            <div className={dotClass(s, selected.sections[s.key])}/>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="form-area">
                <SectionForm sectionKey={activeSection} data={formData} onChange={handleFieldChange}/>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODAL */}
      {showModal && (
        <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&setShowModal(false)}>
          <div className="modal">
            <div className="modal-title">Nuovo paziente</div>
            <div className="modal-fields">
              {[{key:"cognome",label:"Cognome"},{key:"nome",label:"Nome"},{key:"dn",label:"Data di nascita",type:"date"}].map(f=>(
                <div className="modal-field" key={f.key}>
                  <label>{f.label}</label>
                  <input type={f.type||"text"} value={newPt[f.key]} onChange={e=>setNewPt(p=>({...p,[f.key]:e.target.value}))} placeholder={f.label}/>
                </div>
              ))}
              <div className="modal-field"><label>Sesso</label>
                <select value={newPt.gender} onChange={e=>setNewPt(p=>({...p,gender:e.target.value}))}>
                  <option value="M">Maschio</option><option value="F">Femmina</option>
                </select>
              </div>
              <div className="modal-field"><label>Studio</label>
                <select value={newPt.studio} onChange={e=>setNewPt(p=>({...p,studio:e.target.value}))}>
                  <option value="ACC">Solo ACC</option><option value="ECMO">Solo ECMO</option><option value="ENTRAMBI">ACC + ECMO</option>
                </select>
              </div>
              <div className="modal-field"><label>eCPR (ECMO per arresto)?</label>
                <select value={newPt.ecpr?"si":"no"} onChange={e=>setNewPt(p=>({...p,ecpr:e.target.value==="si"}))}>
                  <option value="no">No</option><option value="si">Sì</option>
                </select>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-cancel" onClick={()=>setShowModal(false)}>Annulla</button>
              <button className="btn-confirm" onClick={handleAddPatient}>Aggiungi</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast">✓ Sezione salvata</div>}
    </>
  );
}
