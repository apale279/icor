import { useCallback, useRef, useState } from "react";
import { buildPhotoPublicId, uploadPhoto } from "../services/cloudinary.js";

const SUGGESTED_TYPES = [
  { id: "scheda_msa", label: "Scheda MSA" },
  { id: "ecg_msa", label: "ECG MSA o primo ECG PS" },
  { id: "ega_arterioso", label: "Primo EGA arterioso" },
  { id: "ega_venoso", label: "Primo EGA venoso" },
  { id: "altro", label: "Altro" },
];

const SUGGESTED_LABELS = new Set(SUGGESTED_TYPES.map((s) => s.label));

function normalizeTipo(tipo) {
  return (tipo || "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
}

function findPhotoForSuggestion(photos, suggestion) {
  return photos.find(
    (p) =>
      !p.deleted &&
      (p.tipo === suggestion.label || normalizeTipo(p.tipo) === suggestion.id),
  );
}

const photoCss = `
  .photo-uploader { margin-top: 20px; padding-top: 4px; }
  .photo-uploader-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 12px;
  }
  .photo-uploader-title {
    font-family: 'DM Sans', sans-serif;
    font-size: 0.68rem; font-weight: 600; letter-spacing: 0.08em;
    text-transform: uppercase; color: #6b6860;
  }
  .photo-add-btn {
    padding: 6px 12px; border: 1px solid #e2e0d8; border-radius: 5px;
    background: white; font-family: 'DM Sans', sans-serif;
    font-size: 0.72rem; color: #1a1916; cursor: pointer;
  }
  .photo-add-btn:hover { border-color: #c8c5bb; }
  .photo-add-btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .photo-suggestions-label {
    font-size: 0.65rem; color: #a09d97; margin-bottom: 8px;
    font-family: 'DM Sans', sans-serif;
  }
  .photo-suggestions-row { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .photo-suggestions-hint {
    font-size: 0.65rem; color: #a09d97; margin-bottom: 14px;
    font-family: 'DM Sans', sans-serif;
  }
  .suggestion-pill {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px; border-radius: 20px;
    border: 1px solid #e2e0d8; background: #f5f4f0;
    font-family: 'DM Sans', sans-serif; font-size: 0.74rem; color: #6b6860;
    cursor: pointer; transition: all 0.12s;
  }
  .suggestion-pill:hover:not(:disabled) { border-color: #c8c5bb; background: #edece6; }
  .suggestion-pill.uploaded {
    border-color: #2d6a4f; background: #eaf4ef; color: #2d6a4f; cursor: default;
  }
  .suggestion-pill:disabled { cursor: wait; opacity: 0.85; }
  .suggestion-dot {
    width: 7px; height: 7px; border-radius: 50%;
    background: #a09d97; flex-shrink: 0;
  }
  .suggestion-dot.uploaded { background: #2d6a4f; }
  .suggestion-dot.loading { background: #5b21b6; animation: photo-pulse 1s infinite; }
  @keyframes photo-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }
  .photo-grid-label {
    font-size: 0.65rem; color: #6b6860; margin-bottom: 10px;
    font-family: 'DM Sans', sans-serif; font-weight: 500;
  }
  .photo-grid { display: flex; flex-wrap: wrap; gap: 12px; }
  .photo-thumb-card {
    width: 100px; flex-shrink: 0;
    font-family: 'DM Sans', sans-serif;
  }
  .photo-thumb-wrap {
    position: relative; width: 100px; height: 100px;
    border-radius: 6px; overflow: hidden; border: 1px solid #e2e0d8;
    cursor: pointer; background: #f5f4f0;
  }
  .photo-thumb-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .photo-thumb-overlay {
    position: absolute; inset: 0; background: rgba(0,0,0,0.55);
    display: flex; align-items: center; justify-content: center; gap: 6px;
    opacity: 0; transition: opacity 0.15s;
  }
  .photo-thumb-wrap:hover .photo-thumb-overlay { opacity: 1; }
  .photo-thumb-action {
    padding: 4px 8px; border: none; border-radius: 4px;
    background: white; font-size: 0.65rem; cursor: pointer;
    font-family: 'DM Sans', sans-serif;
  }
  .photo-thumb-label {
    font-size: 0.68rem; color: #6b6860; margin-top: 6px;
    line-height: 1.2; word-break: break-word;
  }
  .photo-progress-card {
    width: 100px; height: 100px; border: 1px solid #e2e0d8;
    border-radius: 6px; padding: 10px 8px; box-sizing: border-box;
    display: flex; flex-direction: column; justify-content: center;
    background: #faf9f6;
  }
  .photo-progress-bar {
    height: 6px; background: #e2e0d8; border-radius: 3px; overflow: hidden;
    margin-bottom: 8px;
  }
  .photo-progress-fill {
    height: 100%; background: #5b21b6; border-radius: 3px;
    transition: width 0.15s;
  }
  .photo-progress-label { font-size: 0.62rem; color: #6b6860; line-height: 1.2; }
  .photo-extra-slots-btn {
    margin-top: 12px; padding: 6px 12px; border: 1px dashed #c8c5bb;
    border-radius: 5px; background: transparent;
    font-family: 'DM Sans', sans-serif; font-size: 0.72rem;
    color: #5b21b6; cursor: pointer;
  }
  .photo-extra-slots-btn:hover { background: #f5f4f0; }
  .photo-type-modal .modal-field { margin-bottom: 10px; }
  .photo-type-modal label {
    display: flex; align-items: center; gap: 8px;
    font-family: 'DM Sans', sans-serif; font-size: 0.8rem; cursor: pointer;
  }
  .photo-custom-type {
    margin-top: 8px; width: 100%; padding: 8px 10px;
    border: 1px solid #e2e0d8; border-radius: 5px;
    font-family: 'DM Sans', sans-serif; font-size: 0.8rem;
  }
  .photo-lightbox {
    position: fixed; inset: 0; z-index: 2000;
    background: rgba(0,0,0,0.92); display: flex;
    align-items: center; justify-content: center;
  }
  .photo-lightbox img { max-width: 92vw; max-height: 88vh; object-fit: contain; }
  .photo-lightbox-close {
    position: absolute; top: 16px; right: 20px;
    background: transparent; border: none; color: white;
    font-size: 2rem; cursor: pointer; line-height: 1;
  }
`;

export default function PhotoUploader({
  patientId,
  photos = [],
  onPhotoAdded,
  onPhotoReplaced,
  onPhotoDeleted,
}) {
  const fileInputRef = useRef(null);
  const pendingUploadRef = useRef(null);

  const [extraSlotsEnabled, setExtraSlotsEnabled] = useState(false);
  const [uploading, setUploading] = useState(null);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [modalTypeId, setModalTypeId] = useState("scheda_msa");
  const [customType, setCustomType] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [error, setError] = useState(null);

  const activePhotos = photos.filter((p) => !p.deleted);
  const maxSlots = extraSlotsEnabled ? 10 : 5;
  const canAddMore = activePhotos.length < maxSlots;
  const showExtraSlots = activePhotos.length >= 5 && !extraSlotsEnabled;

  const resolveTipo = useCallback((typeId, custom) => {
    if (typeId === "custom") {
      return custom.trim() || "Tipo personalizzato";
    }
    const found = SUGGESTED_TYPES.find((s) => s.id === typeId);
    return found?.label ?? typeId;
  }, []);

  const runUpload = useCallback(
    async (file, tipoLabel, isSuggested, replaceRecord = null) => {
      if (!patientId) throw new Error("Paziente non selezionato");
      setError(null);
      const uploadKey = replaceRecord?.id || `new-${Date.now()}`;
      setUploading({ key: uploadKey, tipo: tipoLabel, percent: 0 });

      try {
        const publicId = buildPhotoPublicId(patientId, tipoLabel);
        const result = await uploadPhoto(file, publicId, (percent) => {
          setUploading((prev) => (prev ? { ...prev, percent } : null));
        });

        const record = {
          id: replaceRecord?.id || crypto.randomUUID(),
          url: result.url,
          publicId: result.publicId,
          tipo: tipoLabel,
          isSuggested: isSuggested || SUGGESTED_LABELS.has(tipoLabel),
          uploadedAt: new Date().toISOString(),
          bytes: result.bytes,
          width: result.width,
          height: result.height,
          deleted: false,
        };

        if (replaceRecord) {
          await onPhotoReplaced(replaceRecord, record);
        } else {
          await onPhotoAdded(record);
        }
      } finally {
        setUploading(null);
      }
    },
    [patientId, onPhotoAdded, onPhotoReplaced],
  );

  const openFilePicker = useCallback((context) => {
    pendingUploadRef.current = context;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  }, []);

  const handleFileSelected = useCallback(
    async (e) => {
      const file = e.target.files?.[0];
      const ctx = pendingUploadRef.current;
      pendingUploadRef.current = null;
      if (!file || !ctx) return;

      try {
        if (ctx.kind === "suggestion") {
          const existing = findPhotoForSuggestion(activePhotos, ctx.suggestion);
          if (existing) return;
          await runUpload(file, ctx.suggestion.label, true);
        } else if (ctx.kind === "modal") {
          const tipo = resolveTipo(ctx.typeId, ctx.custom);
          await runUpload(file, tipo, ctx.typeId !== "custom");
          setShowTypeModal(false);
          setCustomType("");
        } else if (ctx.kind === "replace") {
          await runUpload(file, ctx.record.tipo, ctx.record.isSuggested, ctx.record);
        }
      } catch (err) {
        setError(err.message || "Errore upload");
      }
    },
    [activePhotos, runUpload, resolveTipo],
  );

  const handleSuggestionClick = (suggestion) => {
    if (!canAddMore || uploading) return;
    const existing = findPhotoForSuggestion(activePhotos, suggestion);
    if (existing) return;
    if (uploading) return;
    openFilePicker({ kind: "suggestion", suggestion });
  };

  const startFreeUpload = () => {
    setError(null);
    setModalTypeId("scheda_msa");
    setCustomType("");
    setShowTypeModal(true);
  };

  const confirmModalAndPickFile = () => {
    if (modalTypeId === "custom" && !customType.trim()) {
      setError("Inserisci un tipo personalizzato");
      return;
    }
    setShowTypeModal(false);
    openFilePicker({
      kind: "modal",
      typeId: modalTypeId,
      custom: customType,
    });
  };

  const getSuggestionState = (suggestion) => {
    if (uploading?.tipo === suggestion.label) return "loading";
    if (findPhotoForSuggestion(activePhotos, suggestion)) return "uploaded";
    return "empty";
  };

  if (!patientId) {
    return (
      <div className="photo-uploader">
        <p style={{ fontSize: "0.75rem", color: "#a09d97" }}>Seleziona un paziente per caricare foto.</p>
      </div>
    );
  }

  return (
    <>
      <style>{photoCss}</style>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={handleFileSelected}
      />

      <div className="photo-uploader">
        <div className="photo-uploader-header">
          <span className="photo-uploader-title">Foto esami PS</span>
          <button
            type="button"
            className="photo-add-btn"
            disabled={!canAddMore || !!uploading}
            onClick={startFreeUpload}
          >
            + Aggiungi foto
          </button>
        </div>

        <div className="photo-suggestions-label">SUGGERIMENTI</div>
        <div className="photo-suggestions-row">
          {SUGGESTED_TYPES.map((s) => {
            const state = getSuggestionState(s);
            const uploadedPhoto = findPhotoForSuggestion(activePhotos, s);
            return (
              <button
                key={s.id}
                type="button"
                className={`suggestion-pill${state === "uploaded" ? " uploaded" : ""}`}
                disabled={state !== "empty" || !canAddMore || !!uploading}
                title={
                  uploadedPhoto
                    ? "Foto già caricata — usa la griglia per sostituire"
                    : "Clicca per caricare"
                }
                onClick={() => handleSuggestionClick(s)}
                onMouseEnter={(e) => {
                  if (uploadedPhoto?.url) {
                    e.currentTarget.setAttribute("data-preview", uploadedPhoto.url);
                  }
                }}
              >
                <span
                  className={`suggestion-dot${
                    state === "uploaded" ? " uploaded" : state === "loading" ? " loading" : ""
                  }`}
                />
                {s.label}
              </button>
            );
          })}
        </div>
        <div className="photo-suggestions-hint">
          Clicca un suggerimento per caricare quella foto
        </div>

        {error && (
          <div style={{ color: "#9b1c1c", fontSize: "0.72rem", marginBottom: 10 }}>{error}</div>
        )}

        <div className="photo-grid-label">
          FOTO CARICATE ({activePhotos.length}/{maxSlots})
        </div>
        <div className="photo-grid">
          {activePhotos.map((photo) => {
            const isReplacing =
              uploading?.key === photo.id && uploading.percent !== undefined;
            if (isReplacing) {
              return (
                <div key={photo.id} className="photo-thumb-card">
                  <div className="photo-progress-card">
                    <div className="photo-progress-bar">
                      <div
                        className="photo-progress-fill"
                        style={{ width: `${uploading.percent}%` }}
                      />
                    </div>
                    <div className="photo-progress-label">{photo.tipo}…</div>
                  </div>
                </div>
              );
            }
            return (
              <div key={photo.id} className="photo-thumb-card">
                <div
                  className="photo-thumb-wrap"
                  onClick={() => setLightboxUrl(photo.url)}
                  onKeyDown={(e) => e.key === "Enter" && setLightboxUrl(photo.url)}
                  role="button"
                  tabIndex={0}
                >
                  <img src={photo.url} alt={photo.tipo} />
                  <div
                    className="photo-thumb-overlay"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="photo-thumb-action"
                      onClick={() => openFilePicker({ kind: "replace", record: photo })}
                    >
                      ↺
                    </button>
                    <button
                      type="button"
                      className="photo-thumb-action"
                      onClick={() => setDeleteConfirm(photo)}
                    >
                      🗑
                    </button>
                  </div>
                </div>
                <div className="photo-thumb-label">{photo.tipo}</div>
              </div>
            );
          })}

          {uploading && !activePhotos.some((p) => p.id === uploading.key) && (
            <div className="photo-thumb-card">
              <div className="photo-progress-card">
                <div className="photo-progress-bar">
                  <div
                    className="photo-progress-fill"
                    style={{ width: `${uploading.percent}%` }}
                  />
                </div>
                <div className="photo-progress-label">{uploading.tipo}…</div>
              </div>
            </div>
          )}
        </div>

        {showExtraSlots && (
          <button
            type="button"
            className="photo-extra-slots-btn"
            onClick={() => setExtraSlotsEnabled(true)}
          >
            + 5 slot aggiuntivi
          </button>
        )}
      </div>

      {showTypeModal && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setShowTypeModal(false)}
        >
          <div className="modal photo-type-modal">
            <div className="modal-title">Che tipo di foto è?</div>
            <p style={{ fontSize: "0.8rem", color: "#6b6860", marginBottom: 12 }}>
              Seleziona un tipo:
            </p>
            <div className="modal-fields">
              {SUGGESTED_TYPES.map((s) => (
                <div className="modal-field" key={s.id}>
                  <label>
                    <input
                      type="radio"
                      name="photoType"
                      checked={modalTypeId === s.id}
                      onChange={() => setModalTypeId(s.id)}
                    />
                    {s.label}
                  </label>
                </div>
              ))}
              <div className="modal-field">
                <label>
                  <input
                    type="radio"
                    name="photoType"
                    checked={modalTypeId === "custom"}
                    onChange={() => setModalTypeId("custom")}
                  />
                  Tipo personalizzato
                </label>
                {modalTypeId === "custom" && (
                  <input
                    className="photo-custom-type"
                    type="text"
                    placeholder="Es. RX torace"
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                  />
                )}
              </div>
            </div>
            {error && (
              <p style={{ color: "#9b1c1c", fontSize: "0.75rem" }}>{error}</p>
            )}
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setShowTypeModal(false)}>
                Annulla
              </button>
              <button type="button" className="btn-confirm" onClick={confirmModalAndPickFile}>
                Seleziona foto
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div
          className="modal-overlay"
          onClick={(e) => e.target === e.currentTarget && setDeleteConfirm(null)}
        >
          <div className="modal">
            <div className="modal-title">Eliminare questa foto?</div>
            <p className="modal-body-text">
              La foto &quot;{deleteConfirm.tipo}&quot; verrà rimossa dalla griglia. Il file resta su
              Cloudinary fino a pulizia manuale.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn-cancel" onClick={() => setDeleteConfirm(null)}>
                Annulla
              </button>
              <button
                type="button"
                className="btn-confirm-danger"
                onClick={async () => {
                  try {
                    await onPhotoDeleted(deleteConfirm);
                    setDeleteConfirm(null);
                  } catch (err) {
                    setError(err.message || "Errore eliminazione");
                  }
                }}
              >
                Elimina
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxUrl && (
        <div
          className="photo-lightbox"
          onClick={() => setLightboxUrl(null)}
          onKeyDown={(e) => e.key === "Escape" && setLightboxUrl(null)}
          role="presentation"
        >
          <button
            type="button"
            className="photo-lightbox-close"
            aria-label="Chiudi"
            onClick={() => setLightboxUrl(null)}
          >
            ×
          </button>
          <img src={lightboxUrl} alt="Anteprima" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </>
  );
}
