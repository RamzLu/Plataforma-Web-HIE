import { activarConTeclado } from "../../utils/accesibilidad.js";
import { sanitizeUrl } from "../../utils/sanitizeUrl";
import DefaultNewsImage from "../ui/DefaultNewsImage";
import "../../styles/pages/CapacitacionPage.css";

// Tarjeta y ficha de una capacitación, tal como las muestra el portal. Las usan pages/public/CapacitacionPage.jsx y las
// vistas previas del CMS y del Admin (components/ui/VistaPortalCapacitacion.jsx). `item`: ver utils/capacitacionPortal.js.

/** Tarjeta de la grilla. */
export const TarjetaCapacitacion = ({ item, onAbrir }) => (
  <article
    className="training-card group"
    data-category={item.tipo}
    onClick={onAbrir}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => activarConTeclado(e, onAbrir)}
    aria-label={`Ver capacitación: ${item.titulo}`}
  >
    <div className="training-card-top">
      <div className="training-media-container">
        {item.imagen ? (
          <img
            className="training-media-img"
            src={item.imagen}
            alt={item.titulo}
            loading="lazy"
          />
        ) : (
          <DefaultNewsImage alt={item.titulo} />
        )}

        <span className={`training-floating-badge badge-${item.tipo}`}>
          <span
            className="material-symbols-outlined"
            aria-hidden="true"
            style={{ fontSize: "14px", marginRight: "3px" }}
          >
            {item.tipo === "video"
              ? "play_circle"
              : item.tipo === "pdf"
              ? "picture_as_pdf"
              : item.tipo === "imagen"
              ? "view_quilt"
              : "groups"}
          </span>
          <span>{item.badgeLabel}</span>
        </span>
      </div>

      <div className="training-card-body">
        <div className="training-date-tag">
          <span
            className="material-symbols-outlined"
            aria-hidden="true"
            style={{ fontSize: "15px" }}
          >
            event
          </span>
          <span>
            {(item.fechaTexto || "Fecha a confirmar").toUpperCase()} • {item.modalidad.toUpperCase()}
          </span>
        </div>

        <h3 className="training-card-title">{item.titulo}</h3>

        {Boolean(item.descripcion && item.descripcion.trim()) && (
          <p className="training-card-desc">{item.descripcion}</p>
        )}

        <div className="training-card-divider" />

        <div className="training-card-meta">
          <div className="training-meta-item">
            <span
              className="material-symbols-outlined"
              aria-hidden="true"
              style={{ fontSize: "16px" }}
            >
              schedule
            </span>
            <span>{item.horarioTexto || "Horario a confirmar"}</span>
          </div>
          <div className="training-meta-item">
            <span
              className="material-symbols-outlined"
              aria-hidden="true"
              style={{ fontSize: "16px" }}
            >
              {item.tipo === "video"
                ? "smart_display"
                : item.tipo === "pdf"
                ? "description"
                : item.tipo === "imagen"
                ? "image"
                : "location_on"}
            </span>
            <span>Modalidad: {item.modalidad}</span>
          </div>
        </div>
      </div>
    </div>

    <div className="training-card-action">
      <button
        type="button"
        className="training-action-btn"
        onClick={(e) => {
          e.stopPropagation();
          onAbrir();
        }}
        aria-label={`Ver más: ${item.titulo}`}
      >
        <span>VER MÁS</span>
        <span
          className="material-symbols-outlined"
          aria-hidden="true"
          style={{ fontSize: "18px" }}
        >
          arrow_forward
        </span>
      </button>
    </div>
  </article>
);

