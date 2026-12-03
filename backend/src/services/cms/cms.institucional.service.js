// Institucional: sede central, autoridades, su orden y redes sociales, con aprobación del Admin.
//
// Lo publicado está en sus tablas de siempre (institucional/publicado.js) y no cambia hasta que el Admin aprueba.
// Las ediciones, las autoridades nuevas y los pedidos de eliminación se guardan aparte (institucional/ediciones.js).
// Para los paneles, cada contenido es un registro con los mismos campos que los demás módulos.
// Ids: "sede", "redes", "orden", "autoridad-<id>" (publicada) y "nueva-<uuid>" (todavía no se publicó).

import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { registrarAuditoria } from "../../utils/auditoria.utils.js";
import { registrarFalla } from "../../utils/log.utils.js";
import { MOTIVO_EDICION_REEMPLAZADA } from "../../utils/eliminacion.utils.js";
import { obtenerOCrearUsuarioLocal } from "../../utils/user.utils.js";
import { resolverUrlPublicaArchivo } from "./contenidoGrafico/almacenamiento.js";
import { crearError } from "./contenidoGrafico/texto.js";
import { DIAS_EN_PAPELERA, venceEl } from "./papelera.service.js";
import { aplicarOrden, cambiosDe, validarDatos } from "./institucional/datos.js";
import { fotosDe, guardarRegistro, leerRegistros } from "./institucional/ediciones.js";
import {
  borrarFotosSinUso,
  leerPublicado,
  publicarAutoridad,
  publicarOrden,
  publicarRedes,
  publicarSede,
  subirFoto,
} from "./institucional/publicado.js";

const ENTIDAD = "institucional";
const NOMBRES = { SEDE: "Sede central", REDES: "Redes sociales", ORDEN: "Orden de las autoridades" };
const CON_FOTO = ["SEDE", "AUTORIDAD"];
// Cada consulta es un viaje a la base: con 8 o más autoridades, el límite de 5 s de Prisma queda justo.
const TRANSACCION = { maxWait: 10_000, timeout: 30_000 };

const nombreDe = (user, porDefecto = "Editor CMS") => user?.name || user?.username || porDefecto;
const ahoraIso = () => new Date().toISOString();
const esNueva = (id) => id.startsWith("nueva-");
const tipoDe = (id) => ({ sede: "SEDE", redes: "REDES", orden: "ORDEN" })[id] || "AUTORIDAD";
const pedidoPendiente = (registro) => Boolean(registro?.eliminacion && registro.eliminacion.estado !== "RECHAZADA");
const pedidoRechazado = (registro) => registro?.eliminacion?.estado === "RECHAZADA";
const conPapelera = (objeto, user) => ({ ...objeto, papelera: { desde: ahoraIso(), por: nombreDe(user) } });
const sinPapelera = ({ papelera: _papelera, ...resto }) => resto;

/** Cada contenido publicado con su id: { id, tipo, datos }. Primero lo fijo, para que quede a mano en las listas. */
const contenidosPublicados = ({ autoridades, redes, sede }) => [
  { id: "sede", tipo: "SEDE", datos: sede },
  { id: "redes", tipo: "REDES", datos: redes },
  ...(autoridades.length > 1 ? [{ id: "orden", tipo: "ORDEN", datos: { autoridades } }] : []),
  ...autoridades.map((datos) => ({ id: `autoridad-${datos.registroId}`, tipo: "AUTORIDAD", datos })),
];

class CmsInstitucionalService {
  /** Lo que muestra el portal. */
  async obtenerPublico() {
    const { autoridades, redes, sede } = await leerPublicado();
    const { archivoId: _foto, ...sedeCentral } = sede;
    return {
      autoridades: autoridades.map(({ registroId, archivoId: _archivoId, ...a }) => ({ id: registroId, ...a })),
      redesSociales: redes,
      sedeCentral,
    };
  }

