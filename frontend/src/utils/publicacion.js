// Qué está viendo hoy el público del portal.
//
// Cuando se edita algo publicado, el registro pasa a "pendiente" (o "rechazado"), pero el portal sigue mostrando
// la versión anterior hasta que se apruebe el cambio. El servidor lo informa en "visibleEnPortal" y, si el
// título cambió, el nombre con el que sigue publicado en "tituloPublicado".

const PUBLICADOS = ["PUBLICADO", "APROBADO"];
const EDICION_EN_CURSO = ["PENDIENTE_APROBACION", "PENDIENTE", "RECHAZADO"];

const estadoDe = (item) => String(item?.estado || "").toUpperCase();

/** ¿La lista que se está viendo es la Papelera? (`pestana` es la clave del filtro del módulo). */
export const esPapelera = (pestana) => pestana === "PAPELERA";

/** El motivo de un rechazo solo se lista en "Rechazados" y en la Papelera. */
export const muestraMotivo = (pestana) => esPapelera(pestana) || ["RECHAZADO", "RECHAZADOS"].includes(pestana);

/** ¿Está publicado según su estado? */
export const estaPublicadoPorEstado = (item) => PUBLICADOS.includes(estadoDe(item));

/** ¿El portal lo está mostrando ahora? Incluye lo publicado que tiene una nueva versión pendiente o rechazada. */
export const estaPublicadoEnPortal = (item) => Boolean(item?.visibleEnPortal) || estaPublicadoPorEstado(item);

/** Una versión nueva (pendiente o rechazada) sobre algo que sigue publicado. */
export const esEdicionSobrePublicado = (item) => Boolean(item?.visibleEnPortal) && EDICION_EN_CURSO.includes(estadoDe(item));

/**
 * ¿La edición rechazada de algo publicado está en la Papelera? Esa edición ya no tiene otro camino (se descarta),
 * así que fuera de la lista de la Papelera el registro se muestra como lo que ve el portal: su título, su contenido
 * y sin el motivo de la edición. `enPapelera` indica si se está viendo la lista de la Papelera (ahí sí va la edición).
 */
export const edicionDescartadaFuera = (item, enPapelera = false) => Boolean(item?.edicionEnPapelera) && !enPapelera;

/** ¿Su edición quedó reemplazada por un pedido de eliminación que el Admin todavía no resolvió? */
export const edicionReemplazada = (item) => Boolean(item?.solicitudEliminacion && item?.visibleEnPortal) && estadoDe(item) === "RECHAZADO";

/**
 * ¿La fila se muestra solo como lo que ve el portal, sin la edición? Con la edición en la Papelera (fuera de esa
 * lista) o reemplazada por un pedido de eliminación: lo que se decide es si se elimina lo publicado.
 */
export const soloLoPublicado = (item, enPapelera = false) => edicionDescartadaFuera(item, enPapelera) || edicionReemplazada(item);

/**
 * Título para mostrar en una lista. Se muestra el nombre con el que está publicado hoy, y no el de la edición:
 *  - en la lista de "Publicados" (`activo`), si hay una versión nueva en revisión o rechazada;
 *  - en cualquier lista menos la Papelera, si la edición rechazada ya se mandó a la Papelera.
 * En los demás casos, el actual.
 */
export const tituloEnLista = (item, activo, actual, enPapelera = false) => {
  const publicado = String(item?.tituloPublicado || "").trim();
  const usaPublicado = activo || soloLoPublicado(item, enPapelera);
  return usaPublicado && publicado && esEdicionSobrePublicado(item) ? publicado : actual;
};

/**
 * Lo publicado que tiene una actualización pendiente o rechazada se muestra como publicado (es lo que ve el portal):
 *  - en la lista de "Publicados" (`activo`), y
 *  - en cualquier lista menos la Papelera (`enPapelera`), si su edición rechazada ya está en la Papelera: esa
 *    edición no tiene otro camino, así que el registro es solo lo publicado (igual que su título y su contenido).
 * Se agrega "estadoVista" / "statusVista" sin tocar el estado real, para que revisar o eliminar sigan trabajando
 * sobre la actualización. La fila muestra también los demás datos publicados (área, cargo, categoría, fechas...);
 * "registro" guarda la actualización completa, que es lo que se edita (ver registroReal).
 */
export const vistaPublicados = (lista, activo, enPapelera = false) =>
  lista.map((item) => {
    if (!esEdicionSobrePublicado(item) || !(activo || soloLoPublicado(item, enPapelera))) return item;
    const status = typeof item.status === "string" ? (item.status === item.status.toUpperCase() ? "PUBLICADO" : "Publicado") : undefined;
    return { ...item, ...datosVisiblesPublicados(item), registro: item, estadoVista: "PUBLICADO", ...(status ? { statusVista: status } : {}) };
  });

/** El registro completo de una fila de vistaPublicados (con la actualización en curso): es lo que abre "Editar". */
export const registroReal = (item) => item?.registro || item;

