import { crearMetaEditorial } from "../../utils/metaEditorial.utils.js";
import { tieneVersionPublica, tieneEdicionPendiente, conservaVersionPublica, MOTIVO_EDICION_REEMPLAZADA, solicitarEliminacion, limpiarSolicitudEliminacion, nombreParaSolicitud } from "../../utils/eliminacion.utils.js";
import { prisma } from "../../config/prisma.js";
import { sanitizarUrlLectura, parsearIdBigInt, esVerdadero } from "../../utils/sanitize.utils.js";
import { cambiosParaRevision } from "../../utils/cambios.utils.js";
import { registrarAuditoria, ACCIONES } from "../../utils/auditoria.utils.js";
import { eliminarArchivosReemplazados, refDesdeUrl } from "../../utils/archivos.utils.js";
import { obtenerOCrearUsuarioLocal, nombreDeUsuario } from "../../utils/user.utils.js";
import { resolverNombreEditor } from "../../utils/editor.utils.js";
import { parsearFecha } from "../../utils/fechas.utils.js";
import { formatearCapacitacion, esPedidoSinVersionPublica } from "./capacitaciones/formato.js";
import {
  separarArchivos,
  subirBanner,
  clasificarMaterial,
  subirMaterial,
  archivosDeCapacitacion,
} from "./capacitaciones/archivos.js";
import {
  normalizarUrlOpcional,
  fechaEditada,
  leerContenido,
  videoFinalDe,
  armarContenidoNuevo,
  armarContenidoEditado,
} from "./capacitaciones/datos.js";
import { cambiosDeCapacitacion } from "./capacitaciones/cambios.js";
import { resolverSolicitud, resolverRevision, intencionDesdeEstado, decisionDesdeEstado, fuePublico, pideCambioDeEstado, mensajeSinCambios } from "../../utils/flujoEditorial.utils.js";

const metaEditorial = crearMetaEditorial({ entidad: "capacitación", modelos: { "": "capacitacion" } });

const INCLUIR = { archivo: true, creador: true, editor: true };

// El portal recibe solo lo que muestra: ni nombres del equipo ni datos del flujo editorial.
const CAMPOS_PUBLICOS = [
  "id", "titulo", "descripcion", "contenido", "temario", "modalidad", "tipoRecurso", "fechaInicio", "fechaFin", "horario",
  "ubicacion", "disertantes", "videoUrl", "archivoTipo", "archivoNombre", "archivoTamano", "archivoUrl", "bannerUrl", "imagenUrl",
];

class CmsCapacitacionService {
  // Metadatos editoriales (motivo de rechazo y cambios pendientes): ver utils/metaEditorial.utils.js
  obtenerMapaMotivosRechazo() { return metaEditorial.obtenerMapaMotivosRechazo(); }
  guardarMotivoRechazo(id, motivo) { return metaEditorial.guardarMotivoRechazo(id, motivo); }
  limpiarMotivoRechazo(id) { return metaEditorial.limpiarMotivoRechazo(id); }
  obtenerMapaPendingMeta() { return metaEditorial.obtenerMapaPendingMeta(); }
  guardarPendingMeta(id, meta) { return metaEditorial.guardarPendingMeta(id, meta); }
  limpiarPendingMeta(id) { return metaEditorial.limpiarPendingMeta(id); }


  // Versión pública de una capacitación, tal como se guarda para que el portal la siga mostrando
  // mientras hay una edición en revisión.
  _armarSnapshotPublico(c) {
    return {
      titulo: c.titulo,
      descripcion: c.descripcion,
      contenido: c.contenido,
      imagenId: c.imagenId,
      videoUrl: c.videoUrl,
      enlaceUrl: c.enlaceUrl,
      fechaInicio: c.fechaInicio,
      fechaFin: c.fechaFin,
      archivo: c.archivo,
    };
  }

  async obtenerCapacitaciones() {
    const [capacitaciones, motivosMap, pendingMetaMap, auditorias] = await Promise.all([
      prisma.capacitacion.findMany({ orderBy: { createdAt: "desc" }, include: INCLUIR }),
      this.obtenerMapaMotivosRechazo(),
      this.obtenerMapaPendingMeta(),
      prisma.auditoria
        .findMany({
          where: { entidad: "capacitacion", accion: { in: [ACCIONES.CREAR, ACCIONES.MODIFICAR] } },
          include: { usuario: true },
          orderBy: { fechaHora: "desc" },
        })
        .catch(() => []),
    ]);

    // Quién la cargó y quién la modificó por última vez, para los registros que no guardaron el usuario.
    const creadorMap = new Map();
    const editorMap = new Map();
    for (const aud of auditorias) {
      if (!aud.usuario) continue;
      if (aud.accion === ACCIONES.CREAR) creadorMap.set(aud.entidadId, nombreDeUsuario(aud.usuario));
      else if (!editorMap.has(aud.entidadId)) editorMap.set(aud.entidadId, nombreDeUsuario(aud.usuario));
    }

    return capacitaciones.map((c) => {
      const idStr = c.id.toString();
      c.creadorNombre = creadorMap.get(idStr) || null;
      c.editorNombre = editorMap.get(idStr) || null;
      return formatearCapacitacion(c, motivosMap.get(idStr), pendingMetaMap.get(idStr));
    });
  }

  async obtenerCapacitacionesPublicas() {
    const [capacitaciones, pendingMetaMap] = await Promise.all([
      prisma.capacitacion.findMany({
        where: {
          activo: true,
          estado: { in: ["PUBLICADO", "APROBADO", "PENDIENTE_APROBACION", "RECHAZADO"] },
        },
        orderBy: { createdAt: "desc" },
        include: {
          archivo: true,
        },
      }),
      this.obtenerMapaPendingMeta(),
    ]);

    const resultado = [];
    for (const c of capacitaciones) {
      const pMeta = pendingMetaMap.get(c.id.toString()) || null;
      if (c.estado === "PUBLICADO" || c.estado === "APROBADO" || esPedidoSinVersionPublica(c, pMeta)) {
        resultado.push(formatearCapacitacion(c, null, null));
      } else if (conservaVersionPublica(c, pMeta)) {
        // Edición en revisión o rechazada: el portal sigue mostrando la versión publicada anterior.
        const snap = pMeta.snapshotPublico;
        resultado.push(
          formatearCapacitacion(
            {
              ...c,
              ...snap,
              estado: "PUBLICADO",
              fechaInicio: snap.fechaInicio ? new Date(snap.fechaInicio) : null,
              fechaFin: snap.fechaFin ? new Date(snap.fechaFin) : null,
            },
            null,
            null
          )
        );
      }
    }
    return resultado.map((item) => Object.fromEntries(CAMPOS_PUBLICOS.map((campo) => [campo, item[campo]])));
  }

  async crearCapacitacion(data, files, user = null) {
    if (!data.titulo || !data.titulo.trim()) {
      const error = new Error("El título de la capacitación es obligatorio.");
      error.statusCode = 400;
      throw error;
    }

    const editorNombre = await resolverNombreEditor(user);
    const usuarioLocal = user ? await obtenerOCrearUsuarioLocal(user) : null;
    const { banner: bannerFile, material: materialFile } = separarArchivos(files);

    let imagenId = null;
    const bannerEntrante = data.bannerUrl !== undefined ? data.bannerUrl : data.imagenUrl;
    let bannerUrl = bannerEntrante !== undefined ? normalizarUrlOpcional(bannerEntrante, "URL de banner") : "";
    let bannerNombre = data.bannerNombre || "";
    if (bannerFile) ({ imagenId, bannerUrl, bannerNombre } = await subirBanner(bannerFile));

    let archivoTipo = data.archivoTipo || "";
    let videoUrl = normalizarUrlOpcional(data.videoUrl, "URL de video");
    let archivoUrl = normalizarUrlOpcional(data.archivoUrl, "URL de archivo");
    const enlaceUrl = normalizarUrlOpcional(data.enlaceUrl, "URL de enlace") || null;
    let archivoNombre = data.archivoNombre || "";
    let archivoTamano = data.archivoTamano || "";

    if (materialFile) {
      const clasificacion = clasificarMaterial(materialFile);
      archivoTipo = clasificacion.tipo ?? archivoTipo;
      ({ archivoUrl, archivoNombre, archivoTamano } = await subirMaterial(materialFile, clasificacion, archivoTipo));
      if (clasificacion.esVideo) videoUrl = archivoUrl;
    }

    // Regla común (utils/flujoEditorial.utils.js). Sin estado, el CMS pide publicar.
    const solicitud = resolverSolicitud({
      estadoActual: null,
      intencion: intencionDesdeEstado(data.estado || "PUBLICADO"),
    });

    const videoFinal = videoFinalDe(videoUrl, archivoTipo, archivoUrl);
    const contenido = armarContenidoNuevo({
      data,
      archivoTipo,
      archivoNombre,
      archivoTamano,
      archivoUrl,
      videoUrl: videoFinal,
      bannerUrl,
      bannerNombre,
    });

    const nueva = await prisma.capacitacion.create({
      data: {
        titulo: data.titulo.trim(),
        descripcion: data.descripcion ? data.descripcion.trim() : null,
        contenido: JSON.stringify(contenido),
        imagenId,
        videoUrl: videoFinal,
        enlaceUrl,
        fechaInicio: parsearFecha(data.fechaInicio),
        fechaFin: parsearFecha(data.fechaFin),
        estado: solicitud.estado,
        activo: data.activo !== undefined ? esVerdadero(data.activo) : true,
        createdBy: usuarioLocal?.id ?? null,
        updatedAt: new Date(),
      },
      include: INCLUIR,
    });

    let pendingMeta = null;
    if (solicitud.meta) {
      pendingMeta = {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: new Date().toISOString(),
      };
      await this.guardarPendingMeta(nueva.id.toString(), pendingMeta);
    }

    await registrarAuditoria(user, { entidad: "capacitacion", id: nueva.id, accion: ACCIONES.CREAR, descripcion: `Creó la capacitación "${nueva.titulo}".` });
    return {
      message: solicitud.meta
        ? "Capacitación enviada a revisión del administrador para su aprobación."
        : "Capacitación creada con éxito.",
      capacitacion: formatearCapacitacion(nueva, null, pendingMeta),
    };
  }

  async actualizarCapacitacion(id, data, files, user = null) {
    const idBigInt = parsearIdBigInt(id, "ID de capacitación");
    const existing = await prisma.capacitacion.findUnique({
      where: { id: idBigInt },
      include: { archivo: true },
    });

    if (!existing) {
      const error = new Error("La capacitación solicitada no existe.");
      error.statusCode = 404;
      throw error;
    }

    const editorNombre = await resolverNombreEditor(user);
    const usuarioLocal = user ? await obtenerOCrearUsuarioLocal(user) : null;
    const extra = leerContenido(existing.contenido);
    const { banner: bannerFile, material: materialFile } = separarArchivos(files);

    // Banner
    let imagenId = existing.imagenId;
    let bannerUrl = sanitizarUrlLectura(extra.bannerUrl || extra.imagenUrl || "", "");
    if (data.bannerUrl !== undefined) {
      bannerUrl = normalizarUrlOpcional(data.bannerUrl, "URL de banner");
    }
    let bannerNombre = extra.bannerNombre || existing.archivo?.nombreOriginal || "";
    if (esVerdadero(data.eliminarBanner)) {
      imagenId = null;
      bannerUrl = "";
      bannerNombre = "";
    }
    if (bannerFile) ({ imagenId, bannerUrl, bannerNombre } = await subirBanner(bannerFile));

    // Material y video
    let archivoTipo = data.archivoTipo !== undefined ? data.archivoTipo : extra.archivoTipo || "";
    let archivoUrl =
      data.archivoUrl !== undefined
        ? normalizarUrlOpcional(data.archivoUrl, "URL de archivo")
        : sanitizarUrlLectura(extra.archivoUrl || "", "");
    let archivoNombre = data.archivoNombre !== undefined ? data.archivoNombre : extra.archivoNombre || "";
    let archivoTamano = data.archivoTamano !== undefined ? data.archivoTamano : extra.archivoTamano || "";
    if (esVerdadero(data.eliminarArchivo)) {
      archivoTipo = "";
      archivoUrl = "";
      archivoNombre = "";
      archivoTamano = "";
    }

    const videoExistente =
      existing.videoUrl && !existing.videoUrl.startsWith("blob:") ? sanitizarUrlLectura(existing.videoUrl, "") : "";
    let videoUrl = data.videoUrl !== undefined ? normalizarUrlOpcional(data.videoUrl, "URL de video") : videoExistente;
    const enlaceUrl =
      data.enlaceUrl !== undefined
        ? normalizarUrlOpcional(data.enlaceUrl, "URL de enlace") || null
        : sanitizarUrlLectura(existing.enlaceUrl, null) || null;

    if (materialFile) {
      const clasificacion = clasificarMaterial(materialFile);
      if (clasificacion.tipo) archivoTipo = clasificacion.tipo;
      ({ archivoUrl, archivoNombre, archivoTamano } = await subirMaterial(materialFile, clasificacion, archivoTipo));
      if (clasificacion.esVideo) videoUrl = archivoUrl;
    }
    // Si el material ya no es un video, el video que se había subido deja de valer. Un enlace (YouTube, Vimeo) se
    // conserva: puede ir junto con un documento o una infografía.
    if (archivoTipo !== "video" && (archivoTipo || esVerdadero(data.eliminarArchivo)) && refDesdeUrl(videoUrl)) videoUrl = "";

    const fechaInicio = fechaEditada(data.fechaInicio, existing.fechaInicio);
    const fechaFin = fechaEditada(data.fechaFin, existing.fechaFin);

    const videoFinal = videoFinalDe(videoUrl, archivoTipo, archivoUrl);
    const contenido = armarContenidoEditado({
      data,
      extra,
      archivoTipo,
      archivoNombre,
      archivoTamano,
      archivoUrl,
      videoUrl: videoFinal,
      bannerUrl,
      bannerNombre,
    });

    const idStr = id.toString();
    const estadoAnterior = (existing.estado || "").toUpperCase();
    const metaExistente = (await this.obtenerMapaPendingMeta()).get(idStr) || null;
    // Es o fue público (también una edición rechazada de algo publicado).
    const provieneDePublicada = fuePublico(estadoAnterior, metaExistente);

    // Validación: verificar si hubo cambios reales antes de actualizar la capacitación
    const cambiosCap = cambiosDeCapacitacion(existing, extra, {
      titulo: data.titulo !== undefined ? data.titulo.trim() : existing.titulo || "",
      descripcion:
        data.descripcion !== undefined ? (data.descripcion ? data.descripcion.trim() : "") : existing.descripcion || "",
      contenido,
      fechaInicio,
      fechaFin,
      videoUrl: videoFinal,
      enlaceUrl,
      bannerNombre,
      archivoNombre,
    });

    const bannerModificado = Boolean(bannerFile || esVerdadero(data.eliminarBanner));
    const archivoModificado = Boolean(materialFile || esVerdadero(data.eliminarArchivo));
    const estadoModificado = pideCambioDeEstado(data.estado, { estadoActual: estadoAnterior, meta: metaExistente });

    if (cambiosCap.length === 0 && !bannerModificado && !archivoModificado && !estadoModificado) {
      const error = new Error(mensajeSinCambios(estadoAnterior));
      error.statusCode = 400;
      throw error;
    }

    // Regla común (utils/flujoEditorial.utils.js): lo que es o fue público pasa por el administrador
    // (incluido despublicarlo o archivarlo) y el portal sigue mostrando la versión publicada mientras tanto.
    // Sin estado: lo archivado o en borrador se mantiene y el resto pide publicar.
    const estadoPedido = data.estado
      ? data.estado
      : ["ARCHIVADO", "BORRADOR"].includes(estadoAnterior)
      ? estadoAnterior
      : "PUBLICADO";
    const solicitud = resolverSolicitud({
      estadoActual: estadoAnterior,
      meta: metaExistente,
      intencion: intencionDesdeEstado(estadoPedido),
      snapshotActual: () => this._armarSnapshotPublico(existing),
      hayCambios: cambiosCap.length > 0 || bannerModificado || archivoModificado,
    });
    const estadoNormalizado = solicitud.estado;
    const targetEstado = solicitud.meta?.targetEstado || null;
    const activoFinal =
      estadoNormalizado === "ARCHIVADO"
        ? false
        : data.activo !== undefined
        ? esVerdadero(data.activo)
        : existing.activo;

    if (solicitud.sinCambios) {
      // Pidió el mismo estado que ya tiene, sin tocar el contenido: no se genera una revisión.
    } else if (solicitud.meta) {
      await this.guardarPendingMeta(idStr, {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: new Date().toISOString(),
        cambios: cambiosParaRevision({ fuePublicado: provieneDePublicada, estadoAnterior: existing.estado, previos: metaExistente?.cambios || [], nuevos: cambiosCap }),
        esActualizacion: provieneDePublicada || Boolean(metaExistente?.esActualizacion),
      });
    } else {
      await this.limpiarPendingMeta(idStr);
    }
    if (solicitud.limpiarMotivo) {
      await this.limpiarMotivoRechazo(idStr);
    }

    const updated = await prisma.capacitacion.update({
      where: { id: idBigInt },
      data: {
        titulo: data.titulo ? data.titulo.trim() : existing.titulo,
        descripcion: data.descripcion !== undefined ? (data.descripcion ? data.descripcion.trim() : null) : existing.descripcion,
        contenido: JSON.stringify(contenido),
        imagenId,
        videoUrl: videoFinal,
        enlaceUrl,
        fechaInicio,
        fechaFin,
        estado: estadoNormalizado,
        activo: activoFinal,
        updatedBy: usuarioLocal ? usuarioLocal.id : existing.updatedBy,
        updatedAt: new Date(),
      },
      include: INCLUIR,
    });

    const pendingMetaActual = (await this.obtenerMapaPendingMeta()).get(idStr) || null;
    const motivoActual = (await this.obtenerMapaMotivosRechazo()).get(idStr) || null;

    // Los archivos que se reemplazaron o quitaron se borran, salvo los que usa la versión que sigue en el portal.
    await eliminarArchivosReemplazados({
      anteriores: archivosDeCapacitacion(existing),
      vigentes: [...archivosDeCapacitacion(updated), ...archivosDeCapacitacion(pendingMetaActual?.snapshotPublico || {})],
    });

    await limpiarSolicitudEliminacion("capacitacion", idStr); // editar después de pedir la baja anula el pedido (o su rechazo)
    await registrarAuditoria(user, { entidad: "capacitacion", id: updated.id, accion: ACCIONES.MODIFICAR, descripcion: `Modificó la capacitación "${updated.titulo}".` });
    return {
      message:
        estadoNormalizado === "PENDIENTE_APROBACION" && targetEstado === "ARCHIVADO"
          ? "Solicitud de archivado enviada a revisión del administrador."
          : estadoNormalizado === "PENDIENTE_APROBACION" && targetEstado === "BORRADOR"
          ? "Solicitud para retirar la capacitación del portal enviada a revisión del administrador."
          : estadoNormalizado === "PENDIENTE_APROBACION"
          ? "Modificaciones enviadas a revisión del administrador."
          : "Capacitación actualizada con éxito.",
      capacitacion: formatearCapacitacion(updated, motivoActual, pendingMetaActual),
    };
  }

  /**
   * Revisión del administrador (PATCH /capacitaciones/:id/revision).
   * Regla común (utils/flujoEditorial.utils.js): solo lo pendiente; aprobar aplica lo pedido (publicar,
   * despublicar o archivar); rechazar exige motivo y conserva la versión publicada si la había.
   * @param decision "APROBAR" | "RECHAZAR"
   */
  async revisar(id, { decision, motivo = null } = {}, user = null) {
    const idBigInt = parsearIdBigInt(id, "ID de capacitación");
    const idStr = id.toString();

    const existing = await prisma.capacitacion.findUnique({
      where: { id: idBigInt },
      include: { archivo: true },
    });

    if (!existing) {
      const error = new Error("Capacitación no encontrada.");
      error.statusCode = 404;
      throw error;
    }

    const metaExistente = (await this.obtenerMapaPendingMeta()).get(idStr) || null;

    const revision = resolverRevision({
      estadoActual: existing.estado,
      meta: metaExistente,
      decision: decisionDesdeEstado(decision),
      motivo,
    });
    const finalEstado = revision.estado;
    const finalActivo = revision.activo !== undefined ? revision.activo : existing.activo;

    if (finalEstado === "RECHAZADO") {
      await this.guardarMotivoRechazo(idStr, revision.motivo);
      // Si era una edición de algo ya publicado se conservan los metadatos (y la versión pública anterior).
      if (revision.meta === null) await this.limpiarPendingMeta(idStr);
    } else {
      // Aprobada la edición, los archivos de la versión pública anterior que ya no se usan se borran.
      if (metaExistente?.snapshotPublico) {
        await eliminarArchivosReemplazados({
          anteriores: archivosDeCapacitacion(metaExistente.snapshotPublico),
          vigentes: archivosDeCapacitacion(existing),
        });
      }
      await this.limpiarPendingMeta(idStr);
      await this.limpiarMotivoRechazo(idStr);
    }

    const updated = await prisma.capacitacion.update({
      where: { id: idBigInt },
      data: {
        estado: finalEstado,
        activo: finalActivo,
        // La revisión no es una edición del contenido: se conserva la fecha y el autor de la última modificación.
        updatedAt: existing.updatedAt,
        updatedBy: existing.updatedBy ?? null,
      },
      include: INCLUIR,
    });

    const pendingMetaActual = (await this.obtenerMapaPendingMeta()).get(idStr) || null;
    const motivoActual = (await this.obtenerMapaMotivosRechazo()).get(idStr) || null;

    await registrarAuditoria(user, {
      entidad: "capacitacion",
      id: idStr,
      accion: finalEstado === "RECHAZADO" ? ACCIONES.RECHAZAR : finalEstado === "ARCHIVADO" ? ACCIONES.ARCHIVAR : ACCIONES.APROBAR,
      descripcion:
        finalEstado === "RECHAZADO"
          ? `Capacitación "${updated.titulo}" rechazada. Motivo: ${revision.motivo}`
          : `Capacitación "${updated.titulo}" aprobada (estado resultante: ${finalEstado}).`,
    });
    return {
      message: finalEstado === "RECHAZADO" ? "Capacitación rechazada." : "Se aprobó la solicitud.",
      capacitacion: formatearCapacitacion(updated, motivoActual, pendingMetaActual),
    };
  }

  async eliminarCapacitacion(id, { user = null, forzar = false } = {}) {
    const idBigInt = parsearIdBigInt(id, "ID de capacitación");
    const existing = await prisma.capacitacion.findUnique({
      where: { id: idBigInt },
      include: { archivo: true },
    });

    if (!existing) {
      const error = new Error("Capacitación no encontrada.");
      error.statusCode = 404;
      throw error;
    }

    // Si está visible en el portal, el CM no lo borra: queda una solicitud para el administrador.
    const pendingMetaElim = (await this.obtenerMapaPendingMeta()).get(id.toString()) || null;
    if (!forzar && tieneVersionPublica(existing, pendingMetaElim)) {
      // Si había una edición pendiente, queda reemplazada por este pedido (gana la última acción del CM).
      const reemplazaEdicion = tieneEdicionPendiente(existing, pendingMetaElim);
      if (reemplazaEdicion) {
        await prisma.capacitacion.update({ where: { id: idBigInt }, data: { estado: "RECHAZADO", updatedAt: existing.updatedAt, updatedBy: existing.updatedBy ?? null } });
        await this.guardarMotivoRechazo(id.toString(), MOTIVO_EDICION_REEMPLAZADA);
      }
      return solicitarEliminacion({ entidad: "capacitacion", id: id.toString(), titulo: nombreParaSolicitud(existing, pendingMetaElim, existing.titulo), user, reemplazaEdicion, programado: String(existing.estado || "").toUpperCase() === "PROGRAMADO" });
    }
    await limpiarSolicitudEliminacion("capacitacion", id.toString());

    await prisma.capacitacion.delete({
      where: { id: idBigInt },
    });

    // Banner, material y video subidos: los del registro y los de la versión publicada que se guardaba.
    await eliminarArchivosReemplazados({
      anteriores: [...archivosDeCapacitacion(existing), ...archivosDeCapacitacion(pendingMetaElim?.snapshotPublico || {})],
    });

    await registrarAuditoria(user, { entidad: "capacitacion", id, accion: ACCIONES.ELIMINAR, descripcion: `Eliminó la capacitación "${existing.titulo}".` });
    return {
      message: "Capacitación eliminada con éxito.",
      id: id.toString(),
    };
  }

}

export default new CmsCapacitacionService();
