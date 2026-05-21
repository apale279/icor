import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { createEmptyDocument } from "../schema/db-schema.js";
import {
  createChiamata,
  generateChiamataId,
  getChiamata,
  listChiamate,
  listPazienti,
  updateChiamata,
} from "../services/db-service.js";
import { calcolaDistanza } from "../services/distance.js";
import { auth } from "../services/firebase.js";

const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=DM+Sans:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#f5f4f0; --surface:#ffffff; --surface2:#f0efe9; --border:#e2e0d8;
    --border-strong:#c8c5bb; --text:#1a1916; --text-mid:#6b6860; --text-dim:#a09d97;
    --green:#2d6a4f; --green-bg:#eaf4ef; --red:#9b1c1c; --red-bg:#fdf2f2;
    --orange:#92400e; --orange-bg:#fffbeb; --blue:#1e3a8a; --blue-bg:#eff6ff;
    --ecmo:#5b21b6; --ecmo-bg:#f5f3ff;
  }
  body { font-family:'DM Sans',sans-serif; background:var(--bg); color:var(--text); }
  .app { display:flex; height:100vh; overflow:hidden; }
  .sidebar { width:300px; min-width:300px; background:var(--surface); border-right:1px solid var(--border); display:flex; flex-direction:column; overflow:hidden; }
  .sidebar-header { padding:20px 18px 14px; border-bottom:1px solid var(--border); }
  .sidebar-logo { font-family:'Syne',sans-serif; font-size:0.65rem; font-weight:800; letter-spacing:0.22em; text-transform:uppercase; color:var(--text-dim); margin-bottom:10px; }
  .sidebar-title { font-family:'Syne',sans-serif; font-size:1.2rem; font-weight:700; }
  .sidebar-nav { flex-shrink:0; padding:10px 12px 8px; display:flex; flex-direction:column; gap:4px; border-bottom:1px solid var(--border); }
  .sidebar-nav-btn {
    width:100%; text-align:left; padding:9px 12px; border:none; border-radius:5px;
    background:transparent; font-family:'DM Sans',sans-serif; font-size:0.82rem; font-weight:500;
    color:var(--text-mid); cursor:pointer; transition:background 0.12s, color 0.12s;
  }
  .sidebar-nav-btn:hover { background:var(--surface2); color:var(--text); }
  .sidebar-nav-btn.active { background:var(--text); color:white; }
  .chiamata-list { flex:1; overflow-y:auto; padding:6px 0; }
  .chiamata-item { padding:10px 18px; cursor:pointer; border-left:3px solid transparent; transition:all 0.12s; text-align:left; width:100%; border:none; background:transparent; font-family:inherit; color:inherit; }
  .chiamata-item:hover { background:var(--surface2); }
  .chiamata-item.active { background:var(--surface2); border-left-color:var(--text); }
  .chiamata-id { font-family:'Syne',sans-serif; font-size:0.72rem; font-weight:800; letter-spacing:0.06em; }
  .chiamata-row2 { font-size:0.7rem; color:var(--text-mid); margin-top:4px; }
  .chiamata-luogo { font-size:0.72rem; color:var(--text-dim); margin-top:3px; }
  .badge { font-size:0.56rem; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; padding:2px 6px; border-radius:3px; white-space:nowrap; }
  .badge-dist { background:var(--green-bg); color:var(--green); margin-top:4px; display:inline-block; }
  .add-btn { margin:10px 18px; padding:9px; background:var(--text); color:white; border:none; border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:500; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px; flex-shrink:0; }
  .add-btn:hover { opacity:0.85; }
  .sidebar-main { flex:1; min-height:0; display:flex; flex-direction:column; overflow:hidden; }
  .sidebar-settings { margin-top:auto; flex-shrink:0; border-top:1px solid var(--border); padding:10px 18px 14px; }
  .settings-link { font-size:0.72rem; color:var(--text-dim); text-decoration:none; display:block; margin-bottom:6px; }
  .settings-link:hover { color:var(--text-mid); }
  .sidebar-logout { font-size:0.72rem; color:var(--text-dim); background:none; border:none; padding:0; cursor:pointer; text-align:left; font-family:'DM Sans',sans-serif; }
  .main { flex:1; display:flex; flex-direction:column; overflow:hidden; }
  .topbar { padding:18px 28px 14px; border-bottom:1px solid var(--border); background:var(--surface); display:flex; justify-content:space-between; align-items:center; }
  .topbar-title { font-family:'Syne',sans-serif; font-size:1.35rem; font-weight:800; }
  .topbar-sub { font-size:0.74rem; color:var(--text-mid); margin-top:4px; }
  .save-btn { padding:8px 18px; background:var(--text); color:white; border:none; border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.78rem; font-weight:500; cursor:pointer; }
  .save-btn:hover { opacity:0.8; }
  .save-btn:disabled { opacity:0.5; cursor:not-allowed; }
  .form-area { flex:1; overflow-y:auto; padding:24px 28px 48px; background:var(--bg); }
  .step-section { margin-bottom:28px; }
  .sub-title { font-family:'Syne',sans-serif; font-size:0.78rem; font-weight:700; color:var(--text-mid); text-transform:uppercase; letter-spacing:0.1em; margin:0 0 14px; display:flex; align-items:center; gap:10px; }
  .sub-line { flex:1; height:1px; background:var(--border); }
  .fields-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
  .field-card { background:var(--surface); border:1px solid var(--border); border-radius:7px; padding:12px 14px; }
  .field-card.full { grid-column:1 / -1; }
  .field-card.auto-filled { border-left:3px solid #4f86c6; }
  .field-label { font-size:0.66rem; font-weight:500; color:var(--text-mid); letter-spacing:0.04em; margin-bottom:5px; text-transform:uppercase; display:flex; align-items:center; gap:4px; }
  .field-hint { font-size:0.68rem; color:var(--text-dim); margin-top:4px; }
  .field-input, .field-select, .field-textarea { width:100%; border:none; outline:none; font-family:'DM Sans',sans-serif; font-size:0.85rem; color:var(--text); background:transparent; }
  .field-textarea { resize:vertical; min-height:80px; border:1px solid var(--border); border-radius:7px; padding:10px 12px; background:var(--surface); }
  .bool-toggle { display:flex; gap:6px; margin-top:2px; }
  .bool-btn { flex:1; padding:4px 0; border-radius:3px; border:1px solid var(--border); font-size:0.72rem; font-weight:500; cursor:pointer; font-family:'DM Sans',sans-serif; background:var(--surface2); color:var(--text-mid); }
  .bool-btn.yes.active { background:var(--green-bg); border-color:var(--green); color:var(--green); }
  .bool-btn.no.active { background:var(--red-bg); border-color:var(--red); color:var(--red); }
  .dashed-btn { width:100%; padding:10px; border:1px dashed var(--border); border-radius:6px; background:transparent; color:var(--text-mid); font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; }
  .dashed-btn:hover { background:var(--surface2); }
  .remove-link { font-size:0.72rem; color:var(--text-dim); background:none; border:none; cursor:pointer; float:right; font-family:'DM Sans',sans-serif; }
  .radio-group { display:flex; flex-wrap:wrap; gap:8px; }
  .radio-btn { padding:8px 16px; border:1px solid var(--border); border-radius:5px; background:var(--bg); color:var(--text-mid); font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; }
  .radio-btn.sel-acc { border-color:var(--green); background:var(--green-bg); color:var(--green); }
  .radio-btn.sel-acc-crit { border-color:var(--orange); background:var(--orange-bg); color:var(--orange); }
  .radio-btn.sel-rif { border-color:var(--red); background:var(--red-bg); color:var(--red); }
  .radio-btn.sel-rosc { border-color:var(--blue); background:var(--blue-bg); color:var(--blue); }
  .radio-btn.sel-dec { border-color:var(--ecmo); background:var(--ecmo-bg); color:var(--ecmo); }
  .radio-btn.sel-ticch { border-color:var(--green); background:var(--green-bg); color:var(--green); }
  .radio-btn.sel-altro { border-color:var(--blue); background:var(--blue-bg); color:var(--blue); }
  .radio-btn.sel-trasf { border-color:var(--orange); background:var(--orange-bg); color:var(--orange); }
  .panel-excl { margin-top:10px; padding:12px; background:var(--surface2); border-radius:6px; border:1px solid var(--border); }
  .checkbox-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:8px; }
  .panel-ticch { margin-top:12px; padding:14px; border:1px solid var(--green); border-radius:8px; background:var(--green-bg); }
  .collegamento-opt { display:block; width:100%; text-align:left; padding:12px 14px; margin-bottom:8px; border:1px solid var(--border); border-radius:6px; background:var(--surface); cursor:pointer; font-family:'DM Sans',sans-serif; }
  .collegamento-opt.sel-nuovo { background:var(--green-bg); border-color:var(--green); }
  .collegamento-opt.sel-esistente { background:var(--blue-bg); border-color:var(--blue); }
  .collegamento-opt.sel-sospesa { background:#f1f0eb; border-color:var(--border-strong); }
  .search-dropdown { position:relative; }
  .search-results { position:absolute; z-index:20; left:0; right:0; top:100%; background:var(--surface); border:1px solid var(--border); border-radius:6px; max-height:180px; overflow-y:auto; box-shadow:0 8px 20px rgba(0,0,0,0.1); }
  .search-item { display:block; width:100%; text-align:left; padding:8px 12px; border:none; background:transparent; font-size:0.78rem; cursor:pointer; font-family:'DM Sans',sans-serif; }
  .search-item:hover { background:var(--surface2); }
  .empty-state { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; color:var(--text-dim); gap:8px; }
  .modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.28); display:flex; align-items:center; justify-content:center; z-index:100; }
  .modal { background:var(--surface); border-radius:10px; padding:24px 28px; width:400px; max-width:calc(100vw - 32px); box-shadow:0 20px 60px rgba(0,0,0,0.15); }
  .modal-title { font-family:'Syne',sans-serif; font-size:1rem; font-weight:700; margin-bottom:18px; }
  .modal-field { margin-bottom:10px; }
  .modal-field label { display:block; font-size:0.68rem; font-weight:500; color:var(--text-mid); text-transform:uppercase; margin-bottom:3px; }
  .modal-field input, .modal-field select { width:100%; padding:8px 11px; border:1px solid var(--border); border-radius:5px; font-family:'DM Sans',sans-serif; font-size:0.83rem; background:var(--surface2); }
  .modal-actions { display:flex; gap:8px; margin-top:20px; justify-content:flex-end; }
  .btn-cancel { padding:8px 16px; border:1px solid var(--border); border-radius:5px; background:transparent; font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; color:var(--text-mid); }
  .btn-confirm { padding:8px 16px; border:none; border-radius:5px; background:var(--text); color:white; font-family:'DM Sans',sans-serif; font-size:0.8rem; cursor:pointer; }
  .toast { position:fixed; bottom:20px; right:20px; color:white; padding:9px 16px; border-radius:7px; font-size:0.78rem; font-weight:500; z-index:200; }
  .toast.success { background:var(--text); }
  .toast.error { background:var(--red); }
  .loading-msg { padding:16px 18px; color:var(--text-mid); font-size:0.8rem; }
  .auto-icon { font-size:0.62rem; color:#4f86c6; }
  .dist-ok { font-size:0.68rem; color:var(--green); margin-top:4px; }
  .dist-muted { font-size:0.68rem; color:var(--text-dim); margin-top:4px; }
`;

const ESITO_STYLES = {
  ACCETTATO: { bg: "#eaf4ef", color: "#2d6a4f", label: "Accettato" },
  ACCETTATO_CON_CRITERI: { bg: "#fffbeb", color: "#92400e", label: "Acc. criteri" },
  RIFIUTATO: { bg: "#fdf2f2", color: "#9b1c1c", label: "Rifiutato" },
  ROSC: { bg: "#eff6ff", color: "#1e3a8a", label: "ROSC" },
  DECEDUTO: { bg: "#f5f3ff", color: "#5b21b6", label: "Deceduto" },
};

function nowLocal() {
  return new Date().toISOString().slice(0, 16);
}

function formatDateTime(isoLocal) {
  if (!isoLocal) return "—";
  try {
    const d = new Date(isoLocal);
    return d.toLocaleString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoLocal;
  }
}

function truncate(str, n) {
  if (!str) return "—";
  return str.length > n ? `${str.slice(0, n)}…` : str;
}

function EsitoBadge({ esito }) {
  const s = ESITO_STYLES[esito] || { bg: "#f1f0eb", color: "#6b6860", label: "In corso" };
  return (
    <span className="badge" style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

function BoolField({ value, onChange }) {
  return (
    <div className="bool-toggle">
      <button type="button" className={`bool-btn yes${value === true ? " active" : ""}`} onClick={() => onChange(true)}>Sì</button>
      <button type="button" className={`bool-btn no${value === false ? " active" : ""}`} onClick={() => onChange(false)}>No</button>
    </div>
  );
}

function emptyChiamataForm() {
  return {
    ...createEmptyDocument("CHIAMATA"),
    data_ora_evento: nowLocal(),
    soreu: "Laghi",
    prima_chiamata_data_ora: nowLocal(),
    seconda_chiamata_data_ora: nowLocal(),
    data_ora_arrivo_ps: nowLocal(),
    data_ora_esito_ps: nowLocal(),
  };
}

function chiamataToForm(doc) {
  if (!doc) return emptyChiamataForm();
  const base = emptyChiamataForm();
  return { ...base, ...doc, chiamata_id: doc.chiamata_id || doc.id };
}

function PrimaChiamataBlock({ prefix, form, setField }) {
  const dispoKey = `${prefix}_disponibilita`;
  const criteriKey = `${prefix}_criteri_esclusione`;
  const dispo = form[dispoKey];
  const showCriteri = dispo === false;

  return (
    <>
      <div className="field-card">
        <div className="field-label">Data e ora {prefix === "prima_chiamata" ? "prima" : "seconda"} chiamata</div>
        <input
          type="datetime-local"
          className="field-input"
          value={form[`${prefix}_data_ora`] || ""}
          onChange={(e) => setField(`${prefix}_data_ora`, e.target.value)}
        />
      </div>
      <div className="field-card">
        <div className="field-label">Disponibilità ECMO</div>
        <BoolField value={form[dispoKey]} onChange={(v) => setField(dispoKey, v)} />
      </div>
      {showCriteri && (
        <div className="field-card full">
          <div className="panel-excl">
            <div className="field-label">Criteri di esclusione?</div>
            <BoolField
              value={form[criteriKey]}
              onChange={(v) => setField(criteriKey, v)}
            />
            {form[criteriKey] === true && (
              <div className="checkbox-grid">
                {[
                  ["_criterio_eta", "Età"],
                  ["_criterio_arrivo", "Tempo di arrivo"],
                  ["_criterio_no_flow", "Tempo no-flow"],
                  ["_criterio_low_flow", "Tempo low-flow"],
                  ["_criterio_ritmo", "Ritmo presentazione"],
                  ["_criterio_comorbidita", "Comorbidità"],
                ].map(([suf, label]) => (
                  <div key={suf}>
                    <div className="field-label">{label}</div>
                    <BoolField
                      value={form[`${prefix}${suf}`]}
                      onChange={(v) => setField(`${prefix}${suf}`, v)}
                    />
                  </div>
                ))}
                <div style={{ gridColumn: "1 / -1" }}>
                  <div className="field-label">Altro</div>
                  <input
                    className="field-input"
                    placeholder="Specifica altri criteri..."
                    value={form[`${prefix}_criterio_altro`] || ""}
                    onChange={(e) => setField(`${prefix}_criterio_altro`, e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function Chiamate() {
  const navigate = useNavigate();
  const [chiamate, setChiamate] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(emptyChiamataForm);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newModal, setNewModal] = useState({
    anno: new Date().getFullYear(),
    soreu: "Laghi",
    data_ora_evento: nowLocal(),
  });
  const [modalSaving, setModalSaving] = useState(false);
  const [distLoading, setDistLoading] = useState(false);
  const [distAuto, setDistAuto] = useState(false);
  const [showSeconda, setShowSeconda] = useState(false);
  const [showArrivoPs, setShowArrivoPs] = useState(false);
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState("");
  const [showPatientDrop, setShowPatientDrop] = useState(false);

  const showToast = useCallback((type, message, ms = 3000) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), ms);
  }, []);

  const refreshList = useCallback(async () => {
    setListLoading(true);
    try {
      const list = await listChiamate();
      setChiamate(list);
    } catch (error) {
      showToast("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setListLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshList();
    listPazienti().then(setPatients).catch(() => {});
  }, [refreshList]);

  const selectChiamata = useCallback(async (id) => {
    setSelectedId(id);
    try {
      const doc = await getChiamata(id);
      const f = chiamataToForm(doc);
      setForm(f);
      setShowSeconda(!!f.seconda_chiamata_presente);
      setShowArrivoPs(!!f.arrivo_ps_presente);
      setDistAuto(false);
      setPatientSearch(f.patient_id_collegato || "");
    } catch (error) {
      showToast("error", `✗ Errore: ${error.message}`, 5000);
    }
  }, [showToast]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "seconda_chiamata_presente") setShowSeconda(value);
    if (key === "arrivo_ps_presente") setShowArrivoPs(value);
  };

  const handleLuogoBlur = async () => {
    if (!form.luogo_evento?.trim()) return;
    setDistLoading(true);
    const result = await calcolaDistanza(form.luogo_evento);
    setDistLoading(false);
    if (result.trovato) {
      setField("distanza_minuti", result.minuti);
      setDistAuto(true);
    } else {
      setDistAuto(false);
    }
  };

  const step1Ok = !!(form.data_ora_evento?.trim() && form.luogo_evento?.trim());
  const step2Ok = step1Ok && !!form.prima_chiamata_data_ora?.trim();
  const step4Ok = step2Ok;
  const step5Ok =
    form.esito_chiamata === "ACCETTATO" || form.esito_chiamata === "ACCETTATO_CON_CRITERI";
  const step6Ok = form.esito_ps === "ROSC";

  const patientMatches = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return [];
    return patients
      .filter((p) => {
        const hay = `${p.patient_id} ${p.cognome} ${p.nome}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [patients, patientSearch]);

  const handleSave = async () => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        seconda_chiamata_presente: showSeconda,
        arrivo_ps_presente: showArrivoPs,
      };
      await updateChiamata(selectedId, payload);
      await refreshList();
      showToast("success", `✓ Chiamata ${form.chiamata_id || selectedId} salvata`);
    } catch (error) {
      showToast("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateModal = async () => {
    setModalSaving(true);
    try {
      const chiamataId = await generateChiamataId(newModal.anno);
      await createChiamata(newModal.anno, {
        chiamata_id: chiamataId,
        anno: newModal.anno,
        soreu: newModal.soreu,
        data_ora_evento: newModal.data_ora_evento,
        luogo_evento: "",
      });
      await refreshList();
      setShowNewModal(false);
      await selectChiamata(chiamataId);
      showToast("success", `✓ Chiamata ${chiamataId} creata`);
    } catch (error) {
      showToast("error", `✗ Errore: ${error.message}`, 5000);
    } finally {
      setModalSaving(false);
    }
  };

  const handleCreaNuovoPaziente = () => {
    const arrivo = form.data_ora_arrivo_ps || "";
    navigate("/", {
      state: {
        fromChiamata: true,
        chiamataId: form.chiamata_id || selectedId,
        prefill: {
          data_ingresso_h: arrivo.includes("T") ? arrivo.split("T")[0] : arrivo,
          data_ingresso_icu: arrivo.includes("T") ? arrivo.split("T")[0] : arrivo,
          note: `Proveniente da chiamata AREU ${form.chiamata_id || selectedId}`,
          studio: "ENTRAMBI",
          ecpr: true,
        },
      },
    });
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login");
  };

  return (
    <>
      <style>{css}</style>
      <div className="app">
        <div className="sidebar">
          <div className="sidebar-header">
            <div className="sidebar-logo">INVESTIGATIO CORDIS</div>
            <div className="sidebar-title">Registro clinico</div>
          </div>
          <nav className="sidebar-nav" aria-label="Viste principali">
            <button type="button" className="sidebar-nav-btn" onClick={() => navigate("/")}>
              Dashboard
            </button>
            <button
              type="button"
              className="sidebar-nav-btn"
              onClick={() => navigate("/", { state: { homeView: "elenco" } })}
            >
              Elenco
            </button>
            <button type="button" className="sidebar-nav-btn active">
              Chiamate AREU
            </button>
          </nav>
          <div className="sidebar-main">
            <div className="chiamata-list">
              {listLoading && <div className="loading-msg">Caricamento...</div>}
              {!listLoading && chiamate.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chiamata-item${selectedId === c.id ? " active" : ""}`}
                  onClick={() => selectChiamata(c.id)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span className="chiamata-id">{c.chiamata_id || c.id}</span>
                    <EsitoBadge esito={c.esito_chiamata} />
                  </div>
                  <div className="chiamata-row2">
                    {formatDateTime(c.data_ora_evento)} · {c.soreu || "—"}
                  </div>
                  <div className="chiamata-luogo">{truncate(c.luogo_evento, 40)}</div>
                  {c.distanza_minuti != null && (
                    <span className="badge badge-dist">{c.distanza_minuti} min</span>
                  )}
                </button>
              ))}
            </div>
            <button type="button" className="add-btn" onClick={() => setShowNewModal(true)}>
              + Nuova chiamata
            </button>
          </div>
          <div className="sidebar-settings">
            <Link to="/settings" className="settings-link">⚙ Impostazioni</Link>
            <button type="button" className="sidebar-logout" onClick={handleLogout}>Esci</button>
          </div>
        </div>

        <div className="main">
          {!selectedId ? (
            <div className="empty-state">
              <div style={{ fontSize: "2rem", opacity: 0.25 }}>📞</div>
              <div style={{ fontFamily: "Syne,sans-serif", fontWeight: 700 }}>Seleziona una chiamata</div>
              <div style={{ fontSize: "0.76rem" }}>oppure creane una nuova.</div>
            </div>
          ) : (
            <>
              <div className="topbar">
                <div>
                  <div className="topbar-title">{form.chiamata_id}</div>
                  <div className="topbar-sub">{formatDateTime(form.data_ora_evento)} · {form.soreu}</div>
                </div>
                <button type="button" className="save-btn" onClick={handleSave} disabled={saving}>
                  {saving ? "Salvataggio…" : "Salva chiamata"}
                </button>
              </div>
              <div className="form-area">
                <section className="step-section">
                  <div className="sub-title">Dati evento <span className="sub-line" /></div>
                  <div className="fields-grid">
                    <div className="field-card">
                      <div className="field-label">Data e ora evento</div>
                      <input type="datetime-local" className="field-input" value={form.data_ora_evento || ""} onChange={(e) => setField("data_ora_evento", e.target.value)} />
                      <div className="field-hint">Data e ora dell&apos;arresto cardiaco</div>
                    </div>
                    <div className="field-card">
                      <div className="field-label">SOREU</div>
                      <select className="field-select" value={form.soreu || "Laghi"} onChange={(e) => setField("soreu", e.target.value)}>
                        <option value="Laghi">Laghi</option>
                        <option value="Metropolitana">Metropolitana</option>
                        <option value="Alpi">Alpi</option>
                        <option value="Pianura">Pianura</option>
                      </select>
                    </div>
                    <div className="field-card full">
                      <div className="field-label">Luogo evento</div>
                      <input className="field-input" placeholder="Via Roma 1, Milano" value={form.luogo_evento || ""} onChange={(e) => { setField("luogo_evento", e.target.value); setDistAuto(false); }} onBlur={handleLuogoBlur} />
                      {distLoading && <div className="dist-muted">Calcolo distanza…</div>}
                      {!distLoading && distAuto && form.distanza_minuti != null && (
                        <div className="dist-ok">{form.distanza_minuti} min calcolati</div>
                      )}
                      {!distLoading && !distAuto && form.luogo_evento?.trim() && (
                        <div className="dist-muted">Inserisci manualmente se non calcolata</div>
                      )}
                    </div>
                    <div className={`field-card${distAuto ? " auto-filled" : ""}`}>
                      <div className="field-label">
                        Distanza dall&apos;ospedale (min) {distAuto && <span className="auto-icon">⚡</span>}
                      </div>
                      <input type="number" className="field-input" value={form.distanza_minuti ?? ""} onChange={(e) => { setField("distanza_minuti", e.target.value === "" ? null : Number(e.target.value)); setDistAuto(false); }} />
                    </div>
                  </div>
                </section>

                {step1Ok && (
                  <section className="step-section">
                    <div className="sub-title">Prima chiamata <span className="sub-line" /></div>
                    <div className="fields-grid">
                      <PrimaChiamataBlock prefix="prima_chiamata" form={form} setField={setField} />
                    </div>
                  </section>
                )}

                {step2Ok && !showSeconda && (
                  <button type="button" className="dashed-btn" onClick={() => { setShowSeconda(true); setField("seconda_chiamata_presente", true); }}>
                    + Aggiungi seconda chiamata
                  </button>
                )}

                {step2Ok && showSeconda && (
                  <section className="step-section">
                    <div className="sub-title">
                      Seconda chiamata
                      <button type="button" className="remove-link" onClick={() => { setShowSeconda(false); setField("seconda_chiamata_presente", false); }}>× Rimuovi</button>
                      <span className="sub-line" />
                    </div>
                    <div className="fields-grid">
                      <PrimaChiamataBlock prefix="seconda_chiamata" form={form} setField={setField} />
                    </div>
                  </section>
                )}

                {step4Ok && (
                  <section className="step-section">
                    <div className="sub-title">Esito chiamata <span className="sub-line" /></div>
                    <div className="radio-group">
                      {[
                        ["ACCETTATO", "ACCETTATO", "sel-acc"],
                        ["ACCETTATO_CON_CRITERI", "ACCETTATO CON CRITERI", "sel-acc-crit"],
                        ["RIFIUTATO", "RIFIUTATO", "sel-rif"],
                        ["ROSC", "ROSC pre-arrivo", "sel-rosc"],
                        ["DECEDUTO", "DECEDUTO pre-arrivo", "sel-dec"],
                      ].map(([val, label, cls]) => (
                        <button
                          key={val}
                          type="button"
                          className={`radio-btn${form.esito_chiamata === val ? ` ${cls}` : ""}`}
                          onClick={() => setField("esito_chiamata", val)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {step5Ok && !showArrivoPs && (
                  <button type="button" className="dashed-btn" onClick={() => { setShowArrivoPs(true); setField("arrivo_ps_presente", true); }}>
                    + Registra arrivo in PS
                  </button>
                )}

                {step5Ok && showArrivoPs && (
                  <section className="step-section">
                    <div className="sub-title">
                      Arrivo in PS
                      <button type="button" className="remove-link" onClick={() => { setShowArrivoPs(false); setField("arrivo_ps_presente", false); }}>× Rimuovi</button>
                      <span className="sub-line" />
                    </div>
                    <div className="fields-grid">
                      <div className="field-card">
                        <div className="field-label">Data e ora arrivo in PS</div>
                        <input type="datetime-local" className="field-input" value={form.data_ora_arrivo_ps || ""} onChange={(e) => setField("data_ora_arrivo_ps", e.target.value)} />
                      </div>
                      <div className="field-card">
                        <div className="field-label">Ritmo alla presentazione in PS</div>
                        <select className="field-select" value={form.ritmo_ps || ""} onChange={(e) => setField("ritmo_ps", e.target.value)}>
                          <option value="">—</option>
                          <option value="FV">FV</option>
                          <option value="TV senza polso">TV senza polso</option>
                          <option value="PEA">PEA</option>
                          <option value="Asistolia">Asistolia</option>
                          <option value="Ritmo organizzato">Ritmo organizzato</option>
                          <option value="Sconosciuto">Sconosciuto</option>
                        </select>
                      </div>
                      <div className="field-card full">
                        <div className="field-label">Esito in PS</div>
                        <div className="radio-group">
                          <button type="button" className={`radio-btn${form.esito_ps === "ROSC" ? " sel-rosc" : ""}`} onClick={() => setField("esito_ps", "ROSC")}>ROSC</button>
                          <button type="button" className={`radio-btn${form.esito_ps === "DECEDUTO" ? " sel-dec" : ""}`} onClick={() => setField("esito_ps", "DECEDUTO")}>DECEDUTO</button>
                        </div>
                      </div>
                      {(form.esito_ps === "ROSC" || form.esito_ps === "DECEDUTO") && (
                        <div className="field-card">
                          <div className="field-label">Data e ora esito</div>
                          <input type="datetime-local" className="field-input" value={form.data_ora_esito_ps || ""} onChange={(e) => setField("data_ora_esito_ps", e.target.value)} />
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {step6Ok && (
                  <section className="step-section">
                    <div className="sub-title">Destinazione ricovero <span className="sub-line" /></div>
                    <div className="radio-group" style={{ marginBottom: 12 }}>
                      {[
                        ["TICCH", "TICCH", "sel-ticch"],
                        ["ALTRO_REPARTO", "Altro reparto", "sel-altro"],
                        ["TRASFERITO", "Trasferito altro osp.", "sel-trasf"],
                      ].map(([val, label, cls]) => (
                        <button key={val} type="button" className={`radio-btn${form.ricovero_destinazione === val ? ` ${cls}` : ""}`} onClick={() => setField("ricovero_destinazione", val)}>{label}</button>
                      ))}
                    </div>
                    {form.ricovero_destinazione === "ALTRO_REPARTO" && (
                      <div className="field-card" style={{ marginBottom: 10 }}>
                        <div className="field-label">Nome reparto</div>
                        <input className="field-input" value={form.ricovero_reparto || ""} onChange={(e) => setField("ricovero_reparto", e.target.value)} />
                      </div>
                    )}
                    {form.ricovero_destinazione === "TRASFERITO" && (
                      <div className="field-card" style={{ marginBottom: 10 }}>
                        <div className="field-label">Ospedale di destinazione</div>
                        <input className="field-input" value={form.ricovero_ospedale || ""} onChange={(e) => setField("ricovero_ospedale", e.target.value)} />
                      </div>
                    )}
                    {form.ricovero_destinazione === "TICCH" && (
                      <div className="panel-ticch">
                        <div className="sub-title" style={{ marginBottom: 10 }}>Collega al database pazienti</div>
                        <button type="button" className={`collegamento-opt${form.collegamento_tipo === "NUOVO" ? " sel-nuovo" : ""}`} onClick={() => { setField("collegamento_tipo", "NUOVO"); handleCreaNuovoPaziente(); }}>
                          <strong>+ CREA NUOVO PAZIENTE</strong>
                          <div style={{ fontSize: "0.75rem", marginTop: 4 }}>Apre il form paziente con dati pre-compilati dalla chiamata</div>
                        </button>
                        <button type="button" className={`collegamento-opt${form.collegamento_tipo === "ESISTENTE" ? " sel-esistente" : ""}`} onClick={() => setField("collegamento_tipo", "ESISTENTE")}>
                          <strong>🔗 COLLEGA A PAZIENTE ESISTENTE</strong>
                          <div style={{ fontSize: "0.75rem", marginTop: 4 }}>Cerca per ID o cognome</div>
                        </button>
                        {form.collegamento_tipo === "ESISTENTE" && (
                          <div className="search-dropdown" style={{ marginTop: 8 }}>
                            <input className="field-input" style={{ border: "1px solid var(--border)", padding: 8, borderRadius: 5, background: "white" }} placeholder="Cerca patient_id o cognome…" value={patientSearch} onChange={(e) => { setPatientSearch(e.target.value); setShowPatientDrop(true); }} onFocus={() => setShowPatientDrop(true)} />
                            {showPatientDrop && patientMatches.length > 0 && (
                              <div className="search-results">
                                {patientMatches.map((p) => (
                                  <button key={p.id} type="button" className="search-item" onClick={() => { setField("patient_id_collegato", p.patient_id); setPatientSearch(p.patient_id); setShowPatientDrop(false); }}>
                                    {p.patient_id} — {p.cognome} {p.nome}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        <button type="button" className={`collegamento-opt${form.collegamento_tipo === "SOSPESA" ? " sel-sospesa" : ""}`} onClick={() => setField("collegamento_tipo", "SOSPESA")}>
                          <strong>⏸ LASCIA SOSPESA</strong>
                          <div style={{ fontSize: "0.75rem", marginTop: 4 }}>Salva senza collegare ora</div>
                        </button>
                      </div>
                    )}
                  </section>
                )}

                <section className="step-section">
                  <div className="sub-title">Note <span className="sub-line" /></div>
                  <textarea className="field-textarea" rows={4} placeholder="Note aggiuntive sulla chiamata…" value={form.note || ""} onChange={(e) => setField("note", e.target.value)} />
                </section>
              </div>
            </>
          )}
        </div>
      </div>

      {showNewModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowNewModal(false)}>
          <div className="modal">
            <div className="modal-title">Nuova chiamata AREU</div>
            <div className="modal-field">
              <label>Anno</label>
              <input type="number" value={newModal.anno} onChange={(e) => setNewModal((m) => ({ ...m, anno: Number(e.target.value) }))} />
            </div>
            <div className="modal-field">
              <label>SOREU</label>
              <select value={newModal.soreu} onChange={(e) => setNewModal((m) => ({ ...m, soreu: e.target.value }))}>
                <option value="Laghi">Laghi</option>
                <option value="Metropolitana">Metropolitana</option>
                <option value="Alpi">Alpi</option>
                <option value="Pianura">Pianura</option>
              </select>
            </div>
            <div className="modal-field">
              <label>Data e ora evento</label>
              <input type="datetime-local" value={newModal.data_ora_evento} onChange={(e) => setNewModal((m) => ({ ...m, data_ora_evento: e.target.value }))} />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setShowNewModal(false)}>Annulla</button>
              <button type="button" className="btn-confirm" disabled={modalSaving} onClick={handleCreateModal}>
                {modalSaving ? "Creazione…" : "Crea chiamata"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </>
  );
}
