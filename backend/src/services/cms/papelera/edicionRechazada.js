// Edición rechazada de algo publicado, mandada a la Papelera.
//
// Cuando el Admin rechaza la edición de un contenido publicado, el registro guarda la edición (estado RECHAZADO) y,
// en pendingMeta.snapshotPublico, la versión que sigue viendo el portal. Si el CM manda esa edición a la Papelera
// y pasan 15 días, la edición se descarta: el registro vuelve a ser la versión publicada (con sus archivos) y se
// borran los archivos que se habían subido solo para la edición. Lo publicado nunca se elimina por este camino.
//
// Cada módulo guarda su versión publicada a su manera; acá está, por tipo de contenido, cómo volver a ella.

import { prisma } from "../../../config/prisma.js";
import { escribirColumnaEditorial } from "../../../utils/metaEditorial.utils.js";
import { eliminarArchivosReemplazados, refDeArchivo, refDesdeUrl } from "../../../utils/archivos.utils.js";
import { registrarFalla } from "../../../utils/log.utils.js";
import { buscarOCrearCategoria as categoriaDeDocumento } from "../documentos/categoria.js";
import { CATEGORIA_POR_DEFECTO } from "../documentos/formato.js";
import { buscarOCrearCategoria as categoriaDeNoticia, nombreCategoriaVisible } from "../noticias/categoria.js";
import { resolverArea, asignarArea, quitarAreas } from "../profesionales/area.js";
import { archivosDeResidencia } from "../residencias/archivos.js";
import { archivosDeCapacitacion } from "../capacitaciones/archivos.js";

const comoBigInt = (valor) => (valor == null || valor === "" ? null : BigInt(valor));
const comoFecha = (valor) => (valor ? new Date(valor) : null);
const tiene = (objeto, clave) => Object.prototype.hasOwnProperty.call(objeto, clave);

/** Fila de "archivo" a la que apunta una URL pública de nuestro almacenamiento (o null). */
const archivoDesdeUrl = async (url) => {
  const ref = refDesdeUrl(url);
  if (!ref) return null;
  return prisma.archivo.findFirst({ where: { nombreArchivo: ref.nombre } });
};

/** Campos de texto de la versión publicada que existen en la versión guardada. */
const camposDe = (snapshot, claves) => Object.fromEntries(claves.filter((c) => tiene(snapshot, c)).map((c) => [c, snapshot[c]]));

