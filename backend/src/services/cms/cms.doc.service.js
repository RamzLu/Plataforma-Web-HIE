import { crearMetaEditorial } from "../../utils/metaEditorial.utils.js";
import { registrarFalla } from "../../utils/log.utils.js";
import { prisma } from "../../config/prisma.js";
import { supabase } from "../../config/supabase.js";
import { obtenerOCrearUsuarioLocal } from "../../utils/user.utils.js";
import { tieneVersionPublica, conservaVersionPublica, estaVisibleEnPortal, tieneEdicionPendiente, MOTIVO_EDICION_REEMPLAZADA, solicitarEliminacion, limpiarSolicitudEliminacion, nombreParaSolicitud } from "../../utils/eliminacion.utils.js";
import { parsearIdBigInt } from "../../utils/sanitize.utils.js";
import { repararNombreArchivo } from "../../utils/file.utils.js";
import { cambiosParaRevision } from "../../utils/cambios.utils.js";
import { registrarAuditoria, ACCIONES } from "../../utils/auditoria.utils.js";
import { eliminarArchivosReemplazados, refDeArchivo, refDesdeUrl } from "../../utils/archivos.utils.js";
import { resolverSolicitud, resolverRevision, intencionDesdeEstado, decisionDesdeEstado, fuePublico, pideCambioDeEstado, mensajeSinCambios } from "../../utils/flujoEditorial.utils.js";
import { formatearDocumento, formatearVersionPublicada, datosDeArchivo, CATEGORIA_POR_DEFECTO } from "./documentos/formato.js";
import { subirDocumento, BUCKET_DOCUMENTOS } from "./documentos/archivo.js";
import { buscarOCrearCategoria } from "./documentos/categoria.js";
import { cambiosDeTexto, cambiosDeDocumento } from "./documentos/cambios.js";

const metaEditorial = crearMetaEditorial({ entidad: "documento", modelos: { "": "documento" } });

class CmsDocService {
  // Metadatos editoriales (motivo de rechazo, cambios pendientes, editor): ver utils/metaEditorial.utils.js
  obtenerMapaMotivosRechazo() { return metaEditorial.obtenerMapaMotivosRechazo(); }
  guardarMotivoRechazo(id, motivo) { return metaEditorial.guardarMotivoRechazo(id, motivo); }
  limpiarMotivoRechazo(id) { return metaEditorial.limpiarMotivoRechazo(id); }
  obtenerMapaPendingMeta() { return metaEditorial.obtenerMapaPendingMeta(); }
  guardarPendingMeta(id, meta) { return metaEditorial.guardarPendingMeta(id, meta); }
  limpiarPendingMeta(id) { return metaEditorial.limpiarPendingMeta(id); }

  async obtenerDocumentos(esVistaAdmin = false) {
    if (!esVistaAdmin) {
      // Vista pública: documentos con estado PUBLICADO, o snapshots de documentos publicados en revisión
      const [documentosPublicos, pendingMetaMap] = await Promise.all([
        prisma.documento.findMany({
          where: { estado: { in: ["PUBLICADO", "PENDIENTE_APROBACION", "RECHAZADO"] } },
          orderBy: { createdAt: "desc" },
          include: {
            archivo: true,
            categoria_documento: true,
            creador: true,
            editor: true,
          },
        }),
        this.obtenerMapaPendingMeta(),
      ]);

      const lista = [];
      for (const doc of documentosPublicos) {
        if (doc.estado === "PUBLICADO") {
          lista.push(formatearDocumento(doc));
        } else if (doc.estado === "PENDIENTE_APROBACION" || doc.estado === "RECHAZADO") {
          // Edición en revisión o rechazada: el portal sigue mostrando la versión publicada anterior.
          const meta = pendingMetaMap.get(doc.id.toString());
          if (conservaVersionPublica(doc, meta)) {
            lista.push(formatearVersionPublicada(doc, meta));
          }
        }
      }
      // El portal público no necesita saber quién cargó o editó cada documento: no se envían nombres del equipo.
      return lista.map(({ creator, editor, editedBy, ...publico }) => publico);
    }

    // Vista interna de gestión (Admin o CMS)
    const [documentos, motivosMap, pendingMetaMap] = await Promise.all([
      prisma.documento.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          archivo: true,
          categoria_documento: true,
          creador: true,
          editor: true,
        },
      }),
      this.obtenerMapaMotivosRechazo(),
      this.obtenerMapaPendingMeta(),
    ]);

    return documentos.map((doc) => {
      const idStr = doc.id.toString();
      const motivo = motivosMap.get(idStr) || null;
      const pendingMeta = pendingMetaMap.get(idStr) || null;
      return formatearDocumento(doc, motivo, pendingMeta);
    });
  }

  async crearDocumento(data, archivoSubido, user) {
    const { titulo, descripcion, categoria, estado } = data;

    if (!titulo || !archivoSubido) {
      const error = new Error("El título y el archivo son obligatorios.");
      error.statusCode = 400;
      throw error;
    }

    // Regla común (utils/flujoEditorial.utils.js). Sin estado, el CMS de documentos pide publicar.
    const solicitud = resolverSolicitud({
      estadoActual: null,
      intencion: intencionDesdeEstado(estado || "PUBLICADO"),
    });
    const estadoFinal = solicitud.estado;

    const categoriaDb = await buscarOCrearCategoria(categoria || CATEGORIA_POR_DEFECTO);

    const usuarioLocal = await obtenerOCrearUsuarioLocal(user);
    const { fila: archivoDb, url: urlPublica } = await subirDocumento(archivoSubido);

    const nuevoDocumento = await prisma.documento.create({
      data: {
        titulo: titulo.trim(),
        descripcion: descripcion ? descripcion.trim() : null,
        categoriaId: categoriaDb.id,
        archivoId: archivoDb.id,
        createdBy: usuarioLocal.id,
        estado: estadoFinal,
        updatedAt: new Date(),
      },
      include: {
        archivo: true,
        categoria_documento: true,
        creador: true,
      },
    });

    const idStr = nuevoDocumento.id.toString();
    const editorNombre = user?.name || user?.preferred_username || "Editor CMS";

    if (solicitud.meta) {
      await this.guardarPendingMeta(idStr, {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: new Date().toISOString(),
      });
    }

    await registrarAuditoria(user, { entidad: "documento", id: nuevoDocumento.id, accion: ACCIONES.CREAR, descripcion: `Creó el documento "${nuevoDocumento.titulo}".` });
    return {
      message:
        estadoFinal === "PENDIENTE_APROBACION"
          ? "Documento enviado a revisión del administrador para su aprobación."
          : "Documento guardado como borrador con éxito.",
      documento: {
        ...formatearDocumento(nuevoDocumento, null, { editor: editorNombre }),
        fileUrl: urlPublica,
      },
    };
  }

  async actualizarDocumento(id, data, archivoSubido, user) {
    const idBigInt = parsearIdBigInt(id, "ID de documento");
    const idStr = id.toString();
    const { titulo, descripcion, categoria, estado } = data;

    const docExistente = await prisma.documento.findUnique({
      where: { id: idBigInt },
      include: {
        archivo: true,
        categoria_documento: true,
        creador: true,
        editor: true,
      },
    });

    if (!docExistente) {
      const error = new Error("Documento no encontrado.");
      error.statusCode = 404;
      throw error;
    }

    const estadoAnterior = (docExistente.estado || "").toUpperCase();
    const estadoSolicitado = estado ? estado.toUpperCase() : estadoAnterior;

    const editorNombre = user?.name || user?.preferred_username || "Editor CMS";
    const usuarioLocal = user ? await obtenerOCrearUsuarioLocal(user) : null;

    // Preservar snapshot si estaba publicado para no romper la visualización pública mientras se revisa
    const metaMap = await this.obtenerMapaPendingMeta();
    const metaExistente = metaMap.get(idStr) || null;
    // Es o fue público (también una edición rechazada de algo publicado): sus archivos se conservan.
    const provieneDePublicada = fuePublico(estadoAnterior, metaExistente);
    const armarSnapshotPublico = () => ({
      titulo: docExistente.titulo,
      descripcion: docExistente.descripcion || "",
      category: docExistente.categoria_documento?.nombre || CATEGORIA_POR_DEFECTO,
      ...datosDeArchivo(docExistente.archivo),
    });

    // Validación: verificar si hubo cambios antes de procesar archivos o base de datos
    const catAnteriorNombre = docExistente.categoria_documento?.nombre || CATEGORIA_POR_DEFECTO;
    const catNuevaNombre = categoria ? categoria.trim() : catAnteriorNombre;

    const cambiosDoc = cambiosDeTexto(
      {
        titulo: docExistente.titulo,
        descripcion: docExistente.descripcion || "",
        categoria: catAnteriorNombre,
      },
      {
        titulo: titulo !== undefined ? titulo.trim() : docExistente.titulo,
        descripcion: descripcion !== undefined ? (descripcion ? descripcion.trim() : "") : (docExistente.descripcion || ""),
        categoria: catNuevaNombre,
      }
    );
    const estadoCambioDoc = pideCambioDeEstado(estado, { estadoActual: estadoAnterior, meta: metaExistente });

    if (cambiosDoc.length === 0 && !archivoSubido && !estadoCambioDoc) {
      const error = new Error(mensajeSinCambios(estadoAnterior));
      error.statusCode = 400;
      throw error;
    }

    // Regla común (utils/flujoEditorial.utils.js): lo que es o fue público pasa por el administrador
    // (incluido despublicarlo) y el portal sigue mostrando la versión publicada mientras tanto.
    const solicitud = resolverSolicitud({
      estadoActual: estadoAnterior,
      meta: metaExistente,
      intencion: intencionDesdeEstado(estadoSolicitado),
      snapshotActual: armarSnapshotPublico,
    });
    const estadoFinal = solicitud.estado;
    if (solicitud.meta) {
      await this.guardarPendingMeta(idStr, {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await this.limpiarPendingMeta(idStr);
    }
    if (solicitud.limpiarMotivo) {
      await this.limpiarMotivoRechazo(idStr);
    }

    let categoriaId = docExistente.categoriaId;
    if (categoria) {
      categoriaId = (await buscarOCrearCategoria(categoria)).id;
    }

    let archivoId = docExistente.archivoId;
    let oldArchivoIdAEliminar = null;

    if (archivoSubido) {
      const { fila } = await subirDocumento(archivoSubido);
      archivoId = fila.id;

      // Si no proviene de publicada (por ejemplo era un borrador o rechazado), podemos borrar el archivo anterior
      if (!provieneDePublicada && docExistente.archivo) {
        await supabase.storage.from(BUCKET_DOCUMENTOS).remove([docExistente.archivo.nombreArchivo]);
        oldArchivoIdAEliminar = docExistente.archivoId;
      }
    }

    const documentoActualizado = await prisma.documento.update({
      where: { id: idBigInt },
      data: {
        titulo: titulo !== undefined ? titulo.trim() : docExistente.titulo,
        descripcion: descripcion !== undefined ? (descripcion ? descripcion.trim() : null) : docExistente.descripcion,
        categoriaId,
        archivoId,
        estado: estadoFinal,
        updatedBy: usuarioLocal ? usuarioLocal.id : docExistente.updatedBy,
        updatedAt: new Date(),
      },
      include: {
        archivo: true,
        categoria_documento: true,
        creador: true,
        editor: true,
      },
    });

    // Un archivo subido para la edición anterior que nunca se publicó y se reemplaza ahora ya no lo usa nadie.
    if (archivoSubido && provieneDePublicada && solicitud.meta?.snapshotPublico) {
      await eliminarArchivosReemplazados({
        anteriores: [refDeArchivo(docExistente.archivo)],
        vigentes: [refDeArchivo(documentoActualizado.archivo), refDesdeUrl(solicitud.meta.snapshotPublico.fileUrl)],
      });
    }

    if (oldArchivoIdAEliminar) {
      try {
        await prisma.archivo.delete({ where: { id: oldArchivoIdAEliminar } });
      } catch (error) {
        registrarFalla("Archivos", error);
      }
    }

    // Detección automática de cambios para la revisión del Admin
    if (estadoFinal === "PENDIENTE_APROBACION") {
      const nuevosCambios = cambiosDeDocumento(
        {
          titulo: docExistente.titulo,
          descripcion: docExistente.descripcion,
          categoria: docExistente.categoria_documento?.nombre || CATEGORIA_POR_DEFECTO,
          archivo: repararNombreArchivo(docExistente.archivo?.nombreOriginal || ""),
        },
        {
          titulo: documentoActualizado.titulo,
          descripcion: documentoActualizado.descripcion,
          categoria: documentoActualizado.categoria_documento?.nombre || CATEGORIA_POR_DEFECTO,
          archivo: archivoSubido
            ? `${documentoActualizado.archivo?.nombreOriginal || "Archivo"} (nuevo archivo)`
            : documentoActualizado.archivo?.nombreOriginal || "",
        }
      );
      // Los cambios se acumulan contra la versión pública mientras la edición siga viva: si el Admin la rechazó y el CM
      // la vuelve a editar, lo que ya se había modificado (por ejemplo el título) tiene que seguir apareciendo.
      const cambiosPrevios = metaExistente?.cambios || [];
      const metaGuardada = (await this.obtenerMapaPendingMeta()).get(idStr) || {};
      await this.guardarPendingMeta(idStr, {
        ...metaGuardada,
        cambios: cambiosParaRevision({ fuePublicado: provieneDePublicada, estadoAnterior, previos: cambiosPrevios, nuevos: nuevosCambios }),
        // Solo es una "Edición" si lo que se cambia es (o fue) público: un borrador o un rechazado que nunca se
        // publicó llega al Admin como contenido nuevo (misma regla que noticias).
        esActualizacion: provieneDePublicada || Boolean(metaExistente?.esActualizacion),
      });
    }

    await limpiarSolicitudEliminacion("documento", idStr); // editar después de pedir la baja anula el pedido
    await registrarAuditoria(user, { entidad: "documento", id: idStr, accion: ACCIONES.MODIFICAR, descripcion: `Modificó el documento "${documentoActualizado.titulo}".` });
    return {
      message:
        estadoFinal === "PENDIENTE_APROBACION"
          ? "Modificaciones enviadas a revisión del administrador."
          : "Documento actualizado como borrador con éxito.",
      documento: {
        ...formatearDocumento(documentoActualizado, null, { editor: editorNombre }),
        // El portal sigue mostrando la versión publicada mientras la edición está en revisión.
        visibleEnPortal: estaVisibleEnPortal(documentoActualizado, (await this.obtenerMapaPendingMeta()).get(idStr) || null),
      },
    };
  }

  async evaluarDocumento(id, payload, user) {
    const idBigInt = parsearIdBigInt(id, "ID de documento");
    const idStr = id.toString();
    const { estado, rejectionReason } = payload;

    if (!estado) {
      const error = new Error("Indicá si aprobás o rechazás el documento.");
      error.statusCode = 400;
      throw error;
    }

    const existente = await prisma.documento.findUnique({
      where: { id: idBigInt },
      include: {
        archivo: true,
        categoria_documento: true,
        creador: true,
      },
    });

    if (!existente) {
      const error = new Error("Documento no encontrado.");
      error.statusCode = 404;
      throw error;
    }

    // Regla común (utils/flujoEditorial.utils.js): solo lo pendiente; aprobar aplica lo pedido
    // (publicar o despublicar); rechazar exige motivo y conserva la versión publicada si la había.
    const pendingMeta = (await this.obtenerMapaPendingMeta()).get(idStr) || null;
    const revision = resolverRevision({
      estadoActual: existente.estado,
      meta: pendingMeta,
      decision: decisionDesdeEstado(estado),
      motivo: rejectionReason,
    });
    const nuevoEstado = revision.estado;
    const motivoGuardado = revision.motivo;

    if (revision.motivo) {
      await this.guardarMotivoRechazo(idStr, revision.motivo);
    } else {
      await this.limpiarMotivoRechazo(idStr);
    }
    if (revision.meta === null) {
      await this.limpiarPendingMeta(idStr);
    }

    const actualizado = await prisma.documento.update({
      where: { id: idBigInt },
      data: {
        estado: nuevoEstado,
        // Revisar no es editar: se conserva la última edición del CM (si no, el documento figuraría como
        // editado por el Admin solo por haberlo aprobado o rechazado).
        updatedAt: existente.updatedAt,
        updatedBy: existente.updatedBy ?? null,
      },
      include: {
        archivo: true,
        categoria_documento: true,
        creador: true,
        editor: true,
      },
    });

    // Aprobada la edición, el archivo de la versión pública anterior que ya no se usa se borra.
    if (nuevoEstado !== "RECHAZADO" && pendingMeta?.snapshotPublico) {
      await eliminarArchivosReemplazados({
        anteriores: [refDesdeUrl(pendingMeta.snapshotPublico.fileUrl)],
        vigentes: [refDeArchivo(actualizado.archivo)],
      });
    }

    // Registrar auditoría
    await registrarAuditoria(user, {
      entidad: "documento",
      id: idStr,
      accion: nuevoEstado === "RECHAZADO" ? ACCIONES.RECHAZAR : ACCIONES.APROBAR,
      descripcion: nuevoEstado === "RECHAZADO" ? `Documento "${existente.titulo}" rechazado. Motivo: ${motivoGuardado}` : `Documento "${existente.titulo}" aprobado (estado resultante: ${nuevoEstado}).`,
    });

    return {
      message:
        nuevoEstado === "RECHAZADO"
          ? "Documento rechazado con éxito."
          : nuevoEstado === "BORRADOR"
          ? "Solicitud aprobada: el documento se retiró del portal y quedó como borrador."
          : "Documento aprobado y publicado con éxito.",
      documento: formatearDocumento(actualizado, motivoGuardado),
    };
  }

  async eliminarDocumento(id, { user = null, forzar = false } = {}) {
    const idBigInt = parsearIdBigInt(id, "ID de documento");
    const idStr = id.toString();

    const doc = await prisma.documento.findUnique({
      where: { id: idBigInt },
      include: { archivo: true },
    });

    if (!doc) {
      const error = new Error("Documento no encontrado.");
      error.statusCode = 404;
      throw error;
    }

    // Si está visible en el portal, el CM no lo borra: queda una solicitud para el administrador.
    const pendingMetaElim = (await this.obtenerMapaPendingMeta()).get(idStr) || null;
    if (!forzar && tieneVersionPublica(doc, pendingMetaElim)) {
      // Si había una edición pendiente, queda reemplazada por este pedido (gana la última acción del CM).
      const reemplazaEdicion = tieneEdicionPendiente(doc, pendingMetaElim);
      if (reemplazaEdicion) {
        await prisma.documento.update({ where: { id: idBigInt }, data: { estado: "RECHAZADO", updatedAt: doc.updatedAt, updatedBy: doc.updatedBy ?? null } });
        await this.guardarMotivoRechazo(idStr, MOTIVO_EDICION_REEMPLAZADA);
      }
      return solicitarEliminacion({ entidad: "documento", id: idStr, titulo: nombreParaSolicitud(doc, pendingMetaElim, doc.titulo), user, reemplazaEdicion, programado: String(doc.estado || "").toUpperCase() === "PROGRAMADO" });
    }
    await limpiarSolicitudEliminacion("documento", idStr);

    await this.limpiarPendingMeta(idStr);
    await this.limpiarMotivoRechazo(idStr);

    if (doc.archivo) {
      await supabase.storage.from("documentos").remove([doc.archivo.nombreArchivo]);
    }

    await prisma.documento.delete({ where: { id: idBigInt } });

    if (doc.archivoId) {
      try {
        await prisma.archivo.delete({ where: { id: doc.archivoId } });
      } catch (error) {
        registrarFalla("Archivos", error);
      }
    }

    // El archivo de la versión publicada, si tenía una edición con otro archivo.
    await eliminarArchivosReemplazados({ anteriores: [refDesdeUrl(pendingMetaElim?.snapshotPublico?.fileUrl)] });

    await registrarAuditoria(user, { entidad: "documento", id: idStr, accion: ACCIONES.ELIMINAR, descripcion: `Eliminó el documento "${doc.titulo}".` });
    return { message: "Documento eliminado con éxito" };
  }
}

export default new CmsDocService();
