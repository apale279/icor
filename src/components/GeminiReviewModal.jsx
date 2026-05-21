import { useEffect, useMemo, useState } from "react";
import {
  buildFinalFields,
  countClassifiedCategories,
} from "../utils/gemini-conflicts.js";

const ORDER = { high: 0, medium: 1, low: 2 };
const CONF_LABEL = { high: "Alta confidenza", medium: "Media confidenza", low: "Bassa confidenza" };
const CONF_ICON = { high: "🟢", medium: "🟡", low: "🔴" };

const modalCss = `
  .gemini-review-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.35); z-index:300; display:flex; align-items:center; justify-content:center; padding:20px; }
  .gemini-review-modal {
    width:560px; max-width:100%; background:white; border-radius:10px;
    box-shadow:0 12px 40px rgba(0,0,0,0.15); max-height:85vh;
    display:flex; flex-direction:column; overflow:hidden;
  }
  .gemini-review-body { flex:1; overflow-y:auto; padding:20px 22px 12px; }
  .gemini-review-actions {
    display:flex; justify-content:flex-end; gap:10px; margin-top:0;
    padding:14px 22px; border-top:1px solid #e8e6df; background:white;
    flex-shrink:0;
  }
  .gemini-review-apply-error {
    flex:1; font-size:0.72rem; color:#9b1c1c; align-self:center; margin-right:8px;
  }
  .gemini-review-persist-note {
    font-size:0.68rem; color:#92400e; font-weight:400; margin-left:4px;
  }
  .gemini-review-title { font-family:'Syne',sans-serif; font-size:1rem; font-weight:700; margin-bottom:4px; }
  .gemini-review-sub { font-size:0.8rem; color:#6b6860; margin-bottom:14px; }
  .gemini-review-summary {
    background:#f5f3ff; border:1px solid #ddd6fe; border-radius:6px;
    padding:12px 16px; margin-bottom:16px;
  }
  .gemini-review-summary-title {
    font-family:'Syne',sans-serif; font-size:0.85rem; font-weight:700; color:#5b21b6; margin-bottom:8px;
  }
  .gemini-review-summary-stats {
    font-family:'DM Sans',sans-serif; font-size:0.76rem; color:#6b6860;
  }
  .gemini-review-tab-group {
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e8e6df;
  }
  .gemini-review-tab-group:last-of-type { border-bottom: none; }
  .gemini-review-tab-head {
    font-family:'Syne',sans-serif; font-size:0.78rem; font-weight:700; color:#1a1916;
    margin-bottom: 10px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;
  }
  .gemini-review-tab-badge {
    font-family:'DM Sans',sans-serif; font-size:0.65rem; font-weight:600;
    padding:2px 8px; border-radius:10px; background:#eaf4ef; color:#2d6a4f;
  }
  .gemini-review-tab-badge.other {
    background:#f5f3ff; color:#5b21b6;
  }
  .gemini-review-section-title {
    font-family:'Syne',sans-serif; font-size:0.68rem; font-weight:700; text-transform:uppercase;
    letter-spacing:0.08em; color:#6b6860; margin:14px 0 8px; padding-top:4px; border-top:1px solid #f0efe9;
  }
  .gemini-review-tab-group .gemini-review-section-title:first-of-type { border-top:none; margin-top:0; }
  .gemini-review-row { display:flex; align-items:flex-start; gap:8px; padding:8px 0; border-bottom:1px solid #f0efe9; }
  .gemini-review-row:last-child { border-bottom:none; }
  .gemini-review-label { flex:1; font-size:0.72rem; text-transform:uppercase; color:#6b6860; letter-spacing:0.04em; }
  .gemini-review-value { font-size:0.85rem; font-weight:700; color:#1a1916; }
  .gemini-review-prev { font-size:0.72rem; color:#6b6860; margin-top:2px; }
  .gemini-review-badge { font-size:0.7rem; white-space:nowrap; }
  .gemini-review-remove { border:none; background:none; cursor:pointer; color:#a09d97; font-size:1.1rem; flex-shrink:0; }
  .gemini-conflict-box {
    background:#fffbeb; border:1px solid #f59e0b; border-left:3px solid #f59e0b;
    border-radius:6px; padding:10px 14px; margin-bottom:8px;
  }
  .gemini-conflict-label { font-family:'Syne',sans-serif; font-size:0.78rem; font-weight:700; color:#92400e; margin-bottom:6px; }
  .gemini-conflict-line { font-family:'DM Sans',sans-serif; font-size:0.72rem; color:#6b6860; margin:3px 0; }
  .gemini-conflict-yours { font-family:'DM Sans',sans-serif; font-size:0.78rem; font-weight:700; color:#1a1916; }
  .gemini-conflict-badge { font-size:0.65rem; color:#9f1239; margin-left:4px; }
  .gemini-conflict-actions { display:flex; gap:8px; margin-top:10px; flex-wrap:wrap; }
  .gemini-conflict-btn {
    flex:1; min-width:120px; padding:7px 10px; border-radius:5px; font-family:'DM Sans',sans-serif;
    font-size:0.74rem; cursor:pointer; background:#f1f0eb; border:1px solid #c8c5bb; color:#1a1916;
  }
  .gemini-conflict-btn.selected-keep { background:#eaf4ef; border-color:#2d6a4f; color:#2d6a4f; font-weight:600; }
  .gemini-conflict-btn.selected-use { background:#f5f3ff; border-color:#7c3aed; color:#7c3aed; font-weight:600; }
  .gemini-keep-all-btn {
    width:100%; margin-top:8px; padding:8px; border-radius:5px; background:transparent;
    border:1px solid #2d6a4f; color:#2d6a4f; font-family:'DM Sans',sans-serif; font-size:0.76rem;
    font-weight:600; cursor:pointer;
  }
  .gemini-review-cancel { padding:8px 14px; border:1px solid #e2e0d8; border-radius:5px; background:white; cursor:pointer; font-size:0.8rem; }
  .gemini-review-apply { padding:8px 14px; border:none; border-radius:5px; background:#5b21b6; color:white; font-weight:700; font-size:0.8rem; cursor:pointer; }
  .gemini-review-apply:disabled { opacity:0.55; cursor:not-allowed; }
`;

