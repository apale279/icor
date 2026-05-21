import { useCallback, useState } from "react";
import { buildInnovianDiaryText } from "../utils/innovian-diary.js";

const panelCss = `
  .innovian-diary-wrap {
    margin-top: 28px;
    padding-top: 20px;
    border-top: 1px solid #e2e0d8;
  }
  .innovian-diary-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: 12px;
  }
  .innovian-diary-btn {
    padding: 7px 14px;
    border: 1px solid #e2e0d8;
    border-radius: 5px;
    background: white;
    font-family: 'DM Sans', sans-serif;
    font-size: 0.78rem;
    color: #1a1916;
    cursor: pointer;
  }
  .innovian-diary-btn:hover { border-color: #c8c5bb; background: #f5f4f0; }
  .innovian-diary-btn.primary {
    background: #1a1916;
    color: white;
    border-color: #1a1916;
  }
  .innovian-diary-btn.primary:hover { opacity: 0.85; }
  .innovian-diary-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .innovian-diary-hint {
    font-size: 0.68rem;
    color: #a09d97;
    font-family: 'DM Sans', sans-serif;
  }
  .innovian-diary-editor {
    width: 100%;
    min-height: 320px;
    padding: 12px 14px;
    border: 1px solid #e2e0d8;
    border-radius: 6px;
    background: #faf9f6;
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: 0.78rem;
    line-height: 1.45;
    color: #1a1916;
    resize: vertical;
    box-sizing: border-box;
  }
  .innovian-diary-editor:focus {
    outline: none;
    border-color: #5b21b6;
    box-shadow: 0 0 0 2px rgba(91, 33, 182, 0.12);
  }
  .innovian-diary-copied {
    font-size: 0.72rem;
    color: #2d6a4f;
    font-family: 'DM Sans', sans-serif;
  }
`;

export default function InnovianDiaryPanel({
  sectionKey,
  formData,
  patient,
  sectionForms,
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(null);

  const generate = useCallback(() => {
    return buildInnovianDiaryText(sectionKey, formData, patient, sectionForms);
  }, [sectionKey, formData, patient, sectionForms]);

  const handleCreate = () => {
    setText(generate());
    setOpen(true);
    setCopied(false);
    setCopyError(null);
  };

  const handleRegenerate = () => {
    setText(generate());
    setCopied(false);
    setCopyError(null);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyError(null);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        setCopied(true);
        setCopyError(null);
        setTimeout(() => setCopied(false), 2500);
      } catch (err) {
        setCopyError(err.message || "Impossibile copiare");
      }
    }
  };

  return (
    <>
      <style>{panelCss}</style>
      <div className="innovian-diary-wrap">
        <div className="sub-title">
          <span>Diario Innovian</span>
          <div className="sub-line" />
        </div>

        <div className="innovian-diary-actions">
          <button type="button" className="innovian-diary-btn primary" onClick={handleCreate}>
            Crea diario Innovian
          </button>
          {open && (
            <>
              <button type="button" className="innovian-diary-btn" onClick={handleRegenerate}>
                Rigenera da form
              </button>
              <button
                type="button"
                className="innovian-diary-btn"
                onClick={handleCopy}
                disabled={!text.trim()}
              >
                Copia testo
              </button>
              <button type="button" className="innovian-diary-btn" onClick={() => setOpen(false)}>
                Chiudi
              </button>
            </>
          )}
          {copied && <span className="innovian-diary-copied">✓ Copiato negli appunti</span>}
          {copyError && (
            <span style={{ fontSize: "0.72rem", color: "#9b1c1c" }}>{copyError}</span>
          )}
        </div>

        {!open && (
          <p className="innovian-diary-hint">
            Genera un testo in formato .txt con i dati della sezione corrente, pronto per il copia-incolla in
            Innovian.
          </p>
        )}

        {open && (
          <>
            <p className="innovian-diary-hint" style={{ marginBottom: 8 }}>
              Modifica il testo qui sotto prima di copiarlo in Innovian.
            </p>
            <textarea
              className="innovian-diary-editor"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setCopied(false);
              }}
              spellCheck={false}
            />
          </>
        )}
      </div>
    </>
  );
}
