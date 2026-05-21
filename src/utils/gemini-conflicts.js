import { isEmptyFieldValue } from "../services/auto-calculations.js";

export function classifyExtractedFields(extracted, formData, fieldOrigins) {
  const classified = {};

  for (const [key, newValue] of Object.entries(extracted || {})) {
    const currentValue = formData?.[key];
    const origin = fieldOrigins?.[key];

    if (isEmptyFieldValue(currentValue)) {
      classified[key] = { category: "new", newValue, currentValue: null };
    } else if (String(currentValue) === String(newValue)) {
      classified[key] = { category: "same_value", newValue, currentValue };
    } else if (origin === "manual") {
      classified[key] = { category: "manual_conflict", newValue, currentValue };
    } else if (origin === "gemini") {
      classified[key] = { category: "gemini_overwrite", newValue, currentValue };
    } else {
      classified[key] = { category: "manual_conflict", newValue, currentValue };
    }
  }

  return classified;
}

export function buildFinalFields(classified, conflictChoices, removedFields) {
  const final = {};

  for (const [key, classInfo] of Object.entries(classified || {})) {
    if (removedFields?.has(key)) continue;
    if (classInfo.category === "same_value") continue;

    if (classInfo.category === "new" || classInfo.category === "gemini_overwrite") {
      final[key] = classInfo.newValue;
    } else if (classInfo.category === "manual_conflict") {
      if (conflictChoices?.[key] === "use") {
        final[key] = classInfo.newValue;
      }
    }
  }

  return final;
}

export function countClassifiedCategories(classified) {
  const counts = { new: 0, gemini_overwrite: 0, manual_conflict: 0, same_value: 0 };
  for (const info of Object.values(classified || {})) {
    counts[info.category] = (counts[info.category] || 0) + 1;
  }
  return counts;
}

export function visibleClassifiedKeys(classified) {
  return Object.entries(classified || {})
    .filter(([, info]) => info.category !== "same_value")
    .map(([key]) => key);
}
