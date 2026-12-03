// Lo que muestra hoy el portal: leerlo y reemplazarlo cuando el Admin aprueba.

import { prisma } from "../../../config/prisma.js";
import { supabase } from "../../../config/supabase.js";
import { generarNombreUnico } from "../../../utils/file.utils.js";
import { registrarFalla } from "../../../utils/log.utils.js";
import { sanitizarUrlLectura } from "../../../utils/sanitize.utils.js";
import { eliminarArchivoAlmacenado, resolverUrlPublicaArchivo } from "../contenidoGrafico/almacenamiento.js";
import { crearError } from "../contenidoGrafico/texto.js";
import { DEFAULT_SEDE_CENTRAL } from "./datos.js";
import { fotosDe, leerRegistros } from "./ediciones.js";

const BUCKET = "autoridades-imagenes";
const UBICACION_SEDE = "seccion-sede-central";
const TIPO_SEDE = "Tarjeta Institucional";

const idTexto = (id) => (id ? id.toString() : null);

const leerMeta = (descripcion) => {
  try {
    return JSON.parse(descripcion) || {};
  } catch {
    return {};
  }
};

const leerFilaSede = (db = prisma) =>
  db.contenido_grafico.findFirst({
    where: { ubicacion_contenido_grafico: { nombre: UBICACION_SEDE }, activo: true },
    include: { archivo: true },
    orderBy: { updatedAt: "desc" },
  });

/** { autoridades, redes, sede }: cada uno con sus datos, su archivoId y su imagenUrl. */
export const leerPublicado = async () => {
  const [autoridades, institucion, filaSede] = await Promise.all([
    prisma.autoridad.findMany({ where: { activo: true }, orderBy: [{ orden: "asc" }, { id: "asc" }], include: { archivo: true } }),
    prisma.informacion_institucional.findFirst({ include: { contacto_institucional: true } }),
    leerFilaSede(),
  ]);
  const enlace = (red) =>
    sanitizarUrlLectura(institucion?.contacto_institucional.find((c) => c.redSocial.toLowerCase() === red)?.enlace, "");
  const meta = leerMeta(filaSede?.descripcion);
  return {
    autoridades: autoridades.map((a) => ({
      registroId: a.id.toString(),
      nombre: a.nombre,
      cargo: a.cargo,
      descripcion: a.descripcion || "",
      orden: a.orden,
      archivoId: idTexto(a.imagenId),
      imagenUrl: resolverUrlPublicaArchivo(a.archivo),
    })),
    redes: { facebook: enlace("facebook"), instagram: enlace("instagram") },
    sede: {
      titulo: filaSede?.titulo || DEFAULT_SEDE_CENTRAL.titulo,
      tagSuperior: meta.tagSuperior || DEFAULT_SEDE_CENTRAL.tagSuperior,
      direccion: meta.direccion || DEFAULT_SEDE_CENTRAL.direccion,
      parrafoDescripcion: meta.parrafoDescripcion || DEFAULT_SEDE_CENTRAL.parrafoDescripcion,
      badgeAtencion: meta.badgeAtencion ?? DEFAULT_SEDE_CENTRAL.badgeAtencion,
      altText: filaSede?.altText || DEFAULT_SEDE_CENTRAL.altText,
      archivoId: idTexto(filaSede?.archivoId),
      imagenUrl: resolverUrlPublicaArchivo(filaSede?.archivo),
    },
  };
};

// ------------------------------------------- Escribir (solo al aprobar, dentro de una transacción)

const archivoBigInt = (archivoId) => (archivoId ? BigInt(archivoId) : null);

/** Crea o actualiza una autoridad. Devuelve su id. */
export const publicarAutoridad = async (tx, registroId, datos, archivoId) => {
  const data = { nombre: datos.nombre, cargo: datos.cargo, descripcion: datos.descripcion || null, imagenId: archivoBigInt(archivoId) };
  if (registroId) {
    await tx.autoridad.update({ where: { id: BigInt(registroId) }, data });
    return registroId;
  }
  const { _max } = await tx.autoridad.aggregate({ _max: { orden: true } });
  const nueva = await tx.autoridad.create({ data: { ...data, activo: true, orden: (_max.orden || 0) + 1 } });
  return nueva.id.toString();
};

