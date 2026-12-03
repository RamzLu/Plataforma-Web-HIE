import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { contextoActual } from "./contextoUsuario.utils.js";

// Metadatos editoriales de cada registro del CMS, guardados en columnas de su propia tabla:
//   - rejectionReason -> motivo de rechazo (texto)
//   - pendingMeta     -> cambios pendientes (JSON: estado anterior, estado pedido, cambios, snapshot público...)
//   - editorMeta      -> editor responsable (JSON { editor, updatedAt, creador })
// Antes se guardaban como filas sueltas en la tabla "configuracion"; ver la migración 1_metadatos_editoriales.

const COLUMNAS_JSON = new Set(["pendingMeta", "editorMeta", "solicitudEliminacion"]);
// En columnas Json, "sin valor" se expresa con Prisma.DbNull (un null común da error).
const nulo = (columna) => (COLUMNAS_JSON.has(columna) ? Prisma.DbNull : null);

const MODELOS_EDITORIALES = new Set(["noticia", "documento", "profesional", "especialidad", "servicio", "residencia", "capacitacion"]);
const COLUMNAS_EDITORIALES = new Set(["rejectionReason", "pendingMeta", "editorMeta", "solicitudEliminacion"]);

// Columnas editoriales ya leídas en el request actual ("modelo:id" -> fila). Un guardado consulta y limpia varias veces
// las mismas columnas del mismo registro: se leen juntas una sola vez y cada escritura actualiza lo leído.
// Fuera de un request (cron) no se guarda nada.
const leidas = () => contextoActual()?.columnasEditoriales ?? null;
const claveLeida = (modelo, id) => `${modelo}:${id}`;

/** Lee una columna editorial de un registro (null si está vacía o si el registro no existe). */
export const leerColumnaEditorial = async (modelo, id, columna) => {
  const cache = leidas();
  const clave = claveLeida(modelo, id);
  // Se guarda la promesa: dos lecturas simultáneas comparten la misma consulta.
  let lectura = cache?.get(clave);
  if (!lectura) {
    lectura = prisma[modelo]
      .findUnique({
        where: { id: BigInt(id) },
        select: { rejectionReason: true, pendingMeta: true, editorMeta: true, solicitudEliminacion: true },
      })
      .then((fila) => {
        if (!fila) cache?.delete(clave);
        return fila;
      });
    cache?.set(clave, lectura);
    lectura.catch(() => cache?.delete(clave));
  }
  const fila = await lectura;
  const valor = fila?.[columna] ?? null;
  // Copia: quien lo recibe puede modificarlo sin alterar lo leído.
  return valor && typeof valor === "object" ? structuredClone(valor) : valor;
};

/**
 * Escribe (o borra, con null) una columna editorial sin tocar "updatedAt": guardar un motivo de rechazo
 * o un pedido de baja no es una edición del contenido. Si el registro ya no existe no hace nada.
 * Tabla y columna salen de las listas fijas de arriba, nunca de datos del usuario.
 */
export const escribirColumnaEditorial = async (modelo, id, columna, valor) => {
  if (!MODELOS_EDITORIALES.has(modelo) || !COLUMNAS_EDITORIALES.has(columna)) {
    throw new Error(`Columna editorial no válida: ${modelo}.${columna}`);
  }
  const leida = await leidas()?.get(claveLeida(modelo, id));
  if (valor == null && leida && leida[columna] == null) return 0; // ya está vacía: no hace falta escribir
  const tabla = Prisma.raw(`"${modelo}"`);
  const col = Prisma.raw(`"${columna}"`);
  const dato =
    valor == null
      ? Prisma.sql`NULL`
      : COLUMNAS_JSON.has(columna)
      ? Prisma.sql`${JSON.stringify(valor)}::jsonb`
      : Prisma.sql`${String(valor)}`;
  const filas = await prisma.$executeRaw`UPDATE ${tabla} SET ${col} = ${dato} WHERE "id" = ${BigInt(id)}`;
  if (leida) {
    // Igual que si se volviera a leer: los JSON pasan por texto (sin undefined, fechas como texto).
    leida[columna] = valor == null ? null : COLUMNAS_JSON.has(columna) ? JSON.parse(JSON.stringify(valor)) : String(valor);
  }
  return filas;
};

