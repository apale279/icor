import { useCallback, useEffect, useRef, useState } from "react";
import mammoth from "mammoth";
import { extractFieldsFromContent, getAvailableModel } from "../services/gemini.js";

const panelCss = `
  .gemini-panel { background:#f5f4f0; border:1px solid #e2e0d8; border-radius:8px; padding:12px; margin:12px 14px 0; }
  .gemini-panel-head { font-family:'Syne',sans-serif; font-size:0.72rem; font-weight:700; text-transform:uppercase; letter-spacing:0.12em; color:#6b6860; margin-bottom:6px; }
  .gemini-panel-section { font-family:'DM Sans',sans-serif; font-size:0.78rem; font-weight:700; color:#1a1916; margin-bottom:10px; }
  .gemini-panel-divider { border-top:1px solid #e2e0d8; margin:10px 0; }
  .gemini-upload-btn {
    display:block; width:100%; margin-bottom:6px; padding:8px; border:1px dashed #e2e0d8; border-radius:5px;
    background:transparent; font-family:'DM Sans',sans-serif; font-size:0.76rem; color:#6b6860; cursor:pointer; text-align:left;
  }
  .gemini-upload-btn:hover { background:#f0efe9; }
  .gemini-textarea { width:100%; min-height:56px; margin-bottom:6px; padding:8px; border:1px dashed #e2e0d8; border-radius:5px; font-size:0.76rem; resize:vertical; font-family:'DM Sans',sans-serif; }
  .gemini-preview-list { list-style:none; margin:0; padding:0; }
  .gemini-preview-item { display:flex; align-items:center; justify-content:space-between; font-size:0.74rem; color:#6b6860; padding:4px 0; }
  .gemini-preview-remove { border:none; background:none; cursor:pointer; color:#a09d97; font-size:1rem; line-height:1; }
  .gemini-analyze {
    width:100%; margin-top:8px; padding:9px; border:none; border-radius:5px; background:#5b21b6; color:white;
    font-family:'DM Sans',sans-serif; font-size:0.8rem; font-weight:700; cursor:pointer;
  }
  .gemini-analyze:hover:not(:disabled) { opacity:0.85; }
  .gemini-analyze:disabled { opacity:0.6; cursor:wait; }
  .gemini-hidden-input { position:absolute; width:0; height:0; opacity:0; pointer-events:none; }
  .gemini-extract-count { margin-top:8px; font-size:0.74rem; color:#5b21b6; font-weight:600; text-align:center; }
`;

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      const base64 = typeof result === "string" ? result.split(",")[1] : "";
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Lettura file fallita"));
    reader.readAsDataURL(file);
  });
}

function readDocxAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await mammoth.extractRawText({ arrayBuffer: reader.result });
        resolve(result.value || "");
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error("Lettura Word fallita"));
    reader.readAsArrayBuffer(file);
  });
}

