// Lo que todavía no está en el portal: ediciones, autoridades nuevas y pedidos de eliminación.
//
// Se guarda aparte de lo publicado, en la tabla "configuracion", una fila por contenido (clave "institucional:<id>"):
//   creador     { nombre, fecha }  quién la cargó (solo autoridades cargadas con este flujo)
//   autoria     { editor, fecha }  última modificación de lo que está publicado
//   propuesta   { estado, datos, archivoId, editor, fecha, version, motivo, papelera, previa }
//   eliminacion { solicitadoPor, fecha, titulo, estado: "RECHAZADA"?, motivo, rechazadaPor, rechazadaEl, papelera }

import { prisma } from "../../../config/prisma.js";
import { crearError } from "../contenidoGrafico/texto.js";

const PREFIJO = "institucional:";
const CAMBIO_EN_EL_MEDIO = "Este contenido cambió mientras lo tenías abierto. Actualizá la lista y probá de nuevo.";

const leerValor = (fila) => {
  try {
    return JSON.parse(fila.valor) || {};
  } catch {
    return {};
  }
};

/** Map id -> { ...registro, fila } */
export const leerRegistros = async () => {
  const filas = await prisma.configuracion.findMany({ where: { clave: { startsWith: PREFIJO } }, orderBy: { id: "asc" } });
  return new Map(filas.map((fila) => [fila.clave.slice(PREFIJO.length), { ...leerValor(fila), fila }]));
};

/** Las fotos que usa una propuesta (la suya y la del envío anterior, que se muestra en la comparación). */
export const fotosDe = (propuesta) => [propuesta?.archivoId, propuesta?.previa?.archivoId].filter(Boolean).map(String);

/**
 * Guarda el registro de un contenido (o lo borra si no queda nada). `fila` es la que se leyó: si alguien la cambió en
 * el medio, 409 en vez de pisarlo.
 */
export const guardarRegistro = async (id, { fila, ...registro }, tx = prisma) => {
  const limpio = Object.fromEntries(Object.entries(registro).filter(([, v]) => v !== null && v !== undefined));
  const vacio = Object.keys(limpio).length === 0;
  if (!fila) {
    if (vacio) return;
    try {
      await tx.configuracion.create({
        data: { clave: PREFIJO + id, valor: JSON.stringify(limpio), descripcion: "Contenido institucional en revisión", updatedAt: new Date() },
      });
    } catch (e) {
      if (e.code === "P2002") throw crearError(CAMBIO_EN_EL_MEDIO, 409);
      throw e;
    }
    return;
  }
  const where = { id: fila.id, valor: fila.valor };
  const { count } = vacio
    ? await tx.configuracion.deleteMany({ where })
    : await tx.configuracion.updateMany({ where, data: { valor: JSON.stringify(limpio), updatedAt: new Date() } });
  if (count === 0) throw crearError(CAMBIO_EN_EL_MEDIO, 409);
};