  /** Todo lo que se maneja en los paneles, publicado o no. */
  async obtenerParaPanel() {
    const [publicado, registros] = await Promise.all([leerPublicado(), leerRegistros()]);
    const idsFotos = [...registros.values()].flatMap((r) => fotosDe(r.propuesta)).map(BigInt);
    const archivos = idsFotos.length ? await prisma.archivo.findMany({ where: { id: { in: idsFotos } } }) : [];
    const fotos = new Map(archivos.map((a) => [a.id.toString(), resolverUrlPublicaArchivo(a)]));
    const contenidos = contenidosPublicados(publicado);
    const nuevas = [...registros.entries()]
      .filter(([id, r]) => esNueva(id) && r.propuesta)
      .map(([id]) => ({ id, tipo: "AUTORIDAD", datos: null }));
    return [...contenidos, ...nuevas].map((c) => this.formatear(c, registros.get(c.id) || {}, publicado, fotos));
  }

  formatear({ id, tipo, datos }, registro, publicado, fotos) {
    const { propuesta, eliminacion, creador } = registro;
    const base = (valores, autoria) => ({
      ...valores,
      id,
      tipo,
      nombre: NOMBRES[tipo] || valores.nombre,
      creador: creador?.nombre || null,
      fechaCreacion: creador?.fecha || null,
      editor: autoria?.editor || null,
      fechaEdicion: autoria?.fecha || null,
    });
    const actual = datos && { ...base(datos, registro.autoria), estado: "PUBLICADO", visibleEnPortal: true, rejectionReason: null };
    const avisoPapelera = pedidoRechazado(registro) ? eliminacion.papelera : null;
    const comunes = {
      solicitudEliminacion: pedidoPendiente(registro) ? eliminacion : null,
      eliminacionRechazada: pedidoRechazado(registro) ? eliminacion : null,
      avisoEnPapelera: Boolean(avisoPapelera),
    };
    const fechasPapelera = (desde) => ({ papeleraDesde: desde || null, papeleraVenceEl: desde ? venceEl(desde) : null });
    if (!propuesta) {
      return {
        ...actual,
        ...comunes,
        ...fechasPapelera(avisoPapelera?.desde),
        cambios: [],
        esActualizacion: false,
        versionPublicada: null,
        enPapelera: false,
        edicionEnPapelera: false,
      };
    }

    const version = ({ datos: d, archivoId }) => {
      if (tipo === "ORDEN") return { autoridades: aplicarOrden(publicado.autoridades, d.ordenIds) };
      return CON_FOTO.includes(tipo) ? { ...d, archivoId: archivoId || null, imagenUrl: fotos.get(String(archivoId)) || null } : d;
    };
    const propuesto = version(propuesta);
    // Una autoridad nueva que se corrigió se compara con lo que se había mandado antes.
    const anterior = datos || (propuesta.previa && version(propuesta.previa));
    return {
      ...base(propuesto, propuesta),
      ...comunes,
      ...fechasPapelera(propuesta.papelera?.desde || avisoPapelera?.desde),
      estado: propuesta.estado,
      version: propuesta.version,
      rejectionReason: propuesta.motivo || null,
      visibleEnPortal: Boolean(datos),
      esActualizacion: Boolean(datos),
      cambios: anterior ? cambiosDe(tipo, anterior, propuesto) : [],
      versionPublicada: actual,
      tituloPublicado: actual?.nombre || null,
      enPapelera: Boolean(propuesta.papelera && !datos),
      edicionEnPapelera: Boolean(propuesta.papelera && datos),
    };
  }

  /** Lo publicado y lo guardado de un contenido (404 si no existe). */
  async leer(id) {
    const [publicado, registros] = await Promise.all([leerPublicado(), leerRegistros()]);
    const datos = contenidosPublicados(publicado).find((c) => c.id === id)?.datos || null;
    const registro = registros.get(id) || {};
    if (!datos && !(esNueva(id) && registro.propuesta)) {
      throw crearError("Este contenido ya no existe o el administrador ya lo resolvió. Actualizá la lista.", 404);
    }
    const tipo = tipoDe(id);
    return { tipo, datos, registro, publicado, nombre: NOMBRES[tipo] || (datos || registro.propuesta.datos).nombre };
  }

