import { parsearArregloJson, validarUrlHttp } from "../../../../utils/sanitize.utils.js";
import { RUTAS_INTERNAS_PERMITIDAS, normalizarRutaInternaPortal } from "../definiciones.js";
import { resolverFuenteImagenItem } from "../formato.js";
import { guardarPropuesta } from "../propuesta.js";
import { crearError, limpiarTextoPlanoMultilinea, limpiarTextoSimple } from "../texto.js";

/**
 * Carrusel principal y banners.
 * @param contexto { def, body, files, user, usuarioLocal, uploadedFiles, tipoDb, ubicacionDb, filasExistentes, filasPorId, espacioKey }
 */
export async function actualizarCarrusel(contexto) {
  const { def, body, uploadedFiles, filasPorId } = contexto;
  const altText = limpiarTextoSimple(body.altText, 300);
  if (!altText) {
    throw crearError(
      "El Texto Alternativo (ALT) es obligatorio para describir la sección a personas con discapacidad visual.",
    );
  }

  const esCarruselInicio = def.id === "espacio-banner-inicio";
  const textoSuperpuesto = limpiarTextoPlanoMultilinea(
    body.textoSuperpuesto,
    300,
  );

  if (esCarruselInicio && !textoSuperpuesto) {
    throw crearError("El texto superpuesto del carrusel es obligatorio.");
  }

  const textoBoton = limpiarTextoSimple(body.textoBoton, 80);
  let enlaceValidado = null;

  if (textoBoton) {
    const rawUrl = normalizarRutaInternaPortal(body.enlaceUrl);
    if (!rawUrl) {
      throw crearError(
        "Seleccioná a qué sección del portal redirecciona el botón.",
      );
    }

    if (esCarruselInicio && !RUTAS_INTERNAS_PERMITIDAS.has(rawUrl)) {
      throw crearError(
        "La sección de redirección seleccionada no pertenece a una ruta válida del portal.",
      );
    }

    enlaceValidado = validarUrlHttp(rawUrl, "redirección del botón", true);
  }

  const slidesDescriptor = parsearArregloJson(
    body.slides,
    "imágenes del carrusel",
  );
  if (!Array.isArray(slidesDescriptor) || slidesDescriptor.length === 0) {
    throw crearError("El espacio debe contar con al menos una imagen.");
  }
  if (slidesDescriptor.length > 15) {
    throw crearError("Se permite un máximo de 15 imágenes en el carrusel.");
  }

  const slidesResueltos = [];
  for (let i = 0; i < slidesDescriptor.length; i++) {
    const item = slidesDescriptor[i];
    if (!item || typeof item !== "object") {
      throw crearError(
        `Descriptor de imagen inválido en la posición #${i + 1}.`,
      );
    }

    const baseImg = resolverFuenteImagenItem(
      item,
      `la posición #${i + 1}`,
      filasPorId,
      uploadedFiles,
    );

    slidesResueltos.push(baseImg);
  }

  return guardarPropuesta(contexto, {
    prefijo: "cg_inicio",
    items: slidesResueltos.map((s) => ({
      ...s,
      titulo: textoSuperpuesto || def.nombre,
      altText,
      enlaceUrl: enlaceValidado,
      metadatos: { textoSuperpuesto, textoBoton },
    })),
  });
}
