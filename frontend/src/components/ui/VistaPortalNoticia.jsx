import { useLayoutEffect, useRef, useState } from "react";
import avatarHospital from "../../assets/logo-hie-oficial.png";
import DefaultNewsImage from "./DefaultNewsImage";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import "../../styles/ui/VistaPortalNoticia.css";

// Ancho con el que el portal muestra el modal de una noticia (.modal-content-esp: en el portal gana la regla de
// styles/legacy/panel-heredado-portal.css, max-width 800px). La vista previa se dibuja a ese ancho y se achica
// en proporción para entrar en la columna, así se ve exactamente como en el portal, solo más chica.
const ANCHO_MODAL_PORTAL = 800;

/**
 * Vista previa de una noticia: el mismo HTML que el modal de NoticiasPage.jsx, con las clases del portal.
 * Las reglas de los paneles no alcanzan lo que está dentro de ".vista-portal" (ver ":not(:where(.vista-portal *))").
 * `imagenes`: URLs. `onAbrirImagen(urls, indice)` es opcional (en el Admin abre el visor).
 */
const VistaPortalNoticia = ({ titulo, fecha, contenidoHtml, imagenes = [], onAbrirImagen }) => {
  const caja = useRef(null);
  const [escala, setEscala] = useState(1);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return undefined;
    const medir = () => setEscala(Math.min(1, el.clientWidth / ANCHO_MODAL_PORTAL));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const urls = imagenes.filter(Boolean);

  return (
    <div ref={caja} className="vista-portal-incrustada">
      <div className="vista-portal-escala" style={{ width: ANCHO_MODAL_PORTAL, zoom: escala }}>
        <div className="modal-content-esp vista-portal">
          <div className="modal-body-esp">
            <div className="modal-left-content">
              <div className="modal-author-row">
                <div className="hospital-avatar"><img src={avatarHospital} alt="Avatar Hospital" /></div>
                <div className="author-meta">
                  <h3>Hospital Interdistrital Evita Formosa</h3>
                  <span>{fecha}</span>
                </div>
              </div>
              <h3 className="news-modal-title">{titulo}</h3>
              <div className="news-modal-body-text">
                <div className="info-text" dangerouslySetInnerHTML={{ __html: sanitizeHtml(contenidoHtml || "") }} />
              </div>
            </div>
            {urls.length > 0 ? (
              <div className={`mosaic-gallery layout-${Math.min(urls.length, 4)}`}>
                {urls.slice(0, 4).map((url, indice) => {
                  const abrir = onAbrirImagen ? () => onAbrirImagen(urls, indice) : undefined;
                  return (
                    <div
                      key={indice}
                      className="mosaic-item"
                      onClick={abrir}
                      role={abrir ? "button" : undefined}
                      tabIndex={abrir ? 0 : undefined}
                      onKeyDown={abrir ? (e) => activarConTeclado(e, abrir) : undefined}
                      title={abrir ? "Haga clic para maximizar la imagen" : undefined}
                    >
                      <img src={url} alt={`Foto noticia ${indice + 1}`} />
                      {indice === 3 && urls.length > 4 && (
                        <div className="mosaic-overlay">
                          <span>+{urls.length - 4}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="news-modal-default-img-wrap">
                <DefaultNewsImage alt={titulo} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VistaPortalNoticia;
