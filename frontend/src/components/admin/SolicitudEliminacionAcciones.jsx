import { fechaCorta } from "../../utils/fechas.js";
import { useState } from "react";
import { CheckCircle, Trash2, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { resolverSolicitudEliminacion } from "../../api/eliminaciones.api";
import { mensajeDeError } from "../../utils/mensajeDeError";
import EtiquetaEstado from "../ui/EtiquetaEstado";
import { esPapelera, muestraMotivo } from "../../utils/publicacion";
import { DiasEnPapeleraEnLinea } from "../cms/Papelera";
import { CajaMotivo } from "../ui/MotivoRechazo";
import "../../styles/components/admin/SolicitudEliminacion.css";

const formatearFecha = (valor) => {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "" : fechaCorta(fecha);
};

/**
 * Etiqueta para el listado: reemplaza a la de estado cuando el CM pidió borrar el contenido.
 * La revisión se hace desde el modal de detalle, igual que el resto de las solicitudes.
 */
export const EtiquetaEliminacion = ({ nota = false }) => <EtiquetaEstado tipo="eliminacion" texto="Pide eliminación" nota={nota} />;

/**
 * El Admin rechazó el pedido de eliminación: el contenido sigue publicado. Debajo de la etiqueta va el motivo (solo
 * en "Rechazados" y en la Papelera) y, en la Papelera, cuántos días le quedan al aviso. Si el aviso ya está en la
 * Papelera, en las demás listas no se muestra nada. `pestana` es la clave de la lista que se está viendo.
 */
export const EtiquetaEliminacionRechazada = ({ item, pestana }) => {
  const r = item?.eliminacionRechazada;
  const enPapelera = esPapelera(pestana);
  if (!r || (item.avisoEnPapelera && !enPapelera)) return null;
  const motivo = r.motivo || "Sin motivo";
  const detalle = [`Motivo: ${motivo}`, r.rechazadaPor && `Rechazó: ${r.rechazadaPor}`].filter(Boolean).join(" · ");
  const dias =
    enPapelera && item.avisoEnPapelera ? (
      <DiasEnPapeleraEnLinea item={item} title="Se elimina el aviso de la eliminación rechazada; el contenido sigue publicado." />
    ) : null;
  return (
    <>
      <div className="estado-extra">
        <EtiquetaEstado tipo="rechazado" texto="Eliminación rechazada" nota />
      </div>
      {muestraMotivo(pestana) && <CajaMotivo motivo={motivo} title={detalle} variante="suave" extra={dias} />}
    </>
  );
};

/** Bloque del modal de detalle: quién pidió eliminarlo, quién lo rechazó y por qué. */
export const AvisoEliminacionRechazada = ({ item, variante, pestana }) => {
  const r = item?.eliminacionRechazada;
  // Con el aviso en la Papelera, solo se explica al abrirlo desde ahí.
  if (!r || (item.avisoEnPapelera && !esPapelera(pestana))) return null;
  const pedido = formatearFecha(r.fecha);
  const rechazo = formatearFecha(r.rechazadaEl);
  return (
    <div className={`solelim-bloque is-rechazada${variante === "inline" ? " is-inline" : ""}`}>
      <div className="solelim-aviso">
        <XCircle size={20} aria-hidden="true" />
        <div>
          <strong>Pedido de eliminación rechazado</strong>
          <p>
            {r.solicitadoPor || "El Editor CMS"} pidió eliminar este contenido{pedido ? ` el ${pedido}` : ""}
            {" "}y {r.rechazadaPor || "un administrador"} lo rechazó{rechazo ? ` el ${rechazo}` : ""}. Sigue publicado.
          </p>
        </div>
      </div>
      <p className="solelim-rechazada-detalle">
        <span>Motivo:</span> {r.motivo || "Sin motivo"}
      </p>
    </div>
  );
};

/**
 * Bloque para el modal de detalle de un contenido publicado que el CM pidió borrar.
 * variante="inline": cuando el bloque va dentro del cuerpo del modal (sin margen lateral).
 * Aprobar lo borra definitivamente; rechazar descarta el pedido y el contenido sigue publicado.
 * `resolver(aprobar, motivo)`: llamada propia del módulo, en vez de la común por entidad (Institucional).
 */
const SolicitudEliminacionAcciones = ({ solicitud, entidad, id, titulo, onResuelto, variante, resolver }) => {
  const [accion, setAccion] = useState(null); // "aprobar" | "rechazar" | null
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (!solicitud) return null;

  const cancelar = () => {
    setAccion(null);
    setMotivo("");
  };

  const confirmar = async () => {
    // Igual que al rechazar un contenido: el CM tiene que saber por qué su pedido no se aceptó.
    if (accion === "rechazar" && !motivo.trim()) {
      toast.error("Tenés que ingresar un motivo para rechazar la eliminación.");
      return;
    }
    setEnviando(true);
    try {
      const aprobar = accion === "aprobar";
      const respuesta = await (resolver ? resolver(aprobar, motivo.trim()) : resolverSolicitudEliminacion(entidad, id, aprobar, motivo.trim()));
      toast.success(respuesta?.message || "Solicitud resuelta.");
      cancelar();
      await onResuelto?.();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo resolver la solicitud de eliminación."));
    } finally {
      setEnviando(false);
    }
  };

  const fecha = formatearFecha(solicitud.fecha);

  return (
    <div className={`solelim-bloque${variante === "inline" ? " is-inline" : ""}`}>
      <div className="solelim-aviso">
        <Trash2 size={20} aria-hidden="true" />
        <div>
          <strong>Solicitud de eliminación</strong>
          <p>
            {solicitud.solicitadoPor || "El Editor CMS"} pidió eliminar este contenido
            {fecha ? ` el ${fecha}` : ""}.{" "}
            {solicitud.programado ? "Sigue programado hasta que lo resuelvas." : "Sigue publicado hasta que lo resuelvas."}
          </p>
        </div>
      </div>

      {accion === "aprobar" && (
        <p className="solelim-advertencia">
          Se va a eliminar <strong>{titulo}</strong> definitivamente:{" "}
          {solicitud.programado ? "ya no se va a publicar" : "deja de verse en el portal"} y no se puede recuperar.
        </p>
      )}

      {accion === "rechazar" && (
        <label className="solelim-motivo">
          <span>Motivo del rechazo <b>(requerido)</b></span>
          <textarea
            rows={3}
            maxLength={1000}
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: la información sigue vigente."
            autoFocus
          />
        </label>
      )}

      <div className="solelim-acciones">
        {!accion ? (
          <>
            <button type="button" className="solelim-btn" onClick={() => setAccion("rechazar")}>
              <XCircle size={17} aria-hidden="true" /> Rechazar
            </button>
            <button type="button" className="solelim-btn is-danger" onClick={() => setAccion("aprobar")}>
              <CheckCircle size={17} aria-hidden="true" /> Aprobar eliminación
            </button>
          </>
        ) : (
          <>
            <button type="button" className="solelim-btn" onClick={cancelar} disabled={enviando}>
              Cancelar
            </button>
            <button
              type="button"
              className={`solelim-btn ${accion === "aprobar" ? "is-danger-solid" : "is-danger"}`}
              onClick={confirmar}
              disabled={enviando}
            >
              {enviando
                ? "Procesando..."
                : accion === "aprobar"
                ? "Sí, eliminar definitivamente"
                : "Confirmar rechazo"}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default SolicitudEliminacionAcciones;