  /**
   * El CM guarda: queda pendiente de aprobación (o en borrador, si es una autoridad que nunca se publicó).
   * Sin `id` es una autoridad nueva.
   */
  async guardar(idPedido, body, file, user) {
    const id = idPedido || `nueva-${randomUUID()}`;
    const { tipo, datos, registro, publicado } = idPedido ? await this.leer(id) : { tipo: "AUTORIDAD", datos: null, registro: {} };
    const anterior = registro.propuesta;
    if (!datos && anterior?.papelera) throw crearError("Esta autoridad está en la Papelera. Restaurala para poder editarla.", 409);
    const nuevos = validarDatos(tipo, body);
    if (tipo === "ORDEN") nuevos.ordenIds = aplicarOrden(publicado.autoridades, nuevos.ordenIds).map((a) => a.registroId);

    // La foto: una nueva, o la que tenía la versión que el CM abrió (la publicada o la de su edición).
    let archivoId = null;
    let subida = null;
    if (CON_FOTO.includes(tipo)) {
      if (file) {
        subida = await subirFoto(file, tipo === "SEDE" ? "sede" : "aut");
        archivoId = subida.id.toString();
      } else if (body.archivoId && [datos?.archivoId, anterior?.archivoId].includes(String(body.archivoId))) {
        archivoId = String(body.archivoId);
      }
    }

    const nombre = NOMBRES[tipo] || nuevos.nombre;
    const comparable = tipo === "ORDEN" ? { autoridades: aplicarOrden(publicado.autoridades, nuevos.ordenIds) } : { ...nuevos, imagenUrl: datos?.imagenUrl };
    const sinCambios = Boolean(datos) && (datos.archivoId || null) === archivoId && cambiosDe(tipo, datos, comparable).length === 0;
    const borrador = !datos && String(body.estado || "").toUpperCase() === "BORRADOR";
    const enviadaAntes = !datos && anterior && anterior.estado !== "BORRADOR";
    const propuesta = sinCambios
      ? null
      : {
          estado: borrador ? "BORRADOR" : "PENDIENTE_APROBACION",
          datos: nuevos,
          archivoId,
          editor: nombreDe(user),
          fecha: ahoraIso(),
          version: randomUUID(),
          previa: enviadaAntes ? { datos: anterior.datos, archivoId: anterior.archivoId } : anterior?.previa,
        };
    try {
      await guardarRegistro(id, {
        ...registro,
        creador: registro.creador || (datos ? null : { nombre: nombreDe(user), fecha: ahoraIso() }),
        propuesta,
        // Editar deja sin efecto un pedido de eliminación, igual que en los demás módulos.
        eliminacion: sinCambios ? registro.eliminacion : null,
      });
    } catch (e) {
      await borrarFotosSinUso([subida?.id]);
      throw e;
    }
    await borrarFotosSinUso(fotosDe(anterior));

    if (sinCambios) {
      if (anterior) await this.auditar(user, id, "MODIFICAR", `Descartó su edición de "${nombre}": quedó como está publicada.`);
      return { message: "Quedó igual a como se ve en el portal: no hay cambios para aprobar.", id, estado: "PUBLICADO", sinCambios: true };
    }
    const queMando = datos ? `una edición de "${nombre}"` : `la autoridad "${nombre}"`;
    await this.auditar(
      user,
      id,
      borrador ? "MODIFICAR" : "SOLICITAR_REVISION",
      borrador ? `Guardó en borrador la autoridad "${nombre}".` : `Envió a aprobación ${queMando}.`
    );
    let message = `"${nombre}" se envió a aprobación. Se verá en el portal cuando se apruebe.`;
    if (borrador) message = "Borrador guardado con éxito.";
    else if (datos) message = `La edición de "${nombre}" se envió a aprobación. El portal sigue igual hasta que se apruebe.`;
    return { message, id, estado: propuesta.estado };
  }

