import MarcaEditado from "../../components/ui/MarcaEditado";
import { EtiquetaTipo } from "../../components/ui/EtiquetaCategoria";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import { mensajeDeError } from "../../utils/mensajeDeError";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import { useState, useEffect } from "react";
import { CalendarDays, Stethoscope } from "lucide-react";
import toast from "react-hot-toast";
import keycloak from "../../config/keycloak";
import { getEspecialidades, createEspecialidad, updateEspecialidad, deleteEspecialidad } from "../../api/especialidades.api.js";
import { recordCmsActivity } from "../../utils/cmsActivityLogger.js";
import "../../styles/components/cms/CmsDashboard.css"; 
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsEspecialidadesView.css"; 
import "../../styles/pages/cms/CmsResidenciasView.css";
import {
  CmsDeleteModal,
  CmsUnsavedChangesModal,
  CmsConfirmDraftModal,
} from "../../components/cms/CmsModals";
import VistaPortalEspecialidad from "../../components/ui/VistaPortalEspecialidad";

// Largos máximos de cada campo (los mismos que acepta el servidor).
const MAX = { nombre: 150, descripcion: 10000, ubicacion: 1000, horarios: 2000, informacionDerivacion: 10000 };

// Fecha corta dd/mm/aaaa, como en los demás módulos.
const fechaCorta = (valor) => {
  const fecha = valor ? new Date(valor) : null;
  return fecha && !isNaN(fecha) ? fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
};