// Lo que muestra una fila de la lista, tomado de la versión publicada (solo las claves que trae la versión y que usa
// el módulo). El título va aparte (tituloEnLista).
const CLAVES_CON_VALOR = ["category", "fileName", "fileType", "fileSize", "fileUrl", "images", "especialidadNombre", "esServicioClave", "modalidad", "convocatoria", "categoria"];
// Lo publicado puede no tener estos datos: vacío también es lo que ve el portal.
const CLAVES_OPCIONALES = [
  "cargo", "matricula", "imagenUrl", "descripcion", "ubicacion", "disertantes", "duracion", "horario",
  "fechaInicio", "fechaInicioVigencia", "fechaFin", "fechaConvocatoria",
  "bannerUrl", "documentoNombre", "documentoUrl", "documentoTipo", "archivoTipo", "videoUrl",
];
const datosVisiblesPublicados = (item) => {
  const version = item.versionPublicada;
  if (!version || typeof version !== "object") return {};
  const datos = {};
  for (const clave of CLAVES_CON_VALOR) if (clave in item && version[clave] !== undefined && version[clave] !== "") datos[clave] = version[clave];
  for (const clave of CLAVES_OPCIONALES) if (clave in item && version[clave] !== undefined) datos[clave] = version[clave];
  // En el Admin, especialidades y servicios guardan la ubicación como "location".
  if ("location" in item && version.ubicacion !== undefined) datos.location = version.ubicacion || "Sin ubicación asignada";
  return datos;
};

/**
 * Pedido de eliminación que el Admin rechazó: el contenido sigue publicado y el aviso figura en "Rechazados"
 * (salvo que el CM lo haya mandado a la Papelera). Lo informa el servidor en "eliminacionRechazada".
 */
export const tieneEliminacionRechazada = (item) => Boolean(item?.eliminacionRechazada) && !item?.avisoEnPapelera;

/**
 * Parte de un contenido publicado que está en la Papelera, sin que lo publicado salga de las listas: el aviso de
 * una eliminación rechazada o una edición rechazada ("edicionEnPapelera"). Lo informa el servidor.
 */
export const parteEnPapelera = (item) => Boolean(item?.avisoEnPapelera || item?.edicionEnPapelera);

/** ¿Va en la lista de la Papelera? El contenido descartado, o parte de algo publicado (aviso o edición rechazada). */
export const estaEnPapelera = (item) => Boolean(item?.enPapelera || parteEnPapelera(item));

/**
 * ¿Es un rechazado que va en "Rechazados"? No si está en la Papelera (entero o como edición descartada), ni si la
 * edición quedó reemplazada por un pedido de eliminación: vuelve a "Rechazados" si el Admin no acepta eliminarlo.
 */
export const esRechazadoVisible = (item) =>
  estadoDe(item) === "RECHAZADO" && !item?.enPapelera && !item?.edicionEnPapelera && !edicionReemplazada(item);

/** ¿Va en "Rechazados"? Lo rechazado (fuera de la Papelera) y los pedidos de eliminación rechazados. */
export const enRechazados = (item) => esRechazadoVisible(item) || tieneEliminacionRechazada(item);

/** Sin lo que el CM mandó a la Papelera: el Admin no lo ve. */
export const sinPapelera = (lista) => (Array.isArray(lista) ? lista.filter((item) => !item?.enPapelera) : lista);

/**
 * ¿Se puede mandar a la Papelera? Lo rechazado que todavía no está ahí: un contenido que nunca se publicó, o la
 * edición rechazada de algo publicado (va la edición; lo publicado sigue en el portal).
 */
export const esDescartable = (item) => esRechazadoVisible(item);

/**
 * ¿La Papelera es la única salida? Sí para lo rechazado que nunca se publicó: no hay nada que pedir eliminar.
 * La edición rechazada de algo publicado se puede descartar y, además, se puede pedir eliminar lo publicado.
 */
export const soloSeDescarta = (item) => esDescartable(item) && !esEdicionSobrePublicado(item);

/** Días que le quedan a un ítem de la Papelera antes de eliminarse solo (0 si es hoy). */
export const diasEnPapelera = (item) => {
  if (!item?.papeleraVenceEl) return null;
  const dias = Math.ceil((new Date(item.papeleraVenceEl).getTime() - Date.now()) / 86400000);
  return Math.max(0, dias);
};

/**
 * ¿Hay que abrir la versión publicada en vez de la actualización? Sí, si el servidor envió la versión publicada y:
 *  - se entra desde "Visibles al público" a algo publicado que tiene una actualización pendiente o rechazada, o
 *  - la edición ya no cuenta (soloLoPublicado): por ejemplo, al revisar un pedido de eliminación lo que se elimina
 *    es lo publicado.
 */
