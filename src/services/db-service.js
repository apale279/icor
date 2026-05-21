import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc as getFirestoreDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase.js";
import { paths } from "../schema/firestore-paths.js";
import { buildRunId, createEmptyDocument } from "../schema/db-schema.js";

function pazientiCollectionPath() {
  const marker = "__collection_root__";
  const docPath = paths.paziente(marker);
  return docPath.slice(0, docPath.length - `/${marker}`.length);
}

function resolveDocPath(pathFn, patientId, docId) {
  return pathFn.length === 1 ? pathFn(patientId) : pathFn(patientId, docId);
}

/** Firestore rifiuta i campi `undefined` — li rimuove ricorsivamente. */
export function sanitizeForFirestore(data) {
  if (data === null || data === undefined) return data;
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item));
  }
  if (typeof data !== "object" || data instanceof Date) {
    return data;
  }
  const out = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      out[key] = sanitizeForFirestore(value);
    }
  }
  return out;
}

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

async function deleteAllDocsInCollection(collectionPath) {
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

async function deleteEcmoRunsForPatient(patientDocId) {
  const runsPath = paths.ecmoRunCollection(patientDocId);
  const runsSnap = await getDocs(collection(db, runsPath));

  for (const runDoc of runsSnap.docs) {
    const runBase = `${runsPath}/${runDoc.id}`;
    for (const sub of ECMO_RUN_SUBCOLLECTIONS) {
      await deleteAllDocsInCollection(`${runBase}/${sub}`);
    }
    await deleteDoc(doc(db, `${runBase}`));
  }

  return runsSnap.size;
}

export async function deletePazienteCompleto(patientDocId) {
  try {
    for (const sub of PATIENT_SUBCOLLECTIONS) {
      await deleteAllDocsInCollection(`pazienti/${patientDocId}/${sub}`);
    }
    await deleteEcmoRunsForPatient(patientDocId);
    await deleteDoc(doc(db, paths.paziente(patientDocId)));
  } catch (error) {
    console.error("deletePazienteCompleto:", error.message);
    throw error;
  }
}

export async function deleteAllPazienti() {
  try {
    const snap = await getDocs(collection(db, pazientiCollectionPath()));
    const ids = snap.docs.map((d) => d.id);

    for (const patientDocId of ids) {
      await deletePazienteCompleto(patientDocId);
    }

    await deleteAllDocsInCollection("counters");

    return { deletedPatients: ids.length, patientIds: ids };
  } catch (error) {
    console.error("deleteAllPazienti:", error.message);
    throw error;
  }
}

export async function generatePatientId(anno) {
  const year = Number(anno);
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new Error(`Anno non valido: ${anno}`);
  }

  const counterRef = doc(db, `counters/patients_${year}`);
  let lastError;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(counterRef);
        const last_n = snap.exists() ? (snap.data().last_n ?? 0) : 0;
        const new_n = last_n + 1;
        transaction.set(counterRef, { last_n: new_n }, { merge: true });
        return `${year}_${String(new_n).padStart(3, "0")}`;
      });
    } catch (error) {
      lastError = error;
    }
  }

  console.error("generatePatientId:", lastError?.message ?? lastError);
  throw lastError;
}

export async function generateChiamataId(anno) {
  const year = Number(anno);
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new Error(`Anno non valido: ${anno}`);
  }

  const counterRef = doc(db, `counters/chiamate_${year}`);
  let lastError;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(counterRef);
        const last_n = snap.exists() ? (snap.data().last_n ?? 0) : 0;
        const new_n = last_n + 1;
        transaction.set(counterRef, { last_n: new_n }, { merge: true });
        return `C_${year}_${String(new_n).padStart(3, "0")}`;
      });
    } catch (error) {
      lastError = error;
    }
  }

  console.error("generateChiamataId:", lastError?.message ?? lastError);
  throw lastError;
}

