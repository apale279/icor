import { createEmptyDocument } from "./db-schema.js";

const COLLECTIONS = [
  "PAZIENTE",
  "ANAMNESI",
  "ARRESTO_CARDIACO",
  "VALUTAZIONE_PS",
  "VALUTAZIONI_LAB",
  "VALUTAZIONI_VENT",
  "VALUTAZIONI_NEURO",
  "CORONAROGRAFIA",
  "INFEZIONI",
  "OUTCOME",
  "ECMO_RUN",
  "ECMO_EQUIPMENT",
  "ECMO_CANNULE",
  "ECMO_DIAGNOSI",
  "ECLS_CARE",
  "PRE_ECLS",
  "ASSESSMENT_24H",
  "CARDIOLOGIA",
  "CATH_LAB",
  "CHIRURGIA_CARDIACA",
  "ECMO_PROCEDURE",
  "ECMO_COMPLICANZE",
];

const FIELD_HINTS = {
  lac: "Lattato arterioso (mmol/L). Valori elevati indicano ipoperfusione tissutale.",
  ph: "pH arterioso da gas ematico.",
  pao2: "Pressione parziale ossigeno arterioso (mmHg).",
  paco2: "Pressione parziale anidride carbonica arteriosa (mmHg).",
  fio2: "Frazione di ossigeno inspirata (0-1 o %).",
  pf: "Rapporto P/F (PaO2/FiO2).",
  gcs_e: "GCS componente occhi (apertura).",
  gcs_v: "GCS componente verbale.",
  gcs_m: "GCS componente motorio.",
  hb: "Emoglobina (g/dL).",
  wbc: "Globuli bianchi.",
  plt: "Piastrine.",
  crea: "Creatinina sierica.",
  peso: "Peso corporeo in kg.",
  altezza: "Altezza in cm.",
  bmi: "Indice di massa corporea.",
};

function defaultForType(value) {
  if (typeof value === "boolean") return false;
  if (typeof value === "number") return null;
  return "";
}

export function buildFieldConfigKey(collectionName, fieldKey) {
  return `${collectionName}_${fieldKey}`;
}

export function getBuiltinFieldDefaults() {
  const configs = {};

  for (const collectionName of COLLECTIONS) {
    const schema = createEmptyDocument(collectionName);
    for (const [fieldKey, value] of Object.entries(schema)) {
      if (fieldKey === "created_at" || fieldKey === "updated_at" || fieldKey === "timepoint" || fieldKey === "run_id") {
        continue;
      }
      const key = buildFieldConfigKey(collectionName, fieldKey);
      configs[key] = {
        collectionName,
        fieldKey,
        ai_description: FIELD_HINTS[fieldKey] || `${fieldKey.replace(/_/g, " ")} (${collectionName})`,
        default_value: defaultForType(value),
        allowed_values: [],
        range_min: null,
        range_max: null,
        user_modified: false,
        show_to_ai: true,
      };
    }
  }

  return configs;
}

export const SETTINGS_COLLECTIONS = COLLECTIONS;
