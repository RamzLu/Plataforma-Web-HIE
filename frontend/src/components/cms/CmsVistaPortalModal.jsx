import { useEffect } from "react";
import EtiquetaEstado from "../ui/EtiquetaEstado";
import { textoDeEstadoConPedido } from "../ui/estados.js";
import { pideRetiro } from "../../utils/publicacion.js";
import { CajaMotivo } from "../ui/MotivoRechazo";
import { AdminCambiosResaltados } from "../admin/AdminCambiosResaltados";
import "../../styles/components/cms/CmsVistaPortalModal.css";

/**
 * Ventana que se abre al tocar el título de un contenido en las listas del CMS: muestra cómo se ve en el portal
 * (solo lectura), esté publicado, pendiente, rechazado o en borrador. `item` es lo que se está viendo (ver
 * versionParaVer en utils/publicacion.js): en "Visibles al público" es lo publicado, no la edición en revisión.
 * Si es una edición (pendiente o rechazada) muestra también la comparación antes / nuevo, la misma que ve el Admin,
 * y si fue rechazado, el motivo.
 * `children` es la vista previa del módulo (components/ui/VistaPortal*.jsx). `ancho`: ancho máximo en px.
 */
const CmsVistaPortalModal = ({ item, titulo, ancho = 760, onClose, children }) => {
  useEffect(() => {
    const alPresionar = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [onClose]);

  const estado = String(item.estado || "").toUpperCase();
  const publicado = ["PUBLICADO", "APROBADO"].includes(estado);
  const edicion = String(item.actualizacionEnRevision || "").toUpperCase();
  const cambios = !publicado && Array.isArray(item.cambios) ? item.cambios : [];
  const motivo = estado === "RECHAZADO" ? item.rejectionReason || item.motivoRechazo : "";
  const retiro = pideRetiro(item);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content-esp cms-vista-portal-modal"
        style={{ maxWidth: `${ancho}px` }}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-esp">
          <h2>{titulo}</h2>
          <button type="button" className="btn-close-modal" onClick={onClose} aria-label="Cerrar">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div className="cms-vista-portal-cuerpo">
          <div className="cms-vista-portal-estado">
            <EtiquetaEstado estado={estado} texto={textoDeEstadoConPedido(estado, item.requestedEstado)} />
            <span>
              {publicado
                ? edicion
                  ? `Así se ve hoy en el portal. Tiene ${item.retiroEnRevision ? "un pedido de retiro" : "una edición"} ${edicion === "RECHAZADO" ? "rechazada" : "pendiente de aprobación"}.`
                  : "Así se ve hoy en el portal."
                : retiro
                ? "Se pidió retirarlo del portal. Sigue visible hasta que el administrador lo apruebe."
                : item.visibleEnPortal
                ? "Así se vería esta edición. El portal sigue mostrando la versión publicada."
                : "Así se vería en el portal. Todavía no está publicado."}
            </span>
          </div>
          {motivo && <CajaMotivo motivo={motivo} />}
          {cambios.length > 0 && (
            <div className="cms-vista-portal-cambios">
              <AdminCambiosResaltados cambios={cambios} esActualizacion={Boolean(item.esActualizacion)} />
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
};

export default CmsVistaPortalModal;