function formatValue(value) {
  if (typeof value === "boolean") return value ? "Sì" : "No";
  if (value === null || value === undefined) return "—";
  return String(value);
}

function StandardRow({ row, onRemove }) {
  return (
    <div className="gemini-review-row">
      <input type="checkbox" checked readOnly aria-hidden style={{ marginTop: 3 }} />
      <div style={{ flex: 1 }}>
        <div className="gemini-review-label">{row.label}</div>
        <div className="gemini-review-value">{formatValue(row.newValue)}</div>
        {row.category === "gemini_overwrite" && (
          <div className="gemini-review-prev">era {formatValue(row.currentValue)} da Gemini</div>
        )}
      </div>
      <span className="gemini-review-badge">
        {CONF_ICON[row.conf]} {CONF_LABEL[row.conf]}
      </span>
      <button type="button" className="gemini-review-remove" onClick={() => onRemove(row.key)} aria-label="Rimuovi">
        ×
      </button>
    </div>
  );
}

function ConflictRow({ row, choice, onChoice, fieldLabel }) {
  const keepLabel = `Mantieni ${formatValue(row.currentValue)}`;
  const useLabel = `Usa ${formatValue(row.newValue)} di Gemini`;

  return (
    <div className="gemini-conflict-box">
      <div className="gemini-conflict-label">⚠ {fieldLabel || row.key}</div>
      <div className="gemini-conflict-line">
        Gemini propone: <strong>{formatValue(row.newValue)}</strong>
      </div>
      <div className="gemini-conflict-line">
        Tuo valore: <span className="gemini-conflict-yours">{formatValue(row.currentValue)}</span>
        <span className="gemini-conflict-badge">← valore già presente</span>
      </div>
      <div className="gemini-conflict-actions">
        <button
          type="button"
          className={`gemini-conflict-btn${choice === "keep" ? " selected-keep" : ""}`}
          onClick={() => onChoice(row.key, "keep")}
        >
          {keepLabel}
        </button>
        <button
          type="button"
          className={`gemini-conflict-btn${choice === "use" ? " selected-use" : ""}`}
          onClick={() => onChoice(row.key, "use")}
        >
          {useLabel}
        </button>
      </div>
    </div>
  );
}

