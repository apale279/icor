import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase.js";
import { buildFieldConfigKey, getBuiltinFieldDefaults } from "../schema/field-defaults.js";

const SETTINGS_DOC_PATH = "settings/field_config";

function normalizeConfig(raw, collectionName, fieldKey) {
  const builtins = getBuiltinFieldDefaults();
  const key = buildFieldConfigKey(collectionName, fieldKey);
  const base = builtins[key] || {
    collectionName,
    fieldKey,
    ai_description: fieldKey,
    default_value: null,
    allowed_values: [],
    range_min: null,
    range_max: null,
    user_modified: false,
    show_to_ai: true,
  };
  return {
    ...base,
    ...raw,
    collectionName,
    fieldKey,
    allowed_values: raw?.allowed_values ?? base.allowed_values ?? [],
    user_modified: !!raw?.user_modified,
    show_to_ai: raw?.show_to_ai !== false,
  };
}

export { buildFieldConfigKey };

export async function loadFieldConfigs() {
  try {
    const snap = await getDoc(doc(db, SETTINGS_DOC_PATH));
    const builtins = getBuiltinFieldDefaults();
    if (!snap.exists()) {
      return builtins;
    }
    const stored = snap.data().configs || {};
    const merged = { ...builtins };
    for (const [key, cfg] of Object.entries(stored)) {
      if (!merged[key]) continue;
      merged[key] = normalizeConfig(cfg, cfg.collectionName || merged[key].collectionName, cfg.fieldKey || merged[key].fieldKey);
    }
    return merged;
  } catch (error) {
    console.error("loadFieldConfigs:", error.message);
    throw error;
  }
}

export async function saveFieldConfig(collectionName, fieldKey, config) {
  try {
    const key = buildFieldConfigKey(collectionName, fieldKey);
    const snap = await getDoc(doc(db, SETTINGS_DOC_PATH));
    const existing = snap.exists() ? snap.data().configs || {} : {};
    const nextConfig = normalizeConfig(
      { ...config, collectionName, fieldKey },
      collectionName,
      fieldKey,
    );
    nextConfig.user_modified = config.user_modified !== false;
    await setDoc(
      doc(db, SETTINGS_DOC_PATH),
      {
        configs: { ...existing, [key]: nextConfig },
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    console.error("saveFieldConfig:", error.message);
    throw error;
  }
}

export async function saveFieldConfigsBatch(configs) {
  try {
    const snap = await getDoc(doc(db, SETTINGS_DOC_PATH));
    const existing = snap.exists() ? snap.data().configs || {} : {};
    const merged = { ...existing };
    for (const [key, cfg] of Object.entries(configs)) {
      merged[key] = cfg;
    }
    await setDoc(
      doc(db, SETTINGS_DOC_PATH),
      { configs: merged, updated_at: serverTimestamp() },
      { merge: true },
    );
  } catch (error) {
    console.error("saveFieldConfigsBatch:", error.message);
    throw error;
  }
}