const listaDeRequisitos = (texto) => String(texto || "").split("\n").map((r) => r.trim()).filter(Boolean);
import SiguePublicado from "../../components/cms/SiguePublicado";
import { EtiquetaEliminacion, EtiquetaEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import { estaPublicadoEnPortal, requiereAprobacionParaEliminar, tituloEnLista, vistaPublicados, esDescartable, soloSeDescarta, esperaRevision, tieneEliminacionRechazada, estaEnPapelera, parteEnPapelera, versionParaVer } from "../../utils/publicacion.js";
import CmsVistaPortalModal from "../../components/cms/CmsVistaPortalModal";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import { textoDeEstadoConPedido } from "../../components/ui/estados.js";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import { usePapelera } from "../../hooks/usePapelera";
import { AccionesPapelera, BotonADescartar, NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import { descartarEspecialidad, restaurarEspecialidad, editarPublicadoEspecialidad } from "../../api/especialidades.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import { useCambiosReales } from "../../hooks/useCambiosReales";

const CmsEspecialidadesView = ({ initialCreateModal = false, onModalOpened }) => {
  const [especialidades, setEspecialidades] = useState([]);
  // Contenido que se está viendo como en el portal (al tocar su título en la lista).
  const [itemEnVista, setItemEnVista] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState("TODOS");  
  const [filtroTipo, setFiltroTipo] = useState("TODOS");
  const [searchTerm, setSearchTerm] = useState("");

  // Si se llegó desde un acceso rápido del dashboard, el modal de crear arranca abierto
  // (los demás campos ya empiezan con los valores de un contenido nuevo).
  const [showModal, setShowModal] = useState(Boolean(initialCreateModal));
  const [editingId, setEditingId] = useState(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showConfirmDraftModal, setShowConfirmDraftModal] = useState(false);

  const [formData, setFormData] = useState({
    nombre: "", descripcion: "", ubicacion: "", horarios: "", 
    requisitos: "", informacionDerivacion: "", 
    esServicio: false, estado: "PUBLICADO"
  });

  // Cambios reales: si se edita algo y se vuelve a dejar como estaba, el botón de guardar se vuelve a deshabilitar.
  const hayCambios = useCambiosReales(hasUnsavedChanges, { formData });

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemAEliminar, setItemAEliminar] = useState(null);

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerDatos = () =>
    getEspecialidades(true)
      .then((data) => setEspecialidades(Array.isArray(data) ? data : []))
      .catch(() => toast.error("Error al cargar los datos."))
      .finally(() => setLoading(false));

  // Recarga a pedido: muestra la carga y después trae los datos.
  const cargarDatos = async () => {
    setLoading(true);
    await traerDatos();
  };

  // "loading" ya empieza en true: la primera carga no necesita marcarlo.
  useEffect(() => { traerDatos(); }, []);

  const handleCloseAttempt = () => {
    if (hayCambios) {
      setShowUnsavedModal(true);
    } else {
      setShowModal(false);
    }
  };

  const handleForceClose = () => {
    setShowUnsavedModal(false);
    setShowModal(false);
    setHasUnsavedChanges(false);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData({ 
      nombre: "", descripcion: "", ubicacion: "", horarios: "", 
      requisitos: "", informacionDerivacion: "", 
      esServicio: false, estado: "PUBLICADO" 
    });
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  // El modal ya arrancó abierto (ver el estado inicial de showModal): solo se avisa al panel para que no lo reabra.
  useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  const handleOpenEdit = (esp) => {
    setEditingId(esp.id);
    setFormData({
      nombre: esp.nombre || "", 
      descripcion: esp.descripcion || "",
      ubicacion: esp.ubicacion || "", 
      horarios: esp.horarios || "",
      requisitos: esp.requisitos ? esp.requisitos.join("\n") : "",
      informacionDerivacion: esp.informacionDerivacion || "",
      esServicio: esp.esServicio, 
      // Igual que en Noticias: un borrador (o algo archivado) sigue en borrador, lo pendiente conserva lo que se
      // había pedido y lo demás (publicado o rechazado, que se corrige para reenviarlo) arranca en publicar.
      estado:
        ["BORRADOR", "ARCHIVADO"].includes(String(esp.estado || "").toUpperCase()) ||
        (String(esp.estado || "").toUpperCase() === "PENDIENTE_APROBACION" && ["BORRADOR", "ARCHIVADO"].includes(String(esp.requestedEstado || "").toUpperCase()))
          ? "BORRADOR"
          : "PUBLICADO"
    });
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  const handleSave = async (e, forcedEstado = null, bypassDraftWarning = false) => {
    e?.preventDefault?.();
    if (editingId && !hayCambios) {
      return toast.error("No se detectaron cambios para actualizar.");
    }
    if (!formData.nombre.trim()) {
      setShowUnsavedModal(false);
      return toast.error("El nombre es obligatorio.");
    }
    const estadoFinal = forcedEstado || formData.estado;
    if (estadoFinal === "BORRADOR" && !bypassDraftWarning) {
      setShowUnsavedModal(false);
      setShowConfirmDraftModal(true);
      return;
    }
    setShowConfirmDraftModal(false);
    setShowUnsavedModal(false);

    const payload = {
      ...formData,
      nombre: formData.nombre.trim(),
      descripcion: formData.descripcion.trim(),
      ubicacion: formData.ubicacion.trim(),
      horarios: formData.horarios.trim(),
      informacionDerivacion: formData.informacionDerivacion.trim(),
      estado: estadoFinal,
      requisitos: formData.requisitos.split("\n").map(r => r.trim()).filter(r => r),
      editor: keycloak?.tokenParsed?.name || keycloak?.idTokenParsed?.name || keycloak?.tokenParsed?.preferred_username || ""
    };

    setIsSaving(true);
    try {
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }
      let resp;
      if (editingId) {
        resp = await updateEspecialidad(editingId, payload);
      } else {
        resp = await createEspecialidad(payload);
      }

      // Lo que quedó guardado: pasar a borrador algo publicado no lo deja en borrador, queda pendiente del Admin.
      const quedoEnBorrador = String(resp?.data?.estado || "").toUpperCase() === "BORRADOR";
      const nombreTipo = formData.esServicio ? "el servicio" : "la especialidad";
      toast.success(
        quedoEnBorrador
          ? editingId ? "Borrador actualizado con éxito." : "Borrador guardado con éxito."
          : estadoFinal === "BORRADOR"
          ? `Solicitud para pasar ${nombreTipo} a Borrador enviada al administrador para su aprobación.`
          : editingId
          ? "Modificaciones enviadas a revisión del administrador."
          : `${formData.esServicio ? "Servicio enviado" : "Especialidad enviada"} a revisión del administrador para su aprobación.`
      );
      setActiveTab(quedoEnBorrador ? "BORRADORES" : "PENDIENTES");

      setShowModal(false);
      setHasUnsavedChanges(false);
      cargarDatos();
    } catch (error) {
      toast.error(mensajeDeError(error, "Error al guardar."));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = (esp) => { setItemAEliminar(esp); setShowDeleteModal(true); };

  const executeDelete = async () => {
    setIsDeleting(true); 
    try {
      const respuesta = await deleteEspecialidad(itemAEliminar.id, itemAEliminar.esServicio);
      // Si el contenido está publicado, el backend no lo borra: queda una solicitud para el administrador.
      if (respuesta?.solicitudEliminacion) {
        toast.success(respuesta.message, { duration: 6000 });
        setShowDeleteModal(false);
        // El pedido queda registrado en el servidor: se vuelve a pedir la lista para que la fila lo muestre.
        cargarDatos();
        return;
      }
      const tipo = itemAEliminar.esServicio ? "servicio" : "especialidad";
      recordCmsActivity({
        titulo: `Eliminó ${tipo}: "${itemAEliminar.nombre || ""}"`,
        categoria: itemAEliminar.esServicio ? "Servicios" : "Especialidades",
        editor: keycloak?.tokenParsed?.name || "Editor CMS",
        estado: "ELIMINADO",
      });
      toast.success("Eliminado con éxito.");
      setShowDeleteModal(false);
      cargarDatos();
    } catch (error) {
      const msg = mensajeDeError(error, "Error al intentar eliminar.");
      toast.error(msg, { duration: 5000 });
      setShowDeleteModal(false);
    } finally {
      setIsDeleting(false); 
    }
  };

  // Papelera de lo rechazado: mandar a la Papelera y restaurar (solo el CM; se vacía sola a los 15 días).
  const papelera = usePapelera({
    descartar: (item) => descartarEspecialidad(item.id, { esServicio: item.esServicio }),
    restaurar: (item) => restaurarEspecialidad(item.id, { esServicio: item.esServicio }),
    recargar: cargarDatos,
  });

  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición
  // (con confirmación) y el formulario se abre con la versión publicada, no con lo descartado.
  const editarPublicado = useEditarPublicado({
    editarPublicado: (item) => editarPublicadoEspecialidad(item.id, { esServicio: item.esServicio }),
    recargar: cargarDatos,
    lista: especialidades,
    abrir: (item) => handleOpenEdit(item),
  });

  // Cantidad por filtro (lo publicado con una actualización en revisión cuenta también como publicado).
  const cuentas = { PAPELERA: 0, PUBLICADOS: 0, PENDIENTES: 0, RECHAZADOS: 0, BORRADORES: 0, ARCHIVADOS: 0 };
  especialidades.forEach((esp) => {
    if (esp.enPapelera) {
      cuentas.PAPELERA++;
      return;
    }
    const e = (esp.estado || "PUBLICADO").toUpperCase();
    if (parteEnPapelera(esp)) cuentas.PAPELERA++;
    if (tieneEliminacionRechazada(esp)) cuentas.RECHAZADOS++;
    if (estaPublicadoEnPortal(esp)) cuentas.PUBLICADOS++;
    if (esperaRevision(esp)) cuentas.PENDIENTES++;
    if (e === "RECHAZADO" && !esp.edicionEnPapelera) cuentas.RECHAZADOS++;
    else if (e === "BORRADOR") cuentas.BORRADORES++;
    else if (e === "ARCHIVADO") cuentas.ARCHIVADOS++;
  });

  const datosFiltrados = especialidades.filter((esp) => {
    if (activeTab === "PAPELERA" ? !estaEnPapelera(esp) : esp.enPapelera) return false;
    const estadoItem = (esp.estado || "PUBLICADO").toUpperCase();
    let matchEstado = false;
    if (activeTab === "TODOS" || activeTab === "PAPELERA") {
      matchEstado = true;
    } else if (activeTab === "PUBLICADOS") {
      matchEstado = estaPublicadoEnPortal(esp);
    } else if (activeTab === "PENDIENTES") {
      matchEstado = esperaRevision(esp);
    } else if (activeTab === "RECHAZADOS") {
      matchEstado = (estadoItem === "RECHAZADO" && !esp.edicionEnPapelera) || tieneEliminacionRechazada(esp);
    } else if (activeTab === "BORRADORES") {
      matchEstado = estadoItem === "BORRADOR";
    } else if (activeTab === "ARCHIVADOS") {
      matchEstado = estadoItem === "ARCHIVADO";
    }

    let matchTipo = true;
    if (filtroTipo === "ESPECIALIDADES") matchTipo = esp.esServicio === false;
    if (filtroTipo === "SERVICIOS") matchTipo = esp.esServicio === true;

    const query = searchTerm.trim().toLowerCase();
    const matchSearch =
      !searchTerm ||
      (esp.nombre && esp.nombre.toLowerCase().includes(query)) ||
      (esp.ubicacion && esp.ubicacion.toLowerCase().includes(query)) ||
      (esp.descripcion && esp.descripcion.toLowerCase().includes(query));

    return matchEstado && matchTipo && matchSearch;
  });
  // Lo que se edita es (o fue) público: pasarlo a borrador lo retira del portal y necesita la aprobación del Admin.
  const itemEditado = editingId ? especialidades.find((e) => String(e.id) === String(editingId) && e.esServicio === formData.esServicio) : null;
  const editandoPublicado = Boolean(itemEditado && (estaPublicadoEnPortal(itemEditado) || itemEditado.visibleEnPortal));

  const paginacion = usePaginacion(vistaPublicados(datosFiltrados, activeTab === "PUBLICADOS", activeTab === "PAPELERA"), 10, [activeTab, filtroTipo, searchTerm]);

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
                    activa={activeTab}
                    onCambiar={setActiveTab}
                    todos
                    onActualizar={cargarDatos}
                    actualizando={loading}
                    opciones={[
                      { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuentas.PENDIENTES },
                      { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuentas.PUBLICADOS },
                      { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuentas.RECHAZADOS },
                      { clave: "PAPELERA", tipo: "papelera", cuenta: cuentas.PAPELERA },
                      { clave: "BORRADORES", tipo: "borrador", cuenta: cuentas.BORRADORES },
                      // Lo archivado ya no se pide desde el formulario (se usa Borrador): solo se muestra si queda alguno.
                      ...(cuentas.ARCHIVADOS > 0 ? [{ clave: "ARCHIVADOS", tipo: "archivado", cuenta: cuentas.ARCHIVADOS }] : []),
          ]}
                  />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading news-view-header">
          <div>
            <h3 className="cms-card-title news-view-title">
              Listado de especialidades y servicios
            </h3>
            <p className="news-view-subtitle">
              Cargá las especialidades y los servicios clave. Lo que apruebe el Administrador se publicará en el portal.
            </p>
          </div>
          <span className="cms-result-count">{datosFiltrados.length} {datosFiltrados.length === 1 ? "resultado" : "resultados"}</span>
        </div>

      <BarraFiltros
        crear={{ texto: "+ AÑADIR ESPECIALIDAD O SERVICIO", onClick: handleOpenCreate }}
          busqueda={{ etiqueta: "Buscar especialidad o servicio", placeholder: "Buscar por nombre o ubicación...", valor: searchTerm, onCambio: setSearchTerm }}
          select={{
            etiqueta: "Clasificación",
            valor: filtroTipo,
            onCambio: setFiltroTipo,
            opciones: [
              { valor: "TODOS", texto: "Todas" },
              { valor: "ESPECIALIDADES", texto: "Especialidades médicas" },
              { valor: "SERVICIOS", texto: "Servicios clave" },
            ],
          }}
        />

      {activeTab === "PAPELERA" && <AvisoPapelera />}
      <div className="cms-news-table-container cms-tabla cms-tabla--especialidades">
        <div className="activity-table-head news-table-head">
          <div>SERVICIO / ESPECIALIDAD</div>
          <div className="cms-col-secundaria">EDITOR / FECHA</div>
          <div>TIPO</div>
          <div>UBICACIÓN</div>
          <div>ESTADO</div>
          <div style={{ textAlign: "center" }}>ACCIONES</div>
        </div>

        <div className="activity-table-body">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando listado..." compact />
            </div>
          ) : 
           datosFiltrados.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No se encontraron registros que coincidan con los filtros aplicados.
            </div> 
          ) : (
            paginacion.itemsPagina.map((esp) => (
              <div className="activity-row news-table-row" key={esp.id + (esp.esServicio ? 'srv' : 'esp')}>
                
                <div className="col-content" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "12px" }}>
                  <div
                    className="cms-esp-item-icon"
                    style={{
                      display: "grid",
                      width: "42px",
                      height: "42px",
                      flexShrink: 0,
                      placeItems: "center",
                      border: "1px solid var(--color-blue-100)",
                      borderRadius: "13px",
                      background: "var(--color-blue-50)",
                      color: "var(--color-blue-600)",
                    }}
                  >
                    <Stethoscope size={18} />
                  </div>
                  <div
                    className="news-title-interactive"
                    onClick={() => setItemEnVista(versionParaVer(esp, activeTab === "PUBLICADOS", activeTab === "PAPELERA"))}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => activarConTeclado(e, () => setItemEnVista(versionParaVer(esp, activeTab === "PUBLICADOS", activeTab === "PAPELERA")))}
                    title="Ver cómo se ve en el portal"
                  >
                    <span className="activity-title news-title-clamped" style={{ fontWeight: "600", color: "#0c2340", fontSize: "0.95rem", display: "block" }}>
                      {tituloEnLista(esp, activeTab === "PUBLICADOS", esp.nombre, activeTab === "PAPELERA")}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>
                      {/* Sin descripción no se inventa una (antes decía "Área asistencial del hospital"). */}
                      {esp.descripcion && esp.descripcion.length > 55
                        ? `${esp.descripcion.substring(0, 55)}...`
                        : esp.descripcion || "Sin descripción"}
                    </span>
                    {esp.editedBy && (
                      <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>
                        Editado por {esp.editedBy}
                      </span>
                    )}
                    {/* En tablas angostas la columna "Editor / Fecha" se oculta y se muestra acá (CmsTabla.css). */}
                    <span className="cms-dato-secundario">
                      {esp.creator || "Editor CMS"} · {fechaCorta(esp.fechaAlta) || "Sin fecha"}
                    </span>
                  </div>
                </div>

                <div className="cms-col-secundaria" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  {/* Quién la cargó y cuándo; "(Editado)" si se modificó después (como en los demás módulos). */}
                  <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "0.9rem" }}>
                    {esp.creator || "Editor CMS"}
                  </span>
                  <small style={{ color: "#475569", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", fontWeight: 500 }}>
                    <CalendarDays size={13} />
                    {fechaCorta(esp.fechaAlta) || "Sin fecha"}
                    {esp.editedBy && (
                      <MarcaEditado />
                    )}
                  </small>
                </div>

                <div style={{ display: "flex", alignItems: "center" }}>
                  <EtiquetaTipo esServicio={esp.esServicio} />
                </div>

                <div style={{ color: "#475569", fontSize: "0.9rem", fontWeight: "500" }}>
                  {esp.ubicacion || "Sin ubicación asignada"}
                </div>

                <div className="estado-celda">
                  {esp.solicitudEliminacion && activeTab !== "PUBLICADOS" ? (
<EtiquetaEliminacion />
) : (
<>
<EtiquetaEstado
                    estado={esp.estadoVista || esp.estado}
                    texto={textoDeEstadoConPedido(esp.estadoVista || esp.estado, esp.requestedEstado)}
                  />
                  <SiguePublicado item={esp} activo={activeTab === "PUBLICADOS"} />
<NotaPapelera item={esp} />
<MotivoRechazo item={esp} enPapelera={activeTab === "PAPELERA"} />
                  {esp.solicitudEliminacion && (
                    <div style={{ marginTop: "4px" }}>
                      <EtiquetaEliminacion nota />
                    </div>
                  )}
                  {esp.eliminacionRechazada && <EtiquetaEliminacionRechazada item={esp} enPapelera={activeTab === "PAPELERA"} />}
</>
)}
                </div>

                <div style={{ display: "flex", justifyContent: "center", gap: "10px" }}>
{(esp.enPapelera || (activeTab === "PAPELERA" && parteEnPapelera(esp))) ? (
<AccionesPapelera
  onRestaurar={() => papelera.restaurarItem(esp)}
  ocupado={papelera.ocupado}
/>
) : (
<>

                  <button type="button" onClick={() => editarPublicado.pedirEditar(esp)} className="news-action-btn-edit" title="Editar">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  {/* Sin bote si ya espera un pedido de eliminación, o si se puede mandar a la Papelera (esa es la forma de deshacerlo). */}
                  {!(esp.solicitudEliminacion || soloSeDescarta(esp) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(esp))) && (
                  <button type="button" onClick={() => confirmDelete(esp)} className="news-action-btn-delete" title="Eliminar">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      <line x1="10" y1="11" x2="10" y2="17"></line>
                      <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                  </button>
                  )}
                
{(esDescartable(esp) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(esp))) && <BotonADescartar item={esp} onClick={() => papelera.descartarItem(esp)} ocupado={papelera.ocupado} />}
</>
)}
</div>

              </div>
            ))
          )}
          <Paginacion {...paginacion} etiqueta="registros" />
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={handleCloseAttempt}>
          <div className="modal-content-esp esp-modal-wrapper cms-esp-modal" onClick={(e) => e.stopPropagation()}>
            
            <div className="modal-header-esp">
              <h2>{editingId ? (formData.esServicio ? "Editar servicio" : "Editar especialidad") : "Añadir especialidad o servicio"}</h2>
              <button type="button" className="btn-close-modal" onClick={handleCloseAttempt} aria-label="Cerrar modal">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>
            
            <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div className="cms-esp-modal-columnas">
              <div className="esp-modal-body">
                <div className="esp-form-grid">
                  
                  <div className="esp-full-width">
                    <label className="esp-form-label">Nombre <span className="esp-asterisk">*</span></label>
                    <input 
                      type="text" 
                      maxLength={MAX.nombre}
                      value={formData.nombre} 
                      onChange={(e) => { setFormData({...formData, nombre: e.target.value}); setHasUnsavedChanges(true); }} 
                      className="esp-form-input" 
                      placeholder={formData.esServicio ? "Ej: Laboratorio" : "Ej: Cardiología"} 
                      required 
                    />
                  </div>

                  <div className="esp-full-width" style={{ display: "flex", alignItems: "flex-end" }}>
                    <div style={{ flex: 1 }}>
                      <label className="esp-form-label">Tipo</label>
                      <label className={`esp-toggle-item ${editingId ? "disabled" : ""}`} style={{ marginTop: "12px" }}>
                        <div className="esp-switch">
                          <input type="checkbox" checked={formData.esServicio} disabled={!!editingId} onChange={(e) => { setFormData({...formData, esServicio: e.target.checked}); setHasUnsavedChanges(true); }} />
                          <span className="esp-slider"></span>
                        </div>
                        <span className="esp-toggle-label-text">Es servicio clave</span>
                      </label>
                    </div>
                  </div>

                  {/* A todo el ancho: "Borrador (Enviar a aprobación)" no entra en media columna. */}
                  <div className="esp-full-width">
                    <label className="esp-form-label" htmlFor="esp-estado">Estado</label>
                    <select 
                      id="esp-estado"
                      value={formData.estado} 
                      onChange={(e) => { setFormData({...formData, estado: e.target.value}); setHasUnsavedChanges(true); }} 
                      className="esp-form-input"
                    >
                      <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                      <option value="BORRADOR">{editandoPublicado ? "Borrador (Enviar a aprobación)" : "Borrador"}</option>
                    </select>
                  </div>

                  <div className="esp-full-width">
                    <label className="esp-form-label">Descripción general</label>
                    <textarea maxLength={MAX.descripcion} value={formData.descripcion} onChange={(e) => { setFormData({...formData, descripcion: e.target.value}); setHasUnsavedChanges(true); }} className="esp-form-input" rows="2" style={{ resize: "none" }} placeholder="Breve descripción del área..." />
                  </div>

                  <div>
                    <label className="esp-form-label">Ubicación física</label>
                    <input type="text" maxLength={MAX.ubicacion} value={formData.ubicacion} onChange={(e) => { setFormData({...formData, ubicacion: e.target.value}); setHasUnsavedChanges(true); }} className="esp-form-input" placeholder="Ej: Pasillo A, PB..." />
                  </div>

                  <div>
                    <label className="esp-form-label">Horarios</label>
                    <input type="text" maxLength={MAX.horarios} value={formData.horarios} onChange={(e) => { setFormData({...formData, horarios: e.target.value}); setHasUnsavedChanges(true); }} className="esp-form-input" placeholder="Ej: Lunes a viernes de 8 a 12 h" />
                  </div>

                  <div className="esp-full-width">
                    <label className="esp-form-label">Información de derivación <span className="cms-esp-opcional">(opcional)</span></label>
                    <textarea maxLength={MAX.informacionDerivacion} value={formData.informacionDerivacion} onChange={(e) => { setFormData({...formData, informacionDerivacion: e.target.value}); setHasUnsavedChanges(true); }} className="esp-form-input" rows="2" placeholder="Información sobre cómo tramitar la derivación..." style={{ resize: "none" }} />
                  </div>

                  <div className="esp-full-width">
                    <label className="esp-form-label">Requisitos <span className="cms-esp-opcional">(uno por línea)</span></label>
                    <textarea value={formData.requisitos} onChange={(e) => { setFormData({...formData, requisitos: e.target.value}); setHasUnsavedChanges(true); }} className="esp-form-input" rows="4" placeholder="Traer DNI original.&#10;Orden médica vigente..." style={{ resize: "none" }} />
                  </div>

                </div>
              </div>

              {/* Vista previa: cómo se va a ver en el portal, con lo que se está cargando. */}
              <aside className="cms-esp-vista-previa" aria-label="Vista previa en el portal">
                <VistaPortalEspecialidad
                  item={{
                    nombre: formData.nombre.trim() || (formData.esServicio ? "Nombre del servicio" : "Nombre de la especialidad"),
                    esServicio: formData.esServicio,
                    descripcion: formData.descripcion.trim(),
                    ubicacion: formData.ubicacion.trim(),
                    horarios: formData.horarios.trim(),
                    requisitos: listaDeRequisitos(formData.requisitos),
                    informacionDerivacion: formData.informacionDerivacion.trim(),
                  }}
                />
              </aside>
              </div>

              <div className="modal-footer-esp">
                <button type="button" className="btn-cancelar-gris" onClick={handleCloseAttempt} disabled={isSaving}>
                  CANCELAR
                </button>
                <button
                  type="submit"
                  className="btn-cerrar-rojo"
                  style={{ backgroundColor: "#2b5b94" }}
                  disabled={isSaving || (Boolean(editingId) && !hayCambios)}
                  title={editingId && !hayCambios ? "No se detectaron cambios para actualizar" : ""}
                >
                  {isSaving ? (
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <div className="cms-spinner" style={{ width: "16px", height: "16px", borderWidth: "2px", borderTopColor: "white", borderColor: "rgba(255,255,255,0.3)" }}></div>
                      GUARDANDO...
                    </span>
                  ) : (
                    "GUARDAR"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CmsUnsavedChangesModal
        isOpen={showUnsavedModal}
        onKeepEditing={() => setShowUnsavedModal(false)}
        onDiscard={handleForceClose}
        onSaveDraft={(e) => handleSave(e, "BORRADOR")}
        message={`¿Qué querés hacer con ${formData.esServicio ? "el servicio" : "la especialidad"} actual?`}
      />

      <CmsConfirmDraftModal
        isOpen={showConfirmDraftModal}
        onClose={() => setShowConfirmDraftModal(false)}
        onConfirm={(e) => handleSave(e, "BORRADOR", true)}
        title={editandoPublicado ? "Solicitar paso a borrador" : "Guardar como borrador"}
        message={
          editandoPublicado
            ? `Como ${formData.esServicio ? "este servicio ya fue publicado, pasarlo" : "esta especialidad ya fue publicada, pasarla"} a Borrador requiere la aprobación del administrador. Seguirá visible en el portal hasta que se apruebe el cambio. ¿Querés enviar la solicitud?`
            : undefined
        }
        confirmText={editandoPublicado ? "Enviar a aprobación" : "Sí, guardar borrador"}
        itemType={formData.esServicio ? "este servicio" : "esta especialidad"}
        loading={isSaving}
      />

      {itemEnVista && (
        <CmsVistaPortalModal item={itemEnVista} titulo={itemEnVista.esServicio ? "Vista del servicio" : "Vista de la especialidad"} ancho={740} onClose={() => setItemEnVista(null)}>
          <VistaPortalEspecialidad item={itemEnVista} />
        </CmsVistaPortalModal>
      )}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={showDeleteModal && !!itemAEliminar}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDelete}
        title={itemAEliminar?.esServicio ? "Estás a punto de eliminar este servicio" : "Estás a punto de eliminar esta especialidad"}
        itemName={tituloEnLista(itemAEliminar, true, itemAEliminar?.nombre || "", false) || undefined}
        itemType={itemAEliminar?.esServicio ? "este servicio" : "esta especialidad"}
        requiereAprobacion={requiereAprobacionParaEliminar(itemAEliminar)}
        isDeleting={isDeleting}
      />
      </div>
    </>
  );
};

export default CmsEspecialidadesView;