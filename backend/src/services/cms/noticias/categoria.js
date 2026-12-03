import { prisma } from "../../../config/prisma.js";

// Las clasificaciones del formulario del CMS (frontend: utils/categoriasNoticias.js), escritas igual.
const CLASIFICACIONES = ["General", "Cáncer de Mama", "Tu Corazón", "Donación", "Dengue"];

/**
 * Nombre con el que se muestra una categoría: sin categoría, o "Noticias"/"Noticia", es "General". Si solo cambian las
 * mayúsculas ("Tu corazón"), va como en el formulario: si no, al editar figuraría otra y el filtro no la encontraría.
 */
export const nombreCategoriaVisible = (nombre) => {
  const limpio = nombre || "General";
  const clave = limpio.trim().toLowerCase();
  if (["noticias", "noticia"].includes(clave)) return "General";
  return CLASIFICACIONES.find((c) => c.toLowerCase() === clave) || limpio;
};

/** La categoría con ese nombre (se crea si no existe). */
export const buscarOCrearCategoria = async (nombre, { sinDistinguirMayusculas = false } = {}) => {
  const where = sinDistinguirMayusculas ? { nombre: { equals: nombre, mode: "insensitive" } } : { nombre };
  let categoria = await prisma.categoria_noticia.findFirst({ where });
  if (!categoria) {
    categoria = await prisma.categoria_noticia.create({
      data: { nombre, descripcion: `Clasificación ${nombre}` },
    });
  }
  return categoria;
};
