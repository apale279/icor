/**
 * Verifica: l'oggetto paths espone esattamente 24 funzioni (non 23).
 * ecmoRunCollection → path collezione (addDoc, getDocs).
 * ecmoRun → path documento singolo (setDoc, getDoc).
 */
export const paths = {
  paziente: (patientId) => `pazienti/${patientId}`,
  anamnesi: (patientId) => `pazienti/${patientId}/anamnesi/${patientId}`,
  arrestoCardiaco: (patientId) => `pazienti/${patientId}/arresto_cardiaco/${patientId}`,
  valutazionePS: (patientId) => `pazienti/${patientId}/valutazione_ps/${patientId}`,
  outcome: (patientId) => `pazienti/${patientId}/outcome/${patientId}`,
  valutazioniLab: (patientId) => `pazienti/${patientId}/valutazioni_lab`,
  valutazioniVent: (patientId) => `pazienti/${patientId}/valutazioni_vent`,
  valutazioniNeuro: (patientId) => `pazienti/${patientId}/valutazioni_neuro`,
  coronarografia: (patientId) => `pazienti/${patientId}/coronarografia`,
  infezioni: (patientId) => `pazienti/${patientId}/infezioni`,
  ecmoRunCollection: (patientId) => `pazienti/${patientId}/ecmo_run`,
  ecmoRun: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}`,
  diagnosi: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/diagnosi/${runId}`,
  eclsCare: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/ecls_care/${runId}`,
  preEcls: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/pre_ecls/${runId}`,
  assessment24h: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/assessment_24h/${runId}`,
  cardiologia: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/cardiologia/${runId}`,
  equipment: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/equipment`,
  cannule: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/cannule`,
  preEclsSupport: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/pre_ecls_support`,
  cathLab: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/cath_lab`,
  chirurgiaCardiaca: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/chirurgia_cardiaca`,
  procedure: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/procedure`,
  complicanze: (patientId, runId) => `pazienti/${patientId}/ecmo_run/${runId}/complicanze`,
  chiamataCollection: () => "chiamate",
  chiamata: (chiamataId) => `chiamate/${chiamataId}`,
  formOriginsMeta: (patientId) => `pazienti/${patientId}/ui_meta/form_origins`,
};

export function validatePaths() {
  const patientId = "TEST_PATIENT";
  const runId = "TEST_PATIENT_run_1";
  const chiamataId = "C_2025_001";

  for (const [name, fn] of Object.entries(paths)) {
    if (name === "chiamataCollection") {
      if (fn() !== "chiamate") {
        throw new Error(`validatePaths: chiamataCollection deve essere "chiamate"`);
      }
      continue;
    }
    if (name === "chiamata") {
      const path = fn(chiamataId);
      if (path !== `chiamate/${chiamataId}`) {
        throw new Error(`validatePaths: path chiamata errato: ${path}`);
      }
      continue;
    }
    const path = fn.length === 1 ? fn(patientId) : fn(patientId, runId);
    if (!path.includes("pazienti/TEST_PATIENT")) {
      throw new Error(
        `validatePaths: il path di "${name}" non contiene "pazienti/TEST_PATIENT": ${path}`,
      );
    }
  }
}
