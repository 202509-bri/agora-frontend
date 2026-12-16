import { Link } from "react-router";

export default function QuienesSomos() {
  return (
    <div className="info-container">
      <article className="info-card">
        <h1>Acerca del Proyecto - ÁGORA</h1>

        <p>
          <strong>ÁGORA</strong> es la plataforma institucional del <strong>CBTIS 122</strong>{" "}
          diseñada para fomentar la economía circular, el ahorro estudiantil y el
          apoyo mutuo mediante el intercambio, donación y venta accesible de material
          escolar.
        </p>

        <h3>¿De qué trata el proyecto?</h3>
        <p>
          El proyecto busca crear un espacio digital propio de la comunidad escolar
          donde los alumnos puedan dar una segunda vida a libros, calculadoras,
          instrumentos, batas y útiles en buen estado, conectando a quienes ya no
          utilizan un recurso con quienes lo necesitan para sus materias o
          especialidades.
        </p>

        <h3>Objetivo y Propósito</h3>
        <ul>
          <li>
            <strong>Objetivo principal:</strong> Facilitar el acceso equitativo a
            insumos académicos y organizar el seguimiento de actividades y registros
            dentro del plantel.
          </li>
          <li>
            <strong>Propósito comunitario:</strong> Reducir el gasto familiar en cada
            inicio de semestre y fortalecer la colaboración entre estudiantes del
            CBTIS 122.
          </li>
          <li>
            <strong>Educación de Calidad (ODS 4):</strong> Asegurar que ningún alumno se
            quede sin estudiar por falta de herramientas básicas.
          </li>
          <li>
            <strong>Consumo Responsable (ODS 12):</strong> Darle una segunda vida útil a
            libros, calculadoras y uniformes.
          </li>
        </ul>

        <Link to="/" className="btn-back">
          ← Volver a la Página Principal
        </Link>
      </article>
    </div>
  );
}