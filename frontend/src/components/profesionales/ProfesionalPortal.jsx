import { useState } from "react";
import DefaultProfessionalImage from "../ui/DefaultProfessionalImage";
import "../../styles/pages/ProfesionalesPage.css";

// Piezas del portal que muestran a un profesional: la tarjeta del listado y la ficha que se abre al tocarla.
// Las usan la página pública (pages/public/ProfesionalesPage.jsx) y la vista previa del CMS y del Admin
// (components/ui/VistaPortalProfesional.jsx): al ser el mismo componente, la vista previa no puede diferir del portal.

/** Foto del profesional; sin foto (o si no carga) se muestra la imagen genérica del hospital. */
export const ProfessionalPhoto = ({ src, alt, className = "doctor-photo", compact = false }) => {
  const [fallida, setFallida] = useState(null);

  // Si cambia la foto (por ejemplo, en la vista previa al elegir otra), se vuelve a intentar mostrarla.
  if (!src || fallida === src) {
    return <DefaultProfessionalImage alt={alt} compact={compact} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFallida(src)}
    />
  );
};

/** Contenido de la tarjeta del listado (el <article> que va dentro de cada slide del carrusel). */
export const TarjetaProfesional = ({ prof, onClick, onKeyDown }) => (
  <article
    className="doctor-card"
    onClick={onClick}
    role={onClick ? "button" : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onKeyDown}
    // Nombre corto para el lector de pantalla (si no, lee la foto, la matrícula y todo el texto).
    aria-label={onClick ? `Ver ficha de ${[prof.nombre, prof.apellido].filter(Boolean).join(" ")}${prof.cargo ? `, ${prof.cargo}` : ""}` : undefined}
  >
    <div className="doctor-image-container">
      <ProfessionalPhoto src={prof.imagenUrl} alt={`${prof.nombre} ${prof.apellido}`} className="doctor-photo" />

      {prof.matricula && (
        <div className="license-pill">
          <span className="license-icon">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </span>
          <span>{prof.matricula}</span>
        </div>
      )}
    </div>

    <div className="doctor-info-content">
      <h3 className="doctor-name">
        {prof.nombre} {prof.apellido}
      </h3>
      {/* Sin cargo cargado no se inventa uno; el espacio mantiene la altura de la tarjeta. */}
      <p className="doctor-role">{prof.cargo || " "}</p>
    </div>
  </article>
);

/** Contenido de la ficha que se abre al tocar una tarjeta (sin el botón de cerrar ni el fondo oscuro). */
export const FichaProfesional = ({ prof }) => (
  <>
    <div className="prof-modal-photo">
      <ProfessionalPhoto src={prof.imagenUrl} alt={`${prof.nombre} ${prof.apellido}`} className="" compact />
    </div>

    <h3 className="prof-modal-name">
      {prof.nombre} {prof.apellido}
    </h3>
    {prof.cargo && <h4 className="prof-modal-title">{prof.cargo}</h4>}

    {prof.matricula && <span className="prof-modal-matricula-text">Matrícula: {prof.matricula}</span>}

    {prof.especialidadNombre && <span className="prof-modal-specialty">{prof.especialidadNombre}</span>}

    {prof.descripcion && <p className="prof-modal-desc">{prof.descripcion}</p>}
  </>
);
