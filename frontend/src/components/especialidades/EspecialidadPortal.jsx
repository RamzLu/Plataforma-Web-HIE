import "../../styles/pages/EspecialidadesPage.css";

// La tarjeta de una especialidad o un servicio en la grilla del portal y la ficha que se abre al tocarla.
// Las usan la página pública (pages/public/EspecialidadesPage.jsx) y la vista previa del CMS y del Admin
// (components/ui/VistaPortalEspecialidad.jsx): al ser el mismo componente, la vista previa no puede diferir del portal.

/** Tarjeta de la grilla (solo el nombre). */
export const TarjetaEspecialidad = ({ item, onClick, onKeyDown }) => (
  <div
    className="specialty-card"
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onKeyDown}
    style={{ overflow: "hidden", display: "flex", flexDirection: "column", padding: "30px 15px", alignItems: "center", justifyContent: "center" }}
  >
    <h3 style={{ margin: 0, textAlign: "center" }}>{item.nombre}</h3>
  </div>
);

/** Contenido de la ficha (encabezado y cuerpo), sin el fondo oscuro. `onClose`: botón de cerrar. */
export const FichaEspecialidad = ({ item, onClose }) => (
  <>
    {/* CABECERA INTACTA */}
    <div className="esp-aislado-header">
      <h2>
        {item.esServicio ? "SERVICIO" : "ESPECIALIDAD"}: {item.nombre}
      </h2>
      <button
        type="button"
        className="esp-aislado-btn-close"
        onClick={onClose}
        title="Cerrar ventana"
        aria-label="Cerrar ventana"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 6L6 18M6 6l12 12"></path>
        </svg>
      </button>
    </div>

    {/* NUEVO CUERPO DEL MODAL (ESTILO APLICADO) */}
    <div className="modal-body">

      {/* Sección: ¿Qué atendemos aquí? */}
      {item.descripcion && (
        <section className="section-scope" aria-labelledby="scope-title">
          <div className="section-heading-row">
            <svg className="section-info-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <h2 id="scope-title" className="section-heading-title">
              {item.pregunta || "¿Qué atendemos aquí?"}
            </h2>
          </div>
          <p className="scope-description-text">
            {item.descripcion}
          </p>
        </section>
      )}

      {/* Tarjetas de Ubicación y Horarios */}
      <div className="info-cards-grid">

        {/* Ubicación */}
        <article className="info-box-card">
          <div className="card-icon-bubble" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="10" r="3" />
              <path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z" />
            </svg>
          </div>
          <div className="card-data">
            <span className="card-kicker">UBICACIÓN</span>
            <strong className="card-main-val">{item.ubicacion || "Consultar en Admisión"}</strong>
          </div>
        </article>

        {/* Horarios de Atención */}
        <article className="info-box-card">
          <div className="card-icon-bubble" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="card-data">
            <span className="card-kicker">HORARIOS DE ATENCIÓN</span>
            <strong className="card-main-val">{item.horarios || "Consultar horarios disponibles"}</strong>
          </div>
        </article>

      </div>

      {/* Tarjeta de Requisitos Importantes */}
      {item.requisitos && item.requisitos.length > 0 && (
        <section className="requirements-banner" aria-labelledby="req-title">
          <div className="req-header-row">
            <span className="req-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </span>
            <h2 id="req-title" className="req-title">
              REQUISITOS IMPORTANTES:
            </h2>
          </div>
          <ul className="req-list">
            {item.requisitos.map((req, index) => (
              <li key={index} className="req-item">
                <span className="req-bullet" aria-hidden="true" />
                <span>{req}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Información sobre Derivación Médica */}
      {item.informacionDerivacion && (
        <section className="section-scope" aria-labelledby="deriv-title">
          <div className="section-heading-row">
            <svg className="section-info-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <h2 id="deriv-title" className="section-heading-title">
              Información de Derivación:
            </h2>
          </div>
          <p className="scope-description-text">
            {item.informacionDerivacion}
          </p>
        </section>
      )}
    </div>
  </>
);