export const abreVersionPublicada = (item, desdePublicados, enPapelera = false) =>
  Boolean(
    (desdePublicados || soloLoPublicado(item, enPapelera)) &&
      item?.visibleEnPortal &&
      item?.versionPublicada &&
      !PUBLICADOS.includes(estadoDe(item))
  );

/** ¿Lo que espera al Admin es sacarlo del portal (pasarlo a borrador o archivarlo)? */
export const pideRetiro = (item) =>
  ["PENDIENTE_APROBACION", "PENDIENTE"].includes(estadoDe(item)) && ["BORRADOR", "ARCHIVADO"].includes(String(item?.requestedEstado || "").toUpperCase());

/** ¿Tiene una fecha de publicación por cumplirse? Lo programado, o lo pendiente que pide publicarse en una fecha futura. */
export const estaProgramado = (item) => {
  if (!item?.fechaPublicacion) return false;
  const estado = String(item.estadoVista || estadoDe(item)).toUpperCase();
  if (estado === "PROGRAMADO") return true;
  return estado === "PENDIENTE_APROBACION" && String(item.requestedEstado || "").toUpperCase() === "PROGRAMADO" && new Date(item.fechaPublicacion) > new Date();
};

/**
 * Fecha para cargar en el formulario de edición, o null si no hay una programación vigente: una fecha que ya pasó
 * (por ejemplo, la de algo que se publicó solo) no cuenta.
 */
export const fechaProgramadaVigente = (item) => {
  const fecha = item?.fechaPublicacion ? new Date(item.fechaPublicacion) : null;
  if (!fecha || isNaN(fecha)) return null;
  if (["BORRADOR", "ARCHIVADO", "PUBLICADO"].includes(estadoDe(item))) return null;
  return estadoDe(item) === "PROGRAMADO" || fecha > new Date() ? fecha : null;
};

/**
 * ¿Pasarlo a borrador o archivarlo cancela una publicación programada? Todavía no lo ve nadie, así que es directo:
 * no hay nada que retirar del portal ni que aprobar (misma regla que el servidor, flujoEditorial.utils.js).
 */
export const cancelaProgramacion = (item) => estaProgramado(item) && !estaPublicadoEnPortal(item);

export const MENSAJE_CANCELA_PROGRAMACION = "Todavía no se publicó: si lo pasás a borrador se cancela la publicación programada. ¿Querés continuar?";

/** Título de la vista previa al revisar: según si ya está en el portal, si va a estarlo o si se va a retirar. */
export const tituloVistaPrevia = (item) => {
  if (pideRetiro(item)) return "Lo que se va a retirar del portal";
  if (estaPublicadoPorEstado(item)) return "Así se ve en el portal";
  return ["RECHAZADO", "ARCHIVADO"].includes(estadoDe(item)) ? "Así se vería en el portal" : "Así se verá en el portal";
};

/**
 * El mismo registro, pero con los datos de lo que ve el portal. `mapear` es la función que cada vista usa para
 * pasar lo que manda el servidor a su formato. "actualizacionEnRevision" guarda el estado real de la actualización
 * (vacío si la edición ya está en la Papelera o la reemplazó un pedido de eliminación: no queda nada que revisar en Pendientes ni en Rechazados).
 */
export const comoVersionPublicada = (item, mapear = (valor) => valor) => ({
  ...item,
  ...mapear(item.versionPublicada),
  id: item.id,
  solicitudEliminacion: item.solicitudEliminacion,
  eliminacionRechazada: item.eliminacionRechazada,
  edicionEnPapelera: item.edicionEnPapelera,
  versionPublicada: item.versionPublicada,
  actualizacionEnRevision: item.edicionEnPapelera || edicionReemplazada(item) ? null : item.estado,
  retiroEnRevision: pideRetiro(item),
});

/**
 * Lo que se muestra al tocar el título en una lista del CMS: en "Visibles al público" (`activo`), lo que ve hoy el
 * portal; en las demás listas, el contenido tal como está (por ejemplo, la edición pendiente).
 */
export const versionParaVer = (item, activo, enPapelera = false, mapear = undefined) =>
  abreVersionPublicada(item, activo, enPapelera) ? comoVersionPublicada(item, mapear) : item;

/**
 * ¿Eliminarlo requiere que lo apruebe el administrador? Sí si está a la vista del público (o programado).
 * Coincide con la regla del servidor: lo que ya es público no se borra directo, queda una solicitud.
 */
export const requiereAprobacionParaEliminar = (item) => estaPublicadoEnPortal(item) || estadoDe(item) === "PROGRAMADO";

/**
 * ¿Está esperando una decisión del Admin? Lo pendiente de aprobación y lo publicado con un pedido de eliminación
 * (sigue en el portal hasta que el Admin lo resuelva). Es lo que muestra el filtro "Pendientes" del CMS.
 */
export const esperaRevision = (item) =>
  ["PENDIENTE_APROBACION", "PENDIENTE"].includes(estadoDe(item)) || Boolean(item?.solicitudEliminacion);
