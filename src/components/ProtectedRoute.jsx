import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.js";

const loadingCss = `
  .auth-loading {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f5f4f0;
    font-family: Syne, sans-serif;
    font-size: 1.1rem;
    font-weight: 700;
    letter-spacing: 0.15em;
    color: #1a1916;
  }
`;

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <>
        <style>{loadingCss}</style>
        <div className="auth-loading">INVESTIGATIO CORDIS</div>
      </>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
