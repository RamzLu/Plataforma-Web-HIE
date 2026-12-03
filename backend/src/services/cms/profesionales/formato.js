// Cómo se le muestra un profesional al panel y al portal.

import { supabase } from "../../../config/supabase.js";
import { nombreDeUsuario } from "../../../utils/user.utils.js";
import { BUCKET_FOTOS } from "./foto.js";

export const formatearFecha = (fecha) => {
  if (!fecha) return "Reciente";
  try {
    const d = new Date(fecha);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "America/Argentina/Buenos_Aires",
      });
    }
  } catch {
    // Fecha inválida: se muestra el texto por defecto.
  }
  return "Reciente";
};

// Estado tal como lo entiende el CMS: APROBADO cuenta como publicado (registros anteriores). El borrador es
// borrador, igual que en Noticias y Documentación.
export const estadoDe = (prof) => {
  const estado = (prof?.estado || "").toUpperCase();
  if (estado === "APROBADO") return "PUBLICADO";
  return estado || "PENDIENTE_APROBACION";
};

/** URL pública de la foto de un profesional ("" si no tiene). */
export const urlFoto = (archivo) =>
  archivo ? supabase.storage.from(BUCKET_FOTOS).getPublicUrl(archivo.nombreArchivo).data.publicUrl : "";

/**
 * La versión publicada guardada de un profesional, con el nombre de hoy de su área (pudo cambiar después de guardarla).
 * `areas` es lo que devuelve cargarAreas (area.js).
 */
export const versionPublicadaDe = (id, version, areas) => {
  const area = (version.esServicioClave ? areas.servicios : areas.especialidades).find((a) => String(a.id) === String(version.especialidadId));
  return { ...version, especialidadNombre: area?.nombre || version.especialidadNombre, id, estado: "PUBLICADO", publicado: true, activo: true };
};

/** Un profesional tal como lo lee el panel y el portal. `areas` es lo que devuelve cargarAreas (area.js). */
export const construirItemProfesional = (prof, areas, options = {}) => {
  const pubUrl = urlFoto(prof.archivo);

  // Lógica Puente: Verificamos si está guardado como un Servicio en la tabla Area
  const isServicio = prof.especialidad?.nombre === "Servicio Clave";
  let nombreMostrar =
    areas.especialidades.find((e) => e.id === prof.especialidadId)?.nombre || prof.especialidad?.nombre || "Sin Asignar";
  let realIdForFrontend = prof.especialidadId ? prof.especialidadId.toString() : "";

  if (isServicio && prof.profesional_area && prof.profesional_area.length > 0) {
    nombreMostrar = prof.profesional_area[0].area.nombre;
    const matchedServicio = areas.servicios.find((s) => s.nombre === nombreMostrar);
    if (matchedServicio) {
      realIdForFrontend = matchedServicio.id.toString();
    }
  }

  const estado = options.estado || estadoDe(prof);
  const editor = options.editor || "Editor CMS";
  // Quién lo cargó y quién lo editó por última vez (como en Noticias y Documentación). Los registros anteriores
  // no guardaban el usuario: se usa el nombre que quedó en los metadatos editoriales.
  const creator = prof.creador ? nombreDeUsuario(prof.creador) : options.creator || editor;
  const editedBy = prof.editor ? nombreDeUsuario(prof.editor) : options.editedBy || null;
  const fechaCarga = formatearFecha(prof.createdAt);
  const fechaActualizacion = formatearFecha(options.updatedAt || prof.updatedAt || prof.createdAt);

  return {
    id: prof.id.toString(),
    nombre: prof.nombre,
    apellido: prof.apellido,
    matricula: prof.matricula || "",
    cargo: prof.cargo || "",
    descripcion: prof.descripcion || "",
    especialidadNombre: nombreMostrar,
    esServicioClave: isServicio,
    especialidadId: realIdForFrontend,
    estado,
    publicado: estado === "PUBLICADO",
    activo: prof.activo !== false,
    visibleEnPortal: Boolean(options.visibleEnPortal),
    versionPublicada: options.versionPublicada || null,
    tituloPublicado: options.tituloPublicado || null,
    rejectionReason: options.rejectionReason || null,
    editor,
    creator,
    editedBy,
    fechaCarga,
    fechaActualizacion,
    imagenUrl: pubUrl,
    cambios: options.cambios || [],
    esActualizacion: Boolean(options.esActualizacion),
    requestedEstado: options.requestedEstado || null,
    createdAt: prof.createdAt,
    updatedAt: prof.updatedAt,
  };
};

/** Lo que se devuelve al crear o editar un profesional (sin recalcular el área desde la base). */
export const armarRespuestaGuardado = ({ prof, areaNombre, esServicio, especialidadId, estado, activo, editor, nowIso, visibleEnPortal = false }) => ({
  id: prof.id.toString(),
  nombre: prof.nombre,
  apellido: prof.apellido,
  matricula: prof.matricula || "",
  cargo: prof.cargo || "",
  descripcion: prof.descripcion || "",
  especialidadNombre: areaNombre || prof.especialidad.nombre,
  esServicioClave: esServicio,
  especialidadId: especialidadId.toString(),
  estado: estadoDe({ estado }),
  publicado: false,
  activo,
  visibleEnPortal,
  rejectionReason: null,
  editor,
  creator: prof.creador ? nombreDeUsuario(prof.creador) : editor,
  editedBy: prof.editor ? nombreDeUsuario(prof.editor) : null,
  createdAt: prof.createdAt,
  updatedAt: prof.updatedAt,
  fechaCarga: formatearFecha(prof.createdAt),
  fechaActualizacion: formatearFecha(nowIso),
  imagenUrl: urlFoto(prof.archivo),
});
