import { SAVE_STATUS } from "../hooks/useAutosave.js";

const indicatorCss = `
  @keyframes autosave-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }
`;

export default function SaveStatusIndicator({ status, lastSavedAt, saveNow, errorMessage }) {
  const config = {
    [SAVE_STATUS.IDLE]: { dot: "#a09d97", text: "", showSaveNow: false },
    [SAVE_STATUS.DIRTY]: { dot: "#f59e0b", text: "Modifiche non salvate", showSaveNow: true },
    [SAVE_STATUS.SAVING]: { dot: "#5b21b6", text: "Salvataggio…", showSaveNow: false },
    [SAVE_STATUS.SAVED]: { dot: "#2d6a4f", text: "Salvato", showSaveNow: false },
    [SAVE_STATUS.ERROR]: {
      dot: "#9b1c1c",
      text: `Errore — ${errorMessage || "salvataggio"}`,
      showSaveNow: true,
    },
  };

  const { dot, text, showSaveNow } = config[status] || config[SAVE_STATUS.IDLE];

  return (
    <>
      <style>{indicatorCss}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        {text && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: dot,
                animation:
                  status === SAVE_STATUS.SAVING ? "autosave-pulse 1s ease-in-out infinite" : "none",
              }}
            />
            <span
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: "0.72rem",
                color: status === SAVE_STATUS.ERROR ? "#9b1c1c" : "#6b6860",
              }}
            >
              {text}
            </span>
            {lastSavedAt && status === SAVE_STATUS.SAVED && (
              <span style={{ fontSize: "0.65rem", color: "#a09d97" }}>
                {lastSavedAt.toLocaleTimeString("it-IT", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
          </div>
        )}
        {showSaveNow && (
          <button
            type="button"
            onClick={saveNow}
            style={{
              padding: "5px 12px",
              border: "1px solid #e2e0d8",
              borderRadius: 5,
              background: "white",
              fontFamily: "'DM Sans', sans-serif",
              fontSize: "0.72rem",
              color: "#1a1916",
              cursor: "pointer",
            }}
          >
            Salva ora
          </button>
        )}
      </div>
    </>
  );
}
