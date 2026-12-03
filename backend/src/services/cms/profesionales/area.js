// El área de un profesional: una especialidad o un servicio clave.
//
// Un servicio clave no es una especialidad: el profesional queda asignado a la especialidad genérica
// "Servicio Clave" y el nombre del servicio se guarda en la tabla "area" (puente profesional_area).

import { prisma } from "../../../config/prisma.js";
import { parsearIdBigInt } from "../../../utils/sanitize.utils.js";
import { tieneVersionPublica, conservaVersionPublica, nombreVigente } from "../../../utils/eliminacion.utils.js";

// Registro interno: agrupa a los profesionales de los servicios. No es una especialidad del hospital: no se lista,
// no se puede elegir como área ni se edita o elimina desde el CMS.
export const NOMBRE_SERVICIO_CLAVE = "Servicio Clave";

const noEncontrado = (mensaje) => Object.assign(new Error(mensaje), { statusCode: 404 });

/**
 * Las especialidades y los servicios con el nombre que se muestra hoy (ver nombreVigente): un cambio de nombre
 * todavía no aprobado no tiene que verse en los profesionales asignados.
 * @returns {{ especialidades: {id: bigint, nombre: string}[], servicios: {id: bigint, nombre: string}[] }}
 */
export const cargarAreas = async () => {
  const consulta = { select: { id: true, nombre: true, estado: true, pendingMeta: true } };
  const [especialidades, servicios] = await Promise.all([prisma.especialidad.findMany(consulta), prisma.servicio.findMany(consulta)]);
  const conNombreVigente = (lista) => lista.map((r) => ({ id: r.id, nombre: nombreVigente(r, r.pendingMeta) }));
  return { especialidades: conNombreVigente(especialidades), servicios: conNombreVigente(servicios) };
};

/**
 * El nombre de un servicio cambió (se aprobó la edición, o se editó uno que no está publicado): sus profesionales
 * están asignados por nombre, así que pasan al nombre nuevo para no quedar sueltos.
 */
export const renombrarAreaDeServicio = async (anterior, nuevo) => {
  if (!anterior || !nuevo || anterior === nuevo) return;
  const vieja = await prisma.area.findUnique({ where: { nombre: anterior } });
  if (!vieja) return;
  const destino = await prisma.area.upsert({ where: { nombre: nuevo }, create: { nombre: nuevo }, update: {} });
  await prisma.profesional_area.updateMany({
    where: { areaId: vieja.id, profesional: { especialidad: { nombre: NOMBRE_SERVICIO_CLAVE } } },
    data: { areaId: destino.id },
  });
  await borrarAreaSinUso(anterior);
};

/**
 * Cuántos profesionales dependen de esta especialidad o servicio: los que la tienen asignada y los que siguen
 * publicados en ella aunque tengan una edición (en revisión o rechazada) que los pasa a otra área.
 */
export const contarProfesionalesDelArea = async (registro, esServicio, meta = null) => {
  const profesionales = await prisma.profesional.findMany({
    select: {
      estado: true,
      pendingMeta: true,
      especialidadId: true,
      especialidad: { select: { nombre: true } },
      profesional_area: { select: { area: { select: { nombre: true } } } },
    },
  });
  const nombre = nombreVigente(registro, meta);
  return profesionales.filter((p) => {
    const asignado = esServicio
      ? p.especialidad?.nombre === NOMBRE_SERVICIO_CLAVE && p.profesional_area.some((pa) => pa.area.nombre === nombre)
      : p.especialidadId === registro.id;
    if (asignado) return true;
    const publicada = conservaVersionPublica(p, p.pendingMeta) ? p.pendingMeta.snapshotPublico : null;
    return Boolean(publicada) && Boolean(publicada.esServicioClave) === esServicio && String(publicada.especialidadId) === String(registro.id);
  }).length;
};

/**
 * Un profesional solo se asigna a algo que el portal ya muestra (publicado, o publicado con una edición en revisión).
 * Si el área ya era la del profesional, se deja pasar: editarle otros datos no debe fallar porque su área se despublicó.
 * Las consultas piden pendingMeta a propósito: se omite por defecto (config/prisma.js).
 */
const exigirPublicada = (registro, tipo, yaAsignada) => {
  if (yaAsignada || tieneVersionPublica(registro, registro.pendingMeta)) return;
  throw Object.assign(
    new Error(`${tipo === "servicio" ? "El servicio" : "La especialidad"} "${registro.nombre}" todavía no fue aprobad${tipo === "servicio" ? "o" : "a"} por el Administrador. Elegí ${tipo === "servicio" ? "un servicio publicado" : "una especialidad publicada"}.`),
    { statusCode: 400 }
  );
};

/**
 * Valida el área elegida y devuelve la especialidad a guardar y el nombre del área.
 * `actual` ({ especialidadId, areaNombre }) es el área que ya tiene el profesional, al editar.
 * @returns {{ especialidadId: bigint, areaNombre: string }}
 */
export const resolverArea = async (especialidadId, esServicio, actual = null) => {
  const id = parsearIdBigInt(especialidadId, "ID de área o especialidad");

  if (esServicio) {
    const servicio = await prisma.servicio.findUnique({ where: { id }, omit: { pendingMeta: false } });
    if (!servicio) throw noEncontrado("El servicio seleccionado no existe.");
    const nombreServicio = nombreVigente(servicio, servicio.pendingMeta);
    exigirPublicada(servicio, "servicio", actual?.areaNombre === nombreServicio);

    let generica = await prisma.especialidad.findFirst({ where: { nombre: NOMBRE_SERVICIO_CLAVE } });
    if (!generica) {
      generica = await prisma.especialidad.create({
        data: {
          nombre: NOMBRE_SERVICIO_CLAVE,
          estado: "PUBLICADO",
          descripcion: "Clasificación interna para servicios",
        },
      });
    }
    return { especialidadId: generica.id, areaNombre: nombreServicio };
  }

  const especialidad = await prisma.especialidad.findUnique({ where: { id }, omit: { pendingMeta: false } });
  if (!especialidad || especialidad.nombre === NOMBRE_SERVICIO_CLAVE) throw noEncontrado("La especialidad seleccionada no existe.");
  exigirPublicada(especialidad, "especialidad", actual?.especialidadId === especialidad.id);
  return { especialidadId: especialidad.id, areaNombre: nombreVigente(especialidad, especialidad.pendingMeta) };
};

/** Asigna el área (por nombre) al profesional, creándola si no existe. */
export const asignarArea = async (profesionalId, areaNombre) => {
  if (!areaNombre) return;
  let area = await prisma.area.findFirst({ where: { nombre: areaNombre } });
  if (!area) area = await prisma.area.create({ data: { nombre: areaNombre } });
  await prisma.profesional_area.create({ data: { profesionalId, areaId: area.id } });
};

/** Quita las áreas asignadas al profesional (antes de asignarle la nueva al editar). */
export const quitarAreas = (profesionalId) => prisma.profesional_area.deleteMany({ where: { profesionalId } });

/** Al eliminar o renombrar un servicio se borra también su área anterior, si ya no tiene profesionales. Devuelve cuántas borró. */
export const borrarAreaSinUso = async (nombre) => {
  if (!nombre) return 0;
  const { count } = await prisma.area.deleteMany({ where: { nombre, profesional_area: { none: {} } } });
  return count;
};
