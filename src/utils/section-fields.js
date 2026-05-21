import { LAB_KEYS, VENT_KEYS, NEURO_KEYS } from "../pages/patientDB-data.js";

export const SECTION_DEFAULT_COLLECTION = {
  anagrafica: "PAZIENTE",
  anamnesi: "ANAMNESI",
  arresto: "ARRESTO_CARDIACO",
  ps: "VALUTAZIONE_PS",
  ecpr_anamnesi: "ANAMNESI",
  ecpr_acc: "ARRESTO_CARDIACO",
  ecpr_incan: "ARRESTO_CARDIACO",
  ecpr_24h: "VALUTAZIONI_NEURO",
  ammissione: "VALUTAZIONI_LAB",
  "6-12h": "VALUTAZIONI_LAB",
  day1: "VALUTAZIONI_LAB",
  day2: "VALUTAZIONI_LAB",
  day3: "VALUTAZIONI_LAB",
  ecmo_run: "ECMO_RUN",
  pre_ecls: "PRE_ECLS",
  "24h_ecls": "ASSESSMENT_24H",
  ecmo_equipment: "ECMO_EQUIPMENT",
  ecmo_cannule: "ECMO_CANNULE",
  ecmo_diagnosi: "ECMO_DIAGNOSI",
  ecmo_care: "ECLS_CARE",
  cardiologia: "CARDIOLOGIA",
  cath_lab: "CATH_LAB",
  chir_cardiaca: "CHIRURGIA_CARDIACA",
  outcome: "OUTCOME",
};

const CACG_KEYS = new Set(["cacg", "esito_cacg", "pci", "cch"]);
const HEMO_KEYS = new Set([
  "hemo_date", "hemo_time", "pas", "pad", "pam", "svo2", "co", "ci", "paop", "paps", "papd", "papm",
]);

export function collectionForField(fieldKey, sectionKey) {
  if (LAB_KEYS.has(fieldKey)) return "VALUTAZIONI_LAB";
  if (VENT_KEYS.has(fieldKey)) return "VALUTAZIONI_VENT";
  if (NEURO_KEYS.has(fieldKey)) return "VALUTAZIONI_NEURO";
  if (CACG_KEYS.has(fieldKey)) return "CORONAROGRAFIA";
  if (HEMO_KEYS.has(fieldKey)) return "VALUTAZIONI_LAB";
  return SECTION_DEFAULT_COLLECTION[sectionKey] || "PAZIENTE";
}

export function getFlatSectionFields(sectionKey, sectionForms) {
  const cfg = sectionForms[sectionKey];
  if (!cfg?.subsections) return [];
  return cfg.subsections.flatMap((sub) =>
    sub.fields.map((f) => ({
      ...f,
      collection: collectionForField(f.key, sectionKey),
    })),
  );
}

export function mapFieldConfigsForSection(sectionFields, allConfigs) {
  const out = {};
  for (const f of sectionFields) {
    const configKey = `${f.collection}_${f.key}`;
    out[f.key] = { ...(allConfigs[configKey] || {}), configKey };
  }
  return out;
}
