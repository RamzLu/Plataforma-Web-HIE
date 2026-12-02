import { useLayoutEffect, useRef, useState } from "react";
import { TarjetaEspecialidad, FichaEspecialidad } from "../especialidades/EspecialidadPortal";
import "../../styles/ui/VistaPortalEspecialidad.css";

// La ficha del portal mide hasta 620px (.esp-aislado-content) y se abre sobre un fondo oscuro con 24px de margen;
// la tarjeta de la grilla mide un tercio del ancho de la página (unos 340px). La vista previa se dibuja a ese
// tamaño y se achica en proporción si la columna es más angosta: se ve igual que en el portal, solo más chica.
const ANCHO_FICHA = 620;
const MARGEN_FONDO = 24;
const ANCHO_TARJETA = 340;
const ANCHO_TOTAL = ANCHO_FICHA + 2 * MARGEN_FONDO;

/**
 * Vista previa de una especialidad o un servicio tal como lo muestra el portal: la tarjeta de la grilla y la ficha
 * que se abre al tocarla. Usa los mismos componentes que pages/public/EspecialidadesPage.jsx. Las reglas de los
 * paneles no alcanzan lo que está dentro de ".vista-portal" (ver ":not(:where(.vista-portal *))").
 * `item`: { nombre, esServicio, descripcion, ubicacion, horarios, requisitos (lista), informacionDerivacion }.
 */
const VistaPortalEspecialidad = ({ item }) => {
  const caja = useRef(null);
  const [escala, setEscala] = useState(1);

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
    <div ref={caja} className="vista-esp-incrustada">
      <p className="vista-esp-leyenda">Tarjeta en el listado de {item.esServicio ? "servicios" : "especialidades"}</p>
      <div className="vista-esp-escala" style={{ width: ANCHO_TOTAL, zoom: escala }}>
        <div className="vista-portal vista-esp-tarjeta" style={{ width: ANCHO_TARJETA }}>
          <TarjetaEspecialidad item={item} />
        </div>
      </div>

      <p className="vista-esp-leyenda">Ficha al tocar la tarjeta</p>
      {/* La ficha se abre sobre el fondo oscuro del portal (.esp-aislado-overlay): se muestra igual. */}
      <div className="vista-esp-escala vista-esp-fondo" style={{ width: ANCHO_TOTAL, zoom: escala }}>
        <div className="vista-portal esp-aislado-content vista-esp-ficha">
          <FichaEspecialidad item={item} onClose={() => {}} />
        </div>
      </div>
    </div>
  );
};

export default VistaPortalEspecialidad;
