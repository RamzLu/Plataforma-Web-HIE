// Papelera de lo rechazado (solo la maneja el CM).
//
// Un contenido rechazado que nunca se publicó puede mandarse a la Papelera en vez de quedar en "Rechazados":
//   - desde ahí solo se puede restaurar (vuelve a "Rechazados" con su motivo): nadie lo elimina a mano;
//   - no hay un "vaciar todo": ni el CM ni el Admin deciden cuándo se vacía, para que ninguno pierda autoridad;
//   - lo que lleva 15 días en la Papelera se elimina solo (ver server.js). Se cuenta por ítem, desde que se descartó.
// El Admin no interviene: no confirma nada (la ve en solo lectura, con los días que le quedan a cada ítem).
//
// La marca vive dentro de la columna "pendingMeta" del registro ({ papelera: { desde, por } }), sin columnas nuevas.
//
// Edición rechazada de algo publicado: el Admin dejó la versión publicada y la edición ya no tiene otro camino.
// Va a la Papelera la edición, no lo publicado (que sigue en el portal); restaurarla la devuelve a Rechazados y,
// a los 15 días, el registro vuelve a la versión publicada (ver papelera/edicionRechazada.js). Mientras está en la
// Papelera, el CM puede igual editar lo publicado o pedir su eliminación: la edición nueva reemplaza a la descartada.
//
// Pedidos de eliminación rechazados: el contenido sigue publicado y el aviso ("Eliminación rechazada") figura en
// Rechazados. Descartarlo manda a la Papelera solo ese aviso (la marca va dentro del pedido, en
// "solicitudEliminacion.papelera"); restaurarlo lo devuelve a Rechazados y a los 15 días se borra el aviso.
// El contenido nunca se elimina por este camino: el Admin ya decidió mantenerlo.

import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { escribirColumnaEditorial } from "../../utils/metaEditorial.utils.js";
import { conservaVersionPublica, esPedidoRechazado, guardarSolicitudEliminacion } from "../../utils/eliminacion.utils.js";
import { registrarAuditoria } from "../../utils/auditoria.utils.js";
import { registrarFalla } from "../../utils/log.utils.js";
import CmsNoticiaService from "./cms.noticia.service.js";
import CmsDocService from "./cms.doc.service.js";
import CmsProfesionalService from "./cms.profesional.service.js";
import CmsEspecialidadService from "./cms.especialidad.service.js";
import CmsResidenciaService from "./cms.residencia.service.js";
import CmsCapacitacionService from "./cms.capacitacion.service.js";
import { volverAVersionPublicada } from "./papelera/edicionRechazada.js";

export const DIAS_EN_PAPELERA = 15;
const DIA_MS = 24 * 60 * 60 * 1000;

export const MODELOS_CON_PAPELERA = ["noticia", "documento", "profesional", "especialidad", "servicio", "residencia", "capacitacion"];

// Cómo se elimina de verdad cada tipo de contenido (borra también sus archivos).
const ELIMINAR = {
  noticia: (id, opciones) => CmsNoticiaService.eliminarNoticia(id, opciones),
  documento: (id, opciones) => CmsDocService.eliminarDocumento(id, opciones),
  profesional: (id, opciones) => CmsProfesionalService.eliminarProfesional(id, opciones),
  especialidad: (id, opciones) => CmsEspecialidadService.eliminarEspecialidad(id, false, opciones),
  servicio: (id, opciones) => CmsEspecialidadService.eliminarEspecialidad(id, true, opciones),
  residencia: (id, opciones) => CmsResidenciaService.eliminarResidencia(id, opciones),
  capacitacion: (id, opciones) => CmsCapacitacionService.eliminarCapacitacion(id, opciones),
};

const error = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

export const estaEnPapelera = (meta) => Boolean(meta?.papelera?.desde);

/** ¿Lo que está en la Papelera es una edición rechazada de algo publicado (y no un contenido entero)? */
const esEdicionEnPapelera = (fila, meta) => estaEnPapelera(meta) && conservaVersionPublica(fila, meta);

/** Cuándo se elimina solo un ítem que entró a la Papelera en `desde`. */
export const venceEl = (desde) => new Date(new Date(desde).getTime() + DIAS_EN_PAPELERA * DIA_MS).toISOString();

const leer = async (modelo, id) => {
  if (!MODELOS_CON_PAPELERA.includes(modelo)) throw error("Tipo de contenido no válido.", 400);
  let idBigInt;
  try {
    idBigInt = BigInt(id);
  } catch {
    throw error("ID no válido.", 400);
  }
  const fila = await prisma[modelo].findUnique({
    where: { id: idBigInt },
    select: { id: true, estado: true, pendingMeta: true, solicitudEliminacion: true },
  });
  if (!fila) throw error("El contenido no existe.", 404);
  return fila;
};

const guardarMeta = (modelo, id, meta) => {
  const hayAlgo = meta && Object.keys(meta).length > 0;
  return escribirColumnaEditorial(modelo, id, "pendingMeta", hayAlgo ? meta : null);
};

/** Manda a la Papelera un contenido rechazado (o la edición rechazada de algo publicado). */
export const descartar = async (modelo, id, user) => {
  const fila = await leer(modelo, id);
  const meta = fila.pendingMeta && typeof fila.pendingMeta === "object" ? fila.pendingMeta : {};
  if (estaEnPapelera(meta)) return { message: "Ya estaba en la Papelera.", papeleraDesde: meta.papelera.desde, papeleraVenceEl: venceEl(meta.papelera.desde) };
  if (String(fila.estado).toUpperCase() !== "RECHAZADO") {
    if (esPedidoRechazado(fila.solicitudEliminacion)) return descartarAviso(modelo, id, fila.solicitudEliminacion, user);
    throw error("Solo se puede mandar a la Papelera lo que fue rechazado.", 400);
  }
  const esEdicion = conservaVersionPublica(fila, meta);
  const papelera = { desde: new Date().toISOString(), por: user?.name || user?.username || "Editor CMS" };
  await guardarMeta(modelo, id, { ...meta, papelera });
  await registrarAuditoria(user, {
    entidad: modelo,
    id,
    accion: "DESCARTAR",
    descripcion: esEdicion
      ? "Mandó a la Papelera una edición rechazada (la versión publicada sigue en el portal)."
      : "Mandó a la Papelera un contenido rechazado.",
  });
  return {
    message: esEdicion
      ? `La edición rechazada se movió a la Papelera; la versión publicada sigue en el portal. Se descarta sola en ${DIAS_EN_PAPELERA} días.`
      : `Se movió a la Papelera. Se elimina solo en ${DIAS_EN_PAPELERA} días.`,
    papeleraDesde: papelera.desde,
    papeleraVenceEl: venceEl(papelera.desde),
  };
};

/** Saca un contenido de la Papelera: vuelve a "Rechazados". */
export const restaurar = async (modelo, id, user) => {
  const fila = await leer(modelo, id);
  const meta = fila.pendingMeta && typeof fila.pendingMeta === "object" ? { ...fila.pendingMeta } : {};
  if (!estaEnPapelera(meta)) {
    if (avisoEnPapelera(fila.solicitudEliminacion)) return restaurarAviso(modelo, id, fila.solicitudEliminacion, user);
    throw error("Este contenido no está en la Papelera.", 400);
  }
  delete meta.papelera;
  await guardarMeta(modelo, id, meta);
  await registrarAuditoria(user, { entidad: modelo, id, accion: "RESTAURAR", descripcion: "Restauró un contenido de la Papelera." });
  return { message: "Se restauró: volvió a Rechazados." };
};

/** ¿El aviso de un pedido de eliminación rechazado está en la Papelera? */
export const avisoEnPapelera = (solicitud) => esPedidoRechazado(solicitud) && Boolean(solicitud.papelera?.desde);

