/** @typedef {"ricoverato" | "dimesso" | "deceduto"} PatientStatus */

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const MS_PER_YEAR = 365.25 * MS_PER_DAY;

function parseDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

function combineDateTime(dateStr, timeStr) {
  if (!dateStr) return null;
  const t = timeStr && String(timeStr).trim() ? String(timeStr).trim() : "00:00";
  return parseDate(`${dateStr}T${t}`);
}

function addDaysIso(isoDate, days) {
  const d = parseDate(isoDate);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isEmptyFieldValue(value) {
  return value === null || value === undefined || value === "";
}

export function calculateAge(dn) {
  const birth = parseDate(dn);
  if (!birth) return null;
  const today = new Date();
  const age = Math.floor((today.getTime() - birth.getTime()) / MS_PER_YEAR);
  return age >= 0 ? age : null;
}

export function calculateBmi(peso, altezza) {
  const w = toNumber(peso);
  const h = toNumber(altezza);
  if (!w || !h) return null;
  const meters = h / 100;
  if (meters <= 0) return null;
  const bmi = w / (meters ** 2);
  return Math.round(bmi * 10) / 10;
}

export function calculateAnno(data_ingresso_icu, data_ingresso_h) {
  const d = parseDate(data_ingresso_icu) || parseDate(data_ingresso_h);
  return d ? d.getFullYear() : null;
}

/** @returns {PatientStatus} */
export function calculateStatus(date_of_death, alive_icu) {
  if (!isEmptyFieldValue(date_of_death)) return "deceduto";
  if (alive_icu === "Alive at discharge") return "dimesso";
  return "ricoverato";
}

export function calculateDaysIcu(data_ingresso_icu, icu_discharge_date) {
  const start = parseDate(data_ingresso_icu);
  const end = parseDate(icu_discharge_date);
  if (!start || !end) return null;
  const days = Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY);
  return days >= 0 ? days : null;
}

export function calculateDaysHosp(data_ingresso_h, hosp_discharge_date) {
  const start = parseDate(data_ingresso_h);
  const end = parseDate(hosp_discharge_date);
  if (!start || !end) return null;
  const days = Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY);
  return days >= 0 ? days : null;
}

export function calculateTcTiming(data_ingresso_icu, tc_data1) {
  const start = parseDate(data_ingresso_icu);
  const tc = parseDate(tc_data1);
  if (!start || !tc) return null;
  const diffOre = (tc.getTime() - start.getTime()) / (1000 * 60 * 60);
  return {
    tc_lt24h: diffOre < 24,
    tc_lt48h: diffOre < 48,
  };
}

export function suggestAliveIcu(date_of_death, icu_discharge_date) {
  const death = parseDate(date_of_death);
  const discharge = parseDate(icu_discharge_date);
  if (death && (!discharge || death.getTime() <= discharge.getTime())) {
    return "Dead at discharge";
  }
  if (discharge) return "Alive at discharge";
  return null;
}

export function calculateRunDuration(start_date, start_time, end_date, end_time) {
  const start = combineDateTime(start_date, start_time);
  if (!start) return { giorni: 0, ore: 0, inCorso: true };
  if (!end_date) return { giorni: 0, ore: 0, inCorso: true };
  const end = combineDateTime(end_date, end_time);
  if (!end) return { giorni: 0, ore: 0, inCorso: true };
  const ms = end.getTime() - start.getTime();
  if (ms < 0) return { giorni: 0, ore: 0, inCorso: false };
  return {
    giorni: Math.floor(ms / MS_PER_DAY),
    ore: Math.floor((ms % MS_PER_DAY) / (1000 * 60 * 60)),
    inCorso: false,
  };
}

export function formatRunDuration(start_date, start_time, end_date, end_time) {
  const d = calculateRunDuration(start_date, start_time, end_date, end_time);
  if (d.inCorso) return "in corso";
  return `${d.giorni}g ${d.ore}h`;
}

export function calculateCprTotal(no_flow, low_flow) {
  const noF = toNumber(no_flow) ?? 0;
  const lowF = toNumber(low_flow) ?? 0;
  const total = noF + lowF;
  return total > 0 ? total : null;
}

const EGA_DAY_OFFSET = {
  ammissione: 0,
  "6-12h": 0,
  day1: 1,
  day2: 2,
  day3: 3,
};

export function suggestEgaDate(timepoint, data_ingresso_icu) {
  const offset = EGA_DAY_OFFSET[timepoint];
  if (offset === undefined || !data_ingresso_icu) return null;
  return addDaysIso(data_ingresso_icu, offset);
}

export function calculatePF(pao2, fio2) {
  const po2 = toNumber(pao2);
  const fi = toNumber(fio2);
  if (!po2 || !fi || fi === 0) return null;
  return Math.round(po2 / fi);
}

export function calculateAnionGap(na, cl, hco3) {
  const n = toNumber(na);
  const c = toNumber(cl);
  const h = toNumber(hco3);
  if (n === null || c === null || h === null) return null;
  return Math.round((n - c - h) * 10) / 10;
}

export function calculateOsm(na, glu, urea) {
  const n = toNumber(na);
  const g = toNumber(glu);
  const u = toNumber(urea);
  if (n === null) return null;
  const gPart = g !== null ? g / 18 : 0;
  const uPart = u !== null ? u / 2.8 : 0;
  return Math.round((2 * n + gPart + uPart) * 10) / 10;
}

export function calculatePam(pas, pad) {
  const s = toNumber(pas);
  const d = toNumber(pad);
  if (s === null || d === null) return null;
  return Math.round((s + 2 * d) / 3);
}

export function calculateVis(dopamina, dobutamina, adrenalina, noradren, vasopressina) {
  const dop = toNumber(dopamina) ?? 0;
  const dob = toNumber(dobutamina) ?? 0;
  const adr = toNumber(adrenalina) ?? 0;
  const nor = toNumber(noradren) ?? 0;
  const vas = toNumber(vasopressina) ?? 0;
  const vis = dop + dob + adr * 100 + nor * 100 + vas * 10000;
  return Math.round(vis * 100) / 100;
}

export function pfBadgeClass(pf) {
  const v = toNumber(pf);
  if (v === null) return "";
  if (v > 300) return "calc-badge calc-badge-ok";
  if (v >= 200) return "calc-badge calc-badge-warn";
  return "calc-badge calc-badge-bad";
}

export function visBadgeClass(vis) {
  const v = toNumber(vis);
  if (v === null) return "";
  if (v < 10) return "calc-badge calc-badge-ok";
  if (v <= 40) return "calc-badge calc-badge-warn";
  return "calc-badge calc-badge-bad";
}

export function formatAgeDisplay(age, dn) {
  const n = age ?? calculateAge(dn);
  return n !== null ? `${n} anni` : null;
}
