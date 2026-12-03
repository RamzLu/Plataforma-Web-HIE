import { parsearArregloJson } from "../../../../utils/sanitize.utils.js";
import { resolverFuenteImagenItem } from "../formato.js";
import { guardarPropuesta } from "../propuesta.js";
import { crearError, limpiarTextoPlanoMultilinea, limpiarTextoSimple } from "../texto.js";

/**
 * Sección de desplegables fijos (por ejemplo, Información para Pacientes).
 * @param contexto { def, body, files, user, usuarioLocal, uploadedFiles, tipoDb, ubicacionDb, filasExistentes, filasPorId, espacioKey }
 */
export async function actualizarAcordeonFijo(contexto) {
  const { def, body, uploadedFiles, filasPorId } = contexto;
    const slidesDescriptor = parsearArregloJson(
      body.slides,
      "desplegables de la sección",
    );

    if (
      !Array.isArray(slidesDescriptor) ||
      slidesDescriptor.length !== def.cantidadItemsFijos
    ) {
      throw crearError(
        `La sección "${def.nombre}" cuenta con exactamente ${def.cantidadItemsFijos} desplegables fijos; no se permite agregar ni eliminar ítems.`,
      );
    }

    const slidesResueltos = [];

    for (let i = 0; i < slidesDescriptor.length; i++) {
      const item = slidesDescriptor[i];
      if (!item || typeof item !== "object") {
        throw crearError(`Datos inválidos en el desplegable #${i + 1}.`);
      }

      const itemTitulo = limpiarTextoSimple(item.titulo, 120);
      if (!itemTitulo) {
        throw crearError(
          `El título del desplegable #${i + 1} es obligatorio.`,
        );
      }

      const itemTextoDesplegable = limpiarTextoPlanoMultilinea(
        item.textoDesplegable,
        600,
      );
      if (!itemTextoDesplegable) {
        throw crearError(
          `El texto informativo del desplegable #${i + 1} ("${itemTitulo}") es obligatorio.`,
        );
      }

      const itemAltText = limpiarTextoSimple(item.altText, 300);
      if (!itemAltText) {
        throw crearError(
          `El Texto Alternativo (ALT) de la imagen en el desplegable #${i + 1} ("${itemTitulo}") es obligatorio.`,
        );
      }

      const baseImg = resolverFuenteImagenItem(
        item,
        `el desplegable #${i + 1}`,
        filasPorId,
        uploadedFiles,
      );

      slidesResueltos.push({
        ...baseImg,
        titulo: itemTitulo,
        textoDesplegable: itemTextoDesplegable,
        altText: itemAltText,
      });
    }

    return guardarPropuesta(contexto, {
      prefijo: "cg_pacientes",
      items: slidesResueltos.map((s) => ({ ...s, metadatos: { textoDesplegable: s.textoDesplegable } })),
    });
}
