const bannerCss = `
  @keyframes suggestionSlideDown {
    from { opacity: 0; transform: translateY(-6px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .suggestion-banner {
    background: #fffbeb;
    border-left: 3px solid #f59e0b;
    border-radius: 6px;
    padding: 12px 16px;
    margin-bottom: 16px;
    font-family: 'DM Sans', sans-serif;
    animation: suggestionSlideDown 200ms ease;
  }
  .suggestion-banner-header {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 6px;
  }
  .suggestion-banner-icon { font-size: 1rem; line-height: 1.2; flex-shrink: 0; }
  .suggestion-banner-title {
    flex: 1;
    font-weight: 700;
    font-size: 0.8rem;
    color: #1a1916;
  }
  .suggestion-banner-close {
    border: none;
    background: transparent;
    font-size: 1.1rem;
    line-height: 1;
    color: #6b6860;
    cursor: pointer;
    padding: 0 2px;
  }
  .suggestion-banner-message {
    font-size: 0.78rem;
    color: #6b6860;
    margin: 0 0 10px 1.4rem;
    line-height: 1.45;
  }
  .suggestion-banner-actions {
    display: flex;
    gap: 8px;
    margin-left: 1.4rem;
    flex-wrap: wrap;
  }
  .suggestion-btn-primary {
    background: #1a1916;
    color: #fff;
    border: none;
    border-radius: 4px;
    padding: 6px 14px;
    font-size: 0.76rem;
    font-family: 'DM Sans', sans-serif;
    cursor: pointer;
  }
  .suggestion-btn-secondary {
    background: transparent;
    border: 1px solid #e2e0d8;
    color: #6b6860;
    border-radius: 4px;
    padding: 6px 14px;
    font-size: 0.76rem;
    font-family: 'DM Sans', sans-serif;
    cursor: pointer;
  }
`;

export default function SuggestionBanner({ suggestion, onAccept, onDismiss }) {
  if (!suggestion) return null;

  return (
    <>
      <style>{bannerCss}</style>
      <div className="suggestion-banner" role="status">
        <div className="suggestion-banner-header">
          <span className="suggestion-banner-icon" aria-hidden>💡</span>
          <span className="suggestion-banner-title">{suggestion.title}</span>
          <button
            type="button"
            className="suggestion-banner-close"
            aria-label="Chiudi"
            onClick={() => onDismiss(suggestion.id)}
          >
            ×
          </button>
        </div>
        <p className="suggestion-banner-message">{suggestion.message}</p>
        <div className="suggestion-banner-actions">
          <button
            type="button"
            className="suggestion-btn-primary"
            onClick={() => onAccept(suggestion.id)}
          >
            Sì, usa questi dati
          </button>
          <button
            type="button"
            className="suggestion-btn-secondary"
            onClick={() => onDismiss(suggestion.id)}
          >
            No, grazie
          </button>
        </div>
      </div>
    </>
  );
}
