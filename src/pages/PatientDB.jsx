import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../services/firebase.js";
import { paths } from "../schema/firestore-paths.js";
import { buildRunId, createEmptyDocument } from "../schema/db-schema.js";
import {
  addPhotoRecord,
  addToCollection,
  createPaziente,
  deletePazienteCompleto,
  deletePhotoRecord,
  generatePatientId,
  getDoc,
  getPaziente,
  getPazienteCompleto,
  listPazienti,
  replacePhotoRecord,
  saveDoc,
  saveEcmoRun,
  updatePaziente,
  updateChiamata,
} from "../services/db-service.js";
import PhotoUploader from "../components/PhotoUploader.jsx";
import InnovianDiaryPanel from "../components/InnovianDiaryPanel.jsx";
import { INNOVIAN_DIARY_SECTIONS } from "../utils/innovian-diary.js";
import PatientDashboard from "../components/PatientDashboard.jsx";
import PatientElenco from "../components/PatientElenco.jsx";
import { StatusBadge, StudioBadge } from "../components/patient/PatientBadges.jsx";
import {
  calculateAge,
  calculateBmi,
  calculateAnno,
  calculateCprTotal,
  calculateDaysHosp,
  calculateDaysIcu,
  calculatePam,
  calculatePF,
  calculateStatus,
  calculateTcTiming,
  calculateVis,
  formatAgeDisplay,
  formatRunDuration,
  isEmptyFieldValue,
  pfBadgeClass,
  suggestAliveIcu,
  suggestEgaDate,
  visBadgeClass,
} from "../services/auto-calculations.js";
import {
  buildSectionsState,
  loadSectionFormData,
  mapUiToFirestore,
  patientListItem,
} from "./patientDB-data.js";
import SuggestionBanner from "../components/SuggestionBanner.jsx";
import GeminiPanel from "../components/GeminiPanel.jsx";
import GeminiReviewModal from "../components/GeminiReviewModal.jsx";
import {
  applySuggestion,
  dismissSuggestion,
  getActiveSuggestions,
} from "../services/cross-study.js";
import { loadFieldConfigs } from "../services/field-config.js";
import {
  getFlatSectionFields,
  mapFieldConfigsForSection,
} from "../utils/section-fields.js";
import { coerceExtractedFields } from "../utils/gemini-field-coerce.js";
import {
  classifyExtractedFields,
  visibleClassifiedKeys,
} from "../utils/gemini-conflicts.js";
import {
  geminiFilledSetFromOrigins,
  loadSectionFieldOrigins,
  saveSectionFieldOrigins,
} from "../services/form-origins-persist.js";
import {
  buildGeminiExtractContext,
  canPersistGeminiToOtherTab,
} from "../utils/gemini-cross-sections.js";
import { useAutosave, SAVE_STATUS } from "../hooks/useAutosave.js";
import SaveStatusIndicator from "../components/SaveStatusIndicator.jsx";

const TIMEPOINT_SECTIONS = new Set(["ammissione", "6-12h", "day1", "day2", "day3"]);
const PAM_SECTIONS = new Set(["pre_ecls", "24h_ecls", "ammissione", "6-12h", "day1", "day2", "day3", "ecpr_24h"]);

function enrichLoadedForm(sectionKey, form, paziente) {
  let next = { ...form };
  const autoKeys = new Set();
  const p = paziente || {};

  const setAuto = (key, value) => {
    if (value === null || value === undefined) return;
    if (isEmptyFieldValue(next[key])) {
      next[key] = value;
      autoKeys.add(key);
    }
  };

  if (sectionKey === "anagrafica") {
    setAuto("age", calculateAge(next.dn));
    setAuto("bmi", calculateBmi(next.peso, next.altezza));
    setAuto("anno", calculateAnno(next.data_ingresso_icu, next.data_ingresso_h));
  }

  if (TIMEPOINT_SECTIONS.has(sectionKey)) {
    setAuto("ega_date", suggestEgaDate(sectionKey, p.data_ingresso_icu));
  }

  if (sectionKey === "outcome") {
    setAuto("days_icu", calculateDaysIcu(p.data_ingresso_icu, next.icu_discharge_date));
    setAuto("days_hosp", calculateDaysHosp(p.data_ingresso_h, next.hosp_discharge_date));
    const tc = calculateTcTiming(p.data_ingresso_icu, next.tc_data1);
    if (tc) {
      setAuto("tc_lt24h", tc.tc_lt24h);
      setAuto("tc_lt48h", tc.tc_lt48h);
    }
  }

  return { next, autoKeys };
}

