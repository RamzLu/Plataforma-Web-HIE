import { useLayoutEffect, useRef, useState } from "react";
import { TarjetaResidencia } from "../residencias/ResidenciaPortal";
import "../../styles/ui/VistaPortalResidencia.css";

// Ancho con el que el portal muestra la tarjeta de una residencia en una pantalla de escritorio. La vista previa
// se dibuja a ese ancho y se achica en proporción para entrar en el panel: se ve igual que en el portal, más chica.
const ANCHO_PORTAL = 1100;

/**
 * Vista previa de una residencia tal como la muestra el portal, con el programa desplegado (requisitos, imagen y
 * reglamento), que se puede cerrar y abrir como en el portal. Usa el mismo componente que pages/public/ResidenciasPage.jsx. Las reglas de los paneles no
 * alcanzan lo que está dentro de ".vista-portal" (ver ":not(:where(.vista-portal *))").
 */
const VistaPortalResidencia = ({ residencia }) => {
  const caja = useRef(null);
  const [escala, setEscala] = useState(1);
  // Como en el portal: el botón "Ver programa" / "Ocultar detalles" abre y cierra el programa.
  const [abierta, setAbierta] = useState(true);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => setEscala(Math.min(1, el.clientWidth / ANCHO_PORTAL));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caja} className="vista-res-incrustada">
      <div className="vista-res-escala" style={{ width: ANCHO_PORTAL, zoom: escala }}>
        <div className="vista-portal vista-res-portal">
          <TarjetaResidencia residencia={residencia} isExpanded={abierta} onToggle={() => setAbierta((a) => !a)} vistaPrevia />
        </div>
      </div>
    </div>
  );
};

export default VistaPortalResidencia;
