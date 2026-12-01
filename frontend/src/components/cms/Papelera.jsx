import { ArchiveRestore, ArchiveX, Clock3 } from "lucide-react";
import EtiquetaEstado from "../ui/EtiquetaEstado";
import { diasEnPapelera } from "../../utils/publicacion";
import "../../styles/components/cms/Papelera.css";

// Piezas de la Papelera de lo rechazado, iguales en todos los módulos del CMS.

/** Botón de la fila de "Rechazados": manda el ítem a la Papelera. */
export const BotonADescartar = ({ onClick, ocupado }) => (
  <button type="button" className="papelera-btn is-descartar" title="Mandar a la Papelera" aria-label="Mandar a la Papelera" onClick={onClick} disabled={ocupado}>
    <ArchiveX size={18} aria-hidden="true" />
  </button>
);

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
export const textoDiasEnPapelera = (item) => {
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
