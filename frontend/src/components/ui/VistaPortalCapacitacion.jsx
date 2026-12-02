import { useLayoutEffect, useRef, useState } from "react";
import { TarjetaCapacitacion, FichaCapacitacion } from "../capacitaciones/CapacitacionPortal";
import { sanitizeUrl } from "../../utils/sanitizeUrl";
import { prepararCapacitacion } from "../../utils/capacitacionPortal.js";
import "../../styles/ui/VistaPortalEspecialidad.css";
import "../../styles/ui/VistaPortalCapacitacion.css";

// La ficha del portal mide hasta 760px (.cap-modal-content) y se abre sobre un fondo oscuro con 24px de margen; la
// tarjeta ocupa un tercio de la grilla. Se dibujan a ese tamaño y se achican en proporción si no entran.
const ANCHO_FICHA = 760;
const ANCHO_TOTAL = ANCHO_FICHA + 48;
const ANCHO_TARJETA = 420;

const abrirEnPestania = (url) => {
  const segura = sanitizeUrl(url, "", { allowBlob: true });
  if (segura) window.open(segura, "_blank", "noopener,noreferrer");
};

/**
 * Vista previa de una capacitación tal como la muestra el portal: la tarjeta de la grilla y la ficha que se abre al
 * tocarla. Usa los mismos componentes que pages/public/CapacitacionPage.jsx. El video y la infografía se abren en
 * otra pestaña. `item`: la capacitación como la devuelve la API (o lo que se está cargando en el formulario).
 */
const VistaPortalCapacitacion = ({ item }) => {
  const caja = useRef(null);
  const [escala, setEscala] = useState(1);
  const datos = prepararCapacitacion(item);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => {
      // El ancho útil, sin el relleno que tiene el recuadro en la revisión del Admin.
      const { paddingLeft, paddingRight } = getComputedStyle(el);
      setEscala(Math.min(1, (el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)) / ANCHO_TOTAL));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caja} className="vista-esp-incrustada vista-cap-incrustada">
      <p className="vista-esp-leyenda">Tarjeta en el listado de capacitaciones</p>
      <div className="vista-esp-escala" style={{ width: ANCHO_TOTAL, zoom: escala }}>
        <div className="vista-portal vista-esp-tarjeta" style={{ width: ANCHO_TARJETA }}>
          <TarjetaCapacitacion item={datos} onAbrir={() => {}} />
        </div>
      </div>

      <p className="vista-esp-leyenda">Ficha al tocar la tarjeta</p>
      <div className="vista-esp-escala vista-esp-fondo" style={{ width: ANCHO_TOTAL, zoom: escala }}>
        <div className="vista-portal cap-modal-content vista-cap-ficha">
          <FichaCapacitacion
            item={datos}
            onClose={() => {}}
            onVideo={() => abrirEnPestania(datos.videoUrl || datos.archivoUrl)}
            onImagen={() => abrirEnPestania(datos.archivoUrl)}
          />
        </div>
      </div>
    </div>
  );
};

export default VistaPortalCapacitacion;
