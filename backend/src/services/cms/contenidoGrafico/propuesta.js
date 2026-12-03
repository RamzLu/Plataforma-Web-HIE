// Flujo de aprobación de las secciones gráficas.
//
// Cada sección tiene sus filas publicadas (las que lee el portal) y, si el CM la editó, las filas de su propuesta:
// pendientes de aprobación o rechazadas, siempre con activo = false. El portal no cambia hasta que el Admin aprueba:
// ahí la propuesta reemplaza a lo publicado. Hay una sola propuesta por sección (guardar de nuevo la reemplaza).
// Las secciones son fijas: no se crean, no se eliminan ni se retiran.
//
// Una imagen puede estar en las dos versiones: su archivo se borra recién cuando no la usa ninguna fila.

import { prisma } from "../../../config/prisma.js";
import { supabase } from "../../../config/supabase.js";
import { generarNombreUnico } from "../../../utils/file.utils.js";
import { registrarAuditoria } from "../../../utils/auditoria.utils.js";
import { registrarFalla } from "../../../utils/log.utils.js";
import { eliminarArchivoAlmacenado, obtenerBucketSubida } from "./almacenamiento.js";
import { cambiosDeEspacio } from "./cambios.js";
import { formatearEspacioDesdeFilas } from "./formato.js";
import { parsearMetadatosDescripcion } from "./metadatos.js";
import { crearError } from "./texto.js";

const ENTIDAD = "contenido_grafico";
const DE_PROPUESTA = ["PENDIENTE_APROBACION", "RECHAZADO"];

const porOrden = (a, b) => (a.orden || 0) - (b.orden || 0);
export const filasPublicadas = (filas) => filas.filter((f) => f.activo && ["PUBLICADO", "APROBADO"].includes(f.estado)).sort(porOrden);
export const filasDePropuesta = (filas) => filas.filter((f) => DE_PROPUESTA.includes(f.estado)).sort(porOrden);

/** La marca de la Papelera va en los metadatos de la primera fila de la propuesta: { desde, por }. */
export const papeleraDe = (propuesta) => parsearMetadatosDescripcion(propuesta[0]?.descripcion).papelera || null;

/** Identifica la propuesta que se está viendo: cambia cada vez que el CM guarda. */
export const versionDe = (propuesta) => (propuesta[0] ? propuesta[0].id.toString() : null);

export const leerFilas = (ubicacionId) =>
  prisma.contenido_grafico.findMany({ where: { ubicacionId }, orderBy: [{ orden: "asc" }, { id: "asc" }], include: { archivo: true } });

const borrarArchivosSinUso = async (filas) => {
  const archivos = new Map(filas.filter((f) => f.archivo).map((f) => [f.archivo.id.toString(), f.archivo]));
  for (const archivo of archivos.values()) {
    try {
      if ((await prisma.contenido_grafico.count({ where: { archivoId: archivo.id } })) === 0) await eliminarArchivoAlmacenado(archivo);
    } catch (e) {
      registrarFalla("Contenido gráfico (limpieza de imágenes)", e);
    }
  }
};

const subirImagen = async (file, prefijo) => {
  const bucket = await obtenerBucketSubida();
  const { nombreUnico, extension } = generarNombreUnico(file.originalname, prefijo, file.mimetype);
  const { error } = await supabase.storage.from(bucket).upload(nombreUnico, file.buffer, { contentType: file.mimetype, upsert: true });
  if (error) {
    registrarFalla("Contenido gráfico (subida de imagen)", error);
    throw crearError("No se pudo guardar una de las imágenes. Probá de nuevo.", 500);
  }
  return prisma.archivo.create({
    data: {
      nombreOriginal: file.originalname,
      nombreArchivo: nombreUnico,
      ruta: `${bucket}/${nombreUnico}`,
      extension,
      mimeType: file.mimetype,
      tamanioBytes: BigInt(file.size),
    },
  });
};

/**
 * Guarda lo que mandó el CM como propuesta pendiente de aprobación.
 * `items` ya están validados: { kind, archivoId, presetKey, fileName, file, titulo, altText, enlaceUrl, metadatos }.
 * Si el resultado es igual a lo publicado no queda nada para aprobar y se descarta la propuesta que hubiera.
 */
