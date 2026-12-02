import { calcularCambios } from "../../../utils/cambios.utils.js";
import { refDesdeUrl } from "../../../utils/archivos.utils.js";

const CAMPOS = [
  { key: "titulo", label: "Título de la capacitación" },
  { key: "descripcion", label: "Descripción" },
  { key: "modalidad", label: "Modalidad" },
  { key: "horario", label: "Horario" },
  { key: "ubicacion", label: "Ubicación" },
  { key: "disertantes", label: "Disertantes" },
  { key: "temario", label: "Temario" },
  { key: "fechaInicio", label: "Fecha de inicio", tipo: "date" },
  { key: "fechaFin", label: "Fecha de fin", tipo: "date" },
  { key: "videoUrl", label: "Enlace del video" },
  { key: "enlaceUrl", label: "Enlace" },
  { key: "bannerNombre", label: "Imagen de portada" },
  { key: "archivoNombre", label: "Material didáctico" },
];

// Un video subido ya figura con su nombre en "Material didáctico": acá van solo los enlaces (YouTube, Vimeo).
const enlaceDeVideo = (url) => (refDesdeUrl(url) ? "" : url || "");

// Si se reemplazó un archivo por otro con el mismo nombre, el cambio igual tiene que notarse.
const nombreNuevo = (nombre, nombreAnterior, url, urlAnterior) => {
  const ref = refDesdeUrl(url);
  const reemplazado = ref && nombre && nombre === nombreAnterior && ref.nombre !== refDesdeUrl(urlAnterior)?.nombre;
  return reemplazado ? `${nombre} (archivo nuevo)` : nombre || "";
};

/**
 * Qué campos cambiaron al editar (lo que ve el Admin al revisar).
 * @param existente  registro actual
 * @param extra      su contenido guardado (JSON)
 * @param nuevo      { titulo, descripcion, contenido (el nuevo), fechaInicio, fechaFin, videoUrl, enlaceUrl, bannerNombre, archivoNombre }
 */
export const cambiosDeCapacitacion = (existente, extra, nuevo) => {
  const bannerAnterior = extra.bannerNombre || existente.archivo?.nombreOriginal || "";
  return calcularCambios(
    {
      titulo: existente.titulo || "",
      descripcion: existente.descripcion || "",
      modalidad: extra.modalidad || "Presencial",
      horario: extra.horario || "",
      ubicacion: extra.ubicacion || "",
      disertantes: extra.disertantes || "",
      temario: extra.temario || "",
      fechaInicio: existente.fechaInicio,
      fechaFin: existente.fechaFin,
      videoUrl: enlaceDeVideo(existente.videoUrl),
      enlaceUrl: existente.enlaceUrl || "",
      bannerNombre: bannerAnterior,
      archivoNombre: extra.archivoNombre || "",
    },
    {
      titulo: nuevo.titulo,
      descripcion: nuevo.descripcion,
      modalidad: nuevo.contenido.modalidad,
      horario: nuevo.contenido.horario,
      ubicacion: nuevo.contenido.ubicacion,
      disertantes: nuevo.contenido.disertantes,
      temario: nuevo.contenido.temario,
      fechaInicio: nuevo.fechaInicio,
      fechaFin: nuevo.fechaFin,
      videoUrl: enlaceDeVideo(nuevo.videoUrl),
      enlaceUrl: nuevo.enlaceUrl || "",
      bannerNombre: nombreNuevo(nuevo.bannerNombre, bannerAnterior, nuevo.contenido.bannerUrl, extra.bannerUrl || extra.imagenUrl),
      archivoNombre: nombreNuevo(nuevo.archivoNombre, extra.archivoNombre, nuevo.contenido.archivoUrl, extra.archivoUrl),
    },
    CAMPOS
  );
};
