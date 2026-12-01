import "../../styles/ui/MotivoRechazo.css";

// Motivo de un rechazo, debajo de las etiquetas de la columna Estado. Es el mismo bloque en todos los listados
// del CMS y del Admin: el rechazo de una publicación y el de un pedido de eliminación.

/** Texto del motivo, venga en el campo que venga según el módulo. */
const textoDelMotivo = (item) => item?.rejectionReason || item?.motivoRechazo || "";

/** ¿El registro está rechazado? (cada módulo nombra el estado a su manera: "estado" o "status"). */
const estaRechazado = (item) => [item?.estado, item?.status].some((e) => String(e || "").toUpperCase() === "RECHAZADO");

/**
 * Caja del motivo. `variante="suave"` es la del pedido de eliminación rechazado (el contenido sigue publicado).
 * `extra` va a la derecha, en la misma caja (ej. "Se elimina en 15 días"). Con `onClick` la caja es un botón.
 */
export const CajaMotivo = ({ motivo, extra, variante, onClick, title }) => {
  const clase = `estado-motivo${variante === "suave" ? " is-suave" : ""}${onClick ? " is-accion" : ""}`;
  const contenido = (
    <>
      <span className="estado-motivo-texto" title={title ?? motivo}>
        <strong>Motivo:</strong> {motivo}
      </span>
      {extra && <span className="estado-motivo-extra">{extra}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={clase} onClick={onClick}>
      {contenido}
    </button>
  ) : (
    <div className={clase}>{contenido}</div>
  );
};

/**
 * Motivo de un registro rechazado (nada si no está rechazado). Si es la edición rechazada de algo publicado y ya
 * está en la Papelera, el motivo solo se muestra en la lista de la Papelera (`enPapelera`): en las demás listas
 * el registro se ve como lo publicado.
 */
const MotivoRechazo = ({ item, onClick, title, enPapelera = false }) => {
  if (!estaRechazado(item) || (item?.edicionEnPapelera && !enPapelera)) return null;
  const motivo = textoDelMotivo(item);
  if (!motivo && !onClick) return null;
  return <CajaMotivo motivo={motivo || "El administrador solicitó correcciones."} onClick={onClick} title={title} />;
};

export default MotivoRechazo;
