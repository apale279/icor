function parseBool(value) {
  if (typeof value === "boolean") return value;
  if (value === null || value === undefined || value === "") return null;
  const s = String(value).trim().toLowerCase();
  if (["true", "sì", "si", "yes", "1", "vero"].includes(s)) return true;
  if (["false", "no", "0", "falso"].includes(s)) return false;
  return null;
}

function matchSelectOption(value, options) {
  if (!options?.length) return value;
  const s = String(value).trim();
  if (options.includes(s)) return s;
  const lower = s.toLowerCase();
  const exact = options.find((o) => o.toLowerCase() === lower);
  if (exact) return exact;
  const starts = options.find(
    (o) => o.toLowerCase().startsWith(lower) || lower.startsWith(o.toLowerCase().split(" ")[0]),
  );
  if (starts) return starts;
  const contains = options.find((o) => o.toLowerCase().includes(lower) || lower.includes(o.toLowerCase()));
  return contains || s;
}

export function coerceExtractedFields(extracted, sectionFields) {
  const fieldByKey = Object.fromEntries(sectionFields.map((f) => [f.key, f]));
  const out = {};

  for (const [key, raw] of Object.entries(extracted || {})) {
    const field = fieldByKey[key];
    if (!field || raw === undefined || raw === null || raw === "") continue;

    if (field.type === "bool") {
      const b = parseBool(raw);
      if (b !== null) out[key] = b;
      continue;
    }

    if (field.type === "number") {
      const n = typeof raw === "number" ? raw : parseFloat(String(raw).replace(",", "."));
      if (!Number.isNaN(n)) out[key] = n;
      continue;
    }

    if (field.type === "select" && field.options) {
      out[key] = matchSelectOption(raw, field.options);
      continue;
    }

    out[key] = String(raw).trim();
  }

  return out;
}
