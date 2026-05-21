import { createEmptyDocument } from "../schema/db-schema.js";

export const LAB_KEYS = new Set([
  "ega_date", "ega_time", "ph", "pao2", "paco2", "fio2", "pf", "hco3", "be", "so2", "ht", "hb",
  "fo2hb", "fcohb", "fmethb", "fhhb", "o2hb", "na", "k", "ca", "cl", "anion_gap", "osm", "glu",
  "lac", "dimero", "fbg", "inr", "pttr", "wbc", "n", "l", "mono", "plt", "pcr", "pct", "crea",
  "urea", "bili", "cto2", "run_id",
]);

export const VENT_KEYS = new Set([
  "vent_date", "vent_time", "mod_vent", "vt", "fr", "peep", "plat", "picco", "crs",
  "fio2_ecmo", "gas_flow_ecmo", "pmedie", "run_id",
]);

export const NEURO_KEYS = new Set([
  "exitus", "saps2", "temp", "dissedazione", "enolasa", "npi_dx", "npi_sx", "corneale",
  "carenale", "fmt", "n20", "gcs_e", "gcs_v", "gcs_m", "eeg_continuo", "ct", "rm",
  "t_target", "t_ingresso", "t_max", "t_min",
]);

const CACG_KEYS = new Set(["cacg", "esito_cacg", "pci", "cch"]);

const TIMEPOINT_BY_SECTION = {
  ammissione: "AMMISSIONE",
  "6-12h": "6-12H",
  day1: "DAY1",
  day2: "DAY2",
  day3: "DAY3",
};

function pick(obj, keys) {
  const out = {};
  keys.forEach((k) => {
    if (obj && obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

function renameKeys(obj, map) {
  const out = { ...obj };
  Object.entries(map).forEach(([from, to]) => {
    if (out[from] !== undefined) {
      out[to] = out[from];
      delete out[from];
    }
  });
  return out;
}

function findByTimepoint(list, timepoint) {
  if (!list?.length) return null;
  const matches = list.filter((d) => d.timepoint === timepoint);
  return matches[matches.length - 1] || null;
}

function stripMeta(doc) {
  if (!doc) return null;
  const out = { ...doc };
  delete out.id;
  delete out.updated_at;
  return out;
}

export function mapUiToFirestore(sectionKey, formData) {
  const data = { ...formData };

  if (sectionKey === "arresto" || sectionKey === "ecpr_acc") {
    if (data.altri_arr !== undefined) {
      data.altri_arr_24h = data.altri_arr;
      delete data.altri_arr;
    }
  }

  if (sectionKey === "ps") {
    renameKeys(data, { n: "n_val", l: "l_val" });
  }

  if (sectionKey === "ecpr_acc") {
    renameKeys(data, {
      adrenalina: "adrenalina_n",
      rosc_interc: "rosc_intercorrenti",
    });
    if (typeof data.ems_on_scene === "boolean") {
      data.ems_on_scene = data.ems_on_scene ? "true" : "";
    }
  }

  if (sectionKey === "ecpr_incan") {
    renameKeys(data, {
      map: "map_val",
      po2: "ega_po2",
      pco2: "ega_pco2",
      lac: "ega_lac",
    });
  }

  if (TIMEPOINT_BY_SECTION[sectionKey] || sectionKey === "ecpr_24h") {
    renameKeys(data, { n: "n_val", l: "l_val" });
    delete data.admission_date;
    delete data.admission_time;
  }

  if (sectionKey === "cardiologia") {
    renameKeys(data, {
      dopamina: "dose_dopamina",
      dobutamina: "dose_dobutamina",
      adrenalina: "dose_adrenalina",
      vasopressina: "dose_vasopressina",
      noradren: "dose_noradren",
    });
  }

  if (sectionKey === "ecmo_cannule") {
    return {
      aim: data.aim_d || "",
      vaso: data.vaso_d || "",
      fr: data.fr_d ?? null,
      manufacturer: data.manuf_d || "",
      cannula: data.cannula_d || "",
      percutaneous: data.percutaneous_d ?? false,
      pre_existing: data.preexisting_d ?? false,
    };
  }

  if (TIMEPOINT_BY_SECTION[sectionKey]) {
    const lab = pick(data, [...LAB_KEYS]);
    renameKeys(lab, { n: "n_val", l: "l_val" });
    return lab;
  }

  return data;
}

export function mapFirestoreToUi(sectionKey, data) {
  if (!data) return {};
  const ui = { ...data };

  if (sectionKey === "arresto" || sectionKey === "ecpr_acc") {
    if (ui.altri_arr_24h !== undefined) {
      ui.altri_arr = ui.altri_arr_24h;
      delete ui.altri_arr_24h;
    }
  }

  if (sectionKey === "ps") {
    renameKeys(ui, { n_val: "n", l_val: "l" });
  }

  if (sectionKey === "ecpr_acc") {
    renameKeys(ui, {
      adrenalina_n: "adrenalina",
      rosc_intercorrenti: "rosc_interc",
    });
    if (ui.ems_on_scene === "true") ui.ems_on_scene = true;
    if (ui.ems_on_scene === "") ui.ems_on_scene = false;
  }

  if (sectionKey === "ecpr_incan") {
    renameKeys(ui, {
      map_val: "map",
      ega_po2: "po2",
      ega_pco2: "pco2",
      ega_lac: "lac",
    });
  }

  if (TIMEPOINT_BY_SECTION[sectionKey] || sectionKey === "ecpr_24h") {
    renameKeys(ui, { n_val: "n", l_val: "l" });
  }

  if (sectionKey === "cardiologia") {
    renameKeys(ui, {
      dose_dopamina: "dopamina",
      dose_dobutamina: "dobutamina",
      dose_adrenalina: "adrenalina",
      dose_vasopressina: "vasopressina",
      dose_noradren: "noradren",
    });
  }

  if (sectionKey === "ecmo_cannule") {
    const latest = Array.isArray(data) ? data[data.length - 1] : data;
    const d = latest || {};
    return {
      aim_d: d.aim || "",
      vaso_d: d.vaso || "",
      fr_d: d.fr ?? null,
      manuf_d: d.manufacturer || "",
      cannula_d: d.cannula || "",
      percutaneous_d: d.percutaneous ?? false,
      preexisting_d: d.pre_existing ?? false,
      aim_r: "",
      vaso_r: "",
      fr_r: null,
      manuf_r: "",
      cannula_r: "",
      percutaneous_r: false,
      preexisting_r: false,
    };
  }

  return ui;
}

function mergeTimepointForm(lab, vent, neuro, cacg) {
  return {
    ...(mapFirestoreToUi("ammissione", stripMeta(lab) || {})),
    ...(vent ? pick(mapFirestoreToUi("ammissione", stripMeta(vent)), [...VENT_KEYS]) : {}),
    ...(neuro ? pick(mapFirestoreToUi("ecpr_24h", stripMeta(neuro)), [...NEURO_KEYS]) : {}),
    ...(cacg ? pick(stripMeta(cacg) || {}, [...CACG_KEYS]) : {}),
  };
}

export function loadSectionFormData(sectionKey, completo, runIndex = 0) {
  if (!completo) return {};

  const run = completo.ecmoRuns?.[runIndex];
  const tp = TIMEPOINT_BY_SECTION[sectionKey];

  switch (sectionKey) {
    case "anagrafica":
      return mapFirestoreToUi("anagrafica", stripMeta(completo.paziente) || {});
    case "anamnesi":
    case "ecpr_anamnesi":
      return mapFirestoreToUi(sectionKey, stripMeta(completo.anamnesi) || createEmptyDocument("ANAMNESI"));
    case "arresto":
    case "ecpr_acc":
    case "ecpr_incan":
      return mapFirestoreToUi(sectionKey, stripMeta(completo.arrestoCardiaco) || {});
    case "ps":
      return mapFirestoreToUi("ps", stripMeta(completo.valutazionePS) || {});
    case "ecpr_24h": {
      const doc = findByTimepoint(completo.valutazioniNeuro, "ECPR-24H");
      return mapFirestoreToUi("ecpr_24h", stripMeta(doc) || {});
    }
    case "outcome":
      return mapFirestoreToUi("outcome", stripMeta(completo.outcome) || {});
    case "ecmo_run":
      return stripMeta(run?.run) || createEmptyDocument("ECMO_RUN");
    case "pre_ecls":
      return stripMeta(run?.preEcls) || createEmptyDocument("PRE_ECLS");
    case "24h_ecls":
      return stripMeta(run?.assessment24h) || createEmptyDocument("ASSESSMENT_24H");
    case "ecmo_diagnosi":
      return stripMeta(run?.diagnosi) || createEmptyDocument("ECMO_DIAGNOSI");
    case "ecmo_care":
      return stripMeta(run?.eclsCare) || createEmptyDocument("ECLS_CARE");
    case "cardiologia":
      return mapFirestoreToUi("cardiologia", stripMeta(run?.cardiologia) || {});
    case "ecmo_equipment": {
      const list = run?.equipment || [];
      return stripMeta(list[list.length - 1]) || createEmptyDocument("ECMO_EQUIPMENT");
    }
    case "ecmo_cannule":
      return mapFirestoreToUi("ecmo_cannule", run?.cannule || []);
    case "cath_lab": {
      const list = run?.cathLab || [];
      return stripMeta(list[list.length - 1]) || createEmptyDocument("CATH_LAB");
    }
    case "chir_cardiaca": {
      const list = run?.chirurgiaCardiaca || [];
      return stripMeta(list[list.length - 1]) || createEmptyDocument("CHIRURGIA_CARDIACA");
    }
    default:
      if (tp) {
        const lab = findByTimepoint(completo.valutazioniLab, tp);
        const vent = findByTimepoint(completo.valutazioniVent, tp);
        const neuro = findByTimepoint(completo.valutazioniNeuro, tp);
        const cacg = findByTimepoint(completo.coronarografia, tp);
        return mergeTimepointForm(lab, vent, neuro, cacg);
      }
      return {};
  }
}

export function buildSectionsState(completo, patient) {
  const sections = {};
  if (!completo || !patient) return sections;

  const visibleKeys = [
    "anagrafica", "anamnesi", "arresto", "ps", "ecpr_anamnesi", "ecpr_acc", "ecpr_incan", "ecpr_24h",
    "ammissione", "6-12h", "day1", "day2", "day3", "ecmo_run", "pre_ecls", "24h_ecls",
    "ecmo_equipment", "ecmo_cannule", "ecmo_diagnosi", "ecmo_care", "cardiologia", "cath_lab",
    "chir_cardiaca", "outcome",
  ];

  visibleKeys.forEach((key) => {
    const data = loadSectionFormData(key, completo, 0);
    const hasValue = Object.entries(data).some(([k, v]) => {
      if (k === "updated_at") return false;
      if (v === null || v === "" || v === undefined) return false;
      if (typeof v === "boolean") return v === true;
      if (typeof v === "number") return true;
      return String(v).trim() !== "";
    });
    sections[key] = hasValue;
  });

  return sections;
}

export function patientListItem(p) {
  const patientId = p.patient_id || p.id;
  return {
    id: patientId,
    patient_id: patientId,
    sdo: p.sdo || "",
    cognome: p.cognome || "",
    nome: p.nome || "",
    dn: p.dn || "",
    age: p.age ?? null,
    gender: p.gender || "",
    studio: p.studio || "",
    ecpr: !!p.ecpr,
    admissionDate: p.data_ingresso_icu || p.data_ingresso_h || "—",
    lastUpdate: "—",
    status: p.status || "ricoverato",
    ecmoRuns: p.n_run ?? 0,
    foto: Array.isArray(p.foto) ? p.foto : [],
    sections: {},
  };
}
