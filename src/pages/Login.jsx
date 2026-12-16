import { useState } from "react";
import { Link, useNavigate } from "react-router";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/";

const ESPECIALIDADES_CBTIS = [
  "Programación",
  "Mecatrónica",
  "Electromecánica",
  "Plásticos",
  "Mantenimiento de Equipo de Cómputo",
];

export default function Login() {
  const navigate = useNavigate();

  // "seleccion" | "login" | "registro"
  const [modo, setModo] = useState("seleccion");

  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [matricula, setMatricula] = useState("");
  const [especialidad, setEspecialidad] = useState("");
  const [telefono, setTelefono] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const correoLimpio = correo.trim().toLowerCase();

    // Acceso de respaldo del Administrador Escolar
    if (modo === "login" && correoLimpio === "admin@cbtis.mx" && password === "1234") {
      localStorage.setItem(
        "agora_usuario",
        JSON.stringify({
          nombre: "Administrador Escolar",
          correo: "admin@cbtis.mx",
          matricula: "CBTIS122-2026-01",
          especialidad: "Programación",
          telefono: "614-000-0000",
          role: "ADMIN",
          rol: "administrador",
        })
      );
      navigate("/dashboard");
      return;
    }

    if (modo === "registro") {
      if (!especialidad) {
        setError("Selecciona tu área o especialidad del CBTIS 122.");
        return;
      }
      if (telefono.trim().length < 10) {
        setError("Ingresa un número de teléfono válido a 10 dígitos.");
        return;
      }
    }

    setCargando(true);
    try {
      const query =
        modo === "login"
          ? `
            mutation($correo: String!, $password: String!) {
              loginUsuario(correo: $correo, password: $password) {
                token
                usuario {
                  id
                  nombre
                  apellido
                  correo
                  matricula
                  especialidad
                  telefono
                  role
                  rol
                }
              }
            }
          `
          : `
            mutation(
              $nombre: String!
              $apellido: String
              $correo: String!
              $password: String!
              $matricula: String
              $especialidad: String
              $telefono: String
            ) {
              registrarUsuario(
                nombre: $nombre
                apellido: $apellido
                correo: $correo
                password: $password
                matricula: $matricula
                especialidad: $especialidad
                telefono: $telefono
              ) {
                token
                usuario {
                  id
                  nombre
                  apellido
                  correo
                  matricula
                  especialidad
                  telefono
                  role
                  rol
                }
              }
            }
          `;

      const variables =
        modo === "login"
          ? { correo: correoLimpio, password }
          : {
              nombre: nombre.trim(),
              apellido: apellido.trim(),
              correo: correoLimpio,
              password,
              matricula: matricula.trim(),
              especialidad,
              telefono: telefono.trim(),
            };

      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
      });

      const json = await res.json();

      if (json.errors && json.errors.length > 0) {
        setError(json.errors[0].message);
        setCargando(false);
        return;
      }

      const authData =
        modo === "login" ? json.data.loginUsuario : json.data.registrarUsuario;

      localStorage.setItem("agora_token", authData.token);
      localStorage.setItem("agora_usuario", JSON.stringify(authData.usuario));
      navigate("/dashboard");
    } catch {
      setError(
        "No se pudo conectar con el servidor (puerto 4000). Verifica que el backend esté encendido."
      );
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        {modo === "seleccion" && (
          <>
            <h2>Bienvenido a ÁGORA</h2>
            <p className="auth-subtitle">
              Comunidad CBTIS 122 · Elige cómo deseas continuar
            </p>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.85rem",
                marginTop: "1.4rem",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setModo("registro");
                }}
                className="btn-submit"
              >
                Registrarme ahora
              </button>

              <button
                type="button"
                onClick={() => {
                  setError("");
                  setModo("login");
                }}
                style={{
                  width: "100%",
                  padding: "0.8rem 1rem",
                  borderRadius: "10px",
                  border: "1px solid #0f2530",
                  backgroundColor: "#0f2530",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: "0.95rem",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(15, 37, 48, 0.22)",
                }}
              >
                Ya tengo cuenta · Iniciar sesión
              </button>
            </div>
          </>
        )}

        {modo !== "seleccion" && (
          <>
            <h2>{modo === "login" ? "Iniciar sesión" : "Crear cuenta"}</h2>
            <p className="auth-subtitle">
              {modo === "login"
                ? "Ingresa tu correo y contraseña para acceder a ÁGORA"
                : "Completa tus datos del CBTIS 122 para registrarte"}
            </p>

            <form onSubmit={handleSubmit}>
              {modo === "registro" && (
                <>
                  <div className="input-group">
                    <label>Nombre(s)</label>
                    <input
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej. Brissa Fernanda"
                    />
                  </div>

                  <div className="input-group">
                    <label>Apellido(s)</label>
                    <input
                      type="text"
                      value={apellido}
                      onChange={(e) => setApellido(e.target.value)}
                      placeholder="Ej. López"
                    />
                  </div>

                  <div className="input-group">
                    <label>Matrícula / No. de Control</label>
                    <input
                      type="text"
                      value={matricula}
                      onChange={(e) => setMatricula(e.target.value)}
                      placeholder="Ej. 24308051220633"
                    />
                  </div>

                  <div className="input-group">
                    <label>Área / Especialidad</label>
                    <select
                      required
                      value={especialidad}
                      onChange={(e) => setEspecialidad(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "0.75rem",
                        borderRadius: "8px",
                        border: "1px solid var(--border-dark)",
                        backgroundColor: "var(--bg-input, #121826)",
                        color: especialidad ? "inherit" : "#9ca3af",
                        fontSize: "0.95rem",
                      }}
                    >
                      <option value="" disabled>
                        Selecciona tu especialidad...
                      </option>
                      {ESPECIALIDADES_CBTIS.map((esp) => (
                        <option key={esp} value={esp}>
                          {esp}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="input-group">
                    <label>Número de Teléfono</label>
                    <input
                      type="tel"
                      required
                      maxLength={15}
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      placeholder="Ej. 6141234567"
                    />
                  </div>
                </>
              )}

              <div className="input-group">
                <label>Correo Electrónico</label>
                <input
                  type="email"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="24308051220633@cbtis122.edu.mx"
                />
              </div>

              <div className="input-group">
                <label>Contraseña</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                />
              </div>

              {error && (
                <p className="error-text" style={{ marginBottom: "0.8rem" }}>
                  {error}
                </p>
              )}

              <button type="submit" className="btn-submit" disabled={cargando}>
                {cargando
                  ? "Conectando..."
                  : modo === "login"
                  ? "Iniciar sesión"
                  : "Crear mi cuenta"}
              </button>
            </form>

            <div style={{ marginTop: "0.9rem", textAlign: "center" }}>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setModo(modo === "login" ? "registro" : "login");
                }}
                style={{
                  background: "none",
                  border: "none",
                  color: "#0f7658",
                  fontWeight: 700,
                  cursor: "pointer",
                  fontSize: "0.88rem",
                  textDecoration: "underline",
                }}
              >
                {modo === "login"
                  ? "¿No tienes cuenta? Regístrate aquí"
                  : "¿Ya tienes cuenta? Inicia sesión"}
              </button>
            </div>
          </>
        )}

        <Link to="/" className="back-link">
          ← Volver a la Landing Page
        </Link>
      </div>
    </div>
  );
}