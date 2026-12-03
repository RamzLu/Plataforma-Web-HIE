// Reglas comunes para eliminar contenido del CMS.
//
// Lo que nunca fue público (borradores, rechazados, archivados, pendientes nuevos) se borra directamente.
// Lo que está visible en el portal no se borra: queda una "solicitud de eliminación" que el administrador
// aprueba (y recién ahí se borra) o rechaza (y el contenido queda como estaba). Mientras tanto sigue visible.
// Las solicitudes se guardan como JSON en la columna "solicitudEliminacion" de la tabla de cada entidad.
//
// Un pedido rechazado no se borra: queda guardado con estado "RECHAZADA" (motivo, quién y cuándo) para que el CM
// y el Admin lo vean en "Rechazados". Sale de ahí cuando el CM edita el contenido (la edición limpia el pedido y
// queda pendiente) o vuelve a pedir la eliminación. El aviso también puede ir a la Papelera (ver papelera.service.js):
// el contenido nunca se borra por este camino, solo el aviso.

import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { registrarAuditoria } from "./auditoria.utils.js";
import { registrarFalla } from "./log.utils.js";
import { escribirColumnaEditorial } from "./metaEditorial.utils.js";

const ESTADOS_VISIBLES = ["PUBLICADO", "APROBADO", "PROGRAMADO"];

// El nombre de cada entidad coincide con el de su modelo de Prisma.
export const ENTIDADES_ELIMINABLES = ["noticia", "documento", "profesional", "especialidad", "servicio", "residencia", "capacitacion"];

const modeloDe = (entidad) => {
  if (!ENTIDADES_ELIMINABLES.includes(entidad)) {
    throw new Error(`Entidad no válida para solicitudes de eliminación: "${entidad}".`);
  }
  return prisma[entidad];
};

const leerSolicitud = async (entidad, id) => {
  const fila = await modeloDe(entidad).findUnique({
    where: { id: BigInt(id) },
    select: { solicitudEliminacion: true },
  });
  return fila?.solicitudEliminacion ?? null;
};

const RECHAZADA = "RECHAZADA";
const MOTIVO_RECHAZO_POR_DEFECTO = "El administrador decidió mantener el contenido publicado.";

/** Pedido de eliminación esperando la decisión del Admin. */
export const esPedidoPendiente = (solicitud) =>
  Boolean(solicitud && typeof solicitud === "object" && solicitud.estado !== RECHAZADA);

/** Pedido de eliminación que el Admin rechazó (el contenido siguió publicado). */
export const esPedidoRechazado = (solicitud) =>
  Boolean(solicitud && typeof solicitud === "object" && solicitud.estado === RECHAZADA);

const escribirSolicitud = (entidad, id, valor) => {
  modeloDe(entidad);
  return escribirColumnaEditorial(entidad, id, "solicitudEliminacion", valor);
};

/**
 * true si el registro es una edición en revisión (pendiente) o rechazada de algo que ya estaba publicado
 * y todavía tiene guardada la versión pública anterior. En ese caso el portal sigue mostrando la versión
 * publicada hasta que el administrador apruebe el cambio.
 */
export const conservaVersionPublica = (registro, pendingMeta = null) => {
  const estado = String(registro?.estado || "").toUpperCase();
  return (
    (estado === "PENDIENTE_APROBACION" || estado === "RECHAZADO") &&
    ["PUBLICADO", "APROBADO"].includes(pendingMeta?.previousEstado) &&
    Boolean(pendingMeta?.snapshotPublico)
  );
};

/**
 * Nombre (título) con el que está publicado hoy un registro que se está editando, o null si no hay edición en curso
 * sobre una versión pública. `clave` es el campo del nombre en la versión guardada ("titulo" o "nombre").
 */
export const nombreDeLaVersionPublica = (registro, pendingMeta = null, clave = "titulo") =>
  conservaVersionPublica(registro, pendingMeta) ? pendingMeta.snapshotPublico?.[clave] ?? null : null;

/**
 * Nombre que se guarda en un pedido de eliminación: el de la versión que ve el portal. Si hay una edición
 * (pendiente, rechazada o descartada en la Papelera) sobre algo publicado, el registro tiene el nombre de la edición,
 * pero lo que se va a eliminar es lo publicado. `armar` saca el nombre de la versión publicada guardada.
 */
