import { getFlatSectionFields } from "./section-fields.js";

export function getVisibleSectionKeys(patient, allSections) {
  if (!patient) return [];
  return allSections
    .filter((s) => {
      if (s.onlyStudy && !s.onlyStudy.includes(patient.studio)) return false;
      if (s.onlyEcpr && !patient.ecpr) return false;
      return true;
    })
    .map((s) => s.key);
}

/** Contesto sezioni per estrazione Gemini multi-tab. */
export function buildGeminiExtractContext(
  patient,
  allSections,
  sectionForms,
  fieldConfigsGlobal,
  activeSection,
) {
  const keys = getVisibleSectionKeys(patient, allSections);
  const sections = {};

  for (const sectionKey of keys) {
    const fields = getFlatSectionFields(sectionKey, sectionForms);
    const sectionFieldConfigs = {};
    for (const f of fields) {
      const configKey = `${f.collection}_${f.key}`;
      sectionFieldConfigs[f.key] = {
        ...(fieldConfigsGlobal[configKey] || {}),
        configKey,
      };
    }
    const visibleFields = fields.filter((f) => sectionFieldConfigs[f.key]?.show_to_ai !== false);
    if (!visibleFields.length) continue;

    const meta = allSections.find((s) => s.key === sectionKey);
    sections[sectionKey] = {
      key: sectionKey,
      label: meta?.label || sectionKey,
      isActive: sectionKey === activeSection,
      fields: visibleFields,
      fieldConfigs: sectionFieldConfigs,
    };
  }

  return { activeSection, sections };
}

/** Sezioni aggiornabili con merge su documento singolo (altre tab). */
const DIRECT_MERGE_SECTIONS = new Set([
  "anagrafica",
  "anamnesi",
  "arresto",
  "ps",
  "outcome",
  "ecpr_anamnesi",
  "ecpr_acc",
  "ecpr_incan",
]);

const ECMO_RUN_MERGE_SECTIONS = new Set([
  "ecmo_run",
  "pre_ecls",
  "24h_ecls",
  "ecmo_diagnosi",
  "ecmo_care",
  "cardiologia",
]);

/**
 * Indica se i campi Gemini possono essere scritti su Firestore senza aprire la tab.
 * Le sezioni timepoint/collection (ammissione, day1, equipment…) vanno applicate sulla tab aperta.
 */
export function canPersistGeminiToOtherTab(sectionKey, ecmoRunsCount = 0) {
  if (DIRECT_MERGE_SECTIONS.has(sectionKey)) {
    return { ok: true };
  }
  if (ECMO_RUN_MERGE_SECTIONS.has(sectionKey)) {
    if (ecmoRunsCount > 0) return { ok: true };
    return { ok: false, reason: "Nessun run ECMO attivo" };
  }
  return {
    ok: false,
    reason: "Apri quella tab — il salvataggio automatico applicherà i campi",
  };
}