/** Manda a la Papelera el aviso "Eliminación rechazada". El contenido sigue publicado. */
const descartarAviso = async (modelo, id, solicitud, user) => {
  if (avisoEnPapelera(solicitud)) {
    return { message: "Ya estaba en la Papelera.", papeleraDesde: solicitud.papelera.desde, papeleraVenceEl: venceEl(solicitud.papelera.desde) };
  }
  const papelera = { desde: new Date().toISOString(), por: user?.name || user?.username || "Editor CMS" };
  await guardarSolicitudEliminacion(modelo, id, { ...solicitud, papelera });
  await registrarAuditoria(user, { entidad: modelo, id, accion: "DESCARTAR", descripcion: "Mandó a la Papelera el aviso de una eliminación rechazada (el contenido sigue publicado)." });
  return {
    message: `El aviso se movió a la Papelera (el contenido sigue publicado). Se borra solo en ${DIAS_EN_PAPELERA} días.`,
    papeleraDesde: papelera.desde,
    papeleraVenceEl: venceEl(papelera.desde),
  };
};

/** Devuelve el aviso "Eliminación rechazada" de la Papelera a Rechazados. */
const restaurarAviso = async (modelo, id, solicitud, user) => {
  const { papelera: _papelera, ...sinPapelera } = solicitud;
  await guardarSolicitudEliminacion(modelo, id, sinPapelera);
  await registrarAuditoria(user, { entidad: modelo, id, accion: "RESTAURAR", descripcion: "Restauró de la Papelera el aviso de una eliminación rechazada." });
  return { message: "Se restauró: el aviso volvió a Rechazados." };
};

/**
 * Para editar lo publicado cuando su edición rechazada está en la Papelera: descarta esa edición ya (lo mismo que
 * pasaría a los 15 días) y el registro vuelve a ser la versión publicada, con sus archivos. Así la edición nueva
 * parte de lo publicado: los cambios que ve el Admin se miden contra el portal y no contra la edición descartada.
 * Devuelve true si había una edición para descartar.
 */
export const descartarEdicionEnPapelera = async (modelo, id, user, filaLeida = null) => {
  const fila = filaLeida || (await leer(modelo, id));
  if (!esEdicionEnPapelera(fila, fila.pendingMeta)) return false;
  await volverAVersionPublicada(modelo, fila.id, fila.pendingMeta);
  await registrarAuditoria(user, {
    entidad: modelo,
    id: String(id),
    accion: "DESCARTAR",
    descripcion: "Descartó la edición rechazada que estaba en la Papelera para editar la versión publicada.",
  });
  return true;
};

/** No deja editar ni reenviar un contenido que está en la Papelera: primero hay que restaurarlo. Devuelve lo leído. */
export const exigirFueraDePapelera = async (modelo, id, mensaje = "Este contenido está en la Papelera. Restauralo para poder editarlo.") => {
  let fila;
  try {
    fila = await leer(modelo, id);
  } catch (e) {
    if (e.statusCode === 404) return null; // que lo resuelva el servicio (mismo mensaje de siempre)
    throw e;
  }
  // Una edición rechazada en la Papelera no traba lo publicado: se puede editar (la reemplaza) o pedir su eliminación.
  if (estaEnPapelera(fila.pendingMeta) && !esEdicionEnPapelera(fila, fila.pendingMeta)) throw error(mensaje, 409);
  return fila;
};

const enPapelera = async (modelo) => {
  const filas = await prisma[modelo].findMany({ where: { pendingMeta: { not: Prisma.DbNull } }, select: { id: true, estado: true, pendingMeta: true } });
  return filas.filter((f) => estaEnPapelera(f.pendingMeta));
};

const eliminarDefinitivo = async (modelo, id) => {
  await ELIMINAR[modelo](String(id), { user: null });
};

