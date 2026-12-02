import { sanitizeUrl } from "../../utils/sanitizeUrl";
import DefaultNewsImage from "../ui/DefaultNewsImage";
import "../../styles/pages/ResidenciasPage.css";

// La tarjeta de una residencia tal como la muestra el portal (cerrada o con el programa desplegado).
// La usan la página pública (pages/public/ResidenciasPage.jsx) y la vista previa del CMS y del Admin
// (components/ui/VistaPortalResidencia.jsx): al ser el mismo componente, la vista previa no puede diferir del portal.

// Fecha "aaaa-mm-dd" a dd/mm/aaaa. Sin fecha cargada no se muestra ninguna (antes se inventaba una).
const formatFecha = (fechaStr) => {
  const partes = typeof fechaStr === "string" ? fechaStr.slice(0, 10).split("-") : [];
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
};

// Renderizar la lista de requisitos con tildes institucionales
const renderRequisitos = (requisitosText) => {
  if (!requisitosText || !requisitosText.trim()) return null;

  const lines = requisitosText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[•\-*✓\s]+/, ""))
    .filter(Boolean);

  return (
    <ul className="res-requisitos-list">
      {lines.map((line, idx) => (
        <li key={idx} className="res-requisito-item">
          <svg
            className="res-check-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
};

/**
 * `isExpanded`: si se ve el programa desplegado. `onToggle`: abre o cierra (en la vista previa no hace falta).
 * `vistaPrevia`: en el CMS el documento recién elegido todavía es un archivo local (blob:) y se tiene que poder ver.
 */
export const TarjetaResidencia = ({ residencia, isExpanded, onToggle, vistaPrevia = false }) => {
  const convocatoria = (residencia.convocatoria || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const estadoConvocatoria = convocatoria.includes("abierta")
    ? "Convocatoria Abierta"
    : convocatoria.includes("cerrada")
    ? "Convocatoria Cerrada"
    : convocatoria.includes("proximamente")
    ? "Próximamente"
    : `Convocatoria ${residencia.convocatoria || "Abierta"}`;

  const fechaFormateada = formatFecha(residencia.fechaConvocatoria);

  const documentoUrl = sanitizeUrl(residencia.documentoUrl, "", vistaPrevia ? { allowBlob: true } : undefined);
  const documentoNombre = residencia.documentoNombre;
  const documentoTipo = (residencia.documentoTipo || (documentoNombre || "").split(".").pop() || "PDF").toUpperCase();
  const requisitos = renderRequisitos(residencia.requisitos);

  // El texto que escribió el CM se muestra siempre, salvo que invite a descargar y no haya documento para descargar.
  const reglamento = (residencia.reglamentoRotacion || "").trim();
  const textoReglamento = documentoUrl
    ? reglamento || `Descargá el cronograma de actividades, régimen de guardias docentes y plan de evaluación de ${residencia.nombre}.`
    : /^descarg/i.test(reglamento)
    ? ""
    : reglamento;

  return (
    <article className="res-card">
      {/* Encabezado Azul Océano de la Tarjeta */}
      <header className="res-card-header">
        <div className="res-card-header-left">
          <h3 className="res-card-title">{residencia.nombre}</h3>
        </div>

        <button
          type="button"
          className="res-header-toggle-btn"
          onClick={onToggle}
          aria-expanded={isExpanded}
        >
          <span>{isExpanded ? "Ocultar detalles" : "Ver programa"}</span>
          <svg
            className={`res-chevron-icon ${isExpanded ? "rotated" : ""}`}
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
        </button>
      </header>

      {/* Resumen siempre visible */}
      <div className="res-card-body">
        <div className="res-meta-line">
          <span className="res-meta-category-label">Categoría:</span>{" "}
          {residencia.categoria || "Formación Médica de Posgrado - Ministerio de Desarrollo Humano"}
          {fechaFormateada && (
            <>
              <span className="res-meta-dot">•</span>
              <span className="res-meta-date">Cierre de inscripción: {fechaFormateada}</span>
            </>
          )}
          <span className="res-meta-dot">•</span>
          <span className="res-meta-status">{estadoConvocatoria}</span>
        </div>

        <p className="res-copete">{residencia.descripcion}</p>

        {/* Un solo botón abre y cierra el programa: el del encabezado ("Ver programa" / "Ocultar detalles").
            Sin documento cargado no hay botón de descarga (antes avisaba "estará disponible próximamente"). */}
        {documentoUrl && (
        <div className="res-actions-bar">
          {(
            <a
              href={documentoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="res-btn-download"
              download={documentoNombre || undefined}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
              <span>Descargar</span>
            </a>
          )}
        </div>
        )}

        {/* Contenido Expandido del Programa */}
        {isExpanded && (
          <div className="res-expanded-content">
            {/* Columna Izquierda */}
            <div className="res-expanded-left">
              <h4 className="res-subheading">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0088b7"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                </svg>
                <span>Descripción del Programa Académico</span>
              </h4>
              <p className="res-program-description">
                {residencia.descripcionPrograma || residencia.descripcion}
              </p>

              {/* Solo si el CMS la cargó (antes, sin dato, se inventaba "4 Años"). */}
              {residencia.duracion && (
                <div className="res-stats-grid">
                  <div className="res-stat-box">
                    <span className="res-stat-label">DURACIÓN OFICIAL</span>
                    <span className="res-stat-value">{residencia.duracion}</span>
                  </div>
                </div>
              )}

              {requisitos && (
                <>
              <h4 className="res-subheading">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#0088b7"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                  <polyline points="22 4 12 14.01 9 11.01"></polyline>
                </svg>
                <span>Requisitos para la Postulación Provincial</span>
              </h4>
                  {requisitos}
                </>
              )}
            </div>

            {/* Columna Derecha */}
            <div className="res-expanded-right">
              <div className="res-right-media">
                {/* Sin banner: la misma imagen predeterminada que Noticias. */}
                {residencia.bannerUrl ? (
                  <img src={residencia.bannerUrl} alt={residencia.nombre} className="res-right-img" />
                ) : (
                  <DefaultNewsImage alt={residencia.nombre} />
                )}
              </div>

              {textoReglamento && (
                <>
                  <h4 className="res-rotation-title">Reglamento y Programa de Rotación</h4>
                  <p className="res-rotation-desc">{textoReglamento}</p>
                </>
              )}
              {documentoUrl && (
                <a
                  href={documentoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="res-btn-program-pdf"
                  download={documentoNombre || undefined}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                  </svg>
                  <span>Descargar programa ({documentoTipo})</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