export async function createChiamata(anno, data) {
  try {
    const chiamataId = data.chiamata_id;
    if (!chiamataId) {
      throw new Error("chiamata_id obbligatorio per createChiamata");
    }
    const docData = sanitizeForFirestore({
      ...createEmptyDocument("CHIAMATA"),
      ...data,
      chiamata_id: chiamataId,
      anno: Number(anno),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    await setDoc(doc(db, paths.chiamata(chiamataId)), docData, { merge: false });
    return chiamataId;
  } catch (error) {
    console.error("createChiamata:", error.message);
    throw error;
  }
}

export async function updateChiamata(chiamataId, data) {
  try {
    await setDoc(
      doc(db, paths.chiamata(chiamataId)),
      sanitizeForFirestore({ ...data, updated_at: serverTimestamp() }),
      { merge: true },
    );
  } catch (error) {
    console.error("updateChiamata:", error.message);
    throw error;
  }
}

export async function getChiamata(chiamataId) {
  try {
    const snap = await getFirestoreDoc(doc(db, paths.chiamata(chiamataId)));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    console.error("getChiamata:", error.message);
    throw error;
  }
}

export async function listChiamate() {
  try {
    const snap = await getDocs(collection(db, paths.chiamataCollection()));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.data_ora_evento || "").localeCompare(a.data_ora_evento || ""));
  } catch (error) {
    console.error("listChiamate:", error.message);
    throw error;
  }
}

export async function createPaziente(patientId, data) {
  try {
    const docData = {
      ...createEmptyDocument("PAZIENTE"),
      ...data,
      patient_id: patientId,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    };
    await setDoc(doc(db, paths.paziente(patientId)), sanitizeForFirestore(docData), { merge: false });
  } catch (error) {
    console.error("createPaziente:", error.message);
    throw error;
  }
}

export async function updatePaziente(patientId, data) {
  try {
    await setDoc(
      doc(db, paths.paziente(patientId)),
      sanitizeForFirestore({ ...data, updated_at: serverTimestamp() }),
      { merge: true },
    );
  } catch (error) {
    console.error("updatePaziente:", error.message);
    throw error;
  }
}

export async function saveDoc(patientId, pathFn, docId, data) {
  try {
    const fullPath = resolveDocPath(pathFn, patientId, docId);
    await setDoc(
      doc(db, fullPath),
      sanitizeForFirestore({ ...data, updated_at: serverTimestamp() }),
      { merge: true },
    );
  } catch (error) {
    console.error("saveDoc:", error.message);
    throw error;
  }
}

export async function addToCollection(collectionPath, data) {
  try {
    const docRef = await addDoc(collection(db, collectionPath), sanitizeForFirestore({
      ...data,
      updated_at: serverTimestamp(),
    }));
    return docRef.id;
  } catch (error) {
    console.error("addToCollection:", error.message);
    throw error;
  }
}

export async function saveEcmoRun(patientId, runN, data) {
  try {
    const runId = buildRunId(patientId, runN);
    await setDoc(
      doc(db, paths.ecmoRun(patientId, runId)),
      sanitizeForFirestore({ ...data, run_id: runId, updated_at: serverTimestamp() }),
      { merge: true },
    );
    return runId;
  } catch (error) {
    console.error("saveEcmoRun:", error.message);
    throw error;
  }
}

export async function getPaziente(patientId) {
  try {
    const snap = await getFirestoreDoc(doc(db, paths.paziente(patientId)));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    console.error("getPaziente:", error.message);
    throw error;
  }
}

export async function addPhotoRecord(patientId, photoRecord) {
  const ref = doc(db, paths.paziente(patientId));
  await updateDoc(ref, {
    foto: arrayUnion(sanitizeForFirestore(photoRecord)),
    updated_at: serverTimestamp(),
  });
}

export async function replacePhotoRecord(patientId, oldRecord, newRecord) {
  const ref = doc(db, paths.paziente(patientId));
  await updateDoc(ref, { foto: arrayRemove(sanitizeForFirestore(oldRecord)) });
  await updateDoc(ref, {
    foto: arrayUnion(sanitizeForFirestore(newRecord)),
    updated_at: serverTimestamp(),
  });
}