const VOLVER = {
  async especialidad(id, s, estado) {
    const datos = camposDe(s, ["nombre", "descripcion", "ubicacion", "horarios", "requisitos", "documentacionNecesaria", "informacionDerivacion"]);
    await prisma.especialidad.update({ where: { id }, data: { ...datos, estado } });
  },

  async servicio(id, s, estado) {
    const datos = camposDe(s, ["nombre", "descripcion", "ubicacion", "horarios", "requisitos", "documentacionNecesaria", "informacionDerivacion"]);
    await prisma.servicio.update({ where: { id }, data: { ...datos, estado } });
  },

  async documento(id, s, estado) {
    const actual = await prisma.documento.findUnique({ where: { id }, include: { archivo: true } });
    const categoria = await categoriaDeDocumento(s.category || CATEGORIA_POR_DEFECTO);
    const archivoPublico = (await archivoDesdeUrl(s.fileUrl)) || actual.archivo;
    await prisma.documento.update({
      where: { id },
      data: {
        titulo: s.titulo ?? actual.titulo,
        descripcion: s.descripcion || null,
        categoriaId: categoria.id,
        archivoId: archivoPublico.id,
        estado,
      },
    });
    await eliminarArchivosReemplazados({ anteriores: [refDeArchivo(actual.archivo)], vigentes: [refDeArchivo(archivoPublico)] });
  },

  async noticia(id, s, estado) {
    const actual = await prisma.noticia.findUnique({ where: { id }, include: { noticia_archivo: { include: { archivo: true } } } });
    const categoria = await categoriaDeNoticia(nombreCategoriaVisible(s.category), { sinDistinguirMayusculas: true });
    await prisma.noticia.update({
      where: { id },
      data: { titulo: s.titulo ?? actual.titulo, contenido: s.contenido ?? actual.contenido, categoriaId: categoria.id, estado },
    });

    // Imágenes: vuelven a quedar vinculadas exactamente las de la versión publicada.
    const publicas = [];
    for (const url of s.images || []) {
      const fila = await archivoDesdeUrl(url);
      if (fila) publicas.push(fila);
    }
    const idsPublicos = new Set(publicas.map((a) => a.id.toString()));
    const idsVinculados = new Set(actual.noticia_archivo.map((na) => na.archivoId.toString()));
    for (const na of actual.noticia_archivo) {
      if (!idsPublicos.has(na.archivoId.toString())) {
        await prisma.noticia_archivo.deleteMany({ where: { noticiaId: id, archivoId: na.archivoId } });
      }
    }
    for (const archivo of publicas) {
      if (!idsVinculados.has(archivo.id.toString())) {
        await prisma.noticia_archivo.create({ data: { noticiaId: id, archivoId: archivo.id } });
      }
    }
    await eliminarArchivosReemplazados({
      anteriores: actual.noticia_archivo.map((na) => refDeArchivo(na.archivo)),
      vigentes: publicas.map(refDeArchivo),
    });
  },

  async profesional(id, s, estado) {
    const actual = await prisma.profesional.findUnique({
      where: { id },
      include: { archivo: true, profesional_area: { include: { area: true } } },
    });
    const areaActual = { especialidadId: actual.especialidadId, areaNombre: actual.profesional_area?.[0]?.area?.nombre || null };
    let area = { especialidadId: actual.especialidadId, areaNombre: s.especialidadNombre || areaActual.areaNombre };
    try {
      if (s.especialidadId) {
        area = await resolverArea(s.especialidadId, Boolean(s.esServicioClave), {
          especialidadId: comoBigInt(s.esServicioClave ? null : s.especialidadId),
          areaNombre: s.especialidadNombre,
        });
      }
    } catch (e) {
      // El área de la versión publicada ya no existe o no está publicada: se conserva la especialidad actual.
      registrarFalla("Papelera (área de la versión publicada)", e);
    }
    const foto = s.imagenUrl ? await archivoDesdeUrl(s.imagenUrl) : null;
    await prisma.profesional.update({
      where: { id },
      data: {
        nombre: s.nombre ?? actual.nombre,
        apellido: s.apellido ?? actual.apellido,
        matricula: s.matricula || null,
        cargo: s.cargo || null,
        descripcion: s.descripcion || null,
        especialidadId: area.especialidadId,
        imagenId: foto ? foto.id : s.imagenUrl ? actual.imagenId : null,
        estado,
      },
    });
    await quitarAreas(id);
    await asignarArea(id, area.areaNombre);
    await eliminarArchivosReemplazados({ anteriores: [refDeArchivo(actual.archivo)], vigentes: [refDeArchivo(foto)] });
  },

  async residencia(id, s, estado) {
    const actual = await prisma.residencia.findUnique({ where: { id }, include: { archivo: true } });
    await prisma.residencia.update({
      where: { id },
      data: {
        nombre: s.nombre ?? actual.nombre,
        descripcion: s.descripcion ?? null,
        contenido: s.contenido ?? null,
        imagenId: comoBigInt(s.imagenId),
        convocatoria: s.convocatoria ?? null,
        fechaConvocatoria: comoFecha(s.fechaConvocatoria),
        estado,
      },
    });
    await eliminarArchivosReemplazados({
      anteriores: archivosDeResidencia(actual),
      vigentes: archivosDeResidencia({ archivo: s.archivo, contenido: s.contenido }),
    });
  },

  async capacitacion(id, s, estado) {
    const actual = await prisma.capacitacion.findUnique({ where: { id }, include: { archivo: true } });
    await prisma.capacitacion.update({
      where: { id },
      data: {
        titulo: s.titulo ?? actual.titulo,
        descripcion: s.descripcion ?? null,
        contenido: s.contenido ?? null,
        imagenId: comoBigInt(s.imagenId),
        videoUrl: s.videoUrl ?? null,
        enlaceUrl: s.enlaceUrl ?? null,
        fechaInicio: comoFecha(s.fechaInicio),
        fechaFin: comoFecha(s.fechaFin),
        estado,
      },
    });
    await eliminarArchivosReemplazados({
      anteriores: archivosDeCapacitacion(actual),
      vigentes: archivosDeCapacitacion({ archivo: s.archivo, contenido: s.contenido, videoUrl: s.videoUrl }),
    });
  },
};

/**
 * Descarta la edición rechazada: el registro vuelve a la versión publicada y se limpian el motivo del rechazo
 * y los metadatos de la edición. `meta` es el pendingMeta del registro (con snapshotPublico y previousEstado).
 */
export const volverAVersionPublicada = async (modelo, id, meta) => {
  const volver = VOLVER[modelo];
  if (!volver) throw new Error(`Tipo de contenido no válido: ${modelo}`);
  const snapshot = meta?.snapshotPublico;
  if (!snapshot) throw new Error(`El registro ${modelo} ${id} no tiene una versión publicada guardada.`);
  const estado = ["PUBLICADO", "APROBADO"].includes(meta.previousEstado) ? meta.previousEstado : "PUBLICADO";
  const idBigInt = BigInt(id);

  await volver(idBigInt, snapshot, estado);
  await escribirColumnaEditorial(modelo, idBigInt, "pendingMeta", null);
  await escribirColumnaEditorial(modelo, idBigInt, "rejectionReason", null);
};
