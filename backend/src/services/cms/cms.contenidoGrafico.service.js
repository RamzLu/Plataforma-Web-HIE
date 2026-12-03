import { prisma } from "../../config/prisma.js";
import { nombreDeUsuario, obtenerOCrearUsuarioLocal } from "../../utils/user.utils.js";
import { ESPACIOS_FIJOS_DEFINICIONES, ESPACIOS_MAP, ALIASES_ESPACIOS } from "./contenidoGrafico/definiciones.js";
import { crearError } from "./contenidoGrafico/texto.js";
import { formatearEspacioDesdeFilas } from "./contenidoGrafico/formato.js";
import { cambiosDeEspacio } from "./contenidoGrafico/cambios.js";
import {
  borrarPropuesta,
  descartarPropuesta,
  filasDePropuesta,
  filasPublicadas,
  leerFilas,
  papeleraDe,
  restaurarPropuesta,
  revisarPropuesta,
  versionDe,
} from "./contenidoGrafico/propuesta.js";
import { DIAS_EN_PAPELERA, venceEl } from "./papelera.service.js";
import { actualizarSeccionAprende } from "./contenidoGrafico/flujos/aprende.js";
import { actualizarAcordeonFijo } from "./contenidoGrafico/flujos/acordeon.js";
import { actualizarTarjetaResidencias } from "./contenidoGrafico/flujos/residencias.js";
import { actualizarCarrusel } from "./contenidoGrafico/flujos/carrusel.js";

export { RUTAS_INTERNAS_PERMITIDAS, ESPACIOS_FIJOS_DEFINICIONES } from "./contenidoGrafico/definiciones.js";

class CmsContenidoGraficoService {
  /**
   * Las secciones fijas para los paneles: con su edición pendiente o rechazada si la hay (mismos datos que los
   * demás módulos: estado, cambios, versionPublicada, edicionEnPapelera...).
   */
  async obtenerEspaciosGraficos() {
    const filas = await prisma.contenido_grafico.findMany({
      where: {
        ubicacion_contenido_grafico: {
          nombre: { in: [...ESPACIOS_FIJOS_DEFINICIONES.map((d) => d.ubicacionClave), ...Object.keys(ALIASES_ESPACIOS)] },
        },
      },
      orderBy: [{ orden: "asc" }, { id: "asc" }],
      include: { archivo: true, ubicacion_contenido_grafico: true },
    });
    const idsUsuarios = [...new Set(filas.map((f) => f.updatedBy || f.createdBy).filter(Boolean))];
    const usuarios = await prisma.usuario.findMany({ where: { id: { in: idsUsuarios } } });
    const nombres = new Map(usuarios.map((u) => [u.id, nombreDeUsuario(u)]));

    const filasPorEspacio = new Map();
    for (const fila of filas) {
      const clave = fila.ubicacion_contenido_grafico.nombre;
      const canonica = ALIASES_ESPACIOS[clave] || clave;
      filasPorEspacio.set(canonica, [...(filasPorEspacio.get(canonica) || []), fila]);
    }
    return ESPACIOS_FIJOS_DEFINICIONES.map((def) => this.formatearParaPanel(def, filasPorEspacio.get(def.ubicacionClave) || [], nombres));
  }

  formatearParaPanel(def, filas, nombres) {
    const publicadas = filasPublicadas(filas);
    const propuesta = filasDePropuesta(filas);
    // Quién la modificó y cuándo: cada vez que se guarda, las filas se crean de nuevo (revisar no es editar).
    const autoria = (fila) => ({
      editor: fila ? nombres.get(fila.updatedBy || fila.createdBy) || "Editor CMS" : null,
      fechaEdicion: fila?.createdAt?.toISOString() || null,
    });
    const publicado = {
      ...formatearEspacioDesdeFilas(def, publicadas),
      ...autoria(publicadas[0]),
      estado: "PUBLICADO",
      rejectionReason: null,
      visibleEnPortal: true,
    };
    if (propuesta.length === 0) return { ...publicado, cambios: [], esActualizacion: false, versionPublicada: null, edicionEnPapelera: false };

    const espacio = formatearEspacioDesdeFilas(def, propuesta);
    const papelera = papeleraDe(propuesta);
    return {
      ...espacio,
      ...autoria(propuesta[0]),
      estado: propuesta[0].estado,
      version: versionDe(propuesta),
      visibleEnPortal: true,
      esActualizacion: true,
      cambios: cambiosDeEspacio(def, publicado, espacio),
      versionPublicada: publicado,
      edicionEnPapelera: Boolean(papelera),
      papeleraDesde: papelera?.desde || null,
      papeleraVenceEl: papelera ? venceEl(papelera.desde) : null,
    };
  }

  /** La definición de una sección y sus filas (404 si no existe). */
  async leerEspacio(espacioKey) {
    const clave = String(espacioKey || "").trim();
    const def = ESPACIOS_MAP.get(ALIASES_ESPACIOS[clave] || clave);
    if (!def) throw crearError("La sección no existe.", 404);
    const ubicacion = await prisma.ubicacion_contenido_grafico.findUnique({ where: { nombre: def.ubicacionClave } });
    return { def, filas: ubicacion ? await leerFilas(ubicacion.id) : [] };
  }

