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

/**
 * Título para mostrar en una lista. Se muestra el nombre con el que está publicado hoy, y no el de la edición:
 *  - en la lista de "Publicados" (`activo`), si hay una versión nueva en revisión o rechazada;
 *  - en cualquier lista menos la Papelera, si la edición rechazada ya se mandó a la Papelera.
 * En los demás casos, el actual.
 */
export const tituloEnLista = (item, activo, actual, enPapelera = false) => {
  const publicado = String(item?.tituloPublicado || "").trim();
  const usaPublicado = activo || edicionDescartadaFuera(item, enPapelera);
  return usaPublicado && publicado && esEdicionSobrePublicado(item) ? publicado : actual;
};

/**
 * Lo publicado que tiene una actualización pendiente o rechazada se muestra como publicado (es lo que ve el portal):
 *  - en la lista de "Publicados" (`activo`), y
 *  - en cualquier lista menos la Papelera (`enPapelera`), si su edición rechazada ya está en la Papelera: esa
 *    edición no tiene otro camino, así que el registro es solo lo publicado (igual que su título y su contenido).
 * Se agrega "estadoVista" / "statusVista" sin tocar el estado real, para que editar, revisar o eliminar sigan
 * trabajando sobre la actualización.
 */
export const vistaPublicados = (lista, activo, enPapelera = false) =>
  lista.map((item) => {
    if (!esEdicionSobrePublicado(item) || !(activo || edicionDescartadaFuera(item, enPapelera))) return item;
    const status = typeof item.status === "string" ? (item.status === item.status.toUpperCase() ? "PUBLICADO" : "Publicado") : undefined;
    // Con la edición rechazada en la Papelera, el registro es solo lo publicado: la fila muestra también su
    // categoría y su archivo (no los de la edición descartada, que ya no se ve en ningún lado).
    const publicada = edicionDescartadaFuera(item, enPapelera) ? datosVisiblesPublicados(item.versionPublicada) : {};
    return { ...item, ...publicada, estadoVista: "PUBLICADO", ...(status ? { statusVista: status } : {}) };
  });

// Lo que muestra una fila de la lista, tomado de la versión publicada (solo las claves que trae): categoría y
// archivo de un documento; cargo, matrícula, área y foto de un profesional.
const CLAVES_VISIBLES = ["category", "fileName", "fileType", "fileSize", "fileUrl", "images", "cargo", "matricula", "especialidadNombre", "esServicioClave", "imagenUrl"];
// Un profesional publicado puede no tener cargo ni matrícula: vacío también es lo que ve el portal.
const PUEDEN_ESTAR_VACIAS = new Set(["cargo", "matricula"]);
const datosVisiblesPublicados = (version) =>
  version && typeof version === "object"
    ? Object.fromEntries(
        CLAVES_VISIBLES.filter((clave) => version[clave] !== undefined && (version[clave] !== "" || PUEDEN_ESTAR_VACIAS.has(clave))).map((clave) => [clave, version[clave]])
      )
    : {};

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

/** ¿Es un rechazado que va en "Rechazados"? (no si está en la Papelera, entero o como edición descartada). */
export const esRechazadoVisible = (item) => estadoDe(item) === "RECHAZADO" && !item?.enPapelera && !item?.edicionEnPapelera;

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
 *  - la edición rechazada ya está en la Papelera y no se está viendo la Papelera (por ejemplo, al revisar un pedido
 *    de eliminación: lo que se elimina es lo publicado, no la edición descartada).
 */
export const abreVersionPublicada = (item, desdePublicados, enPapelera = false) =>
  Boolean(
    (desdePublicados || edicionDescartadaFuera(item, enPapelera)) &&
      item?.visibleEnPortal &&
      item?.versionPublicada &&
      !PUBLICADOS.includes(estadoDe(item))
  );

/**
 * El mismo registro, pero con los datos de lo que ve el portal. `mapear` es la función que cada vista usa para
 * pasar lo que manda el servidor a su formato. "actualizacionEnRevision" guarda el estado real de la actualización
 * (vacío si la edición ya está en la Papelera: no queda nada que revisar en Pendientes ni en Rechazados).
 */
export const comoVersionPublicada = (item, mapear = (valor) => valor) => ({
  ...item,
  ...mapear(item.versionPublicada),
  id: item.id,
  solicitudEliminacion: item.solicitudEliminacion,
  eliminacionRechazada: item.eliminacionRechazada,
  edicionEnPapelera: item.edicionEnPapelera,
  versionPublicada: item.versionPublicada,
  actualizacionEnRevision: item.edicionEnPapelera ? null : item.estado,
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