export async function deletePhotoRecord(patientId, record) {
  const ref = doc(db, paths.paziente(patientId));
  await updateDoc(ref, { foto: arrayRemove(sanitizeForFirestore(record)) });
  await updateDoc(ref, {
    foto: arrayUnion(sanitizeForFirestore({ ...record, deleted: true })),
    updated_at: serverTimestamp(),
  });
}

export async function listPazienti() {
  try {
    const q = query(
      collection(db, pazientiCollectionPath()),
      orderBy("updated_at", "desc"),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.error("listPazienti:", error.message);
    throw error;
  }
}

export async function getDoc(fullPath) {
  try {
    const snap = await getFirestoreDoc(doc(db, fullPath));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    console.error("getDoc:", error.message);
    throw error;
  }
}

export async function getCollection(collectionPath) {
  try {
    const snap = await getDocs(collection(db, collectionPath));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.error("getCollection:", error.message);
    throw error;
  }
}

export async function getPazienteCompleto(patientId) {
  try {
    const paziente = await getPaziente(patientId);
    if (!paziente) {
      return null;
    }

    const [
      anamnesi,
      arrestoCardiaco,
      valutazionePS,
      valutazioniLab,
      valutazioniVent,
      valutazioniNeuro,
      coronarografia,
      infezioni,
      outcome,
      ecmoRunDocs,
    ] = await Promise.all([
      getDoc(paths.anamnesi(patientId)),
      getDoc(paths.arrestoCardiaco(patientId)),
      getDoc(paths.valutazionePS(patientId)),
      getCollection(paths.valutazioniLab(patientId)),
      getCollection(paths.valutazioniVent(patientId)),
      getCollection(paths.valutazioniNeuro(patientId)),
      getCollection(paths.coronarografia(patientId)),
      getCollection(paths.infezioni(patientId)),
      getDoc(paths.outcome(patientId)),
      getCollection(paths.ecmoRunCollection(patientId)),
    ]);

    const ecmoRuns = await Promise.all(
      ecmoRunDocs.map(async (runDoc) => {
        const runId = runDoc.id;
        const [
          equipment,
          cannule,
          diagnosi,
          eclsCare,
          preEclsSupport,
          preEcls,
          assessment24h,
          cardiologia,
          cathLab,
          chirurgiaCardiaca,
          procedure,
          complicanze,
        ] = await Promise.all([
          getCollection(paths.equipment(patientId, runId)),
          getCollection(paths.cannule(patientId, runId)),
          getDoc(paths.diagnosi(patientId, runId)),
          getDoc(paths.eclsCare(patientId, runId)),
          getCollection(paths.preEclsSupport(patientId, runId)),
          getDoc(paths.preEcls(patientId, runId)),
          getDoc(paths.assessment24h(patientId, runId)),
          getDoc(paths.cardiologia(patientId, runId)),
          getCollection(paths.cathLab(patientId, runId)),
          getCollection(paths.chirurgiaCardiaca(patientId, runId)),
          getCollection(paths.procedure(patientId, runId)),
          getCollection(paths.complicanze(patientId, runId)),
        ]);

        return {
          run: runDoc,
          equipment,
          cannule,
          diagnosi,
          eclsCare,
          preEclsSupport,
          preEcls,
          assessment24h,
          cardiologia,
          cathLab,
          chirurgiaCardiaca,
          procedure,
          complicanze,
        };
      }),
    );

    return {
      paziente,
      anamnesi,
      arrestoCardiaco,
      valutazionePS,
      valutazioniLab,
      valutazioniVent,
      valutazioniNeuro,
      coronarografia,
      infezioni,
      outcome,
      ecmoRuns,
    };
  } catch (error) {
    console.error("getPazienteCompleto:", error.message);
    throw error;
  }
}