export const guardarPropuesta = async (contexto, { items, prefijo }) => {
  const { def, user, usuarioLocal, tipoDb, ubicacionDb, filasExistentes } = contexto;
  const publicadas = filasPublicadas(filasExistentes);
  const anterior = filasDePropuesta(filasExistentes);
  const nuevos = [];

  try {
    for (const item of items) {
      if (item.kind !== "new") continue;
      const archivo = await subirImagen(item.file, prefijo);
      nuevos.push(archivo);
      item.archivoId = archivo.id;
      item.fileName = item.file.originalname;
    }

    await prisma.$transaction(async (tx) => {
      await tx.contenido_grafico.deleteMany({ where: { ubicacionId: ubicacionDb.id, estado: { in: DE_PROPUESTA } } });
      await tx.contenido_grafico.createMany({
        data: items.map((item, i) => ({
          titulo: item.titulo.slice(0, 200),
          descripcion: JSON.stringify({ ...item.metadatos, presetKey: item.presetKey || null, fileName: item.fileName || null }),
          altText: item.altText,
          archivoId: item.archivoId || null,
          enlaceUrl: item.enlaceUrl || null,
          orden: i + 1,
          activo: false,
          tipoId: tipoDb.id,
          ubicacionId: ubicacionDb.id,
          estado: "PENDIENTE_APROBACION",
          createdBy: item.createdByOriginal || usuarioLocal.id,
          updatedBy: usuarioLocal.id,
          pagina: def.page,
        })),
      });
    });
  } catch (err) {
    for (const archivo of nuevos) await eliminarArchivoAlmacenado(archivo);
    throw err;
  }

  const propuesta = filasDePropuesta(await leerFilas(ubicacionDb.id));
  const cambios = cambiosDeEspacio(def, formatearEspacioDesdeFilas(def, publicadas), formatearEspacioDesdeFilas(def, propuesta));
  if (cambios.length === 0) {
    await prisma.contenido_grafico.deleteMany({ where: { id: { in: propuesta.map((f) => f.id) } } });
    await borrarArchivosSinUso([...anterior, ...propuesta]);
    if (anterior.length > 0) {
      await registrarAuditoria(user, { entidad: ENTIDAD, id: def.id, accion: "MODIFICAR", descripcion: `Descartó su edición de "${def.nombre}": quedó como está publicada.` });
    }
    return { message: "La sección quedó igual a como se ve en el portal: no hay cambios para aprobar.", sinCambios: true };
  }

  await borrarArchivosSinUso(anterior);
  await registrarAuditoria(user, {
    entidad: ENTIDAD,
    id: def.id,
    accion: "SOLICITAR_REVISION",
    descripcion: `Envió a aprobación una edición de "${def.nombre}" (${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}).`,
  });
  return { message: `La edición de "${def.nombre}" se envió a aprobación. El portal sigue igual hasta que se apruebe.` };
};

/** Decisión del Admin. `version` es la propuesta que estaba viendo: si el CM guardó otra en el medio, no se decide a ciegas. */
export const revisarPropuesta = async ({ def, filas, user, usuarioLocal, decision, motivo, version }) => {
  const propuesta = filasDePropuesta(filas);
  if (propuesta[0]?.estado !== "PENDIENTE_APROBACION") throw crearError("Esta sección no tiene cambios pendientes de aprobación.", 409);
  if (version && version !== versionDe(propuesta)) {
    throw crearError("El Editor CMS volvió a modificar esta sección. Actualizá la lista y revisá la versión nueva.", 409);
  }
  const ids = propuesta.map((f) => f.id);
  const pendiente = { id: { in: ids }, estado: "PENDIENTE_APROBACION" };
  const aprobar = decision === "APROBAR";
  const publicadas = filasPublicadas(filas);

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.contenido_grafico.updateMany({
      where: pendiente,
      data: aprobar
        ? { estado: "PUBLICADO", activo: true, rejectionReason: null, approvedBy: usuarioLocal.id, approvedAt: new Date() }
        : { estado: "RECHAZADO", rejectionReason: motivo },
    });
    if (count !== ids.length) throw crearError("La sección cambió mientras la revisabas. Actualizá la lista y probá de nuevo.", 409);
    if (aprobar) await tx.contenido_grafico.deleteMany({ where: { id: { in: publicadas.map((f) => f.id) } } });
  });
  if (aprobar) await borrarArchivosSinUso(publicadas);

  await registrarAuditoria(user, {
    entidad: ENTIDAD,
    id: def.id,
    accion: decision,
    descripcion: aprobar ? `Aprobó la edición de "${def.nombre}".` : `Rechazó la edición de "${def.nombre}". Motivo: ${motivo}`,
  });
  return {
    message: aprobar
      ? `Se aprobó la edición de "${def.nombre}": ya se ve en el portal.`
      : `Se rechazó la edición de "${def.nombre}": el portal sigue igual y el motivo se envió al CMS.`,
  };
};

const escribirPapelera = async (fila, papelera) => {
  const { papelera: _anterior, ...metadatos } = parsearMetadatosDescripcion(fila.descripcion);
  await prisma.contenido_grafico.update({
    where: { id: fila.id },
    data: { descripcion: JSON.stringify(papelera ? { ...metadatos, papelera } : metadatos) },
  });
};

/** Manda a la Papelera la edición rechazada (lo publicado sigue igual). */
export const descartarPropuesta = async ({ def, filas, user, dias }) => {
  const propuesta = filasDePropuesta(filas);
  if (propuesta[0]?.estado !== "RECHAZADO") throw crearError("Solo se puede mandar a la Papelera lo que fue rechazado.");
  if (!papeleraDe(propuesta)) {
    await escribirPapelera(propuesta[0], { desde: new Date().toISOString(), por: user?.name || user?.username || "Editor CMS" });
    await registrarAuditoria(user, { entidad: ENTIDAD, id: def.id, accion: "DESCARTAR", descripcion: `Mandó a la Papelera la edición rechazada de "${def.nombre}".` });
  }
  return { message: `La edición rechazada se movió a la Papelera; el portal sigue igual. Se descarta sola en ${dias} días.` };
};

/** Devuelve la edición de la Papelera a Rechazados. */
export const restaurarPropuesta = async ({ def, filas, user }) => {
  const propuesta = filasDePropuesta(filas);
  if (!papeleraDe(propuesta)) throw crearError("Esta sección no tiene una edición en la Papelera.");
  await escribirPapelera(propuesta[0], null);
  await registrarAuditoria(user, { entidad: ENTIDAD, id: def.id, accion: "RESTAURAR", descripcion: `Restauró de la Papelera la edición de "${def.nombre}".` });
  return { message: "Se restauró: volvió a Rechazados." };
};

/** Borra del todo una propuesta (venció en la Papelera). */
export const borrarPropuesta = async (propuesta) => {
  await prisma.contenido_grafico.deleteMany({ where: { id: { in: propuesta.map((f) => f.id) }, estado: "RECHAZADO" } });
  await borrarArchivosSinUso(propuesta);
};
