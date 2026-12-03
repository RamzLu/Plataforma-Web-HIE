// Qué datos tiene cada contenido institucional, cómo se validan y cómo se comparan. No consulta nada.
//
// Tipos: SEDE (tarjeta de la sede central en "Acerca de"), AUTORIDAD (una por persona), ORDEN (en qué orden se ven las
// autoridades) y REDES (enlaces del pie de página).

import { crearError, limpiarTextoPlanoMultilinea, limpiarTextoSimple } from "../contenidoGrafico/texto.js";

export const DEFAULT_SEDE_CENTRAL = {
  titulo: "Edificio Principal - Hospital Evita",
  tagSuperior: "SEDE CENTRAL",
  direccion: "Av. José de Luca Barberis N° 250, Formosa, Argentina",
  parrafoDescripcion:
    "Infraestructura médica de vanguardia con 19.000 m² cubiertos diseñados bajo normas internacionales de arquitectura hospitalaria. Alberga la Guardia Central de Urgencias (24 hs), bloques quirúrgicos inteligentes, unidades de cuidados intensivos y el centro de diagnóstico por imágenes.",
  badgeAtencion: "Guardia Activa 24 Hs.",
  altText: "Edificio Principal Hospital Evita",
};

// [campo, etiqueta en la comparación, nombre en los avisos, largo máximo, ¿obligatorio?, ¿varias líneas?]
// Los largos son los mismos que pone el formulario (frontend/src/components/cms/CmsInstitucionalEditModal.jsx).
const CAMPOS = {
  SEDE: [
    ["tagSuperior", "Etiqueta superior", "La etiqueta superior", 60, true],
    ["titulo", "Título", "El título", 150, true],
    ["direccion", "Ubicación", "La ubicación", 200, true],
    ["parrafoDescripcion", "Descripción", "La descripción", 600, true, true],
    ["badgeAtencion", "Aviso de atención", "El aviso de atención", 60, false],
    ["altText", "Texto alternativo", "El texto alternativo", 150, true],
  ],
  AUTORIDAD: [
    ["nombre", "Nombre", "El nombre", 150, true],
    ["cargo", "Cargo", "El cargo", 150, true],
    ["descripcion", "Reseña", "La reseña", 300, false, true],
  ],
  REDES: [
    ["facebook", "Facebook", "El enlace de Facebook", 255, true],
    ["instagram", "Instagram", "El enlace de Instagram", 255, true],
  ],
};
const DOMINIOS = { facebook: ["facebook.com", "fb.com"], instagram: ["instagram.com"] };

const enlaceDeRed = (valor, red, nombre) => {
  let url = null;
  try {
    url = new URL(valor);
  } catch {
    // Queda en null: se avisa abajo.
  }
  const host = url?.hostname.toLowerCase() || "";
  if (!url || !["http:", "https:"].includes(url.protocol) || !DOMINIOS[red].some((d) => host === d || host.endsWith(`.${d}`))) {
    throw crearError(`${nombre} no es válido: copiá la dirección completa, que empieza con https:// y es de ${DOMINIOS[red][0]}.`);
  }
  return url.toString();
};

/** Los datos que mandó el CM, limpios (400 si falta algo o se pasa de largo). La imagen va aparte. */
export const validarDatos = (tipo, body = {}) => {
  if (tipo === "ORDEN") {
    const ids = Array.isArray(body.ordenIds) ? body.ordenIds.map(String) : String(body.ordenIds || "").split(",").filter(Boolean);
    if (ids.length === 0 || ids.some((id) => !/^\d+$/.test(id)) || new Set(ids).size !== ids.length) {
      throw crearError("El orden de las autoridades no es válido.");
    }
    return { ordenIds: ids };
  }
  const datos = {};
  for (const [campo, , nombre, max, obligatorio, multilinea] of CAMPOS[tipo]) {
    const limpiar = multilinea ? limpiarTextoPlanoMultilinea : limpiarTextoSimple;
    const valor = limpiar(body[campo], max + 1);
    if (obligatorio && !valor) throw crearError(`${nombre} es un dato obligatorio.`);
    datos[campo] = tipo === "REDES" && valor.length <= max ? enlaceDeRed(valor, campo, nombre) : valor;
    if (datos[campo].length > max) throw crearError(`${nombre} no puede superar los ${max} caracteres.`);
  }
  return datos;
};

const texto = (valor) => String(valor ?? "").replace(/\r\n/g, "\n").trim();
const listaDe = (autoridades = []) => autoridades.map((a, i) => `${i + 1}. ${a.nombre}`).join("\n");

/** Comparación "antes / nuevo" de dos versiones. La imagen predeterminada de la sede va como "preset:foto-sede". */
export const cambiosDe = (tipo, antes, despues) => {
  if (tipo === "ORDEN") {
    const [a, d] = [listaDe(antes.autoridades), listaDe(despues.autoridades)];
    return a === d ? [] : [{ campo: "orden", label: "Orden en el portal", tipo: "text", antes: a, despues: d }];
  }
  const cambios = CAMPOS[tipo]
    .filter(([campo]) => texto(antes[campo]) !== texto(despues[campo]))
    .map(([campo, label]) => ({ campo, label, tipo: "text", antes: texto(antes[campo]), despues: texto(despues[campo]) }));
  if (tipo !== "REDES") {
    const imagenDe = (v) => v.imagenUrl || (tipo === "SEDE" ? "preset:foto-sede" : "");
    const [a, d] = [imagenDe(antes), imagenDe(despues)];
    if (a !== d) {
      cambios.push({
        campo: "imagen",
        label: "Fotografía",
        tipo: "image",
        antes: a ? "Foto anterior" : "Sin foto",
        despues: d ? "Foto nueva" : "Sin foto",
        imagenes: { antes: [a].filter(Boolean), despues: [d].filter(Boolean) },
      });
    }
  }
  return cambios;
};

/** El orden pedido sobre las autoridades que hay hoy: las que ya no están se saltean y las nuevas van al final. */
export const aplicarOrden = (autoridades, ordenIds = []) => {
  const porId = new Map(autoridades.map((a) => [String(a.registroId), a]));
  const pedidas = ordenIds.map((id) => porId.get(String(id))).filter(Boolean);
  return [...pedidas, ...autoridades.filter((a) => !pedidas.includes(a))];
};