function SectionBlock({
  sectionKey,
  sectionLabel,
  isActive,
  persistNote,
  classified,
  confidence,
  fields,
  removedFields,
  conflictChoices,
  onRemove,
  onConflictChoice,
  onKeepAllManual,
}) {
  const fieldMap = useMemo(
    () => Object.fromEntries((fields || []).map((f) => [f.key, f])),
    [fields],
  );

  const rowsByCategory = useMemo(() => {
    const groups = { new: [], gemini_overwrite: [], manual_conflict: [] };
    for (const [key, info] of Object.entries(classified || {})) {
      if (info.category === "same_value" || removedFields.has(key)) continue;
      const row = {
        key,
        label: fieldMap[key]?.label || key,
        newValue: info.newValue,
        currentValue: info.currentValue,
        category: info.category,
        conf: confidence?.[key] || "medium",
      };
      if (groups[info.category]) groups[info.category].push(row);
    }
    for (const g of Object.values(groups)) {
      g.sort((a, b) => (ORDER[a.conf] ?? 1) - (ORDER[b.conf] ?? 1));
    }
    return groups;
  }, [classified, removedFields, fieldMap, confidence]);

  const visibleInSection =
    rowsByCategory.new.length +
    rowsByCategory.gemini_overwrite.length +
    rowsByCategory.manual_conflict.length;

  if (visibleInSection === 0) return null;

  return (
    <div className="gemini-review-tab-group">
      <div className="gemini-review-tab-head">
        {sectionLabel}
        <span className={`gemini-review-tab-badge${isActive ? "" : " other"}`}>
          {isActive ? "Tab corrente" : "Altra tab"}
        </span>
        <span style={{ fontSize: "0.72rem", color: "#6b6860", fontWeight: 400 }}>
          {visibleInSection} {visibleInSection === 1 ? "campo" : "campi"}
        </span>
        {persistNote && (
          <span className="gemini-review-persist-note">— {persistNote}</span>
        )}
      </div>

      {rowsByCategory.new.length > 0 && (
        <>
          <div className="gemini-review-section-title">Campi nuovi ({rowsByCategory.new.length})</div>
          {rowsByCategory.new.map((row) => (
            <StandardRow key={`${sectionKey}-${row.key}`} row={row} onRemove={onRemove} />
          ))}
        </>
      )}

      {rowsByCategory.gemini_overwrite.length > 0 && (
        <>
          <div className="gemini-review-section-title">
            Aggiornamenti ({rowsByCategory.gemini_overwrite.length})
          </div>
          {rowsByCategory.gemini_overwrite.map((row) => (
            <StandardRow key={`${sectionKey}-${row.key}`} row={row} onRemove={onRemove} />
          ))}
        </>
      )}

      {rowsByCategory.manual_conflict.length > 0 && (
        <>
          <div className="gemini-review-section-title">
            ⚠️ Conflitti ({rowsByCategory.manual_conflict.length})
          </div>
          {rowsByCategory.manual_conflict.map((row) => (
            <ConflictRow
              key={`${sectionKey}-${row.key}`}
              row={row}
              fieldLabel={row.label}
              choice={conflictChoices[row.key] || "keep"}
              onChoice={onConflictChoice}
            />
          ))}
          <button type="button" className="gemini-keep-all-btn" onClick={onKeepAllManual}>
            Mantieni tutti i valori esistenti in {sectionLabel}
          </button>
        </>
      )}
    </div>
  );
}

