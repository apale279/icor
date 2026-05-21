import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { generateFieldDescriptions } from "../services/gemini.js";
import {
  buildFieldConfigKey,
  loadFieldConfigs,
  saveFieldConfig,
  saveFieldConfigsBatch,
} from "../services/field-config.js";
import {
  SETTINGS_COLLECTIONS,
  getBuiltinFieldDefaults,
} from "../schema/field-defaults.js";

const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@600;700&family=DM+Sans:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#f5f4f0; --surface:#ffffff; --border:#e2e0d8;
    --text:#1a1916; --text-mid:#6b6860; --text-dim:#a09d97;
    --violet:#5b21b6;
  }
  body { font-family:'DM Sans',sans-serif; background:var(--bg); color:var(--text); }
  .settings-page { min-height: 100vh; padding: 32px 40px; max-width: 900px; }
  .settings-back { font-size: 0.78rem; color: var(--text-dim); text-decoration: none; display: inline-block; margin-bottom: 20px; }
  .settings-back:hover { color: var(--text-mid); }
  .settings-title { font-family: Syne, sans-serif; font-size: 1.5rem; font-weight: 700; margin-bottom: 28px; }
  .settings-section { background: var(--surface); border: 1px solid var(--border); border-radius: 7px; padding: 18px 20px; margin-bottom: 14px; }
  .settings-section h2 { font-family: Syne, sans-serif; font-size: 0.85rem; font-weight: 700; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
  .settings-placeholder { font-size: 0.85rem; color: var(--text-mid); }
  .settings-gen-btn {
    width: 100%; padding: 10px 14px; background: var(--violet); color: white; border: none; border-radius: 5px;
    font-family: 'DM Sans', sans-serif; font-size: 0.82rem; font-weight: 700; cursor: pointer; margin-bottom: 8px;
  }
  .settings-gen-btn:hover:not(:disabled) { opacity: 0.88; }
  .settings-gen-btn:disabled { opacity: 0.6; cursor: wait; }
  .settings-hint { font-size: 0.76rem; color: var(--text-mid); margin-bottom: 14px; }
  .settings-filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
  .settings-filters select, .settings-filters input {
    padding: 8px 10px; border: 1px solid var(--border); border-radius: 5px; font-size: 0.8rem;
  }
  .settings-progress { height: 6px; background: #eee; border-radius: 3px; overflow: hidden; margin: 10px 0; }
  .settings-progress-bar { height: 100%; background: var(--violet); transition: width 0.2s; }
  .field-config-card {
    border: 1px solid var(--border); border-radius: 6px; padding: 14px; margin-bottom: 10px; background: #fafaf8;
  }
  .field-config-card.modified { border-color: #e8a54b; }
  .field-config-head { font-size: 0.82rem; font-weight: 700; margin-bottom: 10px; }
  .field-config-head span { color: var(--text-mid); font-weight: 400; }
  .field-config-row { margin-bottom: 8px; }
  .field-config-row label { display: block; font-size: 0.72rem; color: var(--text-mid); margin-bottom: 4px; }
  .field-config-row textarea, .field-config-row input {
    width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 4px; font-size: 0.8rem; font-family: inherit;
  }
  .field-config-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; align-items: center; }
  .field-config-save { padding: 6px 12px; background: var(--text); color: white; border: none; border-radius: 4px; font-size: 0.76rem; cursor: pointer; }
  .field-config-reset { padding: 6px 12px; border: 1px solid var(--border); background: white; border-radius: 4px; font-size: 0.76rem; cursor: pointer; }
  .field-config-toggle { display: flex; align-items: center; gap: 6px; font-size: 0.76rem; margin-right: auto; }
  .toast { position:fixed; bottom:20px; right:20px; color:white; padding:9px 16px; border-radius:7px; font-size:0.78rem; z-index:200; }
  .toast.success { background:var(--text); }
  .toast.error { background:#c0392b; }
`;

const CHUNK = 10;

function groupConfigsByCollection(configs) {
  const groups = {};
  for (const cfg of Object.values(configs)) {
    const col = cfg.collectionName;
    if (!groups[col]) groups[col] = [];
    groups[col].push(cfg);
  }
  return groups;
}

function FieldConfigCard({ configKey, config, onSave, onReset }) {
  const [draft, setDraft] = useState(config);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const update = (patch) => setDraft((d) => ({ ...d, ...patch, user_modified: true }));

  return (
    <div className={`field-config-card${draft.user_modified ? " modified" : ""}`}>
      <div className="field-config-head">
        {draft.fieldKey} <span>· {draft.collectionName}</span>
      </div>
      <div className="field-config-row">
        <label>Descrizione AI</label>
        <textarea
          rows={3}
          value={draft.ai_description || ""}
          onChange={(e) => update({ ai_description: e.target.value })}
        />
      </div>
      <div className="field-config-row">
        <label>Valore predefinito</label>
        <input
          value={draft.default_value ?? ""}
          onChange={(e) => update({ default_value: e.target.value })}
        />
      </div>
      {(draft.allowed_values?.length > 0 || draft.fieldKey) && (
        <div className="field-config-row">
          <label>Valori ammessi (separati da virgola, per select)</label>
          <input
            value={(draft.allowed_values || []).join(", ")}
            onChange={(e) =>
              update({
                allowed_values: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </div>
      )}
      <div className="field-config-row" style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}>
          <label>Range min</label>
          <input
            type="number"
            value={draft.range_min ?? ""}
            onChange={(e) =>
              update({ range_min: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
        </div>
        <div style={{ flex: 1 }}>
          <label>Range max</label>
          <input
            type="number"
            value={draft.range_max ?? ""}
            onChange={(e) =>
              update({ range_max: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
        </div>
      </div>
      <div className="field-config-actions">
        <label className="field-config-toggle">
          <input
            type="checkbox"
            checked={draft.show_to_ai !== false}
            onChange={(e) => update({ show_to_ai: e.target.checked })}
          />
          Mostra all&apos;AI
        </label>
        <button type="button" className="field-config-reset" onClick={() => onReset(configKey)}>
          Ripristina default
        </button>
        <button type="button" className="field-config-save" onClick={() => onSave(draft)}>
          Salva
        </button>
      </div>
    </div>
  );
}

export default function Settings() {
  const [configs, setConfigs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState({ current: 0, total: 0 });
  const [filterCollection, setFilterCollection] = useState("");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const loaded = await loadFieldConfigs();
        setConfigs(loaded);
      } catch (e) {
        showToast("error", `✗ ${e.message}`);
      } finally {
        setLoading(false);
      }
    })();
  }, [showToast]);

  const filteredKeys = useMemo(() => {
    if (!configs) return [];
    return Object.keys(configs).filter((key) => {
      const c = configs[key];
      if (filterCollection && c.collectionName !== filterCollection) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!c.fieldKey.toLowerCase().includes(q) && !key.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [configs, filterCollection, search]);

  const handleSave = async (draft) => {
    try {
      await saveFieldConfig(draft.collectionName, draft.fieldKey, draft);
      const key = buildFieldConfigKey(draft.collectionName, draft.fieldKey);
      setConfigs((prev) => ({ ...prev, [key]: { ...draft, user_modified: true } }));
      showToast("success", "✓ Configurazione salvata");
    } catch (e) {
      showToast("error", `✗ ${e.message}`);
    }
  };

  const handleReset = async (configKey) => {
    const builtins = getBuiltinFieldDefaults();
    const base = builtins[configKey];
    if (!base) return;
    try {
      await saveFieldConfig(base.collectionName, base.fieldKey, { ...base, user_modified: false });
      setConfigs((prev) => ({ ...prev, [configKey]: { ...base } }));
      showToast("success", "✓ Ripristinato default");
    } catch (e) {
      showToast("error", `✗ ${e.message}`);
    }
  };

  const handleGenerateAll = async () => {
    if (!configs) return;
    setGenerating(true);
    const groups = groupConfigsByCollection(configs);
    const collectionNames = Object.keys(groups).sort();
    setGenProgress({ current: 0, total: collectionNames.length });
    let updatedCount = 0;
    const next = { ...configs };

    try {
      for (let i = 0; i < collectionNames.length; i++) {
        const collectionName = collectionNames[i];
        const fields = groups[collectionName].map((c) => ({
          key: c.fieldKey,
          label: c.fieldKey,
          type: "text",
        }));

        for (let j = 0; j < fields.length; j += CHUNK) {
          const chunk = fields.slice(j, j + CHUNK);
          const descriptions = await generateFieldDescriptions(collectionName, chunk);
          for (const f of chunk) {
            const key = buildFieldConfigKey(collectionName, f.key);
            const existing = next[key];
            if (!existing || existing.user_modified) continue;
            if (descriptions[f.key]) {
              next[key] = {
                ...existing,
                ai_description: descriptions[f.key],
                user_modified: false,
              };
              updatedCount += 1;
            }
          }
        }
        setGenProgress({ current: i + 1, total: collectionNames.length });
      }

      await saveFieldConfigsBatch(
        Object.fromEntries(
          Object.entries(next).map(([k, v]) => [k, v]),
        ),
      );
      setConfigs(next);
      showToast("success", `✓ Descrizioni generate per ${updatedCount} campi`);
    } catch (e) {
      showToast("error", `✗ ${e.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const progressPct =
    genProgress.total > 0 ? Math.round((genProgress.current / genProgress.total) * 100) : 0;

  return (
    <>
      <style>{css}</style>
      <div className="settings-page">
        <Link to="/" className="settings-back">
          ← Torna ai pazienti
        </Link>
        <h1 className="settings-title">Impostazioni</h1>

        <section className="settings-section">
          <h2>Configurazione campi &amp; AI</h2>
          {loading ? (
            <p className="settings-placeholder">Caricamento...</p>
          ) : (
            <>
              <button
                type="button"
                className="settings-gen-btn"
                disabled={generating}
                onClick={handleGenerateAll}
              >
                {generating ? "Generazione in corso..." : "🤖 Genera tutte le descrizioni con Gemini"}
              </button>
              <p className="settings-hint">
                Analizza il DB e scrive una descrizione per ogni campo — richiede ~30 secondi.
              </p>
              {generating && (
                <>
                  <div>
                    Analizzando {genProgress.current}/{genProgress.total} collezioni
                  </div>
                  <div className="settings-progress">
                    <div className="settings-progress-bar" style={{ width: `${progressPct}%` }} />
                  </div>
                </>
              )}
              <div className="settings-filters">
                <select value={filterCollection} onChange={(e) => setFilterCollection(e.target.value)}>
                  <option value="">Tutte le collezioni</option>
                  {SETTINGS_COLLECTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  placeholder="Cerca campo..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {filteredKeys.slice(0, 80).map((key) => (
                <FieldConfigCard
                  key={key}
                  configKey={key}
                  config={configs[key]}
                  onSave={handleSave}
                  onReset={handleReset}
                />
              ))}
              {filteredKeys.length > 80 && (
                <p className="settings-hint">Mostrati i primi 80 di {filteredKeys.length} campi — usa il filtro.</p>
              )}
            </>
          )}
        </section>

        <section className="settings-section">
          <h2>Valori predefiniti select</h2>
          <p className="settings-placeholder">Configura i valori ammessi per campo nella sezione sopra.</p>
        </section>
        <section className="settings-section">
          <h2>Gestione utenti</h2>
          <p className="settings-placeholder">Accesso e permessi — da implementare</p>
        </section>
        <section className="settings-section">
          <h2>Esporta dati</h2>
          <p className="settings-placeholder">Export CSV / Excel — da implementare</p>
        </section>
      </div>
      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </>
  );
}