/** Vence en la Papelera: un contenido rechazado se elimina; una edición rechazada se descarta (queda lo publicado). */
const vaciarItem = (modelo, fila) =>
  esEdicionEnPapelera(fila, fila.pendingMeta) ? volverAVersionPublicada(modelo, fila.id, fila.pendingMeta) : eliminarDefinitivo(modelo, fila.id);

/** Avisos de eliminación rechazada que están en la Papelera. */
const avisosEnPapelera = async (modelo) => {
  const filas = await prisma[modelo].findMany({
    where: { solicitudEliminacion: { not: Prisma.DbNull } },
    select: { id: true, solicitudEliminacion: true },
  });
  return filas.filter((f) => avisoEnPapelera(f.solicitudEliminacion));
};

/**
 * Elimina lo que lleva más de 15 días en la Papelera. Lo corre el cron de server.js.
 * De los avisos de eliminación rechazada se borra solo el aviso: el contenido sigue publicado.
 */
export const purgarVencidos = async (ahora = new Date()) => {
  let eliminados = 0;
  for (const modelo of MODELOS_CON_PAPELERA) {
    for (const fila of await avisosEnPapelera(modelo)) {
      if (new Date(venceEl(fila.solicitudEliminacion.papelera.desde)) > ahora) continue;
      try {
        await guardarSolicitudEliminacion(modelo, fila.id, null);
        eliminados += 1;
      } catch (e) {
        registrarFalla("Papelera (vaciado automático de avisos)", e);
      }
    }
  }
  for (const modelo of MODELOS_CON_PAPELERA) {
    for (const fila of await enPapelera(modelo)) {
      if (new Date(venceEl(fila.pendingMeta.papelera.desde)) > ahora) continue;
      try {
        await vaciarItem(modelo, fila);
        eliminados += 1;
      } catch (e) {
        registrarFalla("Papelera (vaciado automático)", e);
      }
    }
  }
  return eliminados;
};

/**
 * Agrega a cada registro de la vista interna si está en la Papelera y cuándo se elimina solo
 * ("enPapelera", "papeleraDesde", "papeleraVenceEl"). entidadDe(item) devuelve el modelo del registro.
 */
export const agregarPapelera = async (items, entidadDe) => {
  if (!Array.isArray(items)) return items;
  try {
    const mapa = new Map();
    // Solo los modelos de este listado, y en paralelo: cada consulta es un viaje a la base (antes eran los 7, uno
    // tras otro, en cada listado).
    const modelos = [...new Set(items.map(entidadDe))].filter((m) => MODELOS_CON_PAPELERA.includes(m));
    const porModelo = await Promise.all(modelos.map((modelo) => enPapelera(modelo)));
    modelos.forEach((modelo, i) => {
      for (const fila of porModelo[i]) {
        mapa.set(`${modelo}_${fila.id}`, { ...fila.pendingMeta.papelera, edicion: esEdicionEnPapelera(fila, fila.pendingMeta) });
      }
    });
    return items.map((item) => {
      const marca = mapa.get(`${entidadDe(item)}_${item.id}`);
      // Aviso de eliminación rechazada en la Papelera: el contenido no (sigue publicado), pero el aviso sí.
      const aviso = !marca && item.eliminacionRechazada?.papelera?.desde ? item.eliminacionRechazada.papelera : null;
      const desde = marca?.desde || aviso?.desde || null;
      return {
        ...item,
        // Una edición rechazada en la Papelera no saca de las listas lo publicado: va como "edicionEnPapelera".
        enPapelera: Boolean(marca && !marca.edicion),
        edicionEnPapelera: Boolean(marca?.edicion),
        avisoEnPapelera: Boolean(aviso),
        papeleraDesde: desde,
        papeleraVenceEl: desde ? venceEl(desde) : null,
      };
    });
  } catch (e) {
    registrarFalla("Papelera", e);
    return items;
  }
};
