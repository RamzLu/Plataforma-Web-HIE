import api from "./axiosConfig.js";
import { cambioLegible } from "./contenidoGrafico.api.js";

// Las llamadas a /cms/... llevan el token de Keycloak automáticamente (ver axiosConfig.js).

/** Portal: { autoridades: [], redesSociales: { facebook, instagram }, sedeCentral }. Solo lo publicado. */
export const getInstitucional = async () => (await api.get("/portal/institucional")).data;

/**
 * Paneles: un registro por contenido (sede central, cada autoridad, el orden y las redes), con su edición, su estado y
 * los cambios. Ids: "sede", "redes", "orden", "autoridad-<id>" y "nueva-<id>".
 */
export const getContenidosInstitucionales = async () =>
  (await api.get("/cms/institucional")).data.map((item) => ({ ...item, cambios: item.cambios.map(cambioLegible) }));

const rutaDe = (id, accion = "") => `/cms/institucional/${encodeURIComponent(id)}${accion && `/${accion}`}`;

/** CM: guarda una edición (FormData), o una autoridad nueva si no hay id. Queda pendiente de aprobación. */
export const guardarInstitucional = async (id, formData) =>
  (id ? await api.put(rutaDe(id), formData) : await api.post("/cms/institucional/autoridades", formData)).data;

export const eliminarInstitucional = async (id) => (await api.delete(rutaDe(id))).data;
export const descartarInstitucional = async (id) => (await api.patch(rutaDe(id, "descartar"), {})).data;
export const restaurarInstitucional = async (id) => (await api.patch(rutaDe(id, "restaurar"), {})).data;

/** Admin: decision "APROBAR" | "RECHAZAR" (con motivo). `version` es la edición que se está viendo. */
export const revisarInstitucional = async (id, decision, motivo = "", version = null) =>
  (await api.patch(rutaDe(id, "revision"), { decision, motivo }, { params: version ? { version } : {} })).data;

/** Admin: resuelve el pedido de eliminar una autoridad publicada. */
export const resolverEliminacionInstitucional = async (id, aprobar, motivo = "") =>
  (await api.patch(rutaDe(id, "eliminacion"), { aprobar, motivo })).data;
