import { StudioBadge, StatusBadge } from "./patient/PatientBadges.jsx";

export default function PatientDashboard({
  patients,
  loading,
  onSelectPatient,
  onAddPatient,
}) {
  const ricoverati = patients.filter((p) => p.status === "ricoverato");

  return (
    <div className="view-main">
      <div className="view-header">
        <div>
          <h1 className="view-title">Dashboard</h1>
          <p className="view-sub">
            {loading
              ? "Caricamento…"
              : `${ricoverati.length} pazient${ricoverati.length === 1 ? "e" : "i"} ricoverat${ricoverati.length === 1 ? "o" : "i"}`}
          </p>
        </div>
        <button type="button" className="view-primary-btn" onClick={onAddPatient}>
          + Nuovo paziente
        </button>
      </div>

      {loading ? (
        <div className="view-loading">Caricamento pazienti…</div>
      ) : ricoverati.length === 0 ? (
        <div className="view-empty">
          <div className="view-empty-icon">🫀</div>
          <p className="view-empty-title">Nessun paziente ricoverato</p>
          <p className="view-empty-sub">Aggiungi un nuovo caso per iniziare.</p>
          <button type="button" className="view-primary-btn" onClick={onAddPatient}>
            + Nuovo paziente
          </button>
        </div>
      ) : (
        <div className="dashboard-grid">
          {ricoverati.map((p) => (
            <button
              key={p.id}
              type="button"
              className="patient-card"
              onClick={() => onSelectPatient(p)}
            >
              <div className="patient-card-id">{p.patient_id}</div>
              <div className="patient-card-name">
                {p.cognome} {p.nome}
              </div>
              <div className="patient-card-meta">
                {p.age != null ? `${p.age}a` : "—"} · {p.gender || "—"} · {p.admissionDate}
              </div>
              <div className="patient-card-badges">
                <StudioBadge studio={p.studio} />
                {p.ecpr && <span className="badge badge-ecpr">eCPR</span>}
                <StatusBadge status={p.status} />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