export default function GeminiReviewModal({
  open,
  activeSectionLabel,
  patientName,
  sectionsReview,
  onApply,
  onCancel,
}) {
  const [removedBySection, setRemovedBySection] = useState({});
  const [conflictChoicesBySection, setConflictChoicesBySection] = useState({});
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState(null);

  const sectionEntries = useMemo(
    () =>
      Object.entries(sectionsReview || {}).sort((a, b) => {
        if (a[1].isActive) return -1;
        if (b[1].isActive) return 1;
        return a[1].label.localeCompare(b[1].label, "it");
      }),
    [sectionsReview],
  );

  const totals = useMemo(() => {
    let visible = 0;
    let same = 0;
    const counts = { new: 0, gemini_overwrite: 0, manual_conflict: 0, same_value: 0 };
    for (const [, sec] of sectionEntries) {
      const c = countClassifiedCategories(sec.classified);
      counts.new += c.new;
      counts.gemini_overwrite += c.gemini_overwrite;
      counts.manual_conflict += c.manual_conflict;
      counts.same_value += c.same_value;
      visible += c.new + c.gemini_overwrite + c.manual_conflict;
      same += c.same_value;
    }
    return { visible, same, counts, sectionCount: sectionEntries.length };
  }, [sectionEntries]);

  useEffect(() => {
    if (!open) return;
    setApplyError(null);
    setApplying(false);
    const removed = {};
    const choices = {};
    for (const [sk, sec] of sectionEntries) {
      removed[sk] = new Set();
      const ch = {};
      Object.entries(sec.classified || {})
        .filter(([, c]) => c.category === "manual_conflict")
        .forEach(([key]) => {
          ch[key] = "keep";
        });
      choices[sk] = ch;
    }
    setRemovedBySection(removed);
    setConflictChoicesBySection(choices);
  }, [open, sectionsReview]);

  const applyCount = useMemo(() => {
    let n = 0;
    for (const [sk, sec] of sectionEntries) {
      const final = buildFinalFields(
        sec.classified,
        conflictChoicesBySection[sk] || {},
        removedBySection[sk] || new Set(),
      );
      n += Object.keys(final).length;
    }
    return n;
  }, [sectionEntries, conflictChoicesBySection, removedBySection]);

  if (!open) return null;

  const handleApply = async () => {
    if (applying || applyCount === 0) return;
    const finalBySection = {};
    for (const [sk, sec] of sectionEntries) {
      finalBySection[sk] = buildFinalFields(
        sec.classified,
        conflictChoicesBySection[sk] || {},
        removedBySection[sk] || new Set(),
      );
    }
    setApplying(true);
    setApplyError(null);
    try {
      await onApply(finalBySection);
    } catch (err) {
      setApplyError(err?.message || "Errore durante l'applicazione");
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <style>{modalCss}</style>
      <div className="gemini-review-overlay" onClick={(e) => e.target === e.currentTarget && onCancel()}>
        <div className="gemini-review-modal" role="dialog" aria-labelledby="gemini-review-title">
          <div className="gemini-review-body">
          <div id="gemini-review-title" className="gemini-review-title">
            Risultati AI — {patientName}
          </div>
          <div className="gemini-review-sub">
            {totals.visible} {totals.visible === 1 ? "campo" : "campi"} in {totals.sectionCount}{" "}
            {totals.sectionCount === 1 ? "tab" : "tab"}
            {totals.same > 0 && <span> ({totals.same} già uguali, nascosti)</span>}
          </div>

          <div className="gemini-review-summary">
            <div className="gemini-review-summary-title">
              ✦ Gemini ha trovato dati per più sezioni (tab aperta: {activeSectionLabel})
            </div>
            <div className="gemini-review-summary-stats">
              🟢 {totals.counts.new} nuovi · 🔵 {totals.counts.gemini_overwrite} aggiornamenti · ⚠️{" "}
              {totals.counts.manual_conflict} conflitti
            </div>
          </div>

          {sectionEntries.map(([sk, sec]) => (
            <SectionBlock
              key={sk}
              sectionKey={sk}
              sectionLabel={sec.label}
              isActive={sec.isActive}
              persistNote={sec.persistNote}
              classified={sec.classified}
              confidence={sec.confidence}
              fields={sec.fields}
              removedFields={removedBySection[sk] || new Set()}
              conflictChoices={conflictChoicesBySection[sk] || {}}
              onRemove={(key) =>
                setRemovedBySection((prev) => ({
                  ...prev,
                  [sk]: new Set(prev[sk] || []).add(key),
                }))
              }
              onConflictChoice={(key, choice) =>
                setConflictChoicesBySection((prev) => ({
                  ...prev,
                  [sk]: { ...(prev[sk] || {}), [key]: choice },
                }))
              }
              onKeepAllManual={() => {
                const allKeep = {};
                Object.keys(conflictChoicesBySection[sk] || {}).forEach((k) => {
                  allKeep[k] = "keep";
                });
                setConflictChoicesBySection((prev) => ({ ...prev, [sk]: allKeep }));
              }}
            />
          ))}
          </div>

          <div className="gemini-review-actions">
            {applyError && (
              <span className="gemini-review-apply-error">{applyError}</span>
            )}
            <button
              type="button"
              className="gemini-review-cancel"
              onClick={onCancel}
              disabled={applying}
            >
              Annulla tutto
            </button>
            <button
              type="button"
              className="gemini-review-apply"
              onClick={handleApply}
              disabled={applyCount === 0 || applying}
            >
              {applying ? "Applicazione…" : `Applica scelte (${applyCount})`}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
