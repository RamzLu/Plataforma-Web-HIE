import { parsearArregloJson, validarUrlHttp } from "../../../../utils/sanitize.utils.js";
import { COLORES_TARJETA_APRENDE, RUTAS_INTERNAS_PERMITIDAS, normalizarRutaInternaPortal } from "../definiciones.js";
import { resolverFuenteImagenItem } from "../formato.js";
import { guardarPropuesta } from "../propuesta.js";
import { crearError, limpiarTextoPlanoMultilinea, limpiarTextoSimple } from "../texto.js";

/**
 * Sección "Aprendé con el Evita": 1 bloque principal + 3 tarjetas fijas.
 * @param contexto { def, body, files, user, usuarioLocal, uploadedFiles, tipoDb, ubicacionDb, filasExistentes, filasPorId, espacioKey }
 */
export async function actualizarSeccionAprende(contexto) {
  const { def, body, uploadedFiles, filasPorId } = contexto;
    const slidesDescriptor = parsearArregloJson(
      body.slides,
      "elementos de Aprendé con el Evita",
    );

    if (
      !Array.isArray(slidesDescriptor) ||
      slidesDescriptor.length !== def.cantidadItemsFijos
    ) {
      throw crearError(
        `La sección "${def.nombre}" requiere exactamente su imagen principal y sus 3 tarjetas fijas.`,
      );
    }

    const slidesResueltos = [];

    for (let i = 0; i < slidesDescriptor.length; i++) {
      const item = slidesDescriptor[i];
      const esPrincipal = i === 0;
      const nombreElemento = esPrincipal
        ? "la imagen principal izquierda"
        : `la tarjeta #${i}`;

      if (!item || typeof item !== "object") {
        throw crearError(`Datos inválidos en ${nombreElemento}.`);
      }

      const baseImg = resolverFuenteImagenItem(
        item,
        nombreElemento,
        filasPorId,
        uploadedFiles,
      );

      const itemAltText = limpiarTextoSimple(item.altText, 300);
      if (!itemAltText) {
        throw crearError(
          `El Texto Alternativo (ALT) de ${nombreElemento} es obligatorio.`,
        );
      }

      if (esPrincipal) {
        const subtituloEncabezado = limpiarTextoSimple(
          item.subtituloEncabezado,
          100,
        );
        if (!subtituloEncabezado) {
          throw crearError(
            "El subtítulo superior del encabezado (ej. EDUCACIÓN PARA LA SALUD) es obligatorio.",
          );
        }

        const tituloEncabezado = limpiarTextoSimple(item.titulo, 150);
        if (!tituloEncabezado) {
          throw crearError(
            "El título principal de la sección (ej. APRENDÉ CON EL EVITA) es obligatorio.",
          );
        }

        const parrafoDescripcion = limpiarTextoPlanoMultilinea(
          item.parrafoDescripcion,
          650,
        );
        if (!parrafoDescripcion) {
          throw crearError(
            "El párrafo descriptivo de Aprendé con el Evita es obligatorio.",
          );
        }

        slidesResueltos.push({
          ...baseImg,
          rolItem: "principal",
          subtituloEncabezado,
          titulo: tituloEncabezado,
          parrafoDescripcion,
          altText: itemAltText,
          enlaceUrl: null,
        });
      } else {
        const etiquetaSuperior = limpiarTextoSimple(
          item.etiquetaSuperior,
          60,
        );
        if (!etiquetaSuperior) {
          throw crearError(
            `La etiqueta superior de la tarjeta #${i} (ej. TIP DE SALUD) es obligatoria.`,
          );
        }

        const tituloTarjeta = limpiarTextoSimple(item.titulo, 120);
        if (!tituloTarjeta) {
          throw crearError(`El título de la tarjeta #${i} es obligatorio.`);
        }

        const rawEnlace = normalizarRutaInternaPortal(item.enlaceUrl);
        if (!rawEnlace) {
          throw crearError(
            `Seleccioná a qué sección del portal redirige "MÁS INFORMACIÓN" en la tarjeta #${i} ("${tituloTarjeta}").`,
          );
        }
        if (!RUTAS_INTERNAS_PERMITIDAS.has(rawEnlace)) {
          throw crearError(
            `La redirección seleccionada en la tarjeta #${i} no pertenece a una sección válida del portal.`,
          );
        }

        const enlaceValidado = validarUrlHttp(
          rawEnlace,
          `redirección de tarjeta #${i}`,
          true,
        );

        slidesResueltos.push({
          ...baseImg,
          rolItem: "tarjeta",
          etiquetaSuperior,
          badgeColor: COLORES_TARJETA_APRENDE[i - 1] || "blue",
          titulo: tituloTarjeta,
          altText: itemAltText,
          enlaceUrl: enlaceValidado,
        });
      }
    }

    return guardarPropuesta(contexto, {
      prefijo: "cg_aprende",
      items: slidesResueltos.map((s) => ({
        ...s,
        metadatos:
          s.rolItem === "principal"
            ? { rolItem: "principal", subtituloEncabezado: s.subtituloEncabezado, parrafoDescripcion: s.parrafoDescripcion }
            : { rolItem: "tarjeta", etiquetaSuperior: s.etiquetaSuperior, badgeColor: s.badgeColor },
      })),
    });
}
