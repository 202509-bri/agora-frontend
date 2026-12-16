import { Link } from "react-router";

export default function NotFound() {
  return (
    <div className="info-container" style={{ textAlign: "center" }}>
      <div className="info-card">
        <h1 style={{ color: "#ef4444", borderBottom: "none" }}>Error 404</h1>
        <h3>Página No Encontrada</h3>
        <p>La ruta que intentas visitar no existe en la plataforma ÁGORA.</p>
        <Link to="/" className="btn-back">Volver a la Landing Page</Link>
      </div>
    </div>
  );
}