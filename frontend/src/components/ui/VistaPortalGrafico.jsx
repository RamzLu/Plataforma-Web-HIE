import { useLayoutEffect, useRef, useState } from "react";
import { VistaCarrusel } from "../Carousel";
import { VistaPacientes } from "../PatientInfoSection";
import { VistaAprende } from "../AprendeSection";
import HeroResidencias from "../residencias/HeroResidencias";
import "../../styles/pages/HomePage.css";
import "../../styles/ui/VistaPortalGrafico.css";

/**
 * Vista previa de una sección gráfica, con los mismos componentes que el portal. Se dibuja al ancho que tiene la
 * página en esta pantalla y se achica en proporción: se ve igual, solo más chica.
 * `indice` es la imagen, el desplegable o la parte elegida (en Educación para la Salud, 0 es el bloque principal);
 * `onIndice` avisa cuando se toca otra. `onImagen`: al tocar la imagen de Residencias (para cambiarla).
 */
const VistaPortalGrafico = ({ espacio, indice = 0, onIndice = () => {}, onImagen }) => {
  const caja = useRef(null);
  const [medidas, setMedidas] = useState({ ancho: 1366, escala: 0.5 });

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => {
      const ancho = document.documentElement.clientWidth;
      setMedidas({ ancho, escala: Math.min(1, el.clientWidth / ancho) });
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  // Los enlaces no llevan a ningún lado desde la vista previa; tocar una parte la elige.
  const alTocar = (e) => {
    if (espacio.id === "espacio-aprende-inicio") {
      const tarjeta = e.target.closest(".aprende-card");
      onIndice(tarjeta ? [...e.currentTarget.querySelectorAll(".aprende-card")].indexOf(tarjeta) + 1 : 0);
    }
    if (onImagen && e.target.closest(".res-hero-media")) onImagen();
    if (e.target.closest("a")) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <div ref={caja} className="vista-grafico" onClickCapture={alTocar}>
      <div className="vista-grafico-escala vista-portal" style={{ width: medidas.ancho, zoom: medidas.escala }}>
        {espacio.id === "espacio-banner-inicio" && <VistaCarrusel config={espacio} indice={indice} onCambiar={onIndice} />}
        {espacio.id === "espacio-seccion-pacientes" && (
          <div className="home-page vista-grafico-portada">
            <VistaPacientes config={espacio} abierto={indice} onAbrir={(i) => onIndice(i ?? indice)} />
          </div>
        )}
        {espacio.id === "espacio-aprende-inicio" && (
          <div className="home-page vista-grafico-portada">
            <VistaAprende config={espacio} />
          </div>
        )}
        {espacio.id === "espacio-residencias-destacado" && (
          <div className="residencias-page vista-grafico-residencias">
            <div className="residencias-container">
              <HeroResidencias config={espacio} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VistaPortalGrafico;
