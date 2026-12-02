// Datos de una capacitación listos para mostrar en el portal y en las vistas previas del CMS y del Admin.

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

/** "2026-06-18" → "18 de Junio de 2026" ("" si no hay una fecha válida). */
const fechaLarga = (valor) => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor || "");
  const mes = partes && MESES[Number(partes[2]) - 1];
  return mes ? `${Number(partes[3])} de ${mes} de ${partes[1]}` : "";
};

const textoDeFechas = (inicio, fin) => {
  const desde = fechaLarga(inicio);
  const hasta = fechaLarga(fin);
  if (!desde) return hasta ? `Hasta el ${hasta}` : "";
  if (!hasta || hasta === desde) return desde;
  // Sin repetir el mes y el año cuando son los mismos: "16 al 18 de Diciembre de 2026".
  const comun = [inicio.slice(0, 7) === fin.slice(0, 7) && / de .*$/, inicio.slice(0, 4) === fin.slice(0, 4) && / de \d{4}$/].find(Boolean);
  return `${comun ? desde.replace(comun, "") : desde} al ${hasta}`;
};

/** Modalidad para los filtros: "presencial", "virtual" o "hibrido". */
export const claveDeModalidad = (item) => {
  const texto = String(item.modalidad || "").toLowerCase();
  if (texto.includes("brid")) return "hibrido";
  return texto.includes("virtual") ? "virtual" : "presencial";
};

/** Agrega a la capacitación los textos y el tipo de material que muestran la tarjeta y la ficha. */
export const prepararCapacitacion = (item) => {
  const modalidad = item.modalidad || "Presencial";
  const tieneImagen = item.archivoTipo === "imagen" && Boolean(item.archivoUrl);
  const tieneVideo = Boolean(item.videoUrl) || (item.archivoTipo === "video" && Boolean(item.archivoUrl));
  const tieneDocumento = Boolean(item.archivoUrl) && !["video", "imagen"].includes(item.archivoTipo);
  // "presencial" es el estilo de las que no tienen material: la etiqueta muestra la modalidad.
  const tipo = tieneDocumento ? "pdf" : tieneImagen ? "imagen" : tieneVideo ? "video" : "presencial";
  const horario = String(item.horario || "").trim();

  return {
    ...item,
    modalidad,
    tipo,
    tieneImagen,
    tieneVideo,
    tieneDocumento,
    badgeLabel: { pdf: "Documento", imagen: "Infografía", video: "Video" }[tipo] || modalidad,
    imagen: item.bannerUrl || item.imagenUrl || null,
    fechaTexto: textoDeFechas(item.fechaInicio, item.fechaFin),
    horarioTexto: horario && !horario.includes("hs") ? `${horario} hs.` : horario,
  };
};