export const publicarOrden = async (tx, ids) => {
  for (const [i, id] of ids.entries()) await tx.autoridad.update({ where: { id: BigInt(id) }, data: { orden: i + 1 } });
};

export const publicarRedes = async (tx, datos) => {
  const institucion =
    (await tx.informacion_institucional.findFirst()) ||
    (await tx.informacion_institucional.create({
      data: {
        nombre: "Hospital Interdistrital Evita",
        direccion: DEFAULT_SEDE_CENTRAL.direccion,
        localidad: "Formosa",
        provincia: "Formosa",
        updatedAt: new Date(),
      },
    }));
  const contactos = await tx.contacto_institucional.findMany({ where: { institucionId: institucion.id } });
  for (const redSocial of ["facebook", "instagram"]) {
    const contacto = contactos.find((c) => c.redSocial.toLowerCase() === redSocial);
    if (contacto) await tx.contacto_institucional.update({ where: { id: contacto.id }, data: { enlace: datos[redSocial] } });
    else await tx.contacto_institucional.create({ data: { institucionId: institucion.id, redSocial, enlace: datos[redSocial] } });
  }
};

export const publicarSede = async (tx, datos, archivoId, usuarioId) => {
  const { titulo, altText, ...meta } = datos;
  const data = {
    titulo,
    altText,
    descripcion: JSON.stringify({ ...meta, presetKey: archivoId ? null : "foto-sede" }),
    archivoId: archivoBigInt(archivoId),
    updatedBy: usuarioId,
    updatedAt: new Date(),
    activo: true,
    estado: "PUBLICADO",
  };
  const fila = await leerFilaSede(tx);
  if (fila) {
    await tx.contenido_grafico.update({ where: { id: fila.id }, data });
    return;
  }
  const tipo = await tx.tipo_contenido_grafico.upsert({
    where: { nombre: TIPO_SEDE },
    update: {},
    create: { nombre: TIPO_SEDE, descripcion: "Tarjeta Institucional del Portal", activo: true },
  });
  const ubicacion = await tx.ubicacion_contenido_grafico.upsert({
    where: { nombre: UBICACION_SEDE },
    update: {},
    create: { nombre: UBICACION_SEDE, descripcion: "Sección Sede Central (Acerca de)", activo: true },
  });
  await tx.contenido_grafico.create({
    data: { ...data, orden: 1, pagina: "Acerca de", tipoId: tipo.id, ubicacionId: ubicacion.id, createdBy: usuarioId },
  });
};

// ------------------------------------------- Fotos

/** Sube una foto y devuelve su fila de "archivo". */
export const subirFoto = async (file, prefijo) => {
  const { nombreUnico, extension } = generarNombreUnico(file.originalname, prefijo, file.mimetype);
  const { error } = await supabase.storage.from(BUCKET).upload(nombreUnico, file.buffer, { contentType: file.mimetype, upsert: true });
  if (error) {
    registrarFalla("Institucional (subida de foto)", error);
    throw crearError("No se pudo guardar la foto. Probá de nuevo.", 500);
  }
  return prisma.archivo.create({
    data: {
      nombreOriginal: file.originalname,
      nombreArchivo: nombreUnico,
      ruta: `${BUCKET}/${nombreUnico}`,
      extension,
      mimeType: file.mimetype,
      tamanioBytes: BigInt(file.size),
    },
  });
};

/** Borra las fotos que ya no usa ni el portal ni ninguna edición guardada. */
export const borrarFotosSinUso = async (ids) => {
  const candidatos = [...new Set(ids.filter(Boolean).map(String))];
  if (candidatos.length === 0) return;
  try {
    const enEdicion = new Set([...(await leerRegistros()).values()].flatMap((r) => fotosDe(r.propuesta)));
    for (const id of candidatos) {
      if (enEdicion.has(id)) continue;
      const archivoId = BigInt(id);
      const usos = (await prisma.autoridad.count({ where: { imagenId: archivoId } })) + (await prisma.contenido_grafico.count({ where: { archivoId } }));
      if (usos === 0) await eliminarArchivoAlmacenado(await prisma.archivo.findUnique({ where: { id: archivoId } }));
    }
  } catch (e) {
    registrarFalla("Institucional (limpieza de fotos)", e);
  }
};
