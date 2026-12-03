import { agregarSolicitudesEliminacion } from "../../utils/eliminacion.utils.js";
import { agregarPapelera, descartar, restaurar, exigirFueraDePapelera, descartarEdicionEnPapelera } from "../../services/cms/papelera.service.js";
import { obtenerOCrearUsuarioLocal } from "../../utils/user.utils.js";

// Controlador único de los módulos con flujo editorial (ver services/cms/editorial.modulos.js).
// El cuerpo llega validado (middlewares/validar.middleware.js).
// Respuestas: listar -> [registros]; crear / actualizar / revisar -> { message, data: registro };
// eliminar -> { message, ... } (202 si queda una solicitud de eliminación para el administrador).

/** Unifica la respuesta: el registro siempre va en "data", sea cual sea la clave con que lo devuelva el servicio. */
export const unificarRespuesta = (resultado, clave) => {
  const { message, ...resto } = resultado || {};
  return { message, data: resto[clave] ?? resto.data ?? null };
};

export const crearControladorEditorial = (modulo) => {
  const envolver = (fn) => async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      next(error);
    }
  };

  // Todo lo que guarda necesita al usuario: se busca mientras se hacen las primeras consultas. El resultado queda en el
  // request; si falla, lo vuelve a pedir (y responde el error) el servicio.
  const envolverGuardado = (fn) =>
    envolver((req, res) => {
      Promise.resolve(obtenerOCrearUsuarioLocal(req.user)).catch(() => {});
      return fn(req, res);
    });

  return {
    listar: envolver(async (req, res) => {
      const esVistaAdmin = req.adminView === true;
      const registros = await modulo.listar(esVistaAdmin);
      if (!esVistaAdmin) return res.status(200).json(registros);
      const conSolicitudes = await agregarSolicitudesEliminacion(registros, modulo.entidad);
      res.status(200).json(await agregarPapelera(conSolicitudes, modulo.entidad));
    }),

    crear: envolverGuardado(async (req, res) => {
      res.status(201).json(unificarRespuesta(await modulo.crear(req), modulo.clave));
    }),

    actualizar: envolverGuardado(async (req, res) => {
      if (modulo.papelera) {
        const modelo = modulo.papelera.modeloDe(req);
        // Lo que está en la Papelera no se edita: primero se restaura.
        const fila = await exigirFueraDePapelera(modelo, req.params.id);
        // Si lo que está en la Papelera es solo la edición rechazada de algo publicado, la edición nueva la reemplaza:
        // primero se vuelve a lo publicado para que los cambios se midan contra el portal (y no contra lo descartado).
        if (fila) await descartarEdicionEnPapelera(modelo, req.params.id, req.user, fila);
      }
      res.status(200).json(unificarRespuesta(await modulo.actualizar(req), modulo.clave));
    }),

    // CM: antes de abrir el formulario para editar lo publicado, descarta la edición rechazada que está en la Papelera.
    editarPublicado: envolver(async (req, res) => {
      const descartada = await descartarEdicionEnPapelera(modulo.papelera.modeloDe(req), req.params.id, req.user);
      res.status(200).json({
        message: descartada
          ? "Se descartó la edición que estaba en la Papelera. Ya podés editar la versión publicada."
          : "No había una edición en la Papelera.",
        descartada,
      });
    }),

    revisar: envolverGuardado(async (req, res) => {
      // El cuerpo ya pasó por esquemaRevision (validation/editorial.schemas.js): decision y motivo son válidos.
      const { decision, motivo } = req.body;
      res.status(200).json(unificarRespuesta(await modulo.revisar(req, { decision, motivo: motivo || null }), modulo.clave));
    }),

    // Papelera de lo rechazado (solo el CM; el Admin no interviene).
    descartar: envolver(async (req, res) => {
      res.status(200).json(await descartar(modulo.papelera.modeloDe(req), req.params.id, req.user));
    }),

    restaurar: envolver(async (req, res) => {
      res.status(200).json(await restaurar(modulo.papelera.modeloDe(req), req.params.id, req.user));
    }),

    eliminar: envolverGuardado(async (req, res) => {
      // De la Papelera no se elimina a mano: solo se restaura, y se elimina sola a los 15 días.
      if (modulo.papelera) {
        await exigirFueraDePapelera(
          modulo.papelera.modeloDe(req),
          req.params.id,
          "Lo que está en la Papelera no se puede eliminar a mano: se elimina solo a los 15 días. Podés restaurarlo."
        );
      }
      const resultado = await modulo.eliminar(req);
      res.status(resultado?.solicitudEliminacion ? 202 : 200).json(resultado);
    }),
  };
};
