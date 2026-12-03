// Los números y las solicitudes del dashboard del Admin, a partir de las listas de cada módulo.

import { esEdicionSobrePublicado, esperaRevision, estaPublicadoEnPortal, pideRetiro, tituloEnLista, vistaPublicados } from "./publicacion.js";

const COLORES = ["#6d28d9", "#0ea5e9", "#10b981", "#f59e0b", "#f43f5e", "#8b5cf6", "#14b8a6", "#ec4899", "#6366f1"];

/** Lo que ve hoy el portal, con los datos publicados (no los de una edición pendiente). */
export const publicados = (lista = []) => vistaPublicados(lista.filter(estaPublicadoEnPortal), true);

/** Cuántos de la lista se cargaron en el mes en curso. */
export const altasDelMes = (lista, ahora = new Date()) =>
  lista.filter(({ createdAt }) => {
    const fecha = createdAt ? new Date(createdAt) : null;
    return fecha && fecha.getMonth() === ahora.getMonth() && fecha.getFullYear() === ahora.getFullYear();
  }).length;

/** Porciones del gráfico, de mayor a menor. */
export const agrupar = (lista, claveDe) => {
  const cantidades = {};
  for (const item of lista) {
    const clave = claveDe(item) || "Sin asignar";
    cantidades[clave] = (cantidades[clave] || 0) + 1;
  }
  return Object.entries(cantidades)
    .sort(([, a], [, b]) => b - a)
    .map(([name, value], i) => ({ name, value, color: COLORES[i % COLORES.length] }));
};

const tituloDe = (seccion, item) => {
  if (seccion === "profesionales") return `${item.nombre || ""} ${item.apellido || ""}`.trim();
  if (seccion === "graficos" || seccion === "institucional") return item.nombre;
  return item.titulo || item.title || item.nombre;
};

const pedidoDe = (item) => {
  if (item.solicitudEliminacion) return "Pide eliminación";
  if (pideRetiro(item)) return "Pide retirarlo del portal";
  return esEdicionSobrePublicado(item) ? "Edición" : "Contenido nuevo";
};

/** Todo lo que espera una decisión del Admin, lo más reciente primero. */
export const solicitudesPendientes = (listas) =>
  Object.entries(listas)
    .flatMap(([seccion, lista]) =>
      lista.filter(esperaRevision).map((item) => ({
        clave: `${seccion}-${item.esServicio ? "servicio-" : ""}${item.id}`,
        seccion,
        titulo: tituloEnLista(item, false, tituloDe(seccion, item)) || "Sin título",
        pedido: pedidoDe(item),
        autor: item.solicitudEliminacion?.solicitadoPor || item.editedBy || item.editor || item.creator || item.creador || "Editor CMS",
        fecha: item.solicitudEliminacion?.fecha || item.fechaEdicion || item.updatedAt || item.fechaModificacion || item.createdAt || item.fechaAlta,
      }))
    )
    .sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));
