import { useLayoutEffect, useRef, useState } from "react";
import { TarjetaProfesional, FichaProfesional } from "../profesionales/ProfesionalPortal";
import "../../styles/ui/VistaPortalProfesional.css";

// Ancho con el que el portal muestra la ficha de un profesional (.prof-modal-content: max-width 500px) y la
// tarjeta del listado (.doctor-card: max-width 420px). La vista previa se dibuja a ese tamaño y se achica en
// proporción si la columna es más angosta, así se ve exactamente como en el portal, solo más chica.
const ANCHO_PORTAL = 500;
const ANCHO_TARJETA = 420;
// Margen del fondo oscuro alrededor de la ficha (el portal deja 24px entre la ficha y el borde de la pantalla).
const MARGEN_FONDO = 24;

/**
 * Vista previa de un profesional tal como lo muestra el portal: la tarjeta del listado y la ficha que se abre al
 * tocarla. Usa los mismos componentes que pages/public/ProfesionalesPage.jsx. Las reglas de los paneles no
 * alcanzan lo que está dentro de ".vista-portal" (ver ":not(:where(.vista-portal *))").
 * `prof`: { nombre, apellido, cargo, matricula, especialidadNombre, descripcion, imagenUrl }.
 */
const VistaPortalProfesional = ({ prof }) => {
  const caja = useRef(null);
  const [escala, setEscala] = useState(1);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => setEscala(Math.min(1, el.clientWidth / (ANCHO_PORTAL + 2 * MARGEN_FONDO)));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caja} className="vista-prof-incrustada">
      <p className="vista-prof-leyenda">Tarjeta en el listado de profesionales</p>
      <div className="vista-prof-escala" style={{ width: ANCHO_PORTAL, zoom: escala }}>
        {/* "swiper-slide-active": la tarjeta como se ve en el centro del carrusel (destacada). */}
        <div className="vista-portal vista-prof-tarjeta swiper-slide-active" style={{ width: ANCHO_TARJETA }}>
          <TarjetaProfesional prof={prof} />
        </div>
      </div>

      <p className="vista-prof-leyenda">Ficha al tocar la tarjeta</p>
      {/* La ficha se abre sobre el fondo oscuro del portal (.prof-modal-overlay): se muestra igual. */}
      <div className="vista-prof-escala vista-prof-fondo" style={{ width: ANCHO_PORTAL + 2 * MARGEN_FONDO, zoom: escala }}>
        <div className="vista-portal prof-modal-content vista-prof-ficha">
          {/* Solo de muestra: en la vista previa no cierra nada. */}
          <span className="prof-modal-close" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12"></path>
            </svg>
          </span>
          <FichaProfesional prof={prof} />
        </div>
      </div>
    </div>
  );
};

export default VistaPortalProfesional;
