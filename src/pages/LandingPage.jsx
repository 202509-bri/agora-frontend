import { useState, useEffect } from "react";
import { Link } from "react-router";

export default function LandingPage() {
  const [modoClaro, setModoClaro] = useState(() => {
    return localStorage.getItem("tema-agora") === "claro";
  });

  useEffect(() => {
    if (modoClaro) {
      document.body.classList.add("light-mode");
      localStorage.setItem("tema-agora", "claro");
    } else {
      document.body.classList.remove("light-mode");
      localStorage.setItem("tema-agora", "oscuro");
    }
  }, [modoClaro]);

  const beneficios = [
    {
      id: "01",
      titulo: "Economía Circular",
      descripcion:
        "Dale una segunda vida útil a tus libros, calculadoras y uniformes escolares."
    },
    {
      id: "02",
      titulo: "Apoyo Comunitario",
      descripcion:
        "Conecta con compañeros del CBTIS 122 mediante donaciones y trueques accesibles."
    },
    {
      id: "03",
      titulo: "Impacto Ambiental (ODS)",
      descripcion:
        "Contribuye directamente a los Objetivos de Desarrollo Sostenible reduciendo residuos."
    }
  ];

  return (
    <div className="landing-container">
      <nav className="navbar">
        <Link to="/" className="logo-brand" aria-label="Inicio ÁGORA CBTIS 122">
          <img src="/agoralogo.jpeg" alt="Logo ÁGORA" className="logo-img" />
          <span className="brand-sub">CBTIS 122</span>
        </Link>

        <div className="nav-links">
          <Link to="/quienes-somos">Quiénes Somos</Link>
          <Link to="/login" className="btn-login-nav">
            Iniciar Sesión
          </Link>
          <button
            type="button"
            onClick={() => setModoClaro(!modoClaro)}
            className="btn-theme-toggle"
            title={modoClaro ? "Cambiar a modo noche" : "Cambiar a modo claro"}
            aria-label="Cambiar tema"
          >
            {modoClaro ? "🌙" : "☀️"}
          </button>
        </div>
      </nav>

      <header className="hero">
        <span className="hero-kicker">MERCADO ESCOLAR · COMUNIDAD CBTIS 122</span>
        <h1>
          Conecta con tu <span className="hero-highlight">campus</span>
        </h1>
        <p>
          Intercambia, dona o consigue útiles, libros y equipo escolar a precios justos
          sin salir de tu prepa.
        </p>

        <div className="beneficios-grid">
          {beneficios.map((item) => (
            <div key={item.id} className="beneficio-card">
              <span className="beneficio-num">{item.id}</span>
              <h3>{item.titulo}</h3>
              <p>{item.descripcion}</p>
            </div>
          ))}
        </div>
      </header>

      <footer className="footer">
        <p>© 2026 ÁGORA - Mercado Escolar y Comunitario (CBTIS 122)</p>
        <div className="footer-links">
          <Link to="/terminos">Términos</Link>
          <Link to="/condiciones">Condiciones</Link>
        </div>
      </footer>
    </div>
  );
}