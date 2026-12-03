import { NOMBRE_SERVICIO_CLAVE, borrarAreaSinUso, contarProfesionalesDelArea, renombrarAreaDeServicio } from "./profesionales/area.js";
import { crearMetaEditorial } from "../../utils/metaEditorial.utils.js";
import { prisma } from "../../config/prisma.js";
import { tieneVersionPublica, conservaVersionPublica, estaVisibleEnPortal, tieneEdicionPendiente, MOTIVO_EDICION_REEMPLAZADA, solicitarEliminacion, limpiarSolicitudEliminacion, nombreParaSolicitud, nombreVigente } from "../../utils/eliminacion.utils.js";
import { parsearIdBigInt } from "../../utils/sanitize.utils.js";
import { resolverNombreEditor, resolverEditorVisible } from "../../utils/editor.utils.js";
import { cambiosParaRevision } from "../../utils/cambios.utils.js";
import { registrarAuditoria, ACCIONES } from "../../utils/auditoria.utils.js";
import { resolverSolicitud, resolverRevision, intencionDesdeEstado, decisionDesdeEstado, pideCambioDeEstado, mensajeSinCambios, fuePublico } from "../../utils/flujoEditorial.utils.js";
import { obtenerOCrearUsuarioLocal, nombreDeUsuario } from "../../utils/user.utils.js";
import { formatearEspecialidad } from "./especialidades/formato.js";
import { cambiosDeEspecialidad, requisitosComoTexto } from "./especialidades/cambios.js";

const metaEditorial = crearMetaEditorial({ entidad: "especialidad o servicio", modelos: { esp_: "especialidad", srv_: "servicio" } });

// Especialidades y servicios comparten ruta y lógica, pero viven en tablas distintas.
const modeloDe = (esServicio) => (esServicio ? prisma.servicio : prisma.especialidad);

const nombreComparable = (nombre) =>
  String(nombre || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

class CmsEspecialidadService {
  _metaKey(id, esServicio) {
    return `${esServicio ? "srv" : "esp"}_${id}`;
  }

  // Metadatos editoriales (motivo de rechazo, cambios pendientes, editor): ver utils/metaEditorial.utils.js
  obtenerMapaMotivosRechazo() { return metaEditorial.obtenerMapaMotivosRechazo(); }
  guardarMotivoRechazo(id, esServicio, motivo) { return metaEditorial.guardarMotivoRechazo(this._metaKey(id, esServicio), motivo); }
  limpiarMotivoRechazo(id, esServicio) { return metaEditorial.limpiarMotivoRechazo(this._metaKey(id, esServicio)); }
  obtenerMapaPendingMeta() { return metaEditorial.obtenerMapaPendingMeta(); }
  guardarPendingMeta(id, esServicio, meta) { return metaEditorial.guardarPendingMeta(this._metaKey(id, esServicio), meta); }
  limpiarPendingMeta(id, esServicio) { return metaEditorial.limpiarPendingMeta(this._metaKey(id, esServicio)); }
  obtenerMapaEditorMeta() { return metaEditorial.obtenerMapaEditorMeta(); }
  guardarEditorMeta(id, esServicio, meta) { return metaEditorial.guardarEditorMeta(this._metaKey(id, esServicio), meta); }
  limpiarEditorMeta(id, esServicio) { return metaEditorial.limpiarEditorMeta(this._metaKey(id, esServicio)); }

  /**
   * El nombre no puede repetirse entre las especialidades, ni entre los servicios: no distingue mayúsculas ni acentos
   * ("cirugia general" es "Cirugía General"). También cuenta el nombre publicado de lo que tiene un cambio en revisión.
   */
  async validarNombre(nombre, esServicio, idPropio = null) {
    const texto = String(nombre || "").trim();
    if (!texto) return;
    const [registros, metas] = await Promise.all([
      modeloDe(esServicio).findMany({
        where: idPropio ? { id: { not: idPropio } } : {},
        select: { id: true, nombre: true, estado: true },
      }),
      this.obtenerMapaPendingMeta(),
    ]);
    const buscado = nombreComparable(texto);
    for (const registro of registros) {
      const publicado = nombreVigente(registro, metas.get(this._metaKey(registro.id, esServicio)) || null);
      const repetido = [publicado, registro.nombre].find((n) => nombreComparable(n) === buscado);
      if (repetido) {
        throw Object.assign(new Error(`Ya existe ${esServicio ? "un servicio" : "una especialidad"} con el nombre "${repetido}".`), { statusCode: 400 });
      }
    }
  }

  /** El registro, o null si no existe o es el interno que agrupa a los profesionales de los servicios (no se toca desde el CMS). */
  async buscar(id, esServicio) {
    const registro = await modeloDe(esServicio).findUnique({ where: { id } });
    return !esServicio && registro?.nombre === NOMBRE_SERVICIO_CLAVE ? null : registro;
  }

  async crearEspecialidad(data, user) {
    const esServicio = data.esServicio === true || data.esServicio === "true";
    await this.validarNombre(data.nombre, esServicio);
    const usuarioLocal = user ? await obtenerOCrearUsuarioLocal(user) : null;
    // Regla común (utils/flujoEditorial.utils.js). Sin estado, el CMS pide publicar.
    const solicitud = resolverSolicitud({
      estadoActual: null,
      intencion: intencionDesdeEstado(data.estado || "PUBLICADO"),
    });
    const estadoFinal = solicitud.estado;

    const payload = {
      nombre: data.nombre,
      descripcion: data.descripcion || null,
      ubicacion: data.ubicacion || null,
      horarios: data.horarios || null,
      requisitos: data.requisitos ? requisitosComoTexto(data.requisitos) : "[]",
      documentacionNecesaria: data.documentacionNecesaria || null,
      informacionDerivacion: data.informacionDerivacion || null,
      estado: estadoFinal,
      createdBy: usuarioLocal?.id ?? null,
    };

    const editorNombre = await resolverNombreEditor(user, data.editor || data.editorNombre);

    const nuevoRegistro = await modeloDe(esServicio).create({ data: payload, include: { creador: true, editor: true } });

    const idStr = nuevoRegistro.id.toString();
    const nowIso = new Date().toISOString();

    await this.guardarEditorMeta(idStr, esServicio, {
      editor: editorNombre,
      updatedAt: nowIso,
    });

    if (solicitud.meta) {
      await this.guardarPendingMeta(idStr, esServicio, {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: nowIso,
      });
    }

    await registrarAuditoria(user, { entidad: esServicio ? "servicio" : "especialidad", id: idStr, accion: ACCIONES.CREAR, descripcion: `Creación de ${esServicio ? "servicio" : "especialidad"} "${data.nombre}".` });

    return {
      message: esServicio ? "Servicio creado con éxito" : "Especialidad creada con éxito",
      data: formatearEspecialidad(nuevoRegistro, esServicio, null, {
        editor: editorNombre,
        updatedAt: nowIso,
      }),
    };
  }

  async actualizarEspecialidad(id, data, user) {
    const idBigInt = parsearIdBigInt(id, "ID de especialidad o servicio");
    const esServicio = data.esServicio === true || data.esServicio === "true";
    const idStr = id.toString();

    const existente = await this.buscar(idBigInt, esServicio);

    if (!existente) {
      const error = new Error(esServicio ? "Servicio no encontrado." : "Especialidad no encontrada.");
      error.statusCode = 404;
      throw error;
    }
    if (data.nombre !== undefined) await this.validarNombre(data.nombre, esServicio, idBigInt);
    const usuarioLocal = user ? await obtenerOCrearUsuarioLocal(user) : null;

    const estadoAnterior = (existente.estado || "").toUpperCase();
    // Sin estado: se mantiene archivado lo archivado y todo lo demás pide publicar.
    const estadoSolicitado = data.estado ? data.estado.toUpperCase() : estadoAnterior === "ARCHIVADO" ? "ARCHIVADO" : "PUBLICADO";

    const editorNombre = await resolverNombreEditor(user, data.editor || data.editorNombre);

    const metaMap = await this.obtenerMapaPendingMeta();
    const metaExistente = metaMap.get(this._metaKey(idStr, esServicio)) || null;
    const armarSnapshotPublico = () => ({
      nombre: existente.nombre,
      descripcion: existente.descripcion,
      ubicacion: existente.ubicacion,
      horarios: existente.horarios,
      requisitos: existente.requisitos,
      documentacionNecesaria: existente.documentacionNecesaria,
      informacionDerivacion: existente.informacionDerivacion,
      estado: "PUBLICADO",
    });

    const nowIso = new Date().toISOString();

    // Validación: verificar si hubo cambios antes de modificar la base de datos
    const cambiosEsp = cambiosDeEspecialidad(
      existente,
      {
        nombre: data.nombre !== undefined ? data.nombre : existente.nombre,
        descripcion: data.descripcion !== undefined ? data.descripcion : existente.descripcion,
        ubicacion: data.ubicacion !== undefined ? data.ubicacion : existente.ubicacion,
        horarios: data.horarios !== undefined ? data.horarios : existente.horarios,
        requisitos: data.requisitos !== undefined ? requisitosComoTexto(data.requisitos) : existente.requisitos,
        documentacionNecesaria: data.documentacionNecesaria !== undefined ? data.documentacionNecesaria : existente.documentacionNecesaria,
        informacionDerivacion: data.informacionDerivacion !== undefined ? data.informacionDerivacion : existente.informacionDerivacion,
      }
    );
    const estadoCambioEsp = pideCambioDeEstado(data.estado, { estadoActual: estadoAnterior, meta: metaExistente });

    if (cambiosEsp.length === 0 && !estadoCambioEsp) {
      const error = new Error(mensajeSinCambios(estadoAnterior));
      error.statusCode = 400;
      throw error;
    }

    await this.guardarEditorMeta(idStr, esServicio, {
      editor: editorNombre,
      updatedAt: nowIso,
    });

    // Regla común (utils/flujoEditorial.utils.js): lo que es o fue público pasa por el administrador
    // (incluido despublicarlo o archivarlo) y el portal sigue mostrando la versión publicada mientras tanto.
    const solicitud = resolverSolicitud({
      estadoActual: estadoAnterior,
      meta: metaExistente,
      intencion: intencionDesdeEstado(estadoSolicitado),
      snapshotActual: armarSnapshotPublico,
      hayCambios: cambiosEsp.length > 0,
    });
    const estadoFinal = solicitud.estado;
    if (solicitud.meta) {
      await this.guardarPendingMeta(idStr, esServicio, {
        ...solicitud.meta,
        editor: editorNombre,
        updatedAt: nowIso,
      });
    } else {
      await this.limpiarPendingMeta(idStr, esServicio);
    }
    if (solicitud.limpiarMotivo) {
      await this.limpiarMotivoRechazo(idStr, esServicio);
    }

    const payload = {
      nombre: data.nombre || existente.nombre,
      descripcion: data.descripcion !== undefined ? data.descripcion : existente.descripcion,
      ubicacion: data.ubicacion !== undefined ? data.ubicacion : existente.ubicacion,
      horarios: data.horarios !== undefined ? data.horarios : existente.horarios,
      requisitos: data.requisitos !== undefined ? requisitosComoTexto(data.requisitos) : existente.requisitos,
      documentacionNecesaria:
        data.documentacionNecesaria !== undefined
          ? data.documentacionNecesaria
          : existente.documentacionNecesaria,
      informacionDerivacion:
        data.informacionDerivacion !== undefined
          ? data.informacionDerivacion
          : existente.informacionDerivacion,
      estado: estadoFinal,
      updatedBy: usuarioLocal ? usuarioLocal.id : existente.updatedBy,
    };

    const actualizada = await modeloDe(esServicio).update({ where: { id: idBigInt }, data: payload, include: { creador: true, editor: true } });

    if (esServicio) await renombrarAreaDeServicio(nombreVigente(existente, metaExistente), nombreVigente(actualizada, solicitud.meta));

    // Detección automática de cambios para la revisión del Admin
    if (estadoFinal === "PENDIENTE_APROBACION") {
      const nuevosCambios = cambiosDeEspecialidad(existente, actualizada);
      // Los cambios se acumulan contra la versión pública mientras la edición siga viva: si el Admin la rechazó y el CM
      // la vuelve a editar, lo que ya se había modificado (por ejemplo el título) tiene que seguir apareciendo.
      const cambiosPrevios = metaExistente?.cambios || [];
      const metaGuardada =
        (await this.obtenerMapaPendingMeta()).get(this._metaKey(idStr, esServicio)) || {};
      // Es una "Edición" solo si estaba (o había estado) publicada.
      const provieneDePublicada = fuePublico(estadoAnterior, metaExistente);
      await this.guardarPendingMeta(idStr, esServicio, {
        ...metaGuardada,
        cambios: cambiosParaRevision({ fuePublicado: provieneDePublicada, estadoAnterior, previos: cambiosPrevios, nuevos: nuevosCambios }),
        esActualizacion: provieneDePublicada || Boolean(metaExistente?.esActualizacion),
      });
    }

    await registrarAuditoria(user, { entidad: esServicio ? "servicio" : "especialidad", id: idStr, accion: ACCIONES.MODIFICAR, descripcion: `Actualización de ${esServicio ? "servicio" : "especialidad"} "${actualizada.nombre}".` });

    await limpiarSolicitudEliminacion(esServicio ? "servicio" : "especialidad", idStr); // editar después de pedir la baja anula el pedido
    return {
      message: esServicio ? "Servicio actualizado con éxito" : "Especialidad actualizada con éxito",
      data: {
        ...formatearEspecialidad(actualizada, esServicio, null, { editor: editorNombre, updatedAt: nowIso }),
        // El portal sigue mostrando la versión publicada mientras la edición está en revisión.
        visibleEnPortal: estaVisibleEnPortal(actualizada, (await this.obtenerMapaPendingMeta()).get(this._metaKey(idStr, esServicio)) || null),
      },
    };
  }

  async evaluarEspecialidad(id, payload, user) {
    const idBigInt = parsearIdBigInt(id, "ID de especialidad o servicio");
    const esServicio =
      payload.isServicio === true ||
      payload.isServicio === "true" ||
      payload.esServicio === true ||
      payload.esServicio === "true";
    const idStr = id.toString();

    const { estado, rejectionReason } = payload;

    const existente = await this.buscar(idBigInt, esServicio);

    if (!existente) {
      const error = new Error(esServicio ? "Servicio no encontrado." : "Especialidad no encontrada.");
      error.statusCode = 404;
      throw error;
    }

    // Regla común (utils/flujoEditorial.utils.js): solo lo pendiente; aprobar aplica lo pedido
    // (publicar, despublicar o archivar); rechazar exige motivo y conserva la versión publicada si la había.
    const pMeta = (await this.obtenerMapaPendingMeta()).get(this._metaKey(idStr, esServicio)) || null;
    const revision = resolverRevision({
      estadoActual: existente.estado,
      meta: pMeta,
      decision: decisionDesdeEstado(estado),
      motivo: rejectionReason,
    });
    const nuevoEstado = revision.estado;
    const motivoGuardado = revision.motivo;

    if (revision.motivo) {
      await this.guardarMotivoRechazo(idStr, esServicio, revision.motivo);
    } else {
      if (pMeta?.editor && pMeta.editor !== "Editor CMS") {
        await this.guardarEditorMeta(idStr, esServicio, {
          editor: pMeta.editor,
          updatedAt: pMeta.updatedAt || new Date().toISOString(),
        });
      }
      await this.limpiarMotivoRechazo(idStr, esServicio);
    }
    if (revision.meta === null) {
      await this.limpiarPendingMeta(idStr, esServicio);
    }

    // Revisar no es editar: se conserva quién la modificó por última vez (si no, figuraría como editada por el Admin).
    const actualizado = await modeloDe(esServicio).update({
      where: { id: idBigInt },
      data: { estado: nuevoEstado, updatedBy: existente.updatedBy ?? null },
    });

    if (esServicio) {
      await renombrarAreaDeServicio(nombreVigente(existente, pMeta), nombreVigente(actualizado, revision.meta === null ? null : pMeta));
    }

    await registrarAuditoria(user, {
      entidad: esServicio ? "servicio" : "especialidad",
      id: idStr,
      accion: nuevoEstado === "RECHAZADO" ? ACCIONES.RECHAZAR : nuevoEstado === "ARCHIVADO" ? ACCIONES.ARCHIVAR : ACCIONES.APROBAR,
      descripcion: nuevoEstado === "RECHAZADO" ? `${esServicio ? "Servicio" : "Especialidad"} "${existente.nombre}" rechazad${esServicio ? "o" : "a"}. Motivo: ${motivoGuardado}` : `${esServicio ? "Servicio" : "Especialidad"} "${existente.nombre}" aprobad${esServicio ? "o" : "a"} (estado resultante: ${nuevoEstado}).`,
    });

    const editorMetaMap = await this.obtenerMapaEditorMeta();
    const eMeta = editorMetaMap.get(this._metaKey(idStr, esServicio));

    return {
      message: nuevoEstado === "RECHAZADO" ? "Se rechazó la solicitud." : "Se aprobó la solicitud.",
      data: formatearEspecialidad(actualizado, esServicio, motivoGuardado, null, eMeta?.editor, eMeta?.updatedAt),
    };
  }

  async obtenerEspecialidades(esVistaAdmin = false) {
    const esConsultaInterna = esVistaAdmin === true;

    const [especialidades, servicios, motivosMap, pendingMetaMap, editorMetaMap, auditorias] = await Promise.all([
      prisma.especialidad.findMany({
        where: {
          nombre: { not: NOMBRE_SERVICIO_CLAVE },
          ...(esConsultaInterna ? {} : { estado: { in: ["PUBLICADO", "APROBADO", "PENDIENTE_APROBACION", "RECHAZADO"] } }),
        },
        include: { creador: true, editor: true },
      }),
      prisma.servicio.findMany({
        where: esConsultaInterna ? {} : { estado: { in: ["PUBLICADO", "APROBADO", "PENDIENTE_APROBACION", "RECHAZADO"] } },
        include: { creador: true, editor: true },
      }),
      this.obtenerMapaMotivosRechazo(),
      this.obtenerMapaPendingMeta(),
      this.obtenerMapaEditorMeta(),
      // La auditoría (con datos de usuarios) solo se consulta para la vista interna del CMS/Admin.
      esConsultaInterna
        ? prisma.auditoria.findMany({
            where: { entidad: { in: ["especialidad", "servicio"] } },
            include: { usuario: true },
            orderBy: { fechaHora: "desc" },
          }).catch(() => [])
        : Promise.resolve([]),
    ]);

    const auditMap = new Map();
    // Del historial: el alta (quién y cuándo), si tuvo modificaciones y quién hizo la última.
    const altaMap = new Map();
    const ultimaModificacionMap = new Map();
    const conHistorial = new Set();
    for (const aud of auditorias) {
      const isSrv = aud.entidad === "servicio";
      const key = this._metaKey(aud.entidadId, isSrv);
      conHistorial.add(key);
      if (!auditMap.has(key)) {
        auditMap.set(key, aud);
      }
      if (aud.accion === "CREAR") altaMap.set(key, aud);
      if (["MODIFICAR", "ACTUALIZAR"].includes(aud.accion) && !ultimaModificacionMap.has(key)) ultimaModificacionMap.set(key, aud);
    }

    const resultado = [];

    const procesar = (item, esServicio) => {
      const key = this._metaKey(item.id.toString(), esServicio);
      const pendingMeta = pendingMetaMap.get(key) || null;
      const editorMeta = editorMetaMap.get(key) || null;
      const motivoRechazo = motivosMap.get(key) || null;
      const auditItem = auditMap.get(key) || null;
      const estadoUpper = (item.estado || "").toUpperCase();
      // Quién la cargó y cuándo; quién la modificó por última vez (si se modificó). Ver formatearEspecialidad.
      const alta = altaMap.get(key);
      const modificacion = ultimaModificacionMap.get(key);
      item.creadorNombre = alta?.usuario ? nombreDeUsuario(alta.usuario) : editorMeta?.creador || (!conHistorial.has(key) ? editorMeta?.editor : null) || "Creador sin registrar";
      item.fechaAlta = alta?.fechaHora || (!conHistorial.has(key) ? editorMeta?.updatedAt : null) || null;
      item.editadoPorNombre = modificacion?.usuario ? nombreDeUsuario(modificacion.usuario) : null;
      item.fechaModificacion = modificacion?.fechaHora || null;
      // Con el alta en el historial, las modificaciones reales son las registradas ahí: antes, aprobar o rechazar
      // también cambiaba "updatedBy" y marcaba como editado lo que nadie había editado.
      if (alta) item.editor = modificacion?.usuario || null;

      const { editor: resolvedEditor, updatedAt: resolvedUpdatedAt } = resolverEditorVisible({
        pendingMeta,
        editorMeta,
        auditoria: auditItem,
      });

      if (!esConsultaInterna) {
        const esPublicadaDirecta = estadoUpper === "PUBLICADO" || estadoUpper === "APROBADO";
        const mantienePublicacionPrevia = conservaVersionPublica(item, pendingMeta);

        if (!esPublicadaDirecta && !mantienePublicacionPrevia) {
          return;
        }

        if (mantienePublicacionPrevia) {
          const snap = pendingMeta.snapshotPublico;
          resultado.push(
            formatearEspecialidad({ ...item, ...snap }, esServicio, null, null, resolvedEditor, resolvedUpdatedAt)
          );
          return;
        }
      }

      resultado.push(
        formatearEspecialidad(item, esServicio, motivoRechazo, pendingMeta, resolvedEditor, resolvedUpdatedAt)
      );
    };

    for (const esp of especialidades) {
      procesar(esp, false);
    }
    for (const srv of servicios) {
      procesar(srv, true);
    }

    resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));

    // El portal público recibe solo lo que muestra: ni nombres del equipo ni datos del flujo editorial.
    if (!esConsultaInterna) {
      const CAMPOS_PUBLICOS = ["id", "nombre", "descripcion", "ubicacion", "horarios", "requisitos", "informacionDerivacion", "esServicio", "estado"];
      return resultado.map((item) => Object.fromEntries(CAMPOS_PUBLICOS.map((campo) => [campo, item[campo]])));
    }
    return resultado;
  }

  async eliminarEspecialidad(id, isServicio, { user = null, forzar = false } = {}) {
    const idBigInt = parsearIdBigInt(id, "ID de especialidad o servicio");
    const esServicio = isServicio === "true" || isServicio === true;
    const idStr = id.toString();

    const registro = await this.buscar(idBigInt, esServicio);
    if (!registro) {
      const error = new Error(esServicio ? "Servicio no encontrado." : "Especialidad no encontrada.");
      error.statusCode = 404;
      throw error;
    }
    // Con profesionales asignados no se puede eliminar (ni pedirlo): primero hay que reasignarlos.
    const pendingMeta = (await this.obtenerMapaPendingMeta()).get(this._metaKey(idStr, esServicio)) || null;
    const asignados = await contarProfesionalesDelArea(registro, esServicio, pendingMeta);
    if (asignados > 0) {
      throw Object.assign(
        new Error(`No se puede eliminar ${esServicio ? "el servicio" : "la especialidad"} porque tiene ${asignados} ${asignados === 1 ? "profesional asignado" : "profesionales asignados"}. Primero ${asignados === 1 ? "asignale" : "asignales"} otra área.`),
        { statusCode: 400 }
      );
    }
    // Si está visible en el portal, el CM no lo borra: queda una solicitud para el administrador.
    const entidad = esServicio ? "servicio" : "especialidad";
    if (!forzar && tieneVersionPublica(registro, pendingMeta)) {
      // Si había una edición pendiente, queda reemplazada por este pedido (gana la última acción del CM).
      const reemplazaEdicion = tieneEdicionPendiente(registro, pendingMeta);
      if (reemplazaEdicion) {
        await modeloDe(esServicio).update({ where: { id: idBigInt }, data: { estado: "RECHAZADO", updatedBy: registro.updatedBy ?? null } });
        await this.guardarMotivoRechazo(idStr, esServicio, MOTIVO_EDICION_REEMPLAZADA);
      }
      return solicitarEliminacion({ entidad, id: idStr, titulo: nombreParaSolicitud(registro, pendingMeta, registro.nombre, (v) => v?.nombre), user, reemplazaEdicion, programado: String(registro.estado || "").toUpperCase() === "PROGRAMADO" });
    }
    await limpiarSolicitudEliminacion(entidad, idStr);

    await modeloDe(esServicio).delete({ where: { id: idBigInt } });
    if (esServicio) await borrarAreaSinUso(nombreVigente(registro, pendingMeta));

    await this.limpiarMotivoRechazo(idStr, esServicio);
    await this.limpiarPendingMeta(idStr, esServicio);
    await this.limpiarEditorMeta(idStr, esServicio);

    await registrarAuditoria(user, { entidad, id: idStr, accion: ACCIONES.ELIMINAR, descripcion: `Eliminó ${esServicio ? "el servicio" : "la especialidad"} "${registro.nombre}".` });
    return { message: "Eliminado con éxito" };
  }

}

export default new CmsEspecialidadService();
