import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../services/firebase.js";
import { useAuth } from "../hooks/useAuth.js";

const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  .login-page {
    min-height: 100vh;
    background: #f5f4f0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    font-family: 'DM Sans', sans-serif;
  }
  .login-card {
    width: 100%;
    max-width: 400px;
    background: #ffffff;
    border: 1px solid #e2e0d8;
    border-radius: 7px;
    padding: 32px 28px;
  }
  .login-title {
    font-family: Syne, sans-serif;
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: 0.15em;
    text-transform: uppercase;
    text-align: center;
    color: #1a1916;
  }
  .login-subtitle {
    text-align: center;
    font-size: 0.78rem;
    color: #6b6860;
    margin: 8px 0 24px;
  }
  .login-field {
    margin-bottom: 12px;
  }
  .login-label {
    display: block;
    font-size: 0.66rem;
    font-weight: 500;
    color: #6b6860;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 6px;
  }
  .login-input-wrap {
    background: #ffffff;
    border: 1px solid #e2e0d8;
    border-radius: 7px;
    padding: 12px 14px;
  }
  .login-input-wrap:focus-within {
    border-color: #c8c5bb;
  }
  .login-input {
    width: 100%;
    border: none;
    outline: none;
    font-family: 'DM Sans', sans-serif;
    font-size: 0.85rem;
    color: #1a1916;
    background: transparent;
  }
  .login-btn {
    width: 100%;
    margin-top: 8px;
    padding: 10px 16px;
    background: #1a1916;
    color: #fff;
    border: none;
    border-radius: 7px;
    font-family: 'DM Sans', sans-serif;
    font-size: 0.85rem;
    font-weight: 500;
    cursor: pointer;
  }
  .login-btn:hover:not(:disabled) {
    opacity: 0.8;
  }
  .login-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .login-error {
    margin-top: 12px;
    font-size: 0.78rem;
    color: #9b1c1c;
    text-align: center;
  }
`;

function loginErrorMessage(error) {
  const code = error?.code || "";
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-email"
  ) {
    return "Email o password non corretti. Verifica che l'utente sia in Authentication → Users (non in Firestore).";
  }
  if (code === "auth/invalid-api-key" || code === "auth/api-key-not-valid") {
    return "Chiave API Firebase non valida. In Firebase → Impostazioni progetto → Le tue app, copia di nuovo apiKey in .env.local (39 caratteri, senza virgolette) e riavvia npm run dev.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Accesso email/password non abilitato. In Firebase → Authentication → Sign-in method, attiva Email/Password.";
  }
  if (code === "auth/too-many-requests") {
    return "Troppi tentativi. Attendi qualche minuto e riprova.";
  }
  if (code === "auth/network-request-failed") {
    return "Errore di rete. Controlla la connessione e riprova.";
  }
  return error?.message || "Errore di accesso";
}

export default function Login() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      navigate("/", { replace: true });
    }
  }, [user, loading, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <style>{css}</style>
      <div className="login-page">
        <form className="login-card" onSubmit={handleSubmit}>
          <h1 className="login-title">INVESTIGATIO CORDIS</h1>
          <p className="login-subtitle">Database clinico ACC / ECMO</p>

          <div className="login-field">
            <label className="login-label" htmlFor="login-email">
              Email
            </label>
            <div className="login-input-wrap">
              <input
                id="login-email"
                className="login-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="login-field">
            <label className="login-label" htmlFor="login-password">
              Password
            </label>
            <div className="login-input-wrap">
              <input
                id="login-password"
                className="login-input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button type="submit" className="login-btn" disabled={submitting}>
            {submitting ? "Accesso in corso..." : "Accedi"}
          </button>

          {error && <p className="login-error">{error}</p>}
        </form>
      </div>
    </>
  );
}