export default function GeminiPanel({
  patientId,
  activeSection,
  sectionLabel,
  extractContext,
  onExtracted,
  onToast,
  onError,
  extractedCount = null,
}) {
  const [contentItems, setContentItems] = useState([]);
  const [pasteText, setPasteText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingModel, setAnalyzingModel] = useState(null);
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const itemIdRef = useRef(0);

  const addItem = useCallback((item) => {
    itemIdRef.current += 1;
    setContentItems((prev) => [...prev, { ...item, id: itemIdRef.current }]);
  }, []);

  const removeItem = useCallback((id) => {
    setContentItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const buildContentPayload = useCallback(() => {
    const parts = contentItems.map(({ type, text, mimeType, data }) => {
      if (type === "text") return { type: "text", text };
      return { type, mimeType, data };
    });
    if (pasteText.trim()) {
      parts.unshift({ type: "text", text: pasteText.trim() });
    }
    return parts;
  }, [contentItems, pasteText]);

  const handleGlobalPaste = useCallback(
    async (e) => {
      if (!patientId) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (!blob) continue;
          const base64 = await readFileAsBase64(blob);
          addItem({
            type: "image",
            mimeType: blob.type || "image/png",
            data: base64,
            label: `Screenshot (${blob.type || "image"})`,
          });
          onToast?.("success", "Screenshot aggiunto — premi Analizza", 3000);
          break;
        }
      }
    },
    [patientId, addItem, onToast],
  );

  useEffect(() => {
    if (!patientId) return undefined;
    document.addEventListener("paste", handleGlobalPaste);
    return () => document.removeEventListener("paste", handleGlobalPaste);
  }, [patientId, handleGlobalPaste]);

  useEffect(() => {
    setContentItems([]);
    setPasteText("");
  }, [activeSection, patientId]);

  const handleImageFile = async (file) => {
    const base64 = await readFileAsBase64(file);
    addItem({
      type: "image",
      mimeType: file.type || "image/jpeg",
      data: base64,
      label: file.name,
    });
  };

  const handleDocFile = async (file) => {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf")) {
      const base64 = await readFileAsBase64(file);
      addItem({ type: "pdf", mimeType: "application/pdf", data: base64, label: file.name });
      return;
    }
    if (name.endsWith(".docx")) {
      const text = await readDocxAsText(file);
      addItem({ type: "text", text, label: `${file.name} (testo)` });
      return;
    }
    onError?.("Formato non supportato — usa PDF o Word (.docx)");
  };

  const handleAnalyze = async () => {
    const content = buildContentPayload();
    if (!content.length) {
      onError?.("Aggiungi testo, immagine o documento prima di analizzare");
      return;
    }
    if (!extractContext?.sections || !Object.keys(extractContext.sections).length) {
      onError?.("Nessuna sezione disponibile per l'estrazione");
      return;
    }
    setAnalyzing(true);
    try {
      const model = await getAvailableModel();
      setAnalyzingModel(model);
      onToast?.("success", `Analisi multi-tab con ${model} in corso...`, 4000);
      const result = await extractFieldsFromContent(content, extractContext);
      onExtracted(result);
    } catch (err) {
      onError?.(err.message || "Errore estrazione AI");
    } finally {
      setAnalyzing(false);
      setAnalyzingModel(null);
    }
  };

  if (!patientId) return null;

  return (
    <>
      <style>{panelCss}</style>
      <div className="gemini-panel">
        <div className="gemini-panel-head">✦ Estrai con AI</div>
        <div className="gemini-panel-section">
          Tab aperta: {sectionLabel || activeSection}
          {extractContext?.sections && Object.keys(extractContext.sections).length > 1 && (
            <span style={{ fontWeight: 400, color: "#6b6860" }}>
              {" "}
              · analisi anche altre tab ({Object.keys(extractContext.sections).length})
            </span>
          )}
        </div>
        <div className="gemini-panel-divider" />
        <textarea
          className="gemini-textarea"
          placeholder="📋 Incolla testo clinico (Ctrl+V)"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
        />
        <button type="button" className="gemini-upload-btn" onClick={() => imageInputRef.current?.click()}>
          🖼 Immagine/Screenshot
        </button>
        <button type="button" className="gemini-upload-btn" onClick={() => docInputRef.current?.click()}>
          📄 PDF o Word
        </button>
        <button type="button" className="gemini-upload-btn" onClick={() => cameraInputRef.current?.click()}>
          📷 Foto da telefono
        </button>
        <input
          ref={imageInputRef}
          className="gemini-hidden-input"
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={docInputRef}
          className="gemini-hidden-input"
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleDocFile(f);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraInputRef}
          className="gemini-hidden-input"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageFile(f);
            e.target.value = "";
          }}
        />
        {contentItems.length > 0 && (
          <>
            <div className="gemini-panel-divider" />
            <ul className="gemini-preview-list">
              {contentItems.map((item) => (
                <li key={item.id} className="gemini-preview-item">
                  <span>
                    {item.type === "text" ? "📋" : item.type === "pdf" ? "📄" : "🖼"}{" "}
                    {item.label || (item.type === "text" ? `Testo (${item.text?.length || 0} char)` : item.type)}
                  </span>
                  <button type="button" className="gemini-preview-remove" onClick={() => removeItem(item.id)} aria-label="Rimuovi">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" className="gemini-analyze" disabled={analyzing} onClick={handleAnalyze}>
          {analyzing
            ? `Analisi con ${analyzingModel || "..."} in corso...`
            : "✦ Analizza"}
        </button>
        {extractedCount != null && extractedCount > 0 && (
          <div className="gemini-extract-count">
            {extractedCount} {extractedCount === 1 ? "campo trovato" : "campi trovati"} — apri il riepilogo e clicca Applica scelte
          </div>
        )}
      </div>
    </>
  );
}
