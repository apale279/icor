import { useMemo, useState } from "react";
import { StudioBadge, StatusBadge } from "./patient/PatientBadges.jsx";

const DELETE_CONFIRM_2 = "ELIMINA";

export default function PatientElenco({
  patients,
  loading,
  onSelectPatient,
  onAddPatient,
  onEditPatient,
  onDeletePatient,
  deleting,
}) {
  const [search, setSearch] = useState("");
  const [deleteStep, setDeleteStep] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const hay = `${p.patient_id} ${p.cognome} ${p.nome} ${p.sdo}`.toLowerCase();
      return hay.includes(q);
    });
  }, [patients, search]);

  const ricoverati = filtered.filter((p) => p.status === "ricoverato");
  const dimessi = filtered.filter((p) => p.status !== "ricoverato");

  const startDelete = (p) => {
    setDeleteStep({ phase: 1, patient: p });
    setDeleteConfirmText("");
  };

  const cancelDelete = () => {
    setDeleteStep(null);
    setDeleteConfirmText("");
  };

  const confirmDeletePhase2 = () => {
    if (deleteStep?.phase === 1) {
      setDeleteStep({ phase: 2, patient: deleteStep.patient });
    }
  };

  const confirmDeleteFinal = async () => {
    if (deleteConfirmText.trim() !== DELETE_CONFIRM_2 || !deleteStep?.patient) return;
    await onDeletePatient(deleteStep.patient);
    cancelDelete();
  };

  const renderRows = (list) =>
    list.map((p) => (
      <tr key={p.id}>
        <td className="elenco-id">{p.patient_id}</td>
        <td>{p.cognome}</td>
        <td>{p.nome}</td>
        <td>
          <StatusBadge status={p.status} />
        </td>
        <td>
          <StudioBadge studio={p.studio} />
          {p.ecpr && <span className="badge badge-ecpr">eCPR</span>}
        </td>
        <td className="elenco-date">{p.admissionDate}</td>
        <td className="elenco-actions">
          <button type="button" className="elenco-btn" onClick={() => onSelectPatient(p)}>
            Apri
          </button>
          <button type="button" className="elenco-btn" onClick={() => onEditPatient(p)}>
            Modifica
          </button>
          <button
            type="button"
            className="elenco-btn elenco-btn-danger"
            onClick={() => startDelete(p)}
            disabled={deleting}
          >
            Elimina
          </button>
        </td>
      </tr>
    ));

  return (
    <div className="view-main">
      <div className="view-header">
        <div>
          <h1 className="view-title">Elenco pazienti</h1>
          <p className="view-sub">
            {loading
              ? "Caricamento…"
              : `${filtered.length} risultat${filtered.length === 1 ? "o" : "i"} · ${ricoverati.length} ricoverati · ${dimessi.length} dimessi/deceduti`}
          </p>
        </div>
        <button type="button" className="view-primary-btn" onClick={onAddPatient}>
          + Nuovo paziente
        </button>
      </div>

      <div className="elenco-toolbar">
        <input
          className="search-input elenco-search"
          placeholder="Cerca per ID, nome, cognome o SDO…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="view-loading">Caricamento…</div>
      ) : filtered.length === 0 ? (
        <div className="view-empty">
          <p className="view-empty-title">Nessun paziente trovato</p>
          <p className="view-empty-sub">Prova a modificare i criteri di ricerca.</p>
        </div>
      ) : (
        <div className="elenco-tables">
          {ricoverati.length > 0 && (
            <section className="elenco-section">
              <h2 className="elenco-section-title">
                Ricoverati <span className="elenco-count">{ricoverati.length}</span>
              </h2>
              <div className="elenco-table-wrap">
                <table className="elenco-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Cognome</th>
                      <th>Nome</th>
                      <th>Stato</th>
                      <th>Studio</th>
                      <th>Ingresso ICU</th>
                      <th>Azioni</th>
                    </tr>
                  </thead>
                  <tbody>{renderRows(ricoverati)}</tbody>
                </table>
              </div>
            </section>
          )}

          {dimessi.length > 0 && (
            <section className="elenco-section">
              <h2 className="elenco-section-title">
                Dimessi / altri <span className="elenco-count">{dimessi.length}</span>
              </h2>
              <div className="elenco-table-wrap">
                <table className="elenco-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Cognome</th>
                      <th>Nome</th>
                      <th>Stato</th>
                      <th>Studio</th>
                      <th>Ingresso ICU</th>
                      <th>Azioni</th>
                    </tr>
                  </thead>
                  <tbody>{renderRows(dimessi)}</tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {deleteStep?.phase === 1 && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && cancelDelete()}>
          <div className="modal">
            <div className="modal-title">Eliminare il paziente?</div>
            <p className="modal-body-text">
              Stai per eliminare <strong>{deleteStep.patient.cognome} {deleteStep.patient.nome}</strong>
              {" "}(<strong>{deleteStep.patient.patient_id}</strong>) e tutti i dati clinici associati.
              Questa operazione è irreversibile.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={cancelDelete}>
                Annulla
              </button>
              <button type="button" className="btn-confirm-danger" onClick={confirmDeletePhase2}>
                Continua
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteStep?.phase === 2 && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && cancelDelete()}>
          <div className="modal">
            <div className="modal-title">Conferma definitiva</div>
            <p className="modal-body-text">
              Ultima conferma: verranno eliminati tutti i documenti Firestore del paziente{" "}
              <strong>{deleteStep.patient.patient_id}</strong>.
            </p>
            <div className="modal-field">
              <label htmlFor="delete-confirm">
                Digita <strong>{DELETE_CONFIRM_2}</strong> per confermare
              </label>
              <input
                id="delete-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={DELETE_CONFIRM_2}
                autoComplete="off"
              />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={cancelDelete} disabled={deleting}>
                Annulla
              </button>
              <button
                type="button"
                className="btn-confirm-danger"
                disabled={deleting || deleteConfirmText.trim() !== DELETE_CONFIRM_2}
                onClick={confirmDeleteFinal}
              >
                {deleting ? "Eliminazione…" : "Elimina definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