const COLUMNA = {
  rechazo: "rejectionReason",
  pendiente: "pendingMeta",
  editor: "editorMeta",
};

/**
 * entidad: nombre legible del contenido (solo para mensajes).
 * modelos: { prefijoDeClave: nombreDelModeloPrisma }. La "clave" que reciben las funciones es
 *   prefijo + id. Con un solo modelo el prefijo es "" (la clave es el id). Especialidades usa
 *   { "esp_": "especialidad", "srv_": "servicio" } porque un mismo servicio maneja dos tablas.
 */
export const crearMetaEditorial = ({ entidad, modelos }) => {
  // Los prefijos más largos primero, para que "" quede como último recurso.
  const entradas = Object.entries(modelos).sort((a, b) => b[0].length - a[0].length);

  const resolver = (clave) => {
    const texto = String(clave);
    for (const [prefijo, modelo] of entradas) {
      if (!texto.startsWith(prefijo)) continue;
      const resto = texto.slice(prefijo.length);
      if (!/^\d+$/.test(resto)) break;
      return { modelo, id: BigInt(resto) };
    }
    throw new Error(`Clave de metadatos inválida para ${entidad}: "${texto}".`);
  };

  const leerMapa = async (columna) => {
    const mapa = new Map();
    const porModelo = await Promise.all(
      entradas.map(([, modelo]) =>
        prisma[modelo].findMany({
          where: { [columna]: { not: nulo(columna) } },
          select: { id: true, [columna]: true },
        })
      )
    );
    entradas.forEach(([prefijo], i) => {
      for (const fila of porModelo[i]) mapa.set(`${prefijo}${fila.id}`, fila[columna]);
    });
    return mapa;
  };

  const leerUno = async (clave, columna) => {
    const { modelo, id } = resolver(clave);
    return leerColumnaEditorial(modelo, id, columna);
  };

  const escribir = (clave, columna, valor) => {
    const { modelo, id } = resolver(clave);
    return escribirColumnaEditorial(modelo, id, columna, valor);
  };

  return {
    obtenerMapaMotivosRechazo: () => leerMapa(COLUMNA.rechazo),
    obtenerMotivoRechazo: (clave) => leerUno(clave, COLUMNA.rechazo),
    guardarMotivoRechazo: (clave, motivo) => escribir(clave, COLUMNA.rechazo, motivo == null ? null : String(motivo)),
    limpiarMotivoRechazo: (clave) => escribir(clave, COLUMNA.rechazo, null),

    obtenerMapaPendingMeta: () => leerMapa(COLUMNA.pendiente),
    obtenerPendingMeta: (clave) => leerUno(clave, COLUMNA.pendiente),
    guardarPendingMeta: (clave, meta) => escribir(clave, COLUMNA.pendiente, meta),
    limpiarPendingMeta: (clave) => escribir(clave, COLUMNA.pendiente, null),

    obtenerMapaEditorMeta: () => leerMapa(COLUMNA.editor),
    obtenerEditorMeta: (clave) => leerUno(clave, COLUMNA.editor),
    // Guarda quién editó por última vez sin perder quién lo cargó: "creador" se conserva (o, la primera vez, es el
    // editor que había hasta ahora). Sirve para los registros que no guardaron el usuario creador (createdBy).
    guardarEditorMeta: async (clave, meta) => {
      const nuevo = typeof meta === "string" ? { editor: meta, updatedAt: new Date().toISOString() } : { ...meta };
      if (!nuevo.creador) {
        const anterior = await leerUno(clave, COLUMNA.editor);
        const creador = anterior?.creador || anterior?.editor;
        if (creador) nuevo.creador = creador;
      }
      return escribir(clave, COLUMNA.editor, nuevo);
    },
    limpiarEditorMeta: (clave) => escribir(clave, COLUMNA.editor, null),
  };
};