function applyChangeAutos(sectionKey, form, key, paziente, autoFilledFields) {
  const next = { ...form };
  const autoKeys = new Set(autoFilledFields);
  autoKeys.delete(key);
  let aliveIcuSuggestion = null;
  const p = paziente || {};

  const setAuto = (fkey, value) => {
    if (value === null || value === undefined) return;
    if (isEmptyFieldValue(next[fkey]) || autoKeys.has(fkey)) {
      next[fkey] = value;
      autoKeys.add(fkey);
    }
  };

  if (sectionKey === "anagrafica") {
    if (key === "dn") setAuto("age", calculateAge(next.dn));
    if (key === "peso" || key === "altezza") setAuto("bmi", calculateBmi(next.peso, next.altezza));
    if (key === "data_ingresso_icu" || key === "data_ingresso_h") {
      setAuto("anno", calculateAnno(next.data_ingresso_icu, next.data_ingresso_h));
    }
  }

  if (sectionKey === "outcome") {
    if (key === "icu_discharge_date") {
      setAuto("days_icu", calculateDaysIcu(p.data_ingresso_icu, next.icu_discharge_date));
    }
    if (key === "hosp_discharge_date") {
      setAuto("days_hosp", calculateDaysHosp(p.data_ingresso_h, next.hosp_discharge_date));
    }
    if (key === "tc_data1") {
      const tc = calculateTcTiming(p.data_ingresso_icu, next.tc_data1);
      if (tc) {
        setAuto("tc_lt24h", tc.tc_lt24h);
        setAuto("tc_lt48h", tc.tc_lt48h);
      }
    }
    if (key === "date_of_death" || key === "icu_discharge_date") {
      if (isEmptyFieldValue(next.alive_icu)) {
        aliveIcuSuggestion = suggestAliveIcu(next.date_of_death, next.icu_discharge_date);
      }
    }
  }

  if (TIMEPOINT_SECTIONS.has(sectionKey) || sectionKey === "ecpr_24h") {
    if (key === "pao2" || key === "fio2") setAuto("pf", calculatePF(next.pao2, next.fio2));
  }

  if (PAM_SECTIONS.has(sectionKey)) {
    if (key === "pas" || key === "pad") setAuto("pam", calculatePam(next.pas, next.pad));
  }

  if (sectionKey === "cardiologia") {
    const vasKeys = ["dopamina", "dobutamina", "adrenalina", "noradren", "vasopressina"];
    if (vasKeys.includes(key)) {
      setAuto("vis", calculateVis(
        next.dopamina,
        next.dobutamina,
        next.adrenalina,
        next.noradren,
        next.vasopressina,
      ));
    }
  }

  return { next, autoKeys, aliveIcuSuggestion };
}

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
        { key:"frailty",         label:"Frailty Scale",               type:"select", referenceUrl:"https://res.cloudinary.com/dqc51cg3h/image/upload/v1779375462/Scala_fragilit%C3%A0_enarbo.jpg", options:["1 – Very Fit","2 – Fit","3 – Managing Well","4 – Vulnerable","5 – Mildly Frail","6 – Moderately Frail","7 – Severely Frail"] },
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
  .patient-id { font-family:'Syne',sans-serif; font-size:0.62rem; font-weight:800; letter-spacing:0.08em; color:var(--text-dim); margin-bottom:3px; text-transform:uppercase; }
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
  .header-badges { display:flex; gap:5px; margin-top:7px; flex-wrap:wrap; align-items:center; }
  .studio-select-wrap { position:relative; }
  .studio-select-btn { display:inline-flex; align-items:center; gap:3px; padding:0; border:none; background:transparent; cursor:pointer; border-radius:4px; }
  .studio-select-btn:hover { opacity:0.85; }
  .studio-select-btn.open { outline:1px solid var(--border-strong); outline-offset:2px; }
  .studio-select-btn.locked { cursor:pointer; }
  .studio-select-caret { font-size:0.5rem; color:var(--text-dim); margin-left:1px; }
  .studio-dropdown { position:absolute; top:calc(100% + 6px); left:0; min-width:148px; background:var(--surface); border:1px solid var(--border); border-radius:6px; box-shadow:0 8px 24px rgba(0,0,0,0.12); z-index:50; padding:4px; }
  .studio-dropdown-item { display:block; width:100%; text-align:left; padding:8px 10px; border:none; background:transparent; font-family:'DM Sans',sans-serif; font-size:0.78rem; color:var(--text); cursor:pointer; border-radius:4px; }
  .studio-dropdown-item:hover { background:var(--surface2); }
  .studio-dropdown-item.active { font-weight:600; background:var(--bg); }
  .ecmo-added-banner { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:12px 14px; margin-bottom:16px; background:var(--orange-bg); border:1px solid #fcd34d; border-radius:7px; font-size:0.8rem; color:var(--orange); line-height:1.45; }
  .ecmo-added-banner-close { flex-shrink:0; border:none; background:transparent; font-size:1.1rem; line-height:1; cursor:pointer; color:var(--orange); padding:0 4px; }
  .modal-body-text { font-size:0.83rem; color:var(--text-mid); line-height:1.5; margin-bottom:4px; }
  .btn-confirm-danger { padding:8px 16px; border:none; border-radius:5px; background:var(--red); color:white; font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; }
  .save-btn { padding:8px 18px; background:var(--text); color:white; border:none; border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.78rem; font-weight:500; cursor:pointer; transition:opacity 0.15s; white-space:nowrap; flex-shrink:0; }
  .save-btn:hover { opacity:0.8; }

  /* SECTION NAV — gruppi con titolo sopra le voci */
  .section-nav-wrap { background:var(--surface); border-bottom:1px solid var(--border); }
  .section-group-row { display:flex; gap:0; padding:0 20px; overflow-x:auto; align-items:stretch; }
  .section-group-row::-webkit-scrollbar { height:4px; }
  .section-group-row::-webkit-scrollbar-thumb { background:var(--border); border-radius:4px; }
  .nav-group { display:flex; flex-direction:column; flex-shrink:0; border-right:1px solid var(--border); }
  .nav-group:last-child { border-right:none; }
  .nav-group-head { padding:8px 14px 7px; font-size:0.62rem; letter-spacing:0.1em; text-transform:uppercase; color:var(--text-mid); font-family:'Syne',sans-serif; font-weight:700; white-space:nowrap; background:var(--bg); border-bottom:1px solid var(--border); }
  .nav-group-head.ecmo-head { color:var(--ecmo); }
  .nav-group-head.ecpr-head { color:var(--ecpr); }
  .nav-group-head.out-head { color:var(--blue); }
  .nav-group-tabs { display:flex; flex-wrap:nowrap; padding:2px 4px 0; }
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
  .field-card.auto-filled { border-left:3px solid #4f86c6; }
  .field-card.gemini-filled {
    border-color:#7c3aed; border-left:3px solid #7c3aed; background:#faf5ff;
  }
  .field-card.gemini-filled .field-label::after {
    content:" ✦"; color:#7c3aed; font-size:0.6rem;
  }
  .field-card.has-conflict {
    border-color:#f59e0b; border-left:3px solid #f59e0b; background:#fffbef;
  }
  .field-card.has-conflict .field-label::after {
    content:" ⚠"; color:#92400e; font-size:0.6rem;
  }
  .field-card:focus-within { border-color:var(--border-strong); }
  .field-label { font-size:0.66rem; font-weight:500; color:var(--text-mid); letter-spacing:0.04em; margin-bottom:5px; text-transform:uppercase; display:flex; align-items:center; gap:4px; flex-wrap:wrap; }
  .field-ref-btn {
    margin-left:auto; padding:1px 6px; border:1px solid #e2e0d8; border-radius:4px;
    background:#faf9f6; font-family:'DM Sans',sans-serif; font-size:0.58rem; font-weight:600;
    color:#5b21b6; cursor:pointer; text-transform:none; letter-spacing:0; line-height:1.4;
    flex-shrink:0;
  }
  .field-ref-btn:hover { background:#f5f3ff; border-color:#ddd6fe; }
  .field-ref-overlay {
    position:fixed; inset:0; z-index:250; background:rgba(0,0,0,0.45);
    display:flex; align-items:center; justify-content:center; padding:24px;
  }
  .field-ref-popup {
    position:relative; width:min(920px, 96vw); height:min(82vh, 720px);
    background:white; border-radius:8px; box-shadow:0 12px 40px rgba(0,0,0,0.2);
    display:flex; flex-direction:column; overflow:hidden;
  }
  .field-ref-popup-head {
    display:flex; align-items:center; justify-content:space-between; gap:12px;
    padding:10px 14px; border-bottom:1px solid #e2e0d8; flex-shrink:0;
  }
  .field-ref-popup-title { font-family:'Syne',sans-serif; font-size:0.82rem; font-weight:700; color:#1a1916; }
  .field-ref-popup-close {
    border:none; background:transparent; font-size:1.35rem; line-height:1; cursor:pointer; color:#6b6860;
  }
  .field-ref-popup-frame { flex:1; border:none; width:100%; }
  .field-ref-popup-fallback {
    padding:8px 14px; font-size:0.72rem; border-top:1px solid #e2e0d8; flex-shrink:0;
  }
  .field-ref-popup-fallback a { color:#5b21b6; }
  .auto-icon { font-size:0.62rem; color:#4f86c6; }
  .calc-hint { font-size:0.7rem; color:var(--text-mid); margin-top:4px; }
  .calc-badge { display:inline-block; font-size:0.68rem; font-weight:600; padding:2px 6px; border-radius:4px; margin-top:4px; }
  .calc-badge-ok { background:#e8f5e9; color:#2e7d32; }
  .calc-badge-warn { background:#fff8e1; color:#f57f17; }
  .calc-badge-bad { background:#ffebee; color:#c62828; }
  .calc-summary { font-size:0.78rem; color:var(--text-mid); padding:8px 12px; background:var(--bg); border:1px solid var(--border); border-radius:6px; margin:4px 0 12px; }
  .alive-suggest { margin:8px 0 14px; padding:10px 12px; background:#eef4fc; border:1px solid #c5d9f0; border-radius:6px; font-size:0.78rem; color:var(--text); }
  .alive-suggest-actions { display:flex; gap:8px; margin-top:8px; }
  .alive-suggest-btn { padding:5px 10px; border-radius:4px; border:1px solid var(--border); background:var(--surface); font-family:'DM Sans',sans-serif; font-size:0.72rem; cursor:pointer; }
  .alive-suggest-btn.primary { background:var(--text); color:#fff; border-color:var(--text); }
  .run-duration { font-size:0.68rem; color:var(--text-dim); font-weight:400; margin-left:4px; }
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
  .modal { background:var(--surface); border-radius:10px; padding:24px 28px; width:400px; max-width:calc(100vw - 32px); box-shadow:0 20px 60px rgba(0,0,0,0.15); }
  .modal.modal-wide { width:440px; }
  .modal-title { font-family:'Syne',sans-serif; font-size:1rem; font-weight:700; margin-bottom:18px; }
  .modal-fields { display:flex; flex-direction:column; gap:10px; }
  .modal-field label { display:block; font-size:0.68rem; font-weight:500; color:var(--text-mid); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:3px; }
  .modal-field input, .modal-field select { width:100%; padding:8px 11px; border:1px solid var(--border); border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.83rem; color:var(--text); background:var(--surface2); outline:none; }
  .modal-field input:focus, .modal-field select:focus { border-color:var(--border-strong); background:white; }
  .modal-field input.error { border-color:var(--red); background:var(--red-bg); }
  .modal-field-error { font-size:0.68rem; color:var(--red); margin-top:3px; }
  .modal-actions { display:flex; gap:8px; margin-top:20px; justify-content:flex-end; }
  .sidebar-main { flex:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
  .sidebar-settings { margin-top:auto; flex-shrink:0; border-top:1px solid var(--border); padding:10px 18px 14px; }
  .settings-link { font-size:0.72rem; color:var(--text-dim); text-decoration:none; display:block; transition:color 0.12s; }
  .settings-link:hover { color:var(--text-mid); }
  .sidebar-footer-actions { display:flex; flex-direction:column; gap:6px; }
  .sidebar-logout { font-size:0.72rem; color:var(--text-dim); background:none; border:none; padding:0; cursor:pointer; text-align:left; font-family:'DM Sans',sans-serif; transition:color 0.12s; }
  .sidebar-logout:hover { color:var(--text-mid); }
  .sidebar-nav { flex:1; padding:10px 12px 8px; display:flex; flex-direction:column; gap:4px; }
  .sidebar-nav-btn {
    width:100%; text-align:left; padding:9px 12px; border:none; border-radius:5px;
    background:transparent; font-family:'DM Sans',sans-serif; font-size:0.82rem; font-weight:500;
    color:var(--text-mid); cursor:pointer; transition:background 0.12s, color 0.12s;
  }
  .sidebar-nav-btn:hover { background:var(--surface2); color:var(--text); }
  .sidebar-nav-btn.active { background:var(--text); color:white; }
  .sidebar-commands { flex:1; padding:8px 0 0; overflow-y:auto; min-height:0; }
  .sidebar-prog-wrap { padding:8px 14px 0; }
  .sidebar-commands-label { font-family:'Syne',sans-serif; font-size:0.62rem; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; color:var(--text-dim); margin-bottom:8px; }
  .sidebar-commands-placeholder { font-size:0.78rem; color:var(--text-dim); line-height:1.45; }
  .sidebar-back-btn {
    margin:8px 12px 0; padding:8px 12px; border:1px solid var(--border); border-radius:5px;
    background:var(--surface2); font-family:'DM Sans',sans-serif; font-size:0.78rem;
    color:var(--text-mid); cursor:pointer; text-align:left; width:calc(100% - 24px);
  }
  .sidebar-back-btn:hover { color:var(--text); border-color:var(--border-strong); }
  .view-main { flex:1; overflow-y:auto; padding:24px 28px 40px; background:var(--bg); }
  .view-header { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; margin-bottom:22px; flex-wrap:wrap; }
  .view-title { font-family:'Syne',sans-serif; font-size:1.45rem; font-weight:800; color:var(--text); }
  .view-sub { font-size:0.8rem; color:var(--text-mid); margin-top:4px; }
  .view-primary-btn {
    padding:9px 16px; background:var(--text); color:white; border:none; border-radius:5px;
    font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; white-space:nowrap;
  }
  .view-primary-btn:hover { opacity:0.88; }
  .view-loading, .view-empty { padding:48px 0; text-align:center; color:var(--text-mid); }
  .view-empty-icon { font-size:2rem; opacity:0.25; margin-bottom:8px; }
  .view-empty-title { font-family:'Syne',sans-serif; font-weight:700; color:var(--text); margin-bottom:6px; }
  .view-empty-sub { font-size:0.8rem; margin-bottom:16px; }
  .dashboard-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:14px; }
  .patient-card {
    text-align:left; background:var(--surface); border:1px solid var(--border); border-radius:8px;
    padding:16px 18px; cursor:pointer; transition:border-color 0.12s, box-shadow 0.12s;
    font-family:inherit; color:inherit;
  }
  .patient-card:hover { border-color:var(--border-strong); box-shadow:0 4px 16px rgba(0,0,0,0.06); }
  .patient-card-id { font-family:'Syne',sans-serif; font-size:0.62rem; font-weight:800; letter-spacing:0.08em; color:var(--text-dim); text-transform:uppercase; margin-bottom:6px; }
  .patient-card-name { font-family:'Syne',sans-serif; font-size:1rem; font-weight:700; margin-bottom:6px; }
  .patient-card-meta { font-size:0.74rem; color:var(--text-mid); margin-bottom:10px; }
  .patient-card-badges { display:flex; flex-wrap:wrap; gap:5px; }
  .elenco-toolbar { margin-bottom:18px; }
  .elenco-search { max-width:420px; }
  .elenco-tables { display:flex; flex-direction:column; gap:28px; }
  .elenco-section-title { font-family:'Syne',sans-serif; font-size:0.9rem; font-weight:700; margin-bottom:10px; color:var(--text); }
  .elenco-count { font-size:0.75rem; font-weight:500; color:var(--text-dim); margin-left:6px; }
  .elenco-table-wrap { background:var(--surface); border:1px solid var(--border); border-radius:8px; overflow:auto; }
  .elenco-table { width:100%; border-collapse:collapse; font-size:0.8rem; }
  .elenco-table th { text-align:left; padding:10px 14px; font-size:0.65rem; text-transform:uppercase; letter-spacing:0.06em; color:var(--text-mid); border-bottom:1px solid var(--border); background:var(--surface2); }
  .elenco-table td { padding:10px 14px; border-bottom:1px solid var(--border); vertical-align:middle; }
  .elenco-table tr:last-child td { border-bottom:none; }
  .elenco-id { font-family:'Syne',sans-serif; font-weight:700; font-size:0.72rem; color:var(--text-dim); }
  .elenco-date { color:var(--text-mid); white-space:nowrap; }
  .elenco-actions { display:flex; flex-wrap:wrap; gap:6px; }
  .elenco-btn { padding:4px 10px; border:1px solid var(--border); border-radius:4px; background:var(--surface); font-family:'DM Sans',sans-serif; font-size:0.72rem; cursor:pointer; color:var(--text); }
  .elenco-btn:hover { background:var(--surface2); }
  .elenco-btn-danger { color:var(--red); border-color:#fecaca; background:var(--red-bg); }
  .elenco-btn-danger:hover { background:#fee2e2; }
  .topbar-back { padding:6px 12px; margin-right:12px; border:1px solid var(--border); border-radius:5px; background:var(--surface2); font-family:'DM Sans',sans-serif; font-size:0.74rem; cursor:pointer; color:var(--text-mid); flex-shrink:0; }
  .topbar-back:hover { color:var(--text); }
  .topbar-row { display:flex; align-items:flex-start; gap:0; }
  .btn-cancel { padding:8px 16px; border:1px solid var(--border); border-radius:5px; background:transparent; font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; color:var(--text-mid); }
  .btn-confirm { padding:8px 16px; border:none; border-radius:5px; background:var(--text); color:white; font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; }
  .toast { position:fixed; bottom:20px; right:20px; color:white; padding:9px 16px; border-radius:7px; font-size:0.78rem; font-weight:500; font-family:'DM Sans',sans-serif; box-shadow:0 4px 20px rgba(0,0,0,0.18); animation:slideUp 0.2s ease; z-index:200; }
  .toast.success { background:var(--text); }
  .toast.error { background:var(--red); }
  .run-bar { padding:10px 28px; background:var(--surface); border-bottom:1px solid var(--border); display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.78rem; color:var(--text-mid); }
  .run-pill { padding:4px 12px; border:1px solid var(--border); border-radius:999px; background:var(--surface2); cursor:pointer; font-family:'DM Sans',sans-serif; font-size:0.72rem; }
  .run-pill.active { border-color:var(--ecmo); background:var(--ecmo-bg); color:var(--ecmo); }
  .run-new { padding:4px 12px; border:1px solid var(--ecmo); border-radius:999px; background:var(--ecmo-bg); color:var(--ecmo); cursor:pointer; font-family:'DM Sans',sans-serif; font-size:0.72rem; }
  .loading-msg { padding:16px 18px; color:var(--text-mid); font-size:0.8rem; }
  .patient-loading { flex:1; display:flex; align-items:center; justify-content:center; color:var(--text-mid); font-size:0.9rem; }
  @keyframes slideUp { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
`;

const ECMO_SECTION_KEYS = new Set([
  "ecmo_run", "pre_ecls", "24h_ecls", "ecmo_equipment", "ecmo_cannule",
  "ecmo_diagnosi", "ecmo_care", "cardiologia", "cath_lab", "chir_cardiaca",
]);

const STUDIO_OPTIONS = [
  { value: "ACC", label: "Solo ACC" },
  { value: "ECMO", label: "Solo ECMO" },
  { value: "ENTRAMBI", label: "ACC + ECMO" },
];

function studioDisplayLabel(studio) {
  return STUDIO_OPTIONS.find((o) => o.value === studio)?.label ?? studio;
}

function isDestructiveStudioChange(from, to) {
  return from === "ENTRAMBI" && (to === "ACC" || to === "ECMO");
}

function removedPathLabel(to) {
  return to === "ACC" ? "ECMO" : "ACC";
}

// ─── COMPONENTS ───────────────────────────────────────────────────────────────
function StudioSelector({ studio, ecpr, onSelect }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  return (
    <div className="studio-select-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`studio-select-btn${open ? " open" : ""}${ecpr ? " locked" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title={ecpr ? "Paziente eCPR — percorso sempre ACC + ECMO" : "Cambia studio"}
      >
        <StudioBadge studio={studio} />
        <span className="studio-select-caret">▾</span>
      </button>
      {open && (
        <div className="studio-dropdown" role="menu">
          {STUDIO_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="menuitem"
              className={`studio-dropdown-item${studio === opt.value ? " active" : ""}`}
              onClick={() => {
                setOpen(false);
                onSelect(opt.value);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function BoolField({ value, onChange }) {
  return (
    <div className="bool-toggle">
      <button className={`bool-btn yes${value===true?" active":""}`} onClick={()=>onChange(value===true?null:true)}>Sì</button>
      <button className={`bool-btn no${value===false?" active":""}`} onClick={()=>onChange(value===false?null:false)}>No</button>
    </div>
  );
}

function SectionForm({
  sectionKey,
  data,
  onChange,
  autoFilledFields,
  geminiFilledFields,
  pendingConflicts,
  calcDisplay,
  aliveIcuSuggestion,
  onAcceptAliveIcu,
  onDismissAliveIcu,
  photoUploaderProps,
  innovianDiaryProps,
}) {
  const [referencePopup, setReferencePopup] = useState(null);
  const cfg = SECTION_FORMS[sectionKey];
  if (!cfg) return <div style={{padding:20,color:"#999"}}>Sezione in costruzione.</div>;

  const pfCalc = calcDisplay?.pfCalc ?? null;
  const pamCalc = calcDisplay?.pamCalc ?? null;
  const visCalc = calcDisplay?.visCalc ?? null;
  const cprTotal = sectionKey === "arresto" ? calculateCprTotal(data.no_flow, data.low_flow) : null;

  return (
    <div>
      {cfg.subsections.map(sub => (
        <div key={sub.title}>
          <div className="sub-title"><span>{sub.title}</span><div className="sub-line"/></div>
          {sectionKey === "arresto" && sub.title === "Ritmo & RCP" && cprTotal !== null && (
            <div className="calc-summary">Durata CPR totale: {cprTotal} min</div>
          )}
          {sectionKey === "cardiologia" && sub.title.includes("Vasopress") && visCalc !== null && (
            <div className="calc-summary">
              VIS calcolato: <span className={visBadgeClass(visCalc)}>{visCalc}</span>
              {!isEmptyFieldValue(data.vis) && data.vis !== visCalc && (
                <span style={{ marginLeft: 8 }}>· salvato: {data.vis}</span>
              )}
            </div>
          )}
          <div className="fields-grid">
            {sub.fields.map(f => {
              const hasConflict = pendingConflicts?.has(f.key);
              const geminiFilled = !hasConflict && geminiFilledFields?.has(f.key);
              const autoFilled = !hasConflict && !geminiFilled && autoFilledFields?.has(f.key);
              const cardClass = hasConflict
                ? " has-conflict"
                : geminiFilled
                  ? " gemini-filled"
                  : autoFilled
                    ? " auto-filled"
                    : "";
              return (
                <div className={`field-card${cardClass}`} key={f.key}>
                  <div
                    className="field-label"
                    title={
                      hasConflict
                        ? "Conflitto con nuova estrazione Gemini — apri il riepilogo"
                        : geminiFilled
                          ? "Valore estratto da Gemini — puoi modificarlo"
                          : autoFilled
                            ? "Valore calcolato automaticamente — puoi modificarlo"
                            : undefined
                    }
                  >
                    {autoFilled && <span className="auto-icon">⚡</span>}
                    <span>{f.label}</span>
                    {f.referenceUrl && (
                      <button
                        type="button"
                        className="field-ref-btn"
                        title="Apri scala Frailty"
                        aria-label="Apri scala Frailty"
                        onClick={() =>
                          setReferencePopup({ url: f.referenceUrl, title: f.label })
                        }
                      >
                        Scala
                      </button>
                    )}
                  </div>
                  {f.type==="bool" && <BoolField value={data[f.key]??null} onChange={v=>onChange(f.key,v)} />}
                  {f.type==="select" && (
                    <>
                      <select className="field-select" value={data[f.key]??""} onChange={e=>onChange(f.key,e.target.value)}>
                        <option value="">— seleziona —</option>
                        {f.options.map(o=><option key={o} value={o}>{o}</option>)}
                      </select>
                      {f.key === "alive_icu" && aliveIcuSuggestion && isEmptyFieldValue(data.alive_icu) && (
                        <div className="alive-suggest">
                          Valore suggerito in base alle date: <strong>{aliveIcuSuggestion}</strong>. Confermi?
                          <div className="alive-suggest-actions">
                            <button type="button" className="alive-suggest-btn primary" onClick={onAcceptAliveIcu}>Usa questo valore</button>
                            <button type="button" className="alive-suggest-btn" onClick={onDismissAliveIcu}>Inserisci manualmente</button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  {(f.type==="number"||f.type==="text"||f.type==="date"||f.type==="time") && (
                    <>
                      <input
                        className="field-input"
                        type={f.type}
                        step={f.type==="number"?"any":undefined}
                        placeholder={f.type==="number"?"—":""}
                        value={data[f.key]??""}
                        onChange={e=>onChange(f.key,f.type==="number" ? e.target.value : e.target.value)}
                      />
                      {f.key === "pf" && pfCalc !== null && (
                        <span className={pfBadgeClass(pfCalc)}>= {pfCalc}</span>
                      )}
                      {f.key === "pam" && pamCalc !== null && (
                        <div className="calc-hint">= {pamCalc} mmHg</div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {sectionKey === "ps" && photoUploaderProps && (
        <PhotoUploader {...photoUploaderProps} />
      )}
      {INNOVIAN_DIARY_SECTIONS.has(sectionKey) && innovianDiaryProps && (
        <InnovianDiaryPanel {...innovianDiaryProps} />
      )}

      {referencePopup && (
        <div
          className="field-ref-overlay"
          role="presentation"
          onClick={() => setReferencePopup(null)}
          onKeyDown={(e) => e.key === "Escape" && setReferencePopup(null)}
        >
          <div
            className="field-ref-popup"
            role="dialog"
            aria-labelledby="field-ref-popup-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="field-ref-popup-head">
              <span id="field-ref-popup-title" className="field-ref-popup-title">
                {referencePopup.title}
              </span>
              <button
                type="button"
                className="field-ref-popup-close"
                aria-label="Chiudi"
                onClick={() => setReferencePopup(null)}
              >
                ×
              </button>
            </div>
            <iframe
              className="field-ref-popup-frame"
              src={referencePopup.url}
              title={referencePopup.title}
            />
            <div className="field-ref-popup-fallback">
              Se il documento non si carica,{" "}
              <a href={referencePopup.url} target="_blank" rel="noopener noreferrer">
                apri in una nuova scheda
              </a>
              .
            </div>
          </div>
        </div>
      )}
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
export default function PatientDB() {
  const navigate = useNavigate();
  const location = useLocation();
  const pendingChiamataRef = useRef(null);
  const [patients, setPatients] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [completo, setCompleto] = useState(null);
  const [patientLoading, setPatientLoading] = useState(false);
  const [activeSection, setActiveSection] = useState("anagrafica");
  const [formData, setFormData] = useState({});
  const [homeView, setHomeView] = useState("dashboard");
  const [showModal, setShowModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editPt, setEditPt] = useState(null);
  const [editSaving, setEditSaving] = useState(false);
  const [deletingPatient, setDeletingPatient] = useState(false);
  const [toast, setToast] = useState(null);
  const [runSaving, setRunSaving] = useState(false);
  const [runIndex, setRunIndex] = useState(0);
  const [newPt, setNewPt] = useState({
    sdo: "",
    cognome: "",
    nome: "",
    dn: "",
    gender: "M",
    studio: "ACC",
    ecpr: false,
    data_ingresso_icu: "",
    note: "",
  });
  const [sdoError, setSdoError] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [autoFilledFields, setAutoFilledFields] = useState(() => new Set());
  const [aliveIcuSuggestion, setAliveIcuSuggestion] = useState(null);
  const [studioConfirm, setStudioConfirm] = useState(null);
  const [showEcmoAddedBanner, setShowEcmoAddedBanner] = useState(false);
  const [ecmoBannerDismissed, setEcmoBannerDismissed] = useState(() => new Set());
  const ecmoBannerTimerRef = useRef(null);
  const [suggestionTick, setSuggestionTick] = useState(0);
  const [fieldConfigs, setFieldConfigs] = useState({});
  const [geminiReviewData, setGeminiReviewData] = useState(null);
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [geminiFilledFields, setGeminiFilledFields] = useState(() => new Set());
  const [geminiExtractCount, setGeminiExtractCount] = useState(null);
  const [fieldOrigins, setFieldOrigins] = useState({});
  const [pendingConflicts, setPendingConflicts] = useState(() => new Set());
  const fieldOriginsRef = useRef({});

  const selected = patients.find((p) => p.id === selectedId);
  const ecmoRuns = completo?.ecmoRuns || [];
  const currentRun = ecmoRuns[runIndex]?.run;
  const activePatientId = selected?.patient_id || selectedId;
  const currentRunId = currentRun?.run_id || currentRun?.id
    || (activePatientId ? buildRunId(activePatientId, runIndex + 1) : "");
  const currentRunN = currentRun?.run_n ?? runIndex + 1;
  const activeDocId = selectedId || completo?.paziente?.patient_id || null;

  const showToastMsg = useCallback((type, message, duration) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), duration);
  }, []);

  const refreshSelectedPatient = useCallback(async () => {
    if (!selectedId) return;
    try {
      const updated = await getPaziente(selectedId);
      if (!updated) return;
      setCompleto((prev) =>
        prev ? { ...prev, paziente: { ...prev.paziente, ...updated, foto: updated.foto || [] } } : prev,
      );
      setPatients((prev) =>
        prev.map((p) =>
          p.id === selectedId
            ? { ...p, foto: updated.foto || [] }
            : p,
        ),
      );
    } catch (error) {
      showToastMsg("error", `✗ Errore aggiornamento foto: ${error.message}`, 5000);
    }
  }, [selectedId, showToastMsg]);

  const photoUploaderProps = useMemo(() => {
    const patientId = completo?.paziente?.patient_id || selected?.patient_id || activeDocId;
    if (!patientId) return null;
    const allFoto = completo?.paziente?.foto || selected?.foto || [];
    return {
      patientId,
      photos: allFoto.filter((p) => !p.deleted),
      onPhotoAdded: async (record) => {
        await addPhotoRecord(patientId, record);
        await refreshSelectedPatient();
      },
      onPhotoReplaced: async (oldRecord, newRecord) => {
        await replacePhotoRecord(patientId, oldRecord, newRecord);
        await refreshSelectedPatient();
      },
      onPhotoDeleted: async (record) => {
        await deletePhotoRecord(patientId, record);
        await refreshSelectedPatient();
      },
    };
  }, [completo?.paziente?.foto, completo?.paziente?.patient_id, selected, activeDocId, refreshSelectedPatient]);

  const refreshList = useCallback(async () => {
    setListLoading(true);
    try {
      const list = await listPazienti();
      setPatients(list.map(patientListItem));
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setListLoading(false);
    }
  }, [showToastMsg]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const configs = await loadFieldConfigs();
        if (!cancelled) setFieldConfigs(configs);
      } catch (error) {
        if (!cancelled) console.error("field configs:", error.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentSectionFields = useMemo(
    () => getFlatSectionFields(activeSection, SECTION_FORMS),
    [activeSection],
  );

  const sectionFieldConfigs = useMemo(
    () => mapFieldConfigsForSection(currentSectionFields, fieldConfigs),
    [currentSectionFields, fieldConfigs],
  );

  useEffect(() => {
    fieldOriginsRef.current = fieldOrigins;
  }, [fieldOrigins]);

  const persistFieldOrigins = useCallback(
    async (origins) => {
      if (!activeDocId) return;
      try {
        await saveSectionFieldOrigins(activeDocId, activeSection, runIndex, origins);
      } catch (error) {
        console.error("persistFieldOrigins:", error.message);
      }
    },
    [activeDocId, activeSection, runIndex],
  );

  useEffect(() => {
    if (!activeDocId) {
      setFieldOrigins({});
      setGeminiFilledFields(new Set());
      return undefined;
    }

    let cancelled = false;
    (async () => {
      const origins = await loadSectionFieldOrigins(activeDocId, activeSection, runIndex);
      if (cancelled) return;
      setFieldOrigins(origins);
      setGeminiFilledFields(geminiFilledSetFromOrigins(origins));
    })();

    return () => {
      cancelled = true;
    };
  }, [activeDocId, activeSection, runIndex]);

  const persistGeminiToSection = useCallback(
    async (sectionKey, coerced) => {
      const patientId = completo?.paziente?.patient_id || selected?.patient_id || activeDocId;
      if (!patientId || !completo || Object.keys(coerced).length === 0) return;

      const current = loadSectionFormData(sectionKey, completo, runIndex);
      const merged = { ...current, ...coerced };
      const mapped = mapUiToFirestore(sectionKey, merged);

      const sectionSaveMap = {
        anagrafica: () => updatePaziente(patientId, mapped),
        anamnesi: () => saveDoc(patientId, paths.anamnesi, patientId, mapped),
        arresto: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ps: () => saveDoc(patientId, paths.valutazionePS, patientId, mapped),
        ecpr_anamnesi: () => saveDoc(patientId, paths.anamnesi, patientId, mapped),
        ecpr_acc: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ecpr_incan: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ecpr_24h: () =>
          addToCollection(paths.valutazioniNeuro(patientId), { ...mapped, timepoint: "ECPR-24H" }),
        ammissione: () =>
          addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "AMMISSIONE" }),
        "6-12h": () =>
          addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "6-12H" }),
        day1: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY1" }),
        day2: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY2" }),
        day3: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY3" }),
        ecmo_run: () => saveEcmoRun(patientId, currentRunN, mapped),
        pre_ecls: () => saveDoc(patientId, paths.preEcls, currentRunId, mapped),
        "24h_ecls": () => saveDoc(patientId, paths.assessment24h, currentRunId, mapped),
        ecmo_equipment: () => addToCollection(paths.equipment(patientId, currentRunId), mapped),
        ecmo_cannule: () => addToCollection(paths.cannule(patientId, currentRunId), mapped),
        ecmo_diagnosi: () => saveDoc(patientId, paths.diagnosi, currentRunId, mapped),
        ecmo_care: () => saveDoc(patientId, paths.eclsCare, currentRunId, mapped),
        cardiologia: () => saveDoc(patientId, paths.cardiologia, currentRunId, mapped),
        cath_lab: () => addToCollection(paths.cathLab(patientId, currentRunId), mapped),
        chir_cardiaca: () =>
          addToCollection(paths.chirurgiaCardiaca(patientId, currentRunId), mapped),
        outcome: () => saveDoc(patientId, paths.outcome, patientId, mapped),
      };

      const fn = sectionSaveMap[sectionKey];
      if (!fn) throw new Error(`Sezione sconosciuta: ${sectionKey}`);
      await fn();

      const existingOrigins = await loadSectionFieldOrigins(patientId, sectionKey, runIndex);
      const nextOrigins = { ...existingOrigins };
      for (const key of Object.keys(coerced)) {
        nextOrigins[key] = "gemini";
      }
      try {
        await saveSectionFieldOrigins(patientId, sectionKey, runIndex, nextOrigins);
      } catch (error) {
        console.error("saveSectionFieldOrigins (cross-tab):", error.message);
      }
    },
    [
      completo,
      selected,
      activeDocId,
      runIndex,
      currentRunId,
      currentRunN,
    ],
  );

  const handleGeminiExtraction = useCallback(
    (result) => {
      const { bySection } = result || {};
      if (!bySection || !completo) return;

      const sectionsReview = {};
      let totalVisible = 0;
      const allConflictKeys = new Set();

      for (const [sk, { extracted, confidence }] of Object.entries(bySection)) {
        const fields = getFlatSectionFields(sk, SECTION_FORMS);
        const coerced = coerceExtractedFields(extracted, fields);
        const sectionForm =
          sk === activeSection ? formData : loadSectionFormData(sk, completo, runIndex);
        const originsForSection = sk === activeSection ? fieldOrigins : {};
        const classified = classifyExtractedFields(coerced, sectionForm, originsForSection);
        const visibleKeys = visibleClassifiedKeys(classified);
        if (visibleKeys.length === 0) continue;

        const meta = ALL_SECTIONS.find((s) => s.key === sk);
        const persistCheck = canPersistGeminiToOtherTab(sk, ecmoRuns.length);
        sectionsReview[sk] = {
          label: meta?.label || sk,
          isActive: sk === activeSection,
          persistable: sk === activeSection || persistCheck.ok,
          persistNote:
            sk === activeSection
              ? null
              : persistCheck.ok
                ? null
                : persistCheck.reason,
          extracted: coerced,
          confidence,
          classified,
          fields,
        };
        totalVisible += visibleKeys.length;
        visibleKeys
          .filter((k) => classified[k]?.category === "manual_conflict")
          .forEach((k) => allConflictKeys.add(k));
      }

      if (totalVisible === 0) {
        showToastMsg(
          "error",
          "✗ Nessun campo nuovo o modificabile — tutti i valori sono già uguali",
          5000,
        );
        return;
      }

      const sectionCount = Object.keys(sectionsReview).length;
      setGeminiExtractCount(totalVisible);
      setGeminiReviewData({ sectionsReview });
      setPendingConflicts(allConflictKeys);
      setShowGeminiModal(true);

      const otherCount = sectionCount - (sectionsReview[activeSection] ? 1 : 0);
      const conflictMsg =
        allConflictKeys.size > 0 ? ` · ⚠️ ${allConflictKeys.size} conflitti` : "";
      const otherMsg =
        otherCount > 0 ? ` · ${otherCount} ${otherCount === 1 ? "altra tab" : "altre tab"}` : "";
      showToastMsg(
        "success",
        `✦ ${totalVisible} campi in ${sectionCount} tab${otherMsg}${conflictMsg} — rivedi e Applica`,
        6000,
      );
    },
    [activeSection, completo, runIndex, formData, fieldOrigins, ecmoRuns.length, showToastMsg],
  );

  const applyGeminiResults = useCallback(
    async (finalBySection) => {
      let total = 0;
      let appliedToActiveTab = 0;
      const savedOtherTabs = [];
      const skippedTabs = [];
      const errors = [];

      const orderedEntries = Object.entries(finalBySection || {}).sort(([a], [b]) => {
        if (a === activeSection) return -1;
        if (b === activeSection) return 1;
        return 0;
      });

      for (const [sectionKey, finalFields] of orderedEntries) {
        const fields = getFlatSectionFields(sectionKey, SECTION_FORMS);
        const coerced = coerceExtractedFields(finalFields, fields);
        const n = Object.keys(coerced).length;
        if (n === 0) continue;

        const label = ALL_SECTIONS.find((s) => s.key === sectionKey)?.label || sectionKey;

        if (sectionKey === activeSection) {
          setFormData((prev) => ({ ...prev, ...coerced }));
          const nextOrigins = { ...fieldOriginsRef.current };
          for (const key of Object.keys(coerced)) {
            nextOrigins[key] = "gemini";
          }
          setFieldOrigins(nextOrigins);
          setGeminiFilledFields(geminiFilledSetFromOrigins(nextOrigins));
          void persistFieldOrigins(nextOrigins);
          appliedToActiveTab += n;
          total += n;
          continue;
        }

        const persistCheck = canPersistGeminiToOtherTab(sectionKey, ecmoRuns.length);
        if (!persistCheck.ok) {
          skippedTabs.push(`${label} (${n})`);
          continue;
        }

        try {
          await persistGeminiToSection(sectionKey, coerced);
          savedOtherTabs.push(label);
          total += n;
        } catch (error) {
          console.error(`applyGemini ${sectionKey}:`, error);
          errors.push(`${label}: ${error.message}`);
        }
      }

      if (total === 0 && errors.length === 0 && skippedTabs.length === 0) {
        setShowGeminiModal(false);
        setGeminiReviewData(null);
        setPendingConflicts(new Set());
        showToastMsg("success", "✓ Nessuna modifica applicata", 3000);
        return;
      }

      if (errors.length > 0 && total === 0) {
        showToastMsg("error", `✗ Errore salvataggio: ${errors.join(" · ")}`, 8000);
        throw new Error(errors.join("; "));
      }

      if (savedOtherTabs.length > 0 && activeDocId) {
        try {
          const refreshed = await getPazienteCompleto(activeDocId);
          setCompleto(refreshed);
          const sections = buildSectionsState(refreshed, refreshed?.paziente);
          setPatients((prev) =>
            prev.map((p) => (p.id === selectedId ? { ...p, sections } : p)),
          );
        } catch (error) {
          console.error("refresh after gemini:", error.message);
        }
      }

      setShowGeminiModal(false);
      setGeminiReviewData(null);
      setPendingConflicts(new Set());

      const parts = [`✓ ${total} campi applicati`];
      if (savedOtherTabs.length > 0) {
        parts.push(`altre tab: ${savedOtherTabs.join(", ")}`);
      }
      if (skippedTabs.length > 0) {
        parts.push(`non scritti su Firestore: ${skippedTabs.join(", ")}`);
      }
      if (errors.length > 0) {
        parts.push(`errori: ${errors.join(" · ")}`);
      }
      if (appliedToActiveTab > 0) {
        parts.push("autosave tab corrente attivo");
      }
      showToastMsg(errors.length > 0 ? "error" : "success", parts.join(" · "), 7000);
    },
    [
      activeSection,
      activeDocId,
      selectedId,
      ecmoRuns.length,
      persistFieldOrigins,
      persistGeminiToSection,
      showToastMsg,
    ],
  );

  useEffect(() => {
    setGeminiExtractCount(null);
    setPendingConflicts(new Set());
    setShowGeminiModal(false);
    setGeminiReviewData(null);
  }, [activeSection, selectedId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setListLoading(true);
      try {
        const list = await listPazienti();
        if (!cancelled) setPatients(list.map(patientListItem));
      } catch (error) {
        if (!cancelled) showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
      } finally {
        if (!cancelled) setListLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showToastMsg]);

  useEffect(() => {
    const state = location.state;
    if (!state) return;

    if (state.homeView === "dashboard" || state.homeView === "elenco") {
      setHomeView(state.homeView);
      setSelectedId(null);
      setCompleto(null);
    }

    if (state.fromChiamata) {
      pendingChiamataRef.current = state.chiamataId || null;
      const pre = state.prefill || {};
      setNewPt((prev) => ({
        ...prev,
        data_ingresso_icu: pre.data_ingresso_icu || prev.data_ingresso_icu,
        data_ingresso_h: pre.data_ingresso_h || prev.data_ingresso_h,
        note: pre.note || prev.note,
        studio: pre.studio || prev.studio,
        ecpr: pre.ecpr ?? prev.ecpr,
      }));
      setShowModal(true);
    }

    navigate(location.pathname, { replace: true, state: {} });
  }, [location.state, location.pathname, navigate]);

  const applySectionForm = useCallback((sectionKey, data, runIdx) => {
    const raw = loadSectionFormData(sectionKey, data, runIdx);
    const { next, autoKeys } = enrichLoadedForm(sectionKey, raw, data?.paziente);
    setAutoFilledFields(autoKeys);
    setGeminiExtractCount(null);
    setPendingConflicts(new Set());
    setShowGeminiModal(false);
    setGeminiReviewData(null);
    setAliveIcuSuggestion(null);
    setFormData(next);
  }, []);

  useEffect(() => () => {
    if (ecmoBannerTimerRef.current) clearTimeout(ecmoBannerTimerRef.current);
  }, []);

  const dismissEcmoAddedBanner = useCallback(() => {
    setShowEcmoAddedBanner(false);
    if (selectedId) {
      setEcmoBannerDismissed((prev) => new Set(prev).add(selectedId));
    }
    if (ecmoBannerTimerRef.current) {
      clearTimeout(ecmoBannerTimerRef.current);
      ecmoBannerTimerRef.current = null;
    }
  }, [selectedId]);

  const showEcmoAddedBannerOnce = useCallback((patientId) => {
    if (ecmoBannerDismissed.has(patientId)) return;
    setShowEcmoAddedBanner(true);
    if (ecmoBannerTimerRef.current) clearTimeout(ecmoBannerTimerRef.current);
    ecmoBannerTimerRef.current = setTimeout(() => {
      setShowEcmoAddedBanner(false);
      setEcmoBannerDismissed((prev) => new Set(prev).add(patientId));
      ecmoBannerTimerRef.current = null;
    }, 10000);
  }, [ecmoBannerDismissed]);

  const loadPatient = useCallback(async (patientId) => {
    setSelectedId(patientId);
    setShowEcmoAddedBanner(false);
    if (ecmoBannerTimerRef.current) {
      clearTimeout(ecmoBannerTimerRef.current);
      ecmoBannerTimerRef.current = null;
    }
    setPatientLoading(true);
    setCompleto(null);
    try {
      const data = await getPazienteCompleto(patientId);
      setCompleto(data);
      if (data) {
        const sections = buildSectionsState(data, data.paziente);
        const listEntry = patientListItem({
          id: patientId,
          ...data.paziente,
        });
        setPatients((prev) => {
          const idx = prev.findIndex((p) => p.id === patientId);
          if (idx >= 0) {
            return prev.map((p, i) =>
              i === idx ? { ...listEntry, sections, lastUpdate: p.lastUpdate || "—" } : p,
            );
          }
          return [{ ...listEntry, sections }, ...prev];
        });
        setActiveSection("anagrafica");
        setRunIndex(0);
        applySectionForm("anagrafica", data, 0);
      }
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setPatientLoading(false);
    }
  }, [showToastMsg, applySectionForm]);

  const buildSaveFn = useCallback((patientId, sectionKey, runId, runN, docId, selId) => {
    return async (data) => {
      if (!patientId || !docId) throw new Error("Nessun paziente selezionato");

      const hasData = Object.entries(data).some(([k, v]) => {
        if (["created_at", "updated_at", "timepoint", "run_id"].includes(k)) return false;
        return !isEmptyFieldValue(v);
      });
      if (!hasData) return;

      const mapped = mapUiToFirestore(sectionKey, data);
      const sectionSaveMap = {
        anagrafica: () => updatePaziente(patientId, mapped),
        anamnesi: () => saveDoc(patientId, paths.anamnesi, patientId, mapped),
        arresto: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ps: () => saveDoc(patientId, paths.valutazionePS, patientId, mapped),
        ecpr_anamnesi: () => saveDoc(patientId, paths.anamnesi, patientId, mapped),
        ecpr_acc: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ecpr_incan: () => saveDoc(patientId, paths.arrestoCardiaco, patientId, mapped),
        ecpr_24h: () => addToCollection(paths.valutazioniNeuro(patientId), { ...mapped, timepoint: "ECPR-24H" }),
        ammissione: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "AMMISSIONE" }),
        "6-12h": () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "6-12H" }),
        day1: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY1" }),
        day2: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY2" }),
        day3: () => addToCollection(paths.valutazioniLab(patientId), { ...mapped, timepoint: "DAY3" }),
        ecmo_run: () => saveEcmoRun(patientId, runN, mapped),
        pre_ecls: () => saveDoc(patientId, paths.preEcls, runId, mapped),
        "24h_ecls": () => saveDoc(patientId, paths.assessment24h, runId, mapped),
        ecmo_equipment: () => addToCollection(paths.equipment(patientId, runId), mapped),
        ecmo_cannule: () => addToCollection(paths.cannule(patientId, runId), mapped),
        ecmo_diagnosi: () => saveDoc(patientId, paths.diagnosi, runId, mapped),
        ecmo_care: () => saveDoc(patientId, paths.eclsCare, runId, mapped),
        cardiologia: () => saveDoc(patientId, paths.cardiologia, runId, mapped),
        cath_lab: () => addToCollection(paths.cathLab(patientId, runId), mapped),
        chir_cardiaca: () => addToCollection(paths.chirurgiaCardiaca(patientId, runId), mapped),
        outcome: () => saveDoc(patientId, paths.outcome, patientId, mapped),
      };

      const fn = sectionSaveMap[sectionKey];
      if (!fn) throw new Error(`Sezione sconosciuta: ${sectionKey}`);
      await fn();

      await persistFieldOrigins(fieldOriginsRef.current);

      if (sectionKey === "outcome") {
        const status = calculateStatus(data.date_of_death, data.alive_icu);
        await updatePaziente(docId, { status });
      }

      const refreshed = await getPazienteCompleto(docId);
      setCompleto(refreshed);
      const sections = buildSectionsState(refreshed, refreshed?.paziente);
      const label = ALL_SECTIONS.find((s) => s.key === sectionKey)?.label ?? sectionKey;
      const patientStatus = refreshed?.paziente?.status;
      setPatients((prev) =>
        prev.map((p) =>
          p.id === selId
            ? { ...p, sections, lastUpdate: label, status: patientStatus ?? p.status }
            : p,
        ),
      );
      setSuggestionTick((t) => t + 1);
    };
  }, [persistFieldOrigins]);

  const saveFn = useMemo(
    () =>
      buildSaveFn(
        completo?.paziente?.patient_id || selected?.patient_id || activeDocId,
        activeSection,
        currentRunId,
        currentRunN,
        activeDocId,
        selectedId,
      ),
    [
      buildSaveFn,
      completo?.paziente?.patient_id,
      selected?.patient_id,
      activeDocId,
      activeSection,
      currentRunId,
      currentRunN,
      selectedId,
    ],
  );

  const autosaveResetToken = `${selectedId ?? ""}-${activeSection}-${runIndex}`;
  const autosaveRef = useRef({ saveNow: async () => {}, status: SAVE_STATUS.IDLE });

  const { status: saveStatus, lastSavedAt, saveNow, errorMessage } = useAutosave(formData, saveFn, {
    debounceMs: 3000,
    enabled: Boolean(
      selectedId &&
      !patientLoading &&
      (!ECMO_SECTION_KEYS.has(activeSection) || ecmoRuns.length > 0),
    ),
    resetToken: autosaveResetToken,
  });

  useEffect(() => {
    autosaveRef.current = { saveNow, status: saveStatus };
  }, [saveNow, saveStatus]);

  const flushAutosaveIfDirty = useCallback(async () => {
    if (autosaveRef.current.status === SAVE_STATUS.DIRTY) {
      await autosaveRef.current.saveNow();
    }
  }, []);

  const handleSectionChange = useCallback(
    async (newSection) => {
      await flushAutosaveIfDirty();
      setActiveSection(newSection);
      if (completo) applySectionForm(newSection, completo, runIndex);
    },
    [flushAutosaveIfDirty, completo, runIndex, applySectionForm],
  );

  const handleRunChange = useCallback(
    async (runIdx) => {
      await flushAutosaveIfDirty();
      setRunIndex(runIdx);
      if (completo) applySectionForm(activeSection, completo, runIdx);
    },
    [flushAutosaveIfDirty, completo, activeSection, applySectionForm],
  );

  const patientForNav = useMemo(() => {
    if (selected) return selected;
    if (!completo?.paziente || !activeDocId) return null;
    return {
      ...patientListItem({ id: activeDocId, ...completo.paziente }),
      sections: buildSectionsState(completo, completo.paziente),
    };
  }, [selected, completo, activeDocId]);

  const geminiExtractContext = useMemo(() => {
    if (!patientForNav || !activeSection) return null;
    return buildGeminiExtractContext(
      patientForNav,
      ALL_SECTIONS,
      SECTION_FORMS,
      fieldConfigs,
      activeSection,
    );
  }, [patientForNav, activeSection, fieldConfigs]);

  const visibleSections = patientForNav ? getVisibleSections(patientForNav) : [];
  const grouped = groupSections(visibleSections);
  const completedCount = patientForNav
    ? visibleSections.filter((s) => patientForNav.sections[s.key]).length
    : 0;

  const activeSuggestions = useMemo(() => {
    if (!completo || patientLoading || completo.paziente?.studio !== "ENTRAMBI") {
      return [];
    }
    void suggestionTick;
    return getActiveSuggestions(completo, activeSection);
  }, [completo, activeSection, patientLoading, suggestionTick]);

  async function commitStudioChange(newStudio, previousStudio) {
    if (!activeDocId || !patientForNav) return;
    await updatePaziente(activeDocId, { studio: newStudio });
    const updatedPatient = { ...patientForNav, studio: newStudio };
    setPatients((prev) =>
      prev.map((p) => (p.id === selectedId ? { ...p, studio: newStudio } : p)),
    );
    const newVisible = getVisibleSections(updatedPatient);
    const visibleKeys = new Set(newVisible.map((s) => s.key));
    let nextActive = activeSection;
    if (!visibleKeys.has(activeSection)) {
      nextActive = newVisible[0]?.key ?? "anagrafica";
      setActiveSection(nextActive);
    }
    setCompleto((prev) => {
      if (!prev) return prev;
      const next = { ...prev, paziente: { ...prev.paziente, studio: newStudio } };
      if (!visibleKeys.has(activeSection)) {
        applySectionForm(nextActive, next, 0);
      } else if (activeSection === "anagrafica") {
        setFormData((fd) => ({ ...fd, studio: newStudio }));
      }
      return next;
    });
    if (previousStudio === "ACC" && newStudio === "ENTRAMBI") {
      showEcmoAddedBannerOnce(selectedId);
    }
    showToastMsg("success", `Studio aggiornato a ${studioDisplayLabel(newStudio)}`, 3000);
  }

  function handleStudioSelect(newStudio) {
    if (!patientForNav) return;
    const current = patientForNav.studio;
    if (current === newStudio) return;

    if (patientForNav.ecpr && newStudio !== "ENTRAMBI") {
      showToastMsg(
        "error",
        "Questo paziente è eCPR — il percorso deve essere sempre ACC + ECMO.",
        5000,
      );
      return;
    }

    if (isDestructiveStudioChange(current, newStudio)) {
      setStudioConfirm({ from: current, to: newStudio });
      return;
    }

    commitStudioChange(newStudio, current).catch((error) => {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    });
  }

  function handleStudioConfirmRemoval() {
    if (!studioConfirm) return;
    const { from, to } = studioConfirm;
    setStudioConfirm(null);
    commitStudioChange(to, from).catch((error) => {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    });
  }

  const bumpSuggestions = () => setSuggestionTick((t) => t + 1);

  const handleSuggestionDismiss = (suggestionId) => {
    if (!selectedId) return;
    dismissSuggestion(suggestionId, selectedId, false);
    bumpSuggestions();
  };

  const handleSuggestionAccept = async (suggestionId) => {
    if (!selectedId || !completo) return;
    const suggestion = activeSuggestions.find((s) => s.id === suggestionId);
    if (!suggestion) return;

    try {
      if (suggestionId === "farmaci_rcp_to_support") {
        const result = applySuggestion(suggestionId, completo);
        const runId = completo.ecmoRuns?.[0]?.run?.run_id
          || completo.ecmoRuns?.[0]?.run?.id
          || buildRunId(selectedId, 1);
        for (const doc of result.preEclsSupportWrites ?? []) {
          await addToCollection(paths.preEclsSupport(selectedId, runId), doc);
        }
        const refreshed = await getPazienteCompleto(selectedId);
        setCompleto(refreshed);
        dismissSuggestion(suggestionId, selectedId, true);
        bumpSuggestions();
        showToastMsg("success", "✓ Farmaci aggiunti ai supporti pre-ECLS", 3000);
        return;
      }

      const mapped = applySuggestion(suggestionId, completo);
      setFormData((prev) => ({ ...prev, ...mapped }));
      dismissSuggestion(suggestionId, selectedId, true);
      bumpSuggestions();
      showToastMsg("success", "✓ Dati copiati — salvataggio automatico tra pochi secondi", 3000);
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    }
  };

  const handleSelect = useCallback(
    async (p) => {
      await flushAutosaveIfDirty();
      setHomeView("dashboard");
      await loadPatient(p.id);
    },
    [flushAutosaveIfDirty, loadPatient],
  );

  const closePatient = useCallback(async () => {
    await flushAutosaveIfDirty();
    setSelectedId(null);
    setCompleto(null);
    setPatientLoading(false);
    setShowEcmoAddedBanner(false);
  }, [flushAutosaveIfDirty]);

  const openEditPatient = (p) => {
    setEditPt({
      id: p.id,
      patient_id: p.patient_id,
      sdo: p.sdo || "",
      cognome: p.cognome || "",
      nome: p.nome || "",
      dn: p.dn || "",
      gender: p.gender || "M",
      studio: p.studio || "ACC",
      ecpr: !!p.ecpr,
      status: p.status || "ricoverato",
      data_ingresso_icu: p.admissionDate && p.admissionDate !== "—" ? p.admissionDate : "",
    });
    setShowEditModal(true);
  };

  const handleSaveEditPatient = async () => {
    if (!editPt?.id) return;
    if (!editPt.cognome?.trim() || !editPt.nome?.trim()) {
      showToastMsg("error", "✗ Cognome e nome sono obbligatori", 5000);
      return;
    }
    setEditSaving(true);
    try {
      await updatePaziente(editPt.id, {
        sdo: editPt.sdo.trim(),
        cognome: editPt.cognome.trim(),
        nome: editPt.nome.trim(),
        dn: editPt.dn,
        gender: editPt.gender,
        studio: editPt.studio,
        ecpr: editPt.ecpr,
        status: editPt.status,
        data_ingresso_icu: editPt.data_ingresso_icu || "",
      });
      setPatients((prev) =>
        prev.map((p) =>
          p.id === editPt.id
            ? {
                ...p,
                sdo: editPt.sdo.trim(),
                cognome: editPt.cognome.trim(),
                nome: editPt.nome.trim(),
                dn: editPt.dn,
                gender: editPt.gender,
                studio: editPt.studio,
                ecpr: editPt.ecpr,
                status: editPt.status,
                admissionDate: editPt.data_ingresso_icu || "—",
              }
            : p,
        ),
      );
      if (selectedId === editPt.id && completo) {
        setCompleto({
          ...completo,
          paziente: { ...completo.paziente, ...editPt },
        });
      }
      setShowEditModal(false);
      setEditPt(null);
      showToastMsg("success", "✓ Paziente aggiornato", 3000);
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeletePatient = async (p) => {
    setDeletingPatient(true);
    try {
      await deletePazienteCompleto(p.id);
      if (selectedId === p.id) closePatient();
      setPatients((prev) => prev.filter((x) => x.id !== p.id));
      showToastMsg("success", `✓ Paziente ${p.patient_id} eliminato`, 3000);
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
      throw error;
    } finally {
      setDeletingPatient(false);
    }
  };

  const handleFieldChange = (key, val) => {
    const merged = { ...formData, [key]: val };
    const { next, autoKeys, aliveIcuSuggestion: suggestion } = applyChangeAutos(
      activeSection,
      merged,
      key,
      completo?.paziente,
      autoFilledFields,
    );
    setFormData(next);
    setAutoFilledFields(autoKeys);
    setAliveIcuSuggestion(suggestion);

    const nextOrigins = { ...fieldOriginsRef.current, [key]: "manual" };
    for (const k of autoKeys) {
      if (k !== key) nextOrigins[k] = "auto";
    }
    setFieldOrigins(nextOrigins);
    setGeminiFilledFields(geminiFilledSetFromOrigins(nextOrigins));
    void persistFieldOrigins(nextOrigins);
    setPendingConflicts((prev) => {
      const nextSet = new Set(prev);
      nextSet.delete(key);
      return nextSet;
    });
  };

  const calcDisplay = useMemo(() => ({
    pfCalc: calculatePF(formData.pao2, formData.fio2),
    pamCalc: calculatePam(formData.pas, formData.pad),
    visCalc: calculateVis(
      formData.dopamina,
      formData.dobutamina,
      formData.adrenalina,
      formData.noradren,
      formData.vasopressina,
    ),
  }), [formData]);

  const topbarAge = completo?.paziente
    ? formatAgeDisplay(
        selected?.age ?? completo.paziente.age,
        completo.paziente.dn || selected?.dn,
      )
    : null;

  const handleNewRun = async () => {
    if (!selectedId) return;
    const nextN = (ecmoRuns.length || 0) + 1;
    setRunSaving(true);
    try {
      const arresto = await getDoc(paths.arrestoCardiaco(selectedId));
      const ecpr_flag = arresto?.ecpr === true || completo?.paziente?.ecpr === true;
      await saveEcmoRun(selectedId, nextN, {
        ...createEmptyDocument("ECMO_RUN"),
        run_n: nextN,
        ecpr_flag,
      });
      const refreshed = await getPazienteCompleto(selectedId);
      const nRun = refreshed?.ecmoRuns?.length ?? nextN;
      await updatePaziente(selectedId, { n_run: nRun });
      setCompleto(refreshed);
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedId ? { ...p, ecmoRuns: nRun } : p)),
      );
      const idx = refreshed.ecmoRuns.length - 1;
      setRunIndex(idx);
      setActiveSection("ecmo_run");
      applySectionForm("ecmo_run", refreshed, idx);
      showToastMsg("success", "✓ Nuovo run ECMO creato", 3000);
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setRunSaving(false);
    }
  };

  const handleAddPatient = async () => {
    const sdoValue = newPt.sdo.trim();
    if (!sdoValue) {
      setSdoError(true);
      return;
    }
    if (!newPt.cognome?.trim() || !newPt.nome?.trim()) {
      showToastMsg("error", "✗ Cognome e nome sono obbligatori", 5000);
      return;
    }
    setSdoError(false);
    setModalSaving(true);
    try {
      const anno = newPt.data_ingresso_icu
        ? new Date(newPt.data_ingresso_icu).getFullYear()
        : new Date().getFullYear();
      const patientId = await generatePatientId(anno);
      await createPaziente(patientId, {
        patient_id: patientId,
        sdo: sdoValue,
        cognome: newPt.cognome.trim(),
        nome: newPt.nome.trim(),
        dn: newPt.dn,
        gender: newPt.gender,
        studio: newPt.studio,
        ecpr: newPt.ecpr,
        status: "ricoverato",
        data_ingresso_icu: newPt.data_ingresso_icu || "",
        data_ingresso_h: newPt.data_ingresso_h || "",
        note: newPt.note || "",
        anno,
      });
      if (pendingChiamataRef.current) {
        await updateChiamata(pendingChiamataRef.current, {
          patient_id_collegato: patientId,
          collegamento_tipo: "NUOVO",
        });
        pendingChiamataRef.current = null;
      }
      await refreshList();
      setShowModal(false);
      setNewPt({
        sdo: "",
        cognome: "",
        nome: "",
        dn: "",
        gender: "M",
        studio: "ACC",
        ecpr: false,
        data_ingresso_icu: "",
        note: "",
      });
      await loadPatient(patientId);
      showToastMsg("success", `✓ Paziente ${patientId} creato`, 3000);
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setModalSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/login");
    } catch (error) {
      showToastMsg("error", `✗ Errore: ${error.message}`, 5000);
    }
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
        <div className={`sidebar${selectedId ? " sidebar--patient" : ""}`}>
          <div className="sidebar-header">
            <div className="sidebar-logo">INVESTIGATIO CORDIS</div>
            {!selectedId && (
              <div className="sidebar-title">Registro clinico</div>
            )}
          </div>

          <div className="sidebar-main">
            {selectedId ? (
              <>
                <button type="button" className="sidebar-back-btn" onClick={closePatient}>
                  ← Dashboard
                </button>
                <div className="sidebar-commands">
                  {patientForNav && (
                    <div className="sidebar-prog-wrap">
                      <ProgressBar patient={patientForNav} />
                    </div>
                  )}
                  <GeminiPanel
                    patientId={activePatientId}
                    activeSection={activeSection}
                    sectionLabel={ALL_SECTIONS.find((s) => s.key === activeSection)?.label}
                    extractContext={geminiExtractContext}
                    onExtracted={handleGeminiExtraction}
                    onToast={showToastMsg}
                    onError={(msg) => showToastMsg("error", `✗ ${msg}`, 5000)}
                    extractedCount={geminiExtractCount}
                  />
                </div>
              </>
            ) : (
              <nav className="sidebar-nav" aria-label="Viste principali">
                <button
                  type="button"
                  className={`sidebar-nav-btn${homeView === "dashboard" ? " active" : ""}`}
                  onClick={() => setHomeView("dashboard")}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  className={`sidebar-nav-btn${homeView === "elenco" ? " active" : ""}`}
                  onClick={() => setHomeView("elenco")}
                >
                  Elenco
                </button>
                <button
                  type="button"
                  className="sidebar-nav-btn"
                  onClick={() => navigate("/chiamate")}
                >
                  Chiamate AREU
                </button>
              </nav>
            )}
          </div>

          <div className="sidebar-settings">
            <div className="sidebar-footer-actions">
              <Link to="/settings" className="settings-link">⚙ Impostazioni</Link>
              <button type="button" className="sidebar-logout" onClick={handleLogout}>
                Esci
              </button>
            </div>
          </div>
        </div>

        {/* MAIN */}
        <div className="main">
          {!selectedId ? (
            homeView === "dashboard" ? (
              <PatientDashboard
                patients={patients}
                loading={listLoading}
                onSelectPatient={handleSelect}
                onAddPatient={() => setShowModal(true)}
              />
            ) : (
              <PatientElenco
                patients={patients}
                loading={listLoading}
                onSelectPatient={handleSelect}
                onAddPatient={() => setShowModal(true)}
                onEditPatient={openEditPatient}
                onDeletePatient={handleDeletePatient}
                deleting={deletingPatient}
              />
            )
          ) : patientLoading ? (
            <div className="patient-loading">Caricamento paziente...</div>
          ) : !completo?.paziente ? (
            <div className="patient-loading">Paziente non trovato su Firestore.</div>
          ) : (
            <>
              <div className="topbar">
                <div className="topbar-row">
                  <button type="button" className="topbar-back" onClick={closePatient}>
                    ← Indietro
                  </button>
                  <div>
                  <div className="pt-name">
                    {(selected?.cognome || completo.paziente.cognome)}{" "}
                    {(selected?.nome || completo.paziente.nome)}
                  </div>
                  <div className="pt-sub">
                    <span>ID {completo.paziente.patient_id || activeDocId}</span><span>·</span>
                    <span>SDO {completo.paziente.sdo || selected?.sdo}</span><span>·</span>
                    <span>Nato/a {completo.paziente.dn || selected?.dn}</span><span>·</span>
                    <span>{topbarAge ?? "—"}</span><span>·</span>
                    <span style={{fontWeight:500}}>Ultimo: {selected.lastUpdate}</span>
                  </div>
                  <div className="header-badges">
                    <StudioSelector
                      studio={completo.paziente.studio ?? selected?.studio}
                      ecpr={completo.paziente.ecpr ?? selected?.ecpr}
                      onSelect={handleStudioSelect}
                    />
                    {(completo.paziente.ecpr || selected?.ecpr) && (
                      <span className="badge badge-ecpr">eCPR</span>
                    )}
                    <StatusBadge status={completo.paziente.status ?? selected?.status} />
                    <span className="badge" style={{background:"#f1f0eb",color:"var(--text-mid)"}}>{completedCount}/{visibleSections.length} sezioni</span>
                  </div>
                  </div>
                </div>
                <SaveStatusIndicator
                  status={saveStatus}
                  lastSavedAt={lastSavedAt}
                  saveNow={saveNow}
                  errorMessage={errorMessage}
                />
              </div>

              {/* NAV grouped by category */}
              <div className="section-nav-wrap">
                <div className="section-group-row">
                  {Object.entries(grouped).map(([grp, secs]) => (
                    <div key={grp} className="nav-group">
                      <div className={`nav-group-head${grp === "ecmo" ? " ecmo-head" : grp === "ecpr" ? " ecpr-head" : grp === "outcome" ? " out-head" : ""}`}>
                        {GROUP_LABELS[grp] || grp}
                      </div>
                      <div className="nav-group-tabs">
                        {secs.map(s => (
                          <button key={s.key} className={tabClass(s, activeSection===s.key)} onClick={() => handleSectionChange(s.key)}>
                            <div className={dotClass(s, patientForNav?.sections[s.key])}/>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {ECMO_SECTION_KEYS.has(activeSection) && (
                <div className="run-bar">
                  {ecmoRuns.length === 0 ? (
                    <>
                      <span>Nessun run ECMO registrato. Crea il primo run per iniziare.</span>
                      <button type="button" className="run-new" onClick={handleNewRun}>+ Nuovo Run</button>
                    </>
                  ) : (
                    <>
                      <span>Run attivo:</span>
                      {ecmoRuns.map((r, i) => (
                        <button
                          key={r.run?.id || i}
                          type="button"
                          className={`run-pill${runIndex === i ? " active" : ""}`}
                          onClick={() => handleRunChange(i)}
                        >
                          Run {r.run?.run_n ?? i + 1}
                          <span className="run-duration">
                            · {formatRunDuration(
                              r.run?.start_date,
                              r.run?.start_time,
                              r.run?.end_date,
                              r.run?.end_time,
                            )}
                          </span>
                        </button>
                      ))}
                      <button type="button" className="run-new" onClick={handleNewRun}>+ Nuovo Run</button>
                    </>
                  )}
                </div>
              )}

              <div className="form-area">
                {showEcmoAddedBanner && (
                  <div className="ecmo-added-banner" role="status">
                    <span>
                      Percorso ECMO aggiunto. I dati ACC sono conservati. Puoi ora compilare le sezioni ECMO.
                    </span>
                    <button
                      type="button"
                      className="ecmo-added-banner-close"
                      aria-label="Chiudi"
                      onClick={dismissEcmoAddedBanner}
                    >
                      ×
                    </button>
                  </div>
                )}
                {activeSuggestions.length > 0 && (
                  <SuggestionBanner
                    suggestion={activeSuggestions[0]}
                    onAccept={handleSuggestionAccept}
                    onDismiss={handleSuggestionDismiss}
                  />
                )}
                <SectionForm
                  sectionKey={activeSection}
                  data={formData}
                  onChange={handleFieldChange}
                  autoFilledFields={autoFilledFields}
                  geminiFilledFields={geminiFilledFields}
                  pendingConflicts={pendingConflicts}
                  calcDisplay={calcDisplay}
                  aliveIcuSuggestion={aliveIcuSuggestion}
                  onAcceptAliveIcu={() => {
                    if (aliveIcuSuggestion) {
                      handleFieldChange("alive_icu", aliveIcuSuggestion);
                      setAliveIcuSuggestion(null);
                    }
                  }}
                  onDismissAliveIcu={() => setAliveIcuSuggestion(null)}
                  photoUploaderProps={activeSection === "ps" ? photoUploaderProps : null}
                  innovianDiaryProps={
                    INNOVIAN_DIARY_SECTIONS.has(activeSection)
                      ? {
                          sectionKey: activeSection,
                          formData,
                          patient: completo?.paziente,
                          sectionForms: SECTION_FORMS,
                        }
                      : null
                  }
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODAL conferma rimozione percorso studio */}
      {studioConfirm && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setStudioConfirm(null)}>
          <div className="modal">
            <div className="modal-title">Conferma cambio studio</div>
            <p className="modal-body-text">
              Stai rimuovendo il percorso {removedPathLabel(studioConfirm.to)} da questo paziente.
              {" "}
              Le sezioni {removedPathLabel(studioConfirm.to)} già compilate rimarranno su Firestore
              ma non saranno più visibili nell&apos;app. Sei sicuro?
            </p>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setStudioConfirm(null)}>
                Annulla
              </button>
              <button type="button" className="btn-confirm-danger" onClick={handleStudioConfirmRemoval}>
                Conferma rimozione
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL modifica paziente */}
      {showEditModal && editPt && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowEditModal(false)}>
          <div className="modal modal-wide">
            <div className="modal-title">Modifica paziente — {editPt.patient_id}</div>
            <div className="modal-fields">
              <div className="modal-field">
                <label>SDO</label>
                <input
                  type="text"
                  value={editPt.sdo}
                  onChange={(e) => setEditPt((p) => ({ ...p, sdo: e.target.value }))}
                />
              </div>
              {[
                { key: "cognome", label: "Cognome" },
                { key: "nome", label: "Nome" },
                { key: "dn", label: "Data di nascita", type: "date" },
              ].map((f) => (
                <div className="modal-field" key={f.key}>
                  <label>{f.label}</label>
                  <input
                    type={f.type || "text"}
                    value={editPt[f.key]}
                    onChange={(e) => setEditPt((p) => ({ ...p, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
              <div className="modal-field">
                <label>Data ingresso ICU</label>
                <input
                  type="date"
                  value={editPt.data_ingresso_icu}
                  onChange={(e) => setEditPt((p) => ({ ...p, data_ingresso_icu: e.target.value }))}
                />
              </div>
              <div className="modal-field">
                <label>Sesso</label>
                <select
                  value={editPt.gender}
                  onChange={(e) => setEditPt((p) => ({ ...p, gender: e.target.value }))}
                >
                  <option value="M">Maschio</option>
                  <option value="F">Femmina</option>
                </select>
              </div>
              <div className="modal-field">
                <label>Stato</label>
                <select
                  value={editPt.status}
                  onChange={(e) => setEditPt((p) => ({ ...p, status: e.target.value }))}
                >
                  <option value="ricoverato">Ricoverato</option>
                  <option value="dimesso">Dimesso</option>
                  <option value="deceduto">Deceduto</option>
                </select>
              </div>
              <div className="modal-field">
                <label>Studio</label>
                <select
                  value={editPt.studio}
                  onChange={(e) => setEditPt((p) => ({ ...p, studio: e.target.value }))}
                >
                  <option value="ACC">Solo ACC</option>
                  <option value="ECMO">Solo ECMO</option>
                  <option value="ENTRAMBI">ACC + ECMO</option>
                </select>
              </div>
              <div className="modal-field">
                <label>eCPR</label>
                <select
                  value={editPt.ecpr ? "si" : "no"}
                  onChange={(e) => setEditPt((p) => ({ ...p, ecpr: e.target.value === "si" }))}
                >
                  <option value="no">No</option>
                  <option value="si">Sì</option>
                </select>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setShowEditModal(false)}>
                Annulla
              </button>
              <button
                type="button"
                className="btn-confirm"
                onClick={handleSaveEditPatient}
                disabled={editSaving}
              >
                {editSaving ? "Salvataggio…" : "Salva modifiche"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL nuovo paziente */}
      {showModal && (
        <div className="modal-overlay" onClick={e=>e.target===e.currentTarget&&setShowModal(false)}>
          <div className="modal">
            <div className="modal-title">Nuovo paziente</div>
            <div className="modal-fields">
              <div className="modal-field">
                <label>SDO</label>
                <input
                  type="text"
                  className={sdoError ? "error" : ""}
                  value={newPt.sdo}
                  onChange={(e) => {
                    setNewPt((p) => ({ ...p, sdo: e.target.value }));
                    if (e.target.value.trim()) setSdoError(false);
                  }}
                  placeholder="SDO"
                />
                {sdoError && <div className="modal-field-error">SDO obbligatorio</div>}
              </div>
              <div className="modal-field">
                <label>Data ingresso ICU (per ID anonimo)</label>
                <input
                  type="date"
                  value={newPt.data_ingresso_icu}
                  onChange={(e) => setNewPt((p) => ({ ...p, data_ingresso_icu: e.target.value }))}
                />
              </div>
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
              <button className="btn-confirm" onClick={handleAddPatient} disabled={modalSaving}>Aggiungi</button>
            </div>
          </div>
        </div>
      )}
      <GeminiReviewModal
        open={showGeminiModal}
        activeSectionLabel={ALL_SECTIONS.find((s) => s.key === activeSection)?.label || activeSection}
        patientName={
          selected
            ? `${selected.cognome || ""} ${selected.nome || ""}`.trim()
            : completo?.paziente
              ? `${completo.paziente.cognome || ""} ${completo.paziente.nome || ""}`.trim()
              : ""
        }
        sectionsReview={geminiReviewData?.sectionsReview}
        onApply={applyGeminiResults}
        onCancel={() => {
          setShowGeminiModal(false);
          setGeminiReviewData(null);
          setPendingConflicts(new Set());
        }}
      />

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </>
  );
}