export const nombreParaSolicitud = (registro, pendingMeta, actual, armar = (version) => version?.titulo) => {
  const publicado = conservaVersionPublica(registro, pendingMeta) ? String(armar(pendingMeta.snapshotPublico) || "").trim() : "";
  return publicado || actual;
};

/** Nombre con el que se conoce hoy una especialidad o un servicio: el publicado, aunque tenga un cambio de nombre en revisión o rechazado. */
export const nombreVigente = (registro, pendingMeta = null) => nombreDeLaVersionPublica(registro, pendingMeta, "nombre") || registro.nombre;

/** Motivo que ve el CM cuando su edición pendiente queda reemplazada por un pedido de eliminación. */
export const MOTIVO_EDICION_REEMPLAZADA =
  "Esta edición quedó reemplazada por tu pedido de eliminación de este contenido.";

/** true si el registro es una edición pendiente de revisión sobre una versión que ya estaba publicada. */
export const tieneEdicionPendiente = (registro, pendingMeta = null) =>
  String(registro?.estado || "").toUpperCase() === "PENDIENTE_APROBACION" && conservaVersionPublica(registro, pendingMeta);

/**
 * true si el contenido está (o va a estar) visible en el portal: publicado, aprobado, programado,
 * o con una edición pendiente sobre una versión pública.
 */
export const tieneVersionPublica = (registro, pendingMeta = null) => {
  const estado = String(registro?.estado || "").toUpperCase();
  // "activo" solo sirve como pista en registros viejos que no guardaron de dónde vienen (sin metadatos): residencias
  // y capacitaciones lo traen en true por defecto, así que con metadatos se mira el estado de origen.
  const pendienteConVersionPublica =
    estado === "PENDIENTE_APROBACION" &&
    ((registro?.activo === true && !pendingMeta) || ["PUBLICADO", "APROBADO"].includes(pendingMeta?.previousEstado));
  return ESTADOS_VISIBLES.includes(estado) || pendienteConVersionPublica || conservaVersionPublica(registro, pendingMeta);
};

/**
 * true si el portal está mostrando hoy este contenido: publicado, o con una edición en revisión o rechazada
 * encima de una versión que sigue pública. El panel lo usa para no dar a entender que algo dejó de estar publicado
 * solo porque se está editando.
 */
export const estaVisibleEnPortal = (registro, pendingMeta = null) =>
  ["PUBLICADO", "APROBADO"].includes(String(registro?.estado || "").toUpperCase()) || conservaVersionPublica(registro, pendingMeta);

/** Guarda la solicitud (si no existe ya) y devuelve la respuesta para el CMS. */
/** `programado`: todavía no está en el portal (sale en su fecha); cambia solo cómo se le explica al CM y al Admin. */
export const solicitarEliminacion = async ({ entidad, id, titulo, user, reemplazaEdicion = false, programado = false }) => {
  const existente = await leerSolicitud(entidad, id);
  // Un pedido rechazado no bloquea: volver a pedir lo reemplaza por uno nuevo.
  if (esPedidoPendiente(existente)) {
    return {
      solicitudEliminacion: true,
      message: "Ya hay una solicitud de eliminación pendiente para este contenido.",
    };
  }

  const solicitud = {
    entidad,
    id: String(id),
    titulo: titulo || "(sin título)",
    solicitadoPor: user?.name || user?.username || "Editor CMS",
    fecha: new Date().toISOString(),
    ...(programado ? { programado: true } : {}),
  };
  await escribirSolicitud(entidad, id, solicitud);
  await registrarAuditoria(user, { entidad, id, accion: "SOLICITAR_ELIMINACION", descripcion: `Solicitud de eliminación de "${solicitud.titulo}".${reemplazaEdicion ? " Reemplaza a su edición pendiente." : ""}`,
  });

  return {
    solicitudEliminacion: true,
    message: programado
      ? "El contenido está programado: se envió una solicitud de eliminación al administrador. " +
        (reemplazaEdicion ? "Tu edición pendiente quedó reemplazada por este pedido. " : "") +
        "Seguirá programado hasta que la apruebe."
      : "El contenido está publicado: se envió una solicitud de eliminación al administrador. " +
        (reemplazaEdicion ? "Tu edición pendiente quedó reemplazada por este pedido. " : "") +
        "Seguirá visible hasta que la apruebe.",
  };
};

