import { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import toast from "react-hot-toast";
import PortalLoader from "../../components/ui/PortalLoader";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import MarcaEditado from "../../components/ui/MarcaEditado";
import MiniaturaInstitucional from "../../components/institucional/MiniaturaInstitucional";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import Paginacion from "../../components/ui/Paginacion";
import VistaPortalInstitucional from "../../components/ui/VistaPortalInstitucional";
import { textoDeEstado } from "../../components/ui/estados.js";
import { EtiquetaEliminacion, EtiquetaEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import { CmsDeleteModal } from "../../components/cms/CmsModals";
import CmsInstitucionalEditModal from "../../components/cms/CmsInstitucionalEditModal";
import CmsVistaPortalModal from "../../components/cms/CmsVistaPortalModal";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { AccionesPapelera, AvisoPapelera, BotonADescartar, NotaPapelera } from "../../components/cms/Papelera";
import {
  descartarInstitucional,
  eliminarInstitucional,
  getContenidosInstitucionales,
  guardarInstitucional,
  restaurarInstitucional,
} from "../../api/autoridades.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import { usePaginacion } from "../../hooks/usePaginacion";
import { usePapelera } from "../../hooks/usePapelera";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import { fechaCorta } from "../../utils/fechas.js";
import { ANCHO_VISTA, SECCIONES, autoriaDe, descripcionDe, textoDeBusqueda } from "../../utils/institucional.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import {
  enRechazados,
  esDescartable,
  esperaRevision,
  estaEnPapelera,
  estaPublicadoEnPortal,
  parteEnPapelera,
  registroReal,
  requiereAprobacionParaEliminar,
  soloSeDescarta,
  tieneEliminacionRechazada,
  tituloEnLista,
  versionParaVer,
  vistaPublicados,
} from "../../utils/publicacion.js";
import "../../styles/components/cms/CmsDashboard.css";
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsEspecialidadesView.css";
import "../../styles/pages/cms/CmsResidenciasView.css";
import "../../styles/pages/cms/CmsProfesionalesView.css";
import "../../styles/pages/cms/CmsContenidoGraficoView.css";
import "../../styles/pages/cms/CmsInstitucionView.css";

// La sede, el orden y las redes son fijos: se editan, pero no se crean ni se eliminan. Las autoridades sí.
const fuera = (condicion) => (item) => !item.enPapelera && condicion(item);
const FILTROS = {
  TODOS: fuera(() => true),
  PENDIENTES: fuera(esperaRevision),
  PUBLICADOS: fuera(estaPublicadoEnPortal),
  RECHAZADOS: fuera(enRechazados),
  PAPELERA: estaEnPapelera,
  BORRADORES: fuera((item) => item.estado === "BORRADOR"),
};

const AUTORIDAD_NUEVA = { tipo: "AUTORIDAD" };

const CmsInstitucionView = ({ initialCreateModal = false, onModalOpened }) => {
  const [contenidos, setContenidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("TODOS");
  const [searchTerm, setSearchTerm] = useState("");
  // Si se llegó desde un acceso rápido del dashboard, el formulario arranca abierto.
  const [enEdicion, setEnEdicion] = useState(initialCreateModal ? AUTORIDAD_NUEVA : null);
  const [enVista, setEnVista] = useState(null);
  const [porEliminar, setPorEliminar] = useState(null);

  useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  const traerContenidos = useCallback(
    () =>
      getContenidosInstitucionales()
        .then(setContenidos)
        .catch((error) => toast.error(mensajeDeError(error, "No se pudo cargar el contenido institucional.")))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    traerContenidos();
  }, [traerContenidos]);

  const actualizar = async () => {
    setLoading(true);
    await traerContenidos();
  };

  const papelera = usePapelera({
    descartar: (item) => descartarInstitucional(item.id),
    restaurar: (item) => restaurarInstitucional(item.id),
    recargar: traerContenidos,
  });

  // Con una edición en la Papelera, "Editar" parte de lo publicado. Al guardar, el servidor reemplaza esa edición
  // por la nueva en el mismo paso: no hay nada que descartar antes.
  const editarPublicado = useEditarPublicado({ editarPublicado: async () => {}, abrir: setEnEdicion });

  const guardar = async (id, formData) => {
    setIsSaving(true);
    const toastId = toast.loading("Guardando...");
    try {
      const respuesta = await guardarInstitucional(id, formData);
      toast.success(respuesta.message, { id: toastId, duration: 6000 });
      setEnEdicion(null);
      if (!respuesta.sinCambios) {
        // Se muestra lo que se acaba de guardar: sin la búsqueda que lo dejaría afuera.
        setActiveTab(respuesta.estado === "BORRADOR" ? "BORRADORES" : "PENDIENTES");
        setSearchTerm("");
      }
      await traerContenidos();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo guardar."), { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  const eliminar = async () => {
    setIsSaving(true);
    const toastId = toast.loading("Eliminando autoridad...");
    try {
      const respuesta = await eliminarInstitucional(porEliminar.id);
      toast.success(respuesta.message, { id: toastId, duration: 6000 });
      setPorEliminar(null);
      await traerContenidos();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo eliminar la autoridad."), { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  const enPapelera = activeTab === "PAPELERA";
  const publicados = activeTab === "PUBLICADOS";
  const texto = searchTerm.trim().toLowerCase();
  // El buscador es del listado de autoridades: las otras secciones tienen un solo contenido.
  const filtradosDe = ({ clave, tipos }) =>
    contenidos.filter(
      (item) => tipos.includes(item.tipo) && FILTROS[activeTab](item) && (clave !== "autoridades" || textoDeBusqueda(item).includes(texto))
    );
  const autoridades = filtradosDe(SECCIONES.find((s) => s.clave === "autoridades"));
  const cuenta = (clave) => contenidos.filter(FILTROS[clave]).length;
  const paginacion = usePaginacion(vistaPublicados(autoridades, publicados, enPapelera), 10, [activeTab, searchTerm]);
  const ver = (item) => setEnVista(versionParaVer(item, publicados, enPapelera));

  const fila = (item) => {
    const real = registroReal(item);
    const visto = item.estadoVista ? item.versionPublicada : item;
    const autoria = autoriaDe(visto);
    const avisoRechazado = activeTab === "RECHAZADOS" && tieneEliminacionRechazada(item);
    return (
      <div className="activity-row news-table-row" key={item.id}>
        <div className="col-content" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "15px" }}>
          <MiniaturaInstitucional item={visto} />
          <div
            className="news-title-interactive"
            onClick={() => ver(real)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => activarConTeclado(e, () => ver(real))}
            title="Ver cómo se ve en el portal"
          >
            <span className="activity-title news-title-clamped" style={{ fontWeight: "600", color: "#0c2340", fontSize: "0.95rem" }}>
              {tituloEnLista(item, publicados, item.nombre, enPapelera)}
            </span>
            <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>{descripcionDe(visto)}</span>
            {autoria.editadoPor && (
              <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>Editado por {autoria.editadoPor}</span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
          <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "0.9rem" }}>{autoria.nombre}</span>
          {autoria.fecha && (
            <small style={{ color: "#64748b", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem" }}>
              <CalendarDays size={12} aria-hidden="true" />
              {fechaCorta(autoria.fecha)}
              {autoria.editadoPor && <MarcaEditado />}
            </small>
          )}
        </div>

        <div className="estado-celda">
          {item.solicitudEliminacion && !publicados ? (
            <EtiquetaEliminacion />
          ) : (
            <>
              <EtiquetaEstado estado={item.estadoVista || item.estado} texto={textoDeEstado(item.estadoVista || item.estado)} />
              <SiguePublicado item={item} activo={publicados} />
              <NotaPapelera item={item} />
              <MotivoRechazo item={item} pestana={activeTab} />
              {item.solicitudEliminacion && (
                <div style={{ marginTop: "4px" }}>
                  <EtiquetaEliminacion nota />
                </div>
              )}
              {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} pestana={activeTab} />}
            </>
          )}
        </div>

        <div className="news-actions-cell" style={{ justifyContent: "center", gap: "8px" }}>
          {item.enPapelera || (enPapelera && parteEnPapelera(item)) ? (
            <AccionesPapelera onRestaurar={() => papelera.restaurarItem(real)} ocupado={papelera.ocupado} />
          ) : (
            <>
              <button type="button" onClick={() => editarPublicado.pedirEditar(item)} className="news-action-btn-edit" title="Editar" aria-label="Editar">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
              </button>
              {/* Sin bote si ya espera un pedido de eliminación, o si se puede mandar a la Papelera (esa es la forma de deshacerlo). */}
              {item.tipo === "AUTORIDAD" && !(item.solicitudEliminacion || soloSeDescarta(real) || avisoRechazado) && (
                <button type="button" onClick={() => setPorEliminar(real)} className="news-action-btn-delete" title="Eliminar" aria-label="Eliminar">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                  </svg>
                </button>
              )}
              {(esDescartable(real) || avisoRechazado) && (
                <BotonADescartar item={real} onClick={() => papelera.descartarItem(real)} ocupado={papelera.ocupado} />
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
          activa={activeTab}
          onCambiar={setActiveTab}
          todos
          onActualizar={actualizar}
          actualizando={loading}
          opciones={[
            { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuenta("PENDIENTES") },
            { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuenta("PUBLICADOS") },
            { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuenta("RECHAZADOS") },
            { clave: "PAPELERA", tipo: "papelera", cuenta: cuenta("PAPELERA") },
            { clave: "BORRADORES", tipo: "borrador", cuenta: cuenta("BORRADORES") },
          ]}
        />
      </div>

      <div className="inst-secciones">
        {enPapelera && <AvisoPapelera />}
        {SECCIONES.map((seccion) => {
          const esAutoridades = seccion.clave === "autoridades";
          const filtrados = esAutoridades ? autoridades : filtradosDe(seccion);
          const filas = esAutoridades ? paginacion.itemsPagina : vistaPublicados(filtrados, publicados, enPapelera);
          return (
            <section className="cms-dashboard-card" key={seccion.clave} aria-labelledby={`inst-${seccion.clave}`}>
              <div className="cms-card-heading news-view-header">
                <div>
                  <h3 className="cms-card-title news-view-title" id={`inst-${seccion.clave}`}>
                    {seccion.titulo}
                  </h3>
                  <p className="news-view-subtitle">{seccion.descripcion}</p>
                </div>
                {esAutoridades && (
                  <span className="cms-result-count">
                    {filtrados.length} {filtrados.length === 1 ? "resultado" : "resultados"}
                  </span>
                )}
              </div>

              {esAutoridades && (
                <BarraFiltros
                  crear={{ texto: "+ AÑADIR AUTORIDAD", onClick: () => setEnEdicion(AUTORIDAD_NUEVA) }}
                  busqueda={{ etiqueta: "Buscar autoridades", placeholder: "Buscar por nombre o cargo...", valor: searchTerm, onCambio: setSearchTerm }}
                />
              )}

              <div className="cms-news-table-container cms-tabla cms-tabla--institucional">
                <div className="activity-table-head news-table-head">
                  <div>CONTENIDO</div>
                  <div>EDITOR / FECHA</div>
                  <div>ESTADO</div>
                  <div style={{ textAlign: "center" }}>ACCIONES</div>
                </div>

                <div className="activity-table-body">
                  {loading ? (
                    <PortalLoader message="Cargando..." compact />
                  ) : filas.length === 0 ? (
                    <div className="inst-vacio">
                      {esAutoridades ? "No se encontraron autoridades con los filtros aplicados." : "No hay contenido de esta sección en el estado elegido."}
                    </div>
                  ) : (
                    filas.map(fila)
                  )}
                  {esAutoridades && <Paginacion {...paginacion} etiqueta="contenidos" />}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {enEdicion && (
        <CmsInstitucionalEditModal
          key={enEdicion.id || "nueva"}
          item={enEdicion}
          onClose={() => setEnEdicion(null)}
          onGuardar={guardar}
          isSaving={isSaving}
        />
      )}

      {enVista && (
        <CmsVistaPortalModal
          item={enVista}
          titulo={enVista.tipo === "AUTORIDAD" ? "Vista de la autoridad" : enVista.nombre}
          ancho={ANCHO_VISTA[enVista.tipo]}
          onClose={() => setEnVista(null)}
        >
          <VistaPortalInstitucional item={enVista} />
        </CmsVistaPortalModal>
      )}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={Boolean(porEliminar)}
        onClose={() => setPorEliminar(null)}
        onConfirm={eliminar}
        title="Estás a punto de eliminar esta autoridad"
        itemName={tituloEnLista(porEliminar, true, porEliminar?.nombre, false) || undefined}
        itemType="esta autoridad"
        requiereAprobacion={requiereAprobacionParaEliminar(porEliminar)}
        isDeleting={isSaving}
      />
    </>
  );
};

export default CmsInstitucionView;
