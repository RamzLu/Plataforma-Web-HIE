import { calcularCambios } from "../../../utils/cambios.utils.js";
import { normalizarDuracion } from "./datos.js";

const CAMPOS = [
  { key: "nombre", label: "Nombre de la residencia" },
  { key: "categoria", label: "Categoría institucional" },
  { key: "convocatoria", label: "Estado de convocatoria" },
  { key: "fechaInicio", label: "Inicio del programa" },
  { key: "fechaConvocatoria", label: "Cierre de inscripción / examen" },
  { key: "duracion", label: "Duración" },
  { key: "descripcion", label: "Resumen breve" },
  { key: "descripcionPrograma", label: "Programa académico" },
  { key: "requisitos", label: "Requisitos de postulación", tipo: "list" },
  { key: "reglamentoRotacion", label: "Leyenda de reglamento" },
  { key: "bannerNombre", label: "Imagen de banner" },
  { key: "documentoNombre", label: "Documento adjunto" },
];

// "Convocatoria Abierta" y "Abierta" son el mismo estado (el formulario guarda la forma corta): no es un cambio.
const normalizarConvocatoria = (valor) => {
  const texto = String(valor || "").trim();
  const simple = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (simple.includes("cerrad")) return "Cerrada";
  if (simple.includes("proxim")) return "Próximamente";
  if (!simple || simple.includes("abiert")) return "Abierta";
  return texto;
};

/**
 * Qué campos cambiaron al editar (lo que ve el Admin al revisar).
 * @param existente  registro actual (con su banner)
 * @param previo     su contenido guardado (JSON)
 * @param data       lo que mandó el formulario
 * @param archivos   { banner, documento }: los archivos nuevos cargados (o undefined)
 */
export const cambiosDeResidencia = (existente, previo, data, { banner, documento }) => {
  const antes = {
    nombre: existente.nombre || "",
    categoria: previo.categoria || "",
    convocatoria: normalizarConvocatoria(existente.convocatoria),
    fechaInicio: previo.fechaInicio || "",
    fechaConvocatoria: existente.fechaConvocatoria ? existente.fechaConvocatoria.toISOString().split("T")[0] : "",
    descripcion: existente.descripcion || "",
    descripcionPrograma: previo.descripcionPrograma || "",
    duracion: normalizarDuracion(previo.duracion) || "",
    requisitos: previo.requisitos || "",
    reglamentoRotacion: previo.reglamentoRotacion || "",
    bannerNombre: existente.archivo?.nombreOriginal || "",
    documentoNombre: previo.documento?.documentoNombre || "",
  };

  const despues = {
    nombre: data.nombre !== undefined ? data.nombre.trim() : antes.nombre,
    categoria: data.categoria !== undefined ? data.categoria.trim() : antes.categoria,
    convocatoria: data.convocatoria !== undefined ? normalizarConvocatoria(data.convocatoria) : antes.convocatoria,
    fechaInicio: data.fechaInicio !== undefined ? data.fechaInicio || "" : antes.fechaInicio,
    fechaConvocatoria: data.fechaConvocatoria !== undefined ? data.fechaConvocatoria || "" : antes.fechaConvocatoria,
    descripcion: data.descripcion !== undefined ? data.descripcion.trim() : antes.descripcion,
    descripcionPrograma: data.descripcionPrograma !== undefined ? data.descripcionPrograma.trim() : antes.descripcionPrograma,
    duracion: data.duracion !== undefined ? normalizarDuracion(data.duracion) || "" : antes.duracion,
    requisitos: data.requisitos !== undefined ? data.requisitos.trim() : antes.requisitos,
    reglamentoRotacion: data.reglamentoRotacion !== undefined ? data.reglamentoRotacion.trim() : antes.reglamentoRotacion,
    bannerNombre: banner ? banner.originalname : data.eliminarBanner ? "" : antes.bannerNombre,
    documentoNombre: documento ? documento.originalname : data.eliminarDocumento ? "" : antes.documentoNombre,
  };

  return calcularCambios(antes, despues, CAMPOS);
};
