import api from "./axiosConfig.js";
import { getPortalRouteLabel, resolveGraphicImageUrl } from "../utils/contenidoGraficoPresets.js";

// Las llamadas a /cms/... llevan el token de Keycloak automáticamente (ver axiosConfig.js).

// Los cambios llegan con las imágenes predeterminadas como "preset:<clave>" y las redirecciones como rutas: se pasan
// a la dirección de la imagen y al nombre de la sección, que es lo que se muestra en la comparación.
const urlDeImagen = (valor) => {
  if (!valor.startsWith("preset:")) return valor;
  const url = resolveGraphicImageUrl({ presetKey: valor.slice(7) });
  return url ? new URL(url, window.location.origin).href : "";
};
export const cambioLegible = (cambio) => {
  if (cambio.imagenes) return { ...cambio, imagenes: { antes: cambio.imagenes.antes.map(urlDeImagen), despues: cambio.imagenes.despues.map(urlDeImagen) } };
  if (cambio.campo.endsWith("enlaceUrl")) return { ...cambio, antes: getPortalRouteLabel(cambio.antes), despues: getPortalRouteLabel(cambio.despues) };
  return cambio;
};

/** Las secciones gráficas fijas para el CMS y el Admin, con su edición pendiente o rechazada si la hay. */
export const getContenidosGraficos = async () =>
  (await api.get("/cms/contenido-grafico")).data.map((espacio) => ({ ...espacio, cambios: espacio.cambios.map(cambioLegible) }));

/** Datos publicados de un espacio gráfico puntual, para el portal público. */
export const getEspacioGraficoPublico = async (espacioKey) =>
  (await api.get(`/portal/contenido-grafico/${encodeURIComponent(espacioKey)}`)).data;

/** Guarda la edición de una sección (FormData con textos e imágenes recortadas): queda pendiente de aprobación. */
export const updateContenidoGrafico = async (espacioKey, formData) =>
  (await api.put(`/cms/contenido-grafico/espacio/${encodeURIComponent(espacioKey)}`, formData)).data;

const rutaDe = (espacioKey, accion) => `/cms/contenido-grafico/espacio/${encodeURIComponent(espacioKey)}/${accion}`;

/** Admin: decision "APROBAR" | "RECHAZAR" (con motivo). `version` es la edición que se está viendo. */
export const revisarContenidoGrafico = async (espacioKey, decision, motivo = "", version = null) =>
  (await api.patch(rutaDe(espacioKey, "revision"), { decision, motivo }, { params: version ? { version } : {} })).data;

/** CM: mandar a la Papelera la edición rechazada, o restaurarla. */
export const descartarContenidoGrafico = async (espacioKey) => (await api.patch(rutaDe(espacioKey, "descartar"), {})).data;
export const restaurarContenidoGrafico = async (espacioKey) => (await api.patch(rutaDe(espacioKey, "restaurar"), {})).data;
