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

/** Cuánto pasó desde un momento: "Hace 5 minutos", "Hace 2 horas", "Ayer"; desde una semana, la fecha. */
export const haceCuanto = (valor, ahora = new Date()) => {
  const fecha = valor ? new Date(valor) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) return "";
  const minutos = Math.floor((ahora - fecha) / 60000);
  const texto = (cantidad, unidad) => `Hace ${cantidad} ${unidad}${cantidad === 1 ? "" : "s"}`;
  if (minutos < 1) return "Recién";
  if (minutos < 60) return texto(minutos, "minuto");
  const medianoche = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dias = Math.round((medianoche(ahora) - medianoche(fecha)) / 86400000);
  if (dias === 0) return texto(Math.floor(minutos / 60), "hora");
  if (dias === 1) return "Ayer";
  return dias < 7 ? texto(dias, "día") : fechaCorta(fecha);
};
