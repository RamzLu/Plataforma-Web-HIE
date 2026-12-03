import { Router } from 'express';

import {
  obtenerContenidosGraficos,
  actualizarEspacioGrafico,
  revisarEspacioGrafico,
  descartarEspacioGrafico,
  restaurarEspacioGrafico,
} from "../controllers/cms/cms.contenidoGrafico.controller.js";
import {
  listarInstitucional,
  crearAutoridad,
  actualizarInstitucional,
  eliminarInstitucional,
  descartarInstitucional,
  restaurarInstitucional,
  revisarInstitucional,
  resolverEliminacionInstitucional,
} from "../controllers/cms/cms.institucional.controller.js";
import { crearControladorEditorial } from "../controllers/cms/editorial.controller.js";
import { MODULOS_EDITORIALES } from "../services/cms/editorial.modulos.js";
import { validar } from "../middlewares/validar.middleware.js";
import { ESQUEMAS_EDITORIALES, esquemaRevision } from "../validation/editorial.schemas.js";
import { obtenerSolicitudesEliminacion, resolverSolicitudEliminacion } from "../controllers/cms/cms.eliminaciones.controller.js";
import { obtenerActividadReciente } from "../controllers/cms/cms.actividad.controller.js";
import { requireCmsAccess, requireAdminAccess, requireCmsOrAdminAccess, vistaCmsAccess } from '../middlewares/auth.middleware.js';
import { parsearIdBigInt } from '../utils/sanitize.utils.js';
import { uploadImagenSingle, uploadImagenesArray } from '../middlewares/upload.middleware.js';

// Panel CMS y Admin: todas las rutas requieren token. El portal público usa /api/portal (portal.routes.js).
const router = Router();

router.param('id', (req, _res, next, id) => {
  try {
    parsearIdBigInt(id, 'ID del recurso');
    next();
  } catch (err) {
    next(err);
  }
});

// ==========================================
// MÓDULOS CON FLUJO EDITORIAL (noticias, documentación, profesionales, especialidades, residencias, capacitaciones)
// Todos exponen las mismas rutas. El CM pide (crear / editar con el campo "estado") y el Admin revisa:
//   GET    /<módulo>                listado (?admin=true: vista interna)
//   POST   /<módulo>                crear
//   PUT    /<módulo>/:id            editar o pedir un cambio de estado (publicar, archivar...)
//   PATCH  /<módulo>/:id/revision   Admin: { decision: "APROBAR" | "RECHAZAR", motivo }
// Cada cuerpo se valida con su esquema (validation/editorial.schemas.js) antes de llegar al controlador.
//   DELETE /<módulo>/:id            eliminar (si está publicado queda una solicitud para el Admin)
//   PATCH  /<módulo>/:id/descartar  CM: manda a la Papelera algo rechazado (/restaurar lo devuelve a Rechazados)
//   PATCH  /<módulo>/:id/editar-publicado  CM: descarta la edición rechazada que está en la Papelera para editar lo publicado
// ==========================================
for (const modulo of MODULOS_EDITORIALES) {
  const controlador = crearControladorEditorial(modulo);
  const archivos = modulo.archivos ? [modulo.archivos] : [];
  const esquemas = ESQUEMAS_EDITORIALES[modulo.ruta];
  router.get(`/${modulo.ruta}`, vistaCmsAccess, controlador.listar);
  // La validación va después de la carga de archivos: en los formularios con archivos el cuerpo se arma ahí.
  router.post(`/${modulo.ruta}`, requireCmsAccess, ...archivos, validar(esquemas.crear), controlador.crear);
  router.put(`/${modulo.ruta}/:id`, requireCmsAccess, ...archivos, validar(esquemas.actualizar), controlador.actualizar);
  router.patch(`/${modulo.ruta}/:id/revision`, requireAdminAccess, validar(esquemaRevision), controlador.revisar);
  router.delete(`/${modulo.ruta}/:id`, requireCmsAccess, controlador.eliminar);
  // Papelera de lo rechazado: solo el CM (requireCmsAccess no admite al Admin). Se vacía sola a los 15 días.
  router.patch(`/${modulo.ruta}/:id/descartar`, requireCmsAccess, controlador.descartar);
  router.patch(`/${modulo.ruta}/:id/restaurar`, requireCmsAccess, controlador.restaurar);
  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición.
  router.patch(`/${modulo.ruta}/:id/editar-publicado`, requireCmsAccess, controlador.editarPublicado);
}

// ==========================================
// MÓDULO: CONTENIDO GRÁFICO
// ==========================================
router.get("/contenido-grafico", vistaCmsAccess, obtenerContenidosGraficos);
router.put(
  "/contenido-grafico/espacio/:espacioKey",
  requireCmsAccess,
  uploadImagenesArray("imagenes", 15),
  actualizarEspacioGrafico
);
// Mismo flujo que los demás módulos: lo que guarda el CM queda pendiente y el Admin lo aprueba o lo rechaza.
router.patch("/contenido-grafico/espacio/:espacioKey/revision", requireAdminAccess, validar(esquemaRevision), revisarEspacioGrafico);
router.patch("/contenido-grafico/espacio/:espacioKey/descartar", requireCmsAccess, descartarEspacioGrafico);
router.patch("/contenido-grafico/espacio/:espacioKey/restaurar", requireCmsAccess, restaurarEspacioGrafico);

// ==========================================
// MÓDULO: INSTITUCIONAL (AUTORIDADES, REDES Y SEDE)
// ==========================================
// :contenidoId (no es numérico, por eso no se llama :id) es "sede", "redes", "orden", "autoridad-<id>" o "nueva-<id>" (ver cms.institucional.service.js).
router.get('/institucional', vistaCmsAccess, listarInstitucional);
router.post('/institucional/autoridades', requireCmsAccess, uploadImagenSingle('archivo'), crearAutoridad);
router.put('/institucional/:contenidoId', requireCmsAccess, uploadImagenSingle('archivo'), actualizarInstitucional);
router.delete('/institucional/:contenidoId', requireCmsAccess, eliminarInstitucional);
router.patch('/institucional/:contenidoId/descartar', requireCmsAccess, descartarInstitucional);
router.patch('/institucional/:contenidoId/restaurar', requireCmsAccess, restaurarInstitucional);
router.patch('/institucional/:contenidoId/revision', requireAdminAccess, validar(esquemaRevision), revisarInstitucional);
router.patch('/institucional/:contenidoId/eliminacion', requireAdminAccess, resolverEliminacionInstitucional);

// ==========================================
// SOLICITUDES DE ELIMINACIÓN (contenido publicado que el CM pidió borrar)
// ==========================================
router.get('/solicitudes-eliminacion', requireAdminAccess, obtenerSolicitudesEliminacion);
router.patch('/solicitudes-eliminacion/:entidad/:id', requireAdminAccess, resolverSolicitudEliminacion);

// ==========================================
// ACTIVIDAD RECIENTE (tabla auditoria)
// ==========================================
router.get('/actividad', requireCmsOrAdminAccess, obtenerActividadReciente);

export default router;