  async revisar(espacioKey, { decision, motivo, version }, user) {
    const usuarioLocal = await obtenerOCrearUsuarioLocal(user);
    return revisarPropuesta({ ...(await this.leerEspacio(espacioKey)), user, usuarioLocal, decision, motivo, version });
  }

  async descartar(espacioKey, user) {
    return descartarPropuesta({ ...(await this.leerEspacio(espacioKey)), user, dias: DIAS_EN_PAPELERA });
  }

  async restaurar(espacioKey, user) {
    return restaurarPropuesta({ ...(await this.leerEspacio(espacioKey)), user });
  }

  /** Descarta las ediciones que llevan más de 15 días en la Papelera (cron de server.js). */
  async purgarVencidos(ahora = new Date()) {
    let eliminadas = 0;
    for (const { id } of ESPACIOS_FIJOS_DEFINICIONES) {
      const propuesta = filasDePropuesta((await this.leerEspacio(id)).filas);
      const papelera = papeleraDe(propuesta);
      if (!papelera || new Date(venceEl(papelera.desde)) > ahora) continue;
      await borrarPropuesta(propuesta);
      eliminadas += 1;
    }
    return eliminadas;
  }

  /**
   * Obtiene la configuración pública vigente de un espacio gráfico fijo puntual.
   */
  async obtenerEspacioPublico(espacioKey) {
    const claveLimpia = String(espacioKey || "").trim();
    const claveCanonica = ALIASES_ESPACIOS[claveLimpia] || claveLimpia;
    const def =
      ESPACIOS_MAP.get(claveCanonica) || ESPACIOS_MAP.get(claveLimpia);
    if (!def) {
      throw crearError("El espacio gráfico solicitado no existe.", 404);
    }

    const nombresBusqueda = [def.ubicacionClave];
    Object.entries(ALIASES_ESPACIOS).forEach(([alias, target]) => {
      if (target === def.id || target === def.ubicacionClave) {
        nombresBusqueda.push(alias);
      }
    });

    const filas = await prisma.contenido_grafico.findMany({
      where: {
        ubicacion_contenido_grafico: {
          nombre: { in: nombresBusqueda },
        },
        activo: true,
        estado: { in: ["PUBLICADO", "APROBADO"] },
      },
      orderBy: [{ orden: "asc" }, { id: "asc" }],
      include: {
        archivo: true,
      },
    });

    return formatearEspacioDesdeFilas(def, filas);
  }

  /**
   * Guarda la edición de una sección: queda pendiente de aprobación y el portal no cambia (ver propuesta.js).
   */
  async actualizarEspacioGrafico(espacioKey, body, files, user) {
    const claveLimpia = String(espacioKey || "").trim();
    const claveCanonica = ALIASES_ESPACIOS[claveLimpia] || claveLimpia;
    const def =
      ESPACIOS_MAP.get(claveCanonica) || ESPACIOS_MAP.get(claveLimpia);
    if (!def) {
      throw crearError(
        "El espacio gráfico no existe. No está permitido crear nuevas secciones.",
        404,
      );
    }

    const usuarioLocal = await obtenerOCrearUsuarioLocal(user);
    const uploadedFiles = Array.isArray(files) ? files : files ? [files] : [];

    // Asegurar registros de catálogo tipo y ubicación
    const tipoDb = await prisma.tipo_contenido_grafico.upsert({
      where: { nombre: def.tipo },
      update: { activo: true },
      create: {
        nombre: def.tipo,
        descripcion: `Bloque de tipo ${def.tipo}`,
        activo: true,
      },
    });

    const ubicacionDb = await prisma.ubicacion_contenido_grafico.upsert({
      where: { nombre: def.ubicacionClave },
      update: { descripcion: def.nombre, activo: true },
      create: {
        nombre: def.ubicacionClave,
        descripcion: def.nombre,
        activo: true,
      },
    });

    const filasExistentes = await prisma.contenido_grafico.findMany({
      where: { ubicacionId: ubicacionDb.id },
      include: { archivo: true },
    });

    const filasPorId = new Map(
      filasExistentes.map((f) => [f.id.toString(), f]),
    );

    const contexto = { def, body, files, user, usuarioLocal, uploadedFiles, tipoDb, ubicacionDb, filasExistentes, filasPorId };

    // Cada tipo de espacio tiene su propio flujo (contenidoGrafico/flujos/).
    if (def.esSeccionAprende) return actualizarSeccionAprende(contexto);
    if (def.esAcordeonFijo) return actualizarAcordeonFijo(contexto);
    if (def.esTarjetaResidencias) return actualizarTarjetaResidencias(contexto);
    return actualizarCarrusel(contexto);
  }
}

export default new CmsContenidoGraficoService();
