import { useLayoutEffect, useRef, useState } from "react";
import { CarruselAutoridades, TarjetaAutoridad, TarjetaSede } from "../institucional/InstitucionalPortal";
import { PieDePagina } from "../layout/Footer";
import { sanitizeUrl } from "../../utils/sanitizeUrl.js";
import "../../styles/ui/VistaPortalInstitucional.css";

// Ancho del contenido de "Acerca de" en el portal (.about-main-wrapper: 1100px menos 20px de cada lado) y de una
// tarjeta de autoridad cuando se ven tres.
const ANCHO_CONTENIDO = 1060;
const ANCHO_AUTORIDAD = 287;
const MARGEN = 28;

/**
 * Vista previa de un contenido institucional con los mismos componentes que el portal, al mismo tamaño y achicada en
 * proporción si no entra. `item.tipo`: SEDE, AUTORIDAD, ORDEN o REDES (el pie de página entero).
 */
const VistaPortalInstitucional = ({ item }) => {
  const caja = useRef(null);
  const [medidas, setMedidas] = useState({ pantalla: 1366, caja: 900 });

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => setMedidas({ pantalla: document.documentElement.clientWidth, caja: el.clientWidth });
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  // Los enlaces no llevan a ningún lado desde la vista previa.
  const alTocar = (e) => {
    if (e.target.closest("a")) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const ancho =
    item.tipo === "REDES" ? medidas.pantalla : (item.tipo === "AUTORIDAD" ? ANCHO_AUTORIDAD : ANCHO_CONTENIDO) + 2 * MARGEN;

  const vista = (
    <div ref={caja} className="vista-inst" onClickCapture={alTocar}>
      <div className="vista-inst-escala vista-portal" style={{ width: ancho, zoom: Math.min(1, medidas.caja / ancho) }}>
        {item.tipo === "REDES" ? (
          <PieDePagina redes={item} />
        ) : (
          <div className="about-page-clean vista-inst-acerca" style={{ padding: MARGEN }}>
            {item.tipo === "SEDE" && <TarjetaSede sede={item} />}
            {item.tipo === "AUTORIDAD" && <TarjetaAutoridad autoridad={item} />}
            {/* La clave lo arma de nuevo al cambiar el orden: el carrusel arranca siempre por la primera. */}
            {item.tipo === "ORDEN" && (
              <CarruselAutoridades key={item.autoridades.map((a) => a.registroId).join()} autoridades={item.autoridades} automatico={false} />
            )}
          </div>
        )}
      </div>
    </div>
  );
  if (item.tipo !== "REDES") return vista;

  // En el portal los enlaces no se leen: acá se muestran para poder abrirlos y comprobar a dónde llevan.
  const enlaces = [["Facebook", item.facebook], ["Instagram", item.instagram]].map(([red, url]) => [red, sanitizeUrl(url)]);
  return (
    <>
      {vista}
      <dl className="vista-inst-enlaces">
        {enlaces.map(([red, url]) => (
          <div key={red}>
            <dt>{red}</dt>
            <dd>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{url}</a> : "Sin un enlace válido"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
};

export default VistaPortalInstitucional;
