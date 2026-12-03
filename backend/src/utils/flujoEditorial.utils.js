// Flujo editorial común a todos los módulos del CMS (noticias, documentos, profesionales,
// especialidades/servicios, residencias y capacitaciones).
//
// Son funciones puras: reciben el estado actual y lo que se pidió, y devuelven qué hay que guardar.
// Cada servicio se ocupa de leer y escribir (registro, metadatos, archivos); acá solo se decide.
//
// Reglas:
//  CM (resolverSolicitud)
//   - Lo que nunca fue público: BORRADOR queda en borrador; PUBLICAR/PROGRAMAR pasa a pendiente de aprobación;
//     ARCHIVAR se archiva directo.
//   - Lo programado que todavía no salió: cancelarlo (BORRADOR o ARCHIVAR) es directo, porque no saca nada del portal.
//   - Lo que es o fue público (publicado, aprobado o programado): todo lo demás pasa a pendiente de aprobación.
//     Se conserva la versión pública ("snapshotPublico") para que el portal la siga mostrando mientras tanto,
//     y en "targetEstado" queda lo pedido: PUBLICADO, PROGRAMADO, BORRADOR (despublicar) o ARCHIVADO.
//  Admin (resolverRevision)
//   - Solo sobre lo pendiente de aprobación.
//   - APROBAR aplica lo pedido (PROGRAMADO solo si la fecha todavía no llegó; si ya pasó, PUBLICADO).
//   - RECHAZAR exige motivo; si era una edición de algo público se conserva la versión publicada.

const err = (mensaje, statusCode = 400) => Object.assign(new Error(mensaje), { statusCode });

export const ESTADOS_VISIBLES = ["PUBLICADO", "APROBADO"];
const ESTADOS_QUE_FUERON_PUBLICOS = ["PUBLICADO", "APROBADO", "PROGRAMADO"];

export const INTENCION = Object.freeze({
  BORRADOR: "BORRADOR",
  PUBLICAR: "PUBLICAR",
  PROGRAMAR: "PROGRAMAR",
  ARCHIVAR: "ARCHIVAR",
});

const ESTADO_DESTINO = {
  [INTENCION.BORRADOR]: "BORRADOR",
  [INTENCION.PUBLICAR]: "PUBLICADO",
  [INTENCION.PROGRAMAR]: "PROGRAMADO",
  [INTENCION.ARCHIVAR]: "ARCHIVADO",
};

/**
 * Traduce el "estado" que manda el CMS a una intención.
 * PROGRAMADO / PENDIENTE_APROBACION con fecha de publicación → PROGRAMAR; sin fecha → PUBLICAR.
 * PUBLICADO / APROBADO → PUBLICAR (la fecha se ignora: se pidió publicar ya).
 */
export const intencionDesdeEstado = (estado, { tieneFecha = false } = {}) => {
  const e = String(estado || "").trim().toUpperCase();
  if (!e || e === "BORRADOR") return INTENCION.BORRADOR;
  if (e === "ARCHIVADO") return INTENCION.ARCHIVAR;
  if (e === "PROGRAMADO" || e === "PENDIENTE_APROBACION") return tieneFecha ? INTENCION.PROGRAMAR : INTENCION.PUBLICAR;
  if (e === "PUBLICADO" || e === "APROBADO") return INTENCION.PUBLICAR;
  throw err(`Estado no válido: "${estado}".`);
};

/** Estado al que va el registro: si está pendiente, el que pidió el CM (targetEstado); si no, el guardado. */
export const estadoVigente = (estadoActual, meta = null) => {
  const e = String(estadoActual || "").toUpperCase();
  if (e === "PENDIENTE_APROBACION") return String(meta?.targetEstado || "PUBLICADO").toUpperCase();
  return e;
};

/**
 * true si el "estado" que manda el CM al editar pide algo distinto de lo que el registro ya es o ya tiene pedido.
 * Sin estado no se pide nada. Si el registro está pendiente de aprobación, se compara con lo pedido (targetEstado):
 * volver a pedir lo mismo no es un cambio, así reenviarlo sin tocar nada avisa "sin cambios" en vez de guardar en silencio.
 */
export const pideCambioDeEstado = (estadoPedido, { estadoActual, meta = null, tieneFecha = false } = {}) => {
  if (!estadoPedido) return false;
  const pedido = String(estadoPedido).trim().toUpperCase();
  const actual = String(estadoActual || "").toUpperCase();
  if (actual !== "PENDIENTE_APROBACION") return pedido !== actual;
  let destino;
  try {
    destino = ESTADO_DESTINO[intencionDesdeEstado(pedido, { tieneFecha })];
  } catch {
    return true; // Un estado no válido lo rechaza después resolverSolicitud, con su propio mensaje.
  }
  return destino !== estadoVigente(actual, meta);
};

/** Mensaje del 400 cuando una edición no cambia nada (al CM le dice por qué no se reenvió). */
export const mensajeSinCambios = (estadoActual) =>
  String(estadoActual || "").toUpperCase() === "PENDIENTE_APROBACION"
    ? "No hay cambios para reenviar: esto ya está pendiente de aprobación tal como está."
    : "No se detectaron cambios para actualizar.";

/** true si el registro es (o fue) público, mirando su estado y el origen guardado en los metadatos. */
export const fuePublico = (estadoActual, meta = null) => {
  const e = String(estadoActual || "").toUpperCase();
  const origen = String(meta?.previousEstado || "").toUpperCase();
  return ESTADOS_QUE_FUERON_PUBLICOS.includes(e) || ESTADOS_QUE_FUERON_PUBLICOS.includes(origen);
};