/** Contenido de la ventana que se abre al tocar la tarjeta. */
export const FichaCapacitacion = ({ item, onClose, onVideo, onImagen }) => (
  <>
    <button type="button"
      className="cap-modal-close"
      onClick={onClose}
      aria-label="Cerrar modal"
    >
      &times;
    </button>

    {item.imagen && (
      <div className="cap-modal-banner-wrap">
        <img
          src={item.imagen}
          alt={item.titulo}
          className="cap-modal-banner-img"
        />
      </div>
    )}

    <div className="cap-modal-header-top">
      <span className={`material-badge badge-${item.tipo}`} style={{ position: "static" }}>
        <span className="material-badge-icon">
          {item.tipo === "video" ? (
            <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          ) : item.tipo === "pdf" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" width="12" height="12">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          ) : item.tipo === "imagen" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" width="12" height="12">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" width="12" height="12">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          )}
        </span>
        <span className="material-badge-label">{item.badgeLabel}</span>
      </span>
    </div>

    <h2 className="cap-modal-title">{item.titulo}</h2>

    <div className="cap-modal-meta-grid">
      <div className="cap-modal-meta-row">
        <span className="cap-info-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </span>
        <span>
          <strong>Fecha:</strong> {item.fechaTexto || "A confirmar"}
        </span>
      </div>

      <div className="cap-modal-meta-row">
        <span className="cap-info-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </span>
        <span>
          <strong>Horario:</strong> {item.horarioTexto || "A confirmar"}
        </span>
      </div>

      <div className="cap-modal-meta-row">
        <span className="cap-info-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
          </svg>
        </span>
        <span>
          <strong>Modalidad:</strong> {item.modalidad}
        </span>
      </div>

      {item.ubicacion && (
        <div className="cap-modal-meta-row">
          <span className="cap-info-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </span>
          <span>
            <strong>Lugar:</strong> {item.ubicacion}
          </span>
        </div>
      )}

      {item.disertantes && (
        <div className="cap-modal-meta-row">
          <span className="cap-info-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <span>
            <strong>Disertantes:</strong> {item.disertantes}
          </span>
        </div>
      )}
    </div>

    {Boolean(item.descripcion && item.descripcion.trim()) && (
      <div className="cap-modal-desc-box">
        <div className="cap-modal-desc-box-title">
          <span className="cap-info-icon" style={{ width: "16px", height: "16px" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </span>
          <span>Descripción</span>
        </div>
        <p className="cap-modal-desc-box-content">{item.descripcion}</p>
      </div>
    )}

    {Boolean(item.temario && item.temario.trim()) && (
      <div className="cap-modal-desc-box">
        <div className="cap-modal-desc-box-title">
          <span className="cap-info-icon" style={{ width: "16px", height: "16px" }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
          </span>
          <span>Temario y Programa Académico</span>
        </div>
        <div
          className="cap-modal-desc-box-content"
          style={{ whiteSpace: "pre-line" }}
        >
          {item.temario}
        </div>
      </div>
    )}

    {item.tieneImagen && (
      <div className="cap-modal-desc-box">
        <div className="cap-modal-desc-box-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span className="cap-info-icon" style={{ width: "16px", height: "16px" }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </span>
            <span>Infografía / Material Visual</span>
          </div>
          <span className="cap-infografia-header-hint">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="13" height="13">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="11" y1="8" x2="11" y2="14"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
            Tocá para ampliar
          </span>
        </div>

        <div
          className="cap-infografia-interactive-card"
          onClick={onImagen}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => activarConTeclado(e, onImagen)}
          title="Tocá para ver la infografía en pantalla completa"
        >
          <img
            src={item.archivoUrl}
            alt={item.titulo || "Infografía de la capacitación"}
            className="cap-infografia-interactive-img"
          />

          <div className="cap-infografia-tap-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="15" height="15">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              <line x1="11" y1="8" x2="11" y2="14"></line>
              <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
            <span>Tocá la imagen para ampliar</span>
          </div>
        </div>
      </div>
    )}

    {(item.tieneVideo || item.tieneDocumento) && (
      <div className="cap-modal-actions">
        {item.tieneVideo && (
          <button
            type="button"
            onClick={onVideo}
            className="cap-modal-btn primary-video"
          >
            <div className="cap-modal-btn-icon">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
            </div>
            <span>VER CLASE / VIDEO</span>
          </button>
        )}

        {item.tieneDocumento && (
            <a
              // blob: es el archivo recién elegido en el formulario del CMS (vista previa).
              href={sanitizeUrl(item.archivoUrl, undefined, { allowBlob: true })}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="cap-modal-btn download"
            >
              <div className="cap-modal-btn-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
                </svg>
              </div>
              <span>ABRIR TEMARIO / DOCUMENTO</span>
            </a>
        )}
      </div>
    )}
  </>
);