/** Pedido pendiente de un registro (null si no hay o si ya fue rechazado). */
export const obtenerSolicitudEliminacion = async (entidad, id) => {
  const solicitud = await leerSolicitud(entidad, id);
  return esPedidoPendiente(solicitud) ? solicitud : null;
};

/**
 * Todos los pedidos guardados (pendientes y rechazados), con su entidad e id.
 * `entidades` limita la búsqueda (al armar un listado solo hacen falta las de ese módulo: cada consulta es un viaje
 * a la base).
 */
const listarTodas = async (entidades = ENTIDADES_ELIMINABLES) => {
  const porEntidad = await Promise.all(
    entidades.map((entidad) =>
      prisma[entidad].findMany({
        where: { solicitudEliminacion: { not: Prisma.DbNull } },
        select: { solicitudEliminacion: true },
      })
    )
  );
  return porEntidad
    .flat()
    .map((fila) => fila.solicitudEliminacion)
    .filter((s) => s && typeof s === "object");
};

/** Pedidos que esperan la decisión del Admin. */
export const listarSolicitudesEliminacion = async () =>
  (await listarTodas()).filter(esPedidoPendiente).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

/** El Admin rechaza el pedido: el contenido sigue como estaba y el pedido queda guardado como rechazado. */
export const rechazarSolicitudEliminacion = async ({ entidad, id, motivo = "", user = null }) => {
  const solicitud = await obtenerSolicitudEliminacion(entidad, id);
  if (!solicitud) return null;
  const rechazada = {
    ...solicitud,
    estado: RECHAZADA,
    motivo: String(motivo || "").trim() || MOTIVO_RECHAZO_POR_DEFECTO,
    rechazadaPor: user?.name || user?.username || "Administrador",
    rechazadaEl: new Date().toISOString(),
  };
  await escribirSolicitud(entidad, id, rechazada);
  return rechazada;
};

/** Escribe el pedido tal cual (lo usa la Papelera para mandar o sacar el aviso de un pedido rechazado). */
export const guardarSolicitudEliminacion = (entidad, id, valor) => escribirSolicitud(entidad, id, valor);

/**
 * Marca en cada registro su pedido de eliminación, para las vistas internas del CMS y del Admin:
 *   - "solicitudEliminacion": el pedido pendiente (o null);
 *   - "eliminacionRechazada": { motivo, rechazadaPor, rechazadaEl, solicitadoPor, fecha, papelera } si el Admin lo
 *     rechazó (o null). "papelera" es { desde, por } si el CM mandó el aviso a la Papelera.
 * entidadDe(item) devuelve la entidad del registro.
 */
export const agregarSolicitudesEliminacion = async (items, entidadDe) => {
  if (!Array.isArray(items)) return items;
  try {
    const entidades = [...new Set(items.map(entidadDe))].filter((e) => ENTIDADES_ELIMINABLES.includes(e));
    const mapa = new Map((await listarTodas(entidades)).map((s) => [`${s.entidad}_${s.id}`, s]));
    return items.map((item) => {
      const s = mapa.get(`${entidadDe(item)}_${item.id}`) || null;
      return {
        ...item,
        solicitudEliminacion: esPedidoPendiente(s) ? s : null,
        eliminacionRechazada: esPedidoRechazado(s)
          ? {
              motivo: s.motivo,
              rechazadaPor: s.rechazadaPor,
              rechazadaEl: s.rechazadaEl,
              solicitadoPor: s.solicitadoPor,
              fecha: s.fecha,
              papelera: s.papelera || null,
            }
          : null,
      };
    });
  } catch (error) {
    registrarFalla("Solicitudes de eliminación", error);
    return items;
  }
};

export const limpiarSolicitudEliminacion = (entidad, id) => escribirSolicitud(entidad, id, null);

export const registrarResolucionEliminacion = (user, solicitud, aprobada, motivo = "") =>
  registrarAuditoria(user, { entidad: solicitud.entidad, id: solicitud.id, accion: aprobada ? "APROBAR_ELIMINACION" : "RECHAZAR_ELIMINACION", descripcion: aprobada
      ? `Eliminación aprobada de "${solicitud.titulo}".`
      : `Eliminación rechazada de "${solicitud.titulo}".${motivo ? ` Motivo: ${motivo}` : ""}`,
  });