/**
 * Decide qué pasa cuando el CM guarda o pide un cambio.
 * @param estadoActual  estado guardado del registro (null si es nuevo)
 * @param meta          pendingMeta actual (o null)
 * @param intencion     INTENCION.*
 * @param snapshotActual función que arma la versión pública desde el registro actual (solo se llama si hace falta)
 * @param hayCambios    false cuando solo se pide un cambio de estado sin tocar el contenido
 * @returns { estado, meta, limpiarMotivo, sinCambios }
 *          meta: objeto a guardar, o null para borrar los metadatos pendientes.
 */
export const resolverSolicitud = ({ estadoActual = null, meta: metaGuardada = null, intencion, snapshotActual = () => null, hayCambios = true }) => {
  if (!Object.values(INTENCION).includes(intencion)) throw err(`Intención no válida: "${intencion}".`);
  // Una edición nueva reemplaza a la edición rechazada que estaba en la Papelera: deja de estar ahí.
  const { papelera: _papelera, ...sinPapelera } = metaGuardada || {};
  const meta = metaGuardada ? sinPapelera : null;
  const estado = String(estadoActual || "").toUpperCase() || null;

  // Programado que nunca llegó a verse: no hay versión pública que cuidar.
  const origenProgramado = String(meta?.previousEstado || estado || "").toUpperCase() === "PROGRAMADO";
  const cancelaProgramado =
    origenProgramado && !meta?.snapshotPublico && !ESTADOS_VISIBLES.includes(estado) && [INTENCION.BORRADOR, INTENCION.ARCHIVAR].includes(intencion);

  if (!fuePublico(estado, meta) || cancelaProgramado) {
    if (intencion === INTENCION.BORRADOR) return { estado: "BORRADOR", meta: null, limpiarMotivo: false, sinCambios: false };
    if (intencion === INTENCION.ARCHIVAR) return { estado: "ARCHIVADO", meta: null, limpiarMotivo: true, sinCambios: false };
    return {
      estado: "PENDIENTE_APROBACION",
      meta: { previousEstado: estado, targetEstado: ESTADO_DESTINO[intencion], snapshotPublico: null },
      limpiarMotivo: true,
      sinCambios: false,
    };
  }

  const destino = ESTADO_DESTINO[intencion];
  // Pedir el mismo estado que ya tiene, sin tocar el contenido, no genera una revisión.
  if (!hayCambios && estado === destino) {
    return { estado, meta, limpiarMotivo: false, sinCambios: true };
  }

  const origen = meta?.previousEstado || estado;
  const snapshotPublico = ESTADOS_VISIBLES.includes(estado) ? snapshotActual() : meta?.snapshotPublico ?? null;
  return {
    estado: "PENDIENTE_APROBACION",
    meta: { ...(meta || {}), previousEstado: origen, targetEstado: destino, snapshotPublico },
    limpiarMotivo: true,
    sinCambios: false,
  };
};

export const DECISION = Object.freeze({ APROBAR: "APROBAR", RECHAZAR: "RECHAZAR" });

/** Traduce lo que manda el panel Admin (APROBADO, PUBLICADO, PROGRAMADO, RECHAZADO...) a una decisión. */
export const decisionDesdeEstado = (estado) => {
  const e = String(estado || "").trim().toUpperCase();
  if (e === "RECHAZADO" || e === "RECHAZAR") return DECISION.RECHAZAR;
  if (["APROBADO", "APROBAR", "PUBLICADO", "PROGRAMADO"].includes(e)) return DECISION.APROBAR;
  throw err("Indicá si aprobás o rechazás el contenido.");
};

/**
 * Decide el resultado de la revisión del administrador.
 * @param fechaProgramada fecha de publicación del registro (o null)
 * @returns { estado, activo, meta, conservaPublica, motivo, limpiarFecha }
 *          conservaPublica: al rechazar, el portal sigue mostrando la versión publicada.
 *          meta: "conservar" para dejar los metadatos como están (la versión publicada o la comparación de cambios), o null para borrarlos.
 *          activo: true/false para los módulos que usan esa columna, o undefined si no cambia.
 */
export const resolverRevision = ({ estadoActual, meta = null, decision, motivo = "", fechaProgramada = null, ahora = new Date() }) => {
  if (String(estadoActual || "").toUpperCase() !== "PENDIENTE_APROBACION") {
    // 409: el pedido es válido, pero el contenido ya no está en un estado que se pueda revisar (otro lo resolvió antes, por ejemplo).
    throw err("Solo se pueden aprobar o rechazar contenidos que estén pendientes de aprobación.", 409);
  }

  if (decision === DECISION.RECHAZAR) {
    const texto = String(motivo || "").trim();
    if (!texto) throw err("Ingresá el motivo del rechazo.");
    const conservaPublica = ESTADOS_VISIBLES.includes(meta?.previousEstado) && Boolean(meta?.snapshotPublico);
    return { estado: "RECHAZADO", activo: undefined, meta: conservaPublica || meta?.cambios?.length > 0 ? "conservar" : null, conservaPublica, motivo: texto, limpiarFecha: false };
  }

  if (decision !== DECISION.APROBAR) throw err(`Decisión no válida: "${decision}".`);

  const destino = meta?.targetEstado || "PUBLICADO";
  if (destino === "BORRADOR") return { estado: "BORRADOR", activo: undefined, meta: null, motivo: null, limpiarFecha: true };
  if (destino === "ARCHIVADO") return { estado: "ARCHIVADO", activo: false, meta: null, motivo: null, limpiarFecha: false };

  const fecha = fechaProgramada ? new Date(fechaProgramada) : null;
  const programada = Boolean(fecha && !Number.isNaN(fecha.getTime()) && fecha > ahora);
  return { estado: programada ? "PROGRAMADO" : "PUBLICADO", activo: true, meta: null, motivo: null, limpiarFecha: false };
};
