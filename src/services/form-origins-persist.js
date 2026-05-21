import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase.js";
import { paths } from "../schema/firestore-paths.js";

export function sectionOriginsStorageKey(sectionKey, runIndex = 0) {
  return `${sectionKey}__${runIndex}`;
}

export function geminiFilledSetFromOrigins(origins) {
  return new Set(
    Object.entries(origins || {})
      .filter(([, origin]) => origin === "gemini")
      .map(([key]) => key),
  );
}

export async function loadSectionFieldOrigins(patientId, sectionKey, runIndex = 0) {
  if (!patientId || !sectionKey) return {};
  try {
    const snap = await getDoc(doc(db, paths.formOriginsMeta(patientId)));
    if (!snap.exists()) return {};
    const sections = snap.data().sections || {};
    return sections[sectionOriginsStorageKey(sectionKey, runIndex)] || {};
  } catch (error) {
    console.error("loadSectionFieldOrigins:", error.message);
    return {};
  }
}

export async function saveSectionFieldOrigins(patientId, sectionKey, runIndex, origins) {
  if (!patientId || !sectionKey) return;
  try {
    const ref = doc(db, paths.formOriginsMeta(patientId));
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data().sections || {} : {};
    const key = sectionOriginsStorageKey(sectionKey, runIndex);
    await setDoc(
      ref,
      {
        sections: { ...existing, [key]: origins || {} },
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    console.error("saveSectionFieldOrigins:", error.message);
  }
}
