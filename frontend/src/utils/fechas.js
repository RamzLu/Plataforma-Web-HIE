// Fechas de las listas y fichas, siempre como dd/mm/aaaa (02/12/2026), igual en el portal, el CMS y el Admin.

const FORMATO = { day: "2-digit", month: "2-digit", year: "numeric" };

/** Un momento (alta, modificación, publicación programada) en la hora local. "" si no hay fecha válida. */
export const fechaCorta = (valor) => {
  const fecha = valor ? new Date(valor) : null;
  return fecha && !Number.isNaN(fecha.getTime()) ? fecha.toLocaleDateString("es-AR", FORMATO) : "";
};

/**
 * Un día de calendario (inicio de un curso, cierre de inscripción): se toma tal como está escrito. No sirve para
 * momentos: a la noche, el día guardado ya es el siguiente.
 */
export const diaCorto = (valor) => {
  const partes = String(valor || "").slice(0, 10).split("-");
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
};
