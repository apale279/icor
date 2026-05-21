/**
 * Elimina tutti i pazienti e i contatori ID da Firestore.
 * Uso: PURGE_EMAIL=... PURGE_PASSWORD=... node scripts/purge-patients.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  limit,
  query,
  writeBatch,
} from "firebase/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function loadEnvFile(name) {
  try {
    const text = readFileSync(join(root, name), "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    /* optional */
  }
}

loadEnvFile(".env.local");

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};

const PATIENT_SUBCOLLECTIONS = [
  "anamnesi",
  "arresto_cardiaco",
  "valutazione_ps",
  "valutazioni_lab",
  "valutazioni_vent",
  "valutazioni_neuro",
  "coronarografia",
  "infezioni",
  "outcome",
];

const ECMO_RUN_SUBCOLLECTIONS = [
  "equipment",
  "cannule",
  "diagnosi",
  "ecls_care",
  "pre_ecls_support",
  "pre_ecls",
  "assessment_24h",
  "cardiologia",
  "cath_lab",
  "chirurgia_cardiaca",
  "procedure",
  "complicanze",
];

async function deleteAllDocsInCollection(db, collectionPath) {
  let deleted = 0;
  const colRef = collection(db, collectionPath);
  while (true) {
    const snap = await getDocs(query(colRef, limit(500)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.size;
  }
  return deleted;
}

async function deletePatient(db, patientDocId) {
  for (const sub of PATIENT_SUBCOLLECTIONS) {
    await deleteAllDocsInCollection(db, `pazienti/${patientDocId}/${sub}`);
  }
  const runsPath = `pazienti/${patientDocId}/ecmo_run`;
  const runsSnap = await getDocs(collection(db, runsPath));
  for (const runDoc of runsSnap.docs) {
    const runBase = `${runsPath}/${runDoc.id}`;
    for (const sub of ECMO_RUN_SUBCOLLECTIONS) {
      await deleteAllDocsInCollection(db, `${runBase}/${sub}`);
    }
    await deleteDoc(doc(db, runBase));
  }
  await deleteDoc(doc(db, `pazienti/${patientDocId}`));
}

async function main() {
  const email = process.env.PURGE_EMAIL;
  const password = process.env.PURGE_PASSWORD;
  if (!email || !password) {
    console.error("Imposta PURGE_EMAIL e PURGE_PASSWORD (utente Firebase Auth).");
    process.exit(1);
  }
  if (!firebaseConfig.projectId) {
    console.error("Manca .env.local con VITE_FIREBASE_*");
    process.exit(1);
  }

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  await signInWithEmailAndPassword(auth, email, password);
  console.log("Autenticato.");

  const snap = await getDocs(collection(db, "pazienti"));
  const ids = snap.docs.map((d) => d.id);
  console.log(`Trovati ${ids.length} pazienti:`, ids.join(", ") || "(nessuno)");

  for (const id of ids) {
    await deletePatient(db, id);
    console.log(`Eliminato: ${id}`);
  }

  await deleteAllDocsInCollection(db, "counters");
  console.log("Contatori azzerati. Fatto.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