  /** Decisión del Admin. `version` es la edición que estaba viendo: si el CM guardó otra en el medio, no se decide a ciegas. */
  async revisar(id, { decision, motivo, version }, user) {
    const { tipo, datos, registro, publicado, nombre } = await this.leer(id);
    const { propuesta, fila, creador } = registro;
    if (propuesta?.estado !== "PENDIENTE_APROBACION") throw crearError("Este contenido no tiene cambios pendientes de aprobación.", 409);
    if (version && version !== propuesta.version) {
      throw crearError("El Editor CMS volvió a modificar este contenido. Actualizá la lista y revisá la versión nueva.", 409);
    }
    const que = datos ? `la edición de "${nombre}"` : `la autoridad "${nombre}"`;

    if (decision !== "APROBAR") {
      await guardarRegistro(id, { ...registro, propuesta: { ...propuesta, estado: "RECHAZADO", motivo } });
      await this.auditar(user, id, decision, `Rechazó ${que}. Motivo: ${motivo}`);
      return { message: `Se rechazó ${que} y el motivo se envió al CMS.${datos ? " El portal sigue igual." : ""}` };
    }

    const usuario = await obtenerOCrearUsuarioLocal(user);
    const aprobado = { creador, autoria: { editor: propuesta.editor, fecha: propuesta.fecha } };
    await prisma.$transaction(async (tx) => {
      if (tipo === "SEDE") await publicarSede(tx, propuesta.datos, propuesta.archivoId, usuario.id);
      else if (tipo === "REDES") await publicarRedes(tx, propuesta.datos);
      else if (tipo === "ORDEN") {
        await publicarOrden(tx, aplicarOrden(publicado.autoridades, propuesta.datos.ordenIds).map((a) => a.registroId));
      } else {
        const registroId = await publicarAutoridad(tx, datos?.registroId, propuesta.datos, propuesta.archivoId);
        if (!datos) {
          // Ya es una autoridad publicada: pasa a su id definitivo.
          await guardarRegistro(id, { fila }, tx);
          await guardarRegistro(`autoridad-${registroId}`, aprobado, tx);
          return;
        }
      }
      await guardarRegistro(id, { fila, ...aprobado }, tx);
    }, TRANSACCION);
    await borrarFotosSinUso([datos?.archivoId, propuesta.previa?.archivoId]);
    await this.auditar(user, id, decision, `Aprobó ${que}.`);
    return { message: `Se aprobó ${que}: ya se ve en el portal.` };
  }

  /** El CM elimina una autoridad: si está publicada queda un pedido para el Admin; si nunca se publicó, se borra. */
  async eliminar(id, user) {
    const { tipo, datos, registro, nombre } = await this.leer(id);
    if (tipo !== "AUTORIDAD") throw crearError("Esta sección es fija: se puede editar, pero no eliminar.");
    const { propuesta } = registro;
    if (!datos) {
      if (propuesta.estado === "RECHAZADO") throw crearError("Lo rechazado se manda a la Papelera.");
      await guardarRegistro(id, { fila: registro.fila });
      await borrarFotosSinUso(fotosDe(propuesta));
      await this.auditar(user, id, "ELIMINAR", `Eliminó la autoridad "${nombre}", que no se había publicado.`);
      return { message: "Autoridad eliminada correctamente." };
    }
    if (pedidoPendiente(registro)) {
      return { solicitudEliminacion: true, message: "Ya hay una solicitud de eliminación pendiente para esta autoridad." };
    }
    const reemplaza = propuesta?.estado === "PENDIENTE_APROBACION";
    await guardarRegistro(id, {
      ...registro,
      propuesta: reemplaza ? { ...propuesta, estado: "RECHAZADO", motivo: MOTIVO_EDICION_REEMPLAZADA } : propuesta,
      eliminacion: { titulo: nombre, solicitadoPor: nombreDe(user), fecha: ahoraIso() },
    });
    await this.auditar(user, id, "SOLICITAR_ELIMINACION", `Solicitud de eliminación de "${nombre}".`);
    return {
      solicitudEliminacion: true,
      message:
        "La autoridad está publicada: se envió una solicitud de eliminación al administrador. " +
        (reemplaza ? "Tu edición pendiente quedó reemplazada por este pedido. " : "") +
        "Seguirá visible hasta que la apruebe.",
    };
  }

