import institucional from "../../services/cms/cms.institucional.service.js";

const responder = (accion) => async (req, res, next) => {
  try {
    res.status(200).json(await accion(req));
  } catch (error) {
    next(error);
  }
};

// Portal: solo lo publicado.
export const obtenerInstitucional = responder(() => institucional.obtenerPublico());

// Paneles.
export const listarInstitucional = responder(() => institucional.obtenerParaPanel());
export const crearAutoridad = responder((req) => institucional.guardar(null, req.body, req.file, req.user));
export const actualizarInstitucional = responder((req) => institucional.guardar(req.params.contenidoId, req.body, req.file, req.user));
export const eliminarInstitucional = responder((req) => institucional.eliminar(req.params.contenidoId, req.user));
export const descartarInstitucional = responder((req) => institucional.descartar(req.params.contenidoId, req.user));
export const restaurarInstitucional = responder((req) => institucional.restaurar(req.params.contenidoId, req.user));

// Admin. "version" es la edición que estaba viendo.
export const revisarInstitucional = responder((req) =>
  institucional.revisar(req.params.contenidoId, { ...req.body, version: req.query.version ? String(req.query.version) : null }, req.user)
);
export const resolverEliminacionInstitucional = responder((req) =>
  institucional.resolverEliminacion(req.params.contenidoId, { aprobar: req.body?.aprobar === true, motivo: req.body?.motivo }, req.user)
);
