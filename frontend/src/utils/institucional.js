// Lo que muestran las listas de Institucional (CMS y Admin) de cada contenido.

/** Cada sección tiene su propio listado. */
export const SECCIONES = [
  { clave: "sede", titulo: "Sede central", descripcion: "Edificio principal: foto, ubicación y descripción que se ven en Acerca de.", tipos: ["SEDE"] },
  { clave: "autoridades", titulo: "Autoridades", descripcion: "Equipo directivo que se ve en Acerca de y el orden en que aparece.", tipos: ["ORDEN", "AUTORIDAD"] },
  { clave: "redes", titulo: "Redes sociales", descripcion: "Enlaces de Facebook e Instagram del pie de página.", tipos: ["REDES"] },
];

/** Ancho de la ventana con la vista previa, según lo que ocupa en el portal. */
export const ANCHO_VISTA = { SEDE: 1170, AUTORIDAD: 640, ORDEN: 1170, REDES: 1170 };

/** Segunda línea de la fila. */
export const descripcionDe = (item) =>
  ({
    SEDE: item.titulo,
    AUTORIDAD: item.cargo,
    ORDEN: "En qué orden se ven en Acerca de",
    REDES: "Facebook e Instagram del pie de página",
  })[item.tipo];

export const textoDeBusqueda = (item) =>
  [item.nombre, item.tituloPublicado, descripcionDe(item), item.creador, item.editor].filter(Boolean).join(" ").toLowerCase();

/**
 * Quién lo cargó y quién lo modificó después (en otro momento). De lo que ya existía antes de este flujo no se sabe
 * quién lo cargó: se muestra quién lo editó por última vez.
 */
export const autoriaDe = (item) => {
  if (!item.creador) return { nombre: item.editor || "Sin modificaciones", fecha: item.fechaEdicion, editadoPor: null };
  const modificado = new Date(item.fechaEdicion) - new Date(item.fechaCreacion) > 5000;
  return { nombre: item.creador, fecha: item.fechaCreacion, editadoPor: modificado ? item.editor : null };
};
