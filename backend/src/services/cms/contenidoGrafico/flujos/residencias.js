import { parsearArregloJson, validarUrlHttp } from "../../../../utils/sanitize.utils.js";
import { RUTAS_INTERNAS_PERMITIDAS, normalizarRutaInternaPortal } from "../definiciones.js";
import { resolverFuenteImagenItem } from "../formato.js";
import { guardarPropuesta } from "../propuesta.js";
import { crearError, limpiarTextoPlanoMultilinea, limpiarTextoSimple } from "../texto.js";

/**
 * Sección Residencias: tarjeta destacada con 1 imagen y botón.
 * @param contexto { def, body, files, user, usuarioLocal, uploadedFiles, tipoDb, ubicacionDb, filasExistentes, filasPorId, espacioKey }
 */
export async function actualizarTarjetaResidencias(contexto) {
  const { def, body, uploadedFiles, filasPorId } = contexto;
    const slidesDescriptor = parsearArregloJson(
      body.slides,
      "imagen de la tarjeta de Residencias",
    );

    if (!Array.isArray(slidesDescriptor) || slidesDescriptor.length !== 1) {
      throw crearError(
        `La sección "${def.nombre}" requiere exactamente 1 imagen asociada.`,
      );
    }

    const item = slidesDescriptor[0];
    if (!item || typeof item !== "object") {
      throw crearError("Datos inválidos de la imagen de Residencias.");
    }

    const baseImg = resolverFuenteImagenItem(
      item,
      "la tarjeta de Residencias",
      filasPorId,
      uploadedFiles,
    );

    const titulo = limpiarTextoSimple(body.titulo || item.titulo, 150);
    if (!titulo) {
      throw crearError("El título de la sección es obligatorio.");
    }

    const parrafoDescripcion = limpiarTextoPlanoMultilinea(
      body.parrafoDescripcion || item.parrafoDescripcion,
      600,
    );
    if (!parrafoDescripcion) {
      throw crearError(
        "El párrafo descriptivo de la sección es obligatorio.",
      );
    }

    const textoBoton = limpiarTextoSimple(
      body.textoBoton || item.textoBoton,
      80,
    );
    if (!textoBoton) {
      throw crearError("El texto del botón es obligatorio.");
    }

    const rawEnlace = normalizarRutaInternaPortal(
      body.enlaceUrl || item.enlaceUrl,
    );
    if (!rawEnlace) {
      throw crearError(
        "Seleccioná la sección del portal a la que redirige el botón.",
      );
    }
    if (!RUTAS_INTERNAS_PERMITIDAS.has(rawEnlace)) {
      throw crearError(
        "La redirección seleccionada no pertenece a una sección válida del portal.",
      );
    }

    const enlaceValidado = validarUrlHttp(
      rawEnlace,
      "redirección del botón",
      true,
    );

    const altText = limpiarTextoSimple(body.altText || item.altText, 300);
    if (!altText) {
      throw crearError("El Texto Alternativo (ALT) es obligatorio.");
    }

    const slideResuelto = {
      ...baseImg,
      titulo,
      parrafoDescripcion,
      textoBoton,
      enlaceUrl: enlaceValidado,
      altText,
    };

    return guardarPropuesta(contexto, {
      prefijo: "cg_residencias",
      items: [{ ...slideResuelto, metadatos: { parrafoDescripcion, textoBoton } }],
    });
}