  /** El Admin resuelve un pedido de eliminación. */
  async resolverEliminacion(id, { aprobar, motivo }, user) {
    const { datos, registro, nombre } = await this.leer(id);
    if (!datos || !pedidoPendiente(registro)) throw crearError("Este contenido no tiene un pedido de eliminación pendiente.", 409);
    if (!aprobar) {
      const texto = String(motivo || "").trim().slice(0, 1000);
      if (!texto) throw crearError("Ingresá el motivo del rechazo.");
      const rechazo = { estado: "RECHAZADA", motivo: texto, rechazadaPor: nombreDe(user, "Administrador"), rechazadaEl: ahoraIso() };
      await guardarRegistro(id, { ...registro, eliminacion: { ...registro.eliminacion, ...rechazo } });
      await this.auditar(user, id, "RECHAZAR_ELIMINACION", `Eliminación rechazada de "${nombre}". Motivo: ${texto}`);
      return { message: "Se rechazó el pedido: la autoridad sigue publicada." };
    }
    await prisma.$transaction(async (tx) => {
      await guardarRegistro(id, { fila: registro.fila }, tx);
      await tx.autoridad.delete({ where: { id: BigInt(datos.registroId) } });
    }, TRANSACCION);
    await borrarFotosSinUso([datos.archivoId, ...fotosDe(registro.propuesta)]);
    await this.auditar(user, id, "APROBAR_ELIMINACION", `Eliminación aprobada de "${nombre}".`);
    return { message: `Se eliminó "${nombre}": ya no se ve en el portal.` };
  }

  /** Manda a la Papelera lo rechazado: la autoridad nueva, la edición de algo publicado o el aviso de una eliminación rechazada. */
  async descartar(id, user) {
    const { datos, registro, nombre } = await this.leer(id);
    const { propuesta, eliminacion } = registro;
    if (propuesta?.estado === "RECHAZADO" && !propuesta.papelera) {
      await guardarRegistro(id, { ...registro, propuesta: conPapelera(propuesta, user) });
      await this.auditar(user, id, "DESCARTAR", `Mandó a la Papelera ${datos ? "la edición rechazada de" : "la autoridad"} "${nombre}".`);
      return {
        message: datos
          ? `La edición rechazada se movió a la Papelera; el portal sigue igual. Se descarta sola en ${DIAS_EN_PAPELERA} días.`
          : `Se movió a la Papelera. Se elimina sola en ${DIAS_EN_PAPELERA} días.`,
      };
    }
    if (!pedidoRechazado(registro) || eliminacion.papelera) throw crearError("Solo se puede mandar a la Papelera lo que fue rechazado.");
    await guardarRegistro(id, { ...registro, eliminacion: conPapelera(eliminacion, user) });
    await this.auditar(user, id, "DESCARTAR", `Mandó a la Papelera el aviso de la eliminación rechazada de "${nombre}".`);
    return { message: `El aviso se movió a la Papelera (la autoridad sigue publicada). Se borra solo en ${DIAS_EN_PAPELERA} días.` };
  }

  async restaurar(id, user) {
    const { registro, nombre } = await this.leer(id);
    const { propuesta, eliminacion } = registro;
    if (propuesta?.papelera) await guardarRegistro(id, { ...registro, propuesta: sinPapelera(propuesta) });
    else if (eliminacion?.papelera) await guardarRegistro(id, { ...registro, eliminacion: sinPapelera(eliminacion) });
    else throw crearError("Este contenido no está en la Papelera.");
    await this.auditar(user, id, "RESTAURAR", `Restauró "${nombre}" de la Papelera.`);
    return { message: "Se restauró: volvió a Rechazados." };
  }

  /** Borra lo que lleva más de 15 días en la Papelera (cron de server.js). Lo publicado no se toca. */
  async purgarVencidos(ahora = new Date()) {
    let eliminados = 0;
    const vencido = (objeto) => Boolean(objeto?.papelera?.desde) && new Date(venceEl(objeto.papelera.desde)) <= ahora;
    for (const [id, registro] of await leerRegistros()) {
      const venceEdicion = vencido(registro.propuesta);
      const venceAviso = vencido(registro.eliminacion);
      if (!venceEdicion && !venceAviso) continue;
      try {
        const queda = { ...registro, propuesta: venceEdicion ? null : registro.propuesta, eliminacion: venceAviso ? null : registro.eliminacion };
        // Una autoridad que nunca se publicó se va entera.
        await guardarRegistro(id, esNueva(id) ? { fila: registro.fila } : queda);
        if (venceEdicion) await borrarFotosSinUso(fotosDe(registro.propuesta));
        eliminados += 1;
      } catch (e) {
        registrarFalla("Institucional (vaciado de la Papelera)", e);
      }
    }
    return eliminados;
  }

  auditar(user, id, accion, descripcion) {
    return registrarAuditoria(user, { entidad: ENTIDAD, id, accion, descripcion });
  }
}

export default new CmsInstitucionalService();
