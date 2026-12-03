import { useState } from "react";
import { createPortal } from "react-dom";
import { ArchiveRestore, ArchiveX, Clock3 } from "lucide-react";
import EtiquetaEstado from "../ui/EtiquetaEstado";
import { CmsDeleteModal } from "./CmsModals";
import { diasEnPapelera, esDescartable, esEdicionSobrePublicado, tieneEliminacionRechazada } from "../../utils/publicacion";
import "../../styles/components/cms/Papelera.css";

// Piezas de la Papelera de lo rechazado, iguales en todos los módulos del CMS.

/**
 * Botón de la fila de "Rechazados": manda el ítem a la Papelera, después de confirmarlo. Se puede restaurar
 * durante 15 días, pero el ítem sale de "Rechazados" y nadie lo puede editar mientras esté ahí.
 */
export const BotonADescartar = ({ onClick, ocupado, item }) => {
  // Contenedor del modal: el .panel-scope del panel (de ahí salen sus estilos), fuera de la tabla. Null = cerrado.
  const [contenedor, setContenedor] = useState(null);
  const confirmar = async () => {
    setContenedor(null);
    await onClick?.();
  };
  return (
    <>
      <button
        type="button"
        className="papelera-btn is-descartar"
        title="Mandar a la Papelera"
        aria-label="Mandar a la Papelera"
        onClick={(e) => setContenedor(e.currentTarget.closest(".panel-scope") || document.body)}
        disabled={ocupado}
      >
        <ArchiveX size={18} aria-hidden="true" />
      </button>
      {contenedor &&
        createPortal(
          <CmsDeleteModal
            isOpen
            onClose={() => setContenedor(null)}
            onConfirm={confirmar}
            loading={ocupado}
            title="¿Mandar a la Papelera?"
            message={<MensajeADescartar item={item} />}
            confirmText="MANDAR A LA PAPELERA"
            busyText="MANDANDO..."
          />,
          contenedor
        )}
    </>
  );
};

/**
 * Qué se manda a la Papelera, según el caso: el aviso de una eliminación rechazada (el contenido sigue publicado),
 * la edición rechazada de algo publicado (lo publicado sigue en el portal) o un contenido que nunca se publicó.
 */
const MensajeADescartar = ({ item }) => {
  if (item && !esDescartable(item) && tieneEliminacionRechazada(item)) {
    return (
      <>
        Va a la Papelera solo el <strong>aviso de la eliminación rechazada</strong>: el contenido{" "}
        <strong>sigue publicado</strong>. Podés restaurar el aviso durante 15 días; después se borra solo.
      </>
    );
  }
  if (item && esEdicionSobrePublicado(item)) {
    return (
      <>
        Va a la Papelera solo la <strong>edición rechazada</strong>: lo publicado <strong>sigue en el portal</strong>{" "}
        sin cambios. Podés restaurar la edición durante 15 días; después se descarta sola.
      </>
    );
  }
  return (
    <>
      Sale de <strong>Rechazados</strong> y no se puede editar mientras esté en la Papelera. Podés{" "}
      <strong>restaurarlo durante 15 días</strong>; después se elimina solo.
    </>
  );
};

/**
 * Acción de la fila en la Papelera: solo restaurar. Nadie (ni el CM ni el Admin) elimina ni vacía la Papelera:
 * cada ítem se elimina solo a los 15 días de haber entrado.
 */
export const AccionesPapelera = ({ onRestaurar, ocupado }) => (
  <button type="button" className="papelera-btn is-restaurar" title="Restaurar" aria-label="Restaurar" onClick={onRestaurar} disabled={ocupado}>
    <ArchiveRestore size={18} aria-hidden="true" />
  </button>
);

/** "Se elimina en N días": el mismo texto para un ítem descartado y para el aviso de una eliminación rechazada. */
const textoDiasEnPapelera = (item) => {
  const dias = diasEnPapelera(item);
  return dias === null ? "En la Papelera" : dias === 0 ? "Se elimina hoy" : dias === 1 ? "Se elimina en 1 día" : `Se elimina en ${dias} días`;
};

/** Lo mismo, en línea con su reloj (para ir dentro de otra caja, ej. junto al motivo). */
export const DiasEnPapeleraEnLinea = ({ item, title }) => (
  <span title={title}>
    <Clock3 size={12} aria-hidden="true" /> {textoDiasEnPapelera(item)}
  </span>
);

/** Etiqueta "Se elimina en N días" debajo del estado. */
export const DiasEnPapelera = ({ item, title }) => (
  <div className="estado-extra" title={title}>
    <EtiquetaEstado tipo="archivado" texto={textoDiasEnPapelera(item)} Icono={Clock3} nota />
  </div>
);

/**
 * Debajo del estado, en la Papelera: cuántos días faltan para que se elimine sola. En una edición rechazada
 * se descarta la edición (lo publicado queda): no se muestra en la lista de publicados ("estadoVista").
 */
export const NotaPapelera = ({ item, activo = true }) => {
  if (!activo) return null;
  if (item?.enPapelera) return <DiasEnPapelera item={item} />;
  if (item?.edicionEnPapelera && !item?.estadoVista) {
    return <DiasEnPapelera item={item} title="Se descarta la edición rechazada; la versión publicada sigue en el portal." />;
  }
  return null;
};

/**
 * Aviso de la pestaña Papelera: se vacía sola, no hay botón para vaciarla.
 * `soloLectura` es la versión para el Admin: ve lo descartado, pero solo el CM lo restaura. Nadie lo elimina antes de tiempo.
 */
export const AvisoPapelera = ({ soloLectura = false }) => (
  <div className="papelera-aviso">
    {soloLectura ? (
      <p>
        Lo descartó el CM. Se elimina solo a los <strong>15 días</strong>; hasta entonces el CM puede restaurarlo.
      </p>
    ) : (
      <p>
        Lo que descartes se elimina solo a los <strong>15 días</strong>. Hasta entonces podés restaurarlo.
      </p>
    )}
  </div>
);
