import { calculateCprTotal } from "../services/auto-calculations.js";

function formatFieldValue(value, type) {
  if (type === "bool") {
    if (value === true) return "Sì";
    if (value === false) return "No";
    return "—";
  }
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function buildInnovianDiaryText(sectionKey, formData, patient, sectionForms) {
  const cfg = sectionForms[sectionKey];
  if (!cfg) return "";

  const lines = [];
  const now = new Date();
  const patientName = [patient?.cognome, patient?.nome].filter(Boolean).join(" ").trim();
  const pid = patient?.patient_id || patient?.id || "";

  lines.push(`DIARIO INNOVIAN — ${cfg.title || sectionKey}`);
  lines.push(`Paziente: ${patientName || "—"} (ID ${pid || "—"})`);
  if (patient?.sdo) lines.push(`SDO: ${patient.sdo}`);
  if (patient?.dn) lines.push(`Data di nascita: ${patient.dn}`);
  lines.push(`Generato: ${now.toLocaleString("it-IT")}`);
  lines.push("");

  for (const sub of cfg.subsections) {
    lines.push(`--- ${sub.title} ---`);
    for (const f of sub.fields) {
      lines.push(`${f.label}: ${formatFieldValue(formData[f.key], f.type)}`);
    }
    lines.push("");
  }

  if (sectionKey === "arresto") {
    const cprTotal = calculateCprTotal(formData.no_flow, formData.low_flow);
    if (cprTotal !== null) {
      lines.push("--- Calcoli ---");
      lines.push(`Durata CPR totale: ${cprTotal} min`);
      lines.push("");
    }
  }

  return lines.join("\r\n");
}

export const INNOVIAN_DIARY_SECTIONS = new Set(["anamnesi", "arresto", "ps"]);
