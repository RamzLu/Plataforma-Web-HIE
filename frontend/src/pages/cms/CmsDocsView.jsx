import { fechaCorta } from "../../utils/fechas.js";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import MarcaEditado from "../../components/ui/MarcaEditado";
import { mensajeDeError } from "../../utils/mensajeDeError";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import React, { useState, useRef, useMemo } from "react";
import { CalendarDays, FileText } from "lucide-react";
import { createDocumento, updateDocumento, deleteDocumento } from "../../api/documentos.api.js";
import { recordCmsActivity } from "../../utils/cmsActivityLogger.js";
import { sanitizeUrl } from "../../utils/sanitizeUrl.js";
import keycloak from "../../config/keycloak";
import toast from "react-hot-toast";
import "../../styles/pages/cms/CmsDocsView.css";
import {
  CmsDeleteModal,
  CmsConfirmDraftModal,
  CmsUnsavedChangesModal,
} from "../../components/cms/CmsModals";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { EtiquetaEliminacion, EtiquetaEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import { estaPublicadoEnPortal, requiereAprobacionParaEliminar, tituloEnLista, vistaPublicados, esDescartable, soloSeDescarta, esperaRevision, tieneEliminacionRechazada, estaEnPapelera, parteEnPapelera, versionParaVer } from "../../utils/publicacion.js";
import CmsVistaPortalModal from "../../components/cms/CmsVistaPortalModal";
import { textoDeEstadoConPedido } from "../../components/ui/estados.js";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import EtiquetaCategoria from "../../components/ui/EtiquetaCategoria";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import { usePapelera } from "../../hooks/usePapelera";
import { AccionesPapelera, BotonADescartar, NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import { descartarDocumento, restaurarDocumento, editarPublicadoDocumento } from "../../api/documentos.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import { useCambiosReales } from "../../hooks/useCambiosReales";
import { CATEGORIAS_DOCUMENTOS } from "../../utils/categoriasDocumentos.js";

// Igual que en Noticias: editado si se modificó después de crearlo (más de unos segundos después).
const fueEditado = (doc) => {
  const creado = new Date(doc?.createdAt);
  const modificado = new Date(doc?.updatedAt);
  return !isNaN(creado) && !isNaN(modificado) && modificado - creado > 5000;
};

// El servidor puede enviar la fecha como texto ISO (2026-11-13T16:13:12Z); se muestra como dd/mm/aaaa.
const fechaLegible = (valor) => {
  if (!valor) return "Actualizado hoy";
  const fecha = new Date(valor);
  return /^\d{4}-\d{2}-\d{2}T/.test(String(valor)) && !isNaN(fecha) ? fechaCorta(fecha) : valor;
};

const CATEGORIAS = CATEGORIAS_DOCUMENTOS;
const EXTENSIONES_VALIDAS = ["pdf", "docx"];
const MAX_MB = 10;

const CmsDocsView = ({
  docsList = [],
  onAddNewDoc,
  onDeleteDoc,
  onUpdateDoc,
  onRefreshDocs,
  loading,
  userName,
  initialCreateModal = false,
  onModalOpened,
}) => {
  // Si se llegó desde un acceso rápido del dashboard, el modal de crear arranca abierto
  // (los demás campos ya empiezan con los valores de un contenido nuevo).
  const [showModal, setShowModal] = useState(Boolean(initialCreateModal));
  const [editingId, setEditingId] = useState(null);
  
  // Pestañas y búsqueda unificadas con Especialidades y Noticias
  const [activeTab, setActiveTab] = useState("TODOS");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("TODAS");
  
  // Estados para control de cambios sin guardar y borradores
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showConfirmDraftModal, setShowConfirmDraftModal] = useState(false);
  
  // Estados para control de eliminación
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [docAEliminar, setDocAEliminar] = useState(null);
  // Documento que se está viendo (al tocar su título en la lista).
  const [docEnVista, setDocEnVista] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("Información institucional");
  // "PUBLICADO" (se envía a aprobación) o "BORRADOR". Igual que en Noticias, lo nuevo arranca en publicar.
  const [estado, setEstado] = useState("PUBLICADO");
  const [rejectionReasonActual, setRejectionReasonActual] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [nombreArchivoActual, setNombreArchivoActual] = useState("");

  // Cambios reales: si se edita algo y se vuelve a dejar como estaba, el botón de guardar se vuelve a deshabilitar.
  const hayCambios = useCambiosReales(hasUnsavedChanges, { titulo, categoria, estado, archivo, nombreArchivoActual });
  const [previewUrl, setPreviewUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const handleOpenCreate = () => {
    setEditingId(null);
    setTitulo("");
    setCategoria("Información institucional");
    setEstado("PUBLICADO");
    setRejectionReasonActual("");
    setArchivo(null);
    setNombreArchivoActual("");
    setPreviewUrl("");
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  // El modal ya arrancó abierto (ver el estado inicial de showModal): solo se avisa al panel para que no lo reabra.
  React.useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  // Al abrir la sección se pide la lista. Solo al montar: onRefreshDocs cambia en cada render de la página y
  // dejarlo como dependencia volvía a pedir la lista una y otra vez.
  React.useEffect(() => {
    if (typeof onRefreshDocs === "function") {
      onRefreshDocs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El refresco al volver a la pestaña lo hace CmsPage para todas las secciones.

  const handleOpenEdit = (doc) => {
    setEditingId(doc.id);
    setTitulo(doc.title || doc.titulo || "");
    setCategoria(doc.category || doc.categoria || "Información institucional");
    
    // Igual que en Noticias: un borrador sigue en borrador, lo pendiente conserva lo que se había pedido y lo demás
    // (publicado o rechazado, que se corrige para reenviarlo) arranca en publicar.
    const e = (doc.estado || doc.status || "").toUpperCase();
    const esBorrador =
      e === "BORRADOR" || !e ||
      ((e === "PENDIENTE_APROBACION" || e === "PENDIENTE") && String(doc.requestedEstado || "").toUpperCase() === "BORRADOR");
    setEstado(esBorrador ? "BORRADOR" : "PUBLICADO");
    setRejectionReasonActual(doc.rejectionReason || "");
    setArchivo(null);
    setNombreArchivoActual(doc.fileName || doc.title || "");
    setPreviewUrl(doc.fileUrl || "");
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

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

  const handleConfirmDeleteClick = (id) => {
    setDocAEliminar(id);
    setShowDeleteModal(true);
  };

  const handleExecuteDelete = async () => {
    if (!docAEliminar) return;

    const id = docAEliminar;
    setDeletingId(id);

    try {
      if (!keycloak.token) {
        toast.error("Tu sesión ha expirado.");
        keycloak.login();
        return;
      }

      const docToDelete = (docsList || []).find((d) => d.id === id);
      const tituloDoc = docToDelete?.title || docToDelete?.titulo || "Documento";

      const respuesta = await deleteDocumento(id);
      // Si el contenido está publicado, el backend no lo borra: queda una solicitud para el administrador.
      if (respuesta?.solicitudEliminacion) {
        toast.success(respuesta.message, { duration: 6000 });
        setShowDeleteModal(false);
        setDocAEliminar(null);
        // El pedido queda registrado en el servidor: se vuelve a pedir la lista para que la fila lo muestre.
        if (typeof onRefreshDocs === "function") onRefreshDocs();
        return;
      }
      recordCmsActivity({
        titulo: `Eliminó documento: "${tituloDoc}"`,
        categoria: docToDelete?.category || "Documentación",
        editor: keycloak?.tokenParsed?.name || "Editor CMS",
        estado: "ELIMINADO",
      });

      if (onDeleteDoc) onDeleteDoc(id);
      if (typeof onRefreshDocs === "function") onRefreshDocs();
      toast.success("Documento eliminado correctamente.");
      
      setShowDeleteModal(false);
      setDocAEliminar(null);
    } catch (error) {
      console.error("Error al eliminar:", error);
      const backendError = mensajeDeError(error, "Ocurrió un error al intentar eliminar el documento.");
      toast.error(backendError);
    } finally {
      setDeletingId(null);
    }
  };

  const formatearTamano = (bytes) => {
    if (bytes === undefined || bytes === null || isNaN(bytes)) return "";
    // Mismo formato que el servidor (utils/file.utils.js formatearTamano), así no cambia al recargar la lista.
    if (bytes <= 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const validarArchivo = (file) => {
    const ext = file.name.split(".").pop().toLowerCase();
    if (!EXTENSIONES_VALIDAS.includes(ext)) {
      toast.error("Formato no permitido. Solo se aceptan PDF o DOCX.");
      return false;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`El archivo supera el tamaño máximo de ${MAX_MB} MB.`);
      return false;
    }
    return true;
  };

  const procesarArchivo = (file) => {
    if (!file || !validarArchivo(file)) return;
    setArchivo(file);
    setHasUnsavedChanges(true); 
    if (!titulo.trim()) setTitulo(file.name.replace(/\.[^.]+$/, ""));
    
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      procesarArchivo(e.target.files[0]);
    }
  };

  const handleBrowseClick = () => fileInputRef.current?.click();
  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      procesarArchivo(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setArchivo(null);
    setNombreArchivoActual("");
    setPreviewUrl("");
    setHasUnsavedChanges(true);
  };

  const handleSave = async (e, forcedEstado, bypassDraftWarning = false) => {
    if (e) e.preventDefault();

    if (editingId && !hayCambios) {
      toast.error("No se detectaron cambios para actualizar.");
      setShowUnsavedModal(false);
      return;
    }

    if (!titulo.trim()) {
      toast.error("Ingresá un título para el documento.");
      setShowUnsavedModal(false);
      return;
    }
    if (!editingId && !archivo && !nombreArchivoActual) {
      toast.error("Seleccioná un archivo PDF o DOCX para subir.");
      setShowUnsavedModal(false);
      return;
    }

    const estadoFinal = forcedEstado || estado;

    if (estadoFinal === "BORRADOR" && !bypassDraftWarning) {
      setShowConfirmDraftModal(true);
      return; 
    }

    setSaving(true);
    try {
      if (!keycloak.token) {
        toast.error("Tu sesión ha expirado.");
        keycloak.login();
        return;
      }

      const formData = new FormData();
      formData.append("titulo", titulo);
      formData.append("categoria", categoria);
      formData.append("estado", estadoFinal);
      if (archivo) formData.append("archivo", archivo);

      let data;
      if (editingId) {
        await editarPublicado.antesDeGuardar(editingId);
        data = await updateDocumento(editingId, formData);
      } else {
        data = await createDocumento(formData);
      }

      const docBackend = data.data;
      // Lo que quedó guardado: pasar a borrador algo publicado no lo deja en borrador, queda pendiente del Admin.
      const quedoEnBorrador = String(docBackend?.estado || "").toUpperCase() === "BORRADOR";
      const docFormateado = {
        id: docBackend?.id || editingId,
        title: titulo,
        description: docBackend?.description || "",
        category: categoria,
        status: quedoEnBorrador ? "borrador" : "pendiente",
        estado: quedoEnBorrador ? "BORRADOR" : "PENDIENTE_APROBACION",
        editor: docBackend?.editor || userName || "Editor CMS",
        editedBy: editingId ? (docBackend?.editedBy || userName) : null,
        fileName: archivo?.name || nombreArchivoActual,
        fileType: (archivo?.name || nombreArchivoActual || "").split(".").pop().toUpperCase(),
        fileSize: archivo ? formatearTamano(archivo.size) : (docBackend?.fileSize || ""),
        fileUrl: docBackend?.fileUrl || previewUrl,
        updatedAt: fechaCorta(new Date()),
        rejectionReason: null,
      };

      if (editingId) {
        if (onUpdateDoc) onUpdateDoc(docFormateado);
        toast.success(
          quedoEnBorrador
            ? "Borrador actualizado con éxito."
            : estadoFinal === "BORRADOR"
            ? "Solicitud para pasar el documento a Borrador enviada al administrador para su aprobación."
            : "Modificaciones enviadas a revisión del administrador."
        );
      } else {
        if (onAddNewDoc) onAddNewDoc(docFormateado);
        toast.success(
          quedoEnBorrador
            ? "Borrador guardado con éxito."
            : "Documento enviado a revisión del administrador para su aprobación."
        );
      }

      if (typeof onRefreshDocs === "function") {
        onRefreshDocs();
      }

      setActiveTab(quedoEnBorrador ? "BORRADORES" : "PENDIENTES");
      setHasUnsavedChanges(false);
      setShowUnsavedModal(false);
      setShowConfirmDraftModal(false);
      setShowModal(false);
    } catch (error) {
      console.error("Error en handleSave:", error);
      toast.error(mensajeDeError(error, "No se pudo guardar el documento."));
    } finally {
      setSaving(false);
    }
  };

  const getTextoEstado = (doc) => {
    const e = (doc.estadoVista || doc.estado || doc.status || "borrador").toUpperCase();
    if (e === "PUBLICADO" || e === "APROBADO") return "Publicado";
    if (e === "PENDIENTE_APROBACION" || e === "PENDIENTE" || e === "PROGRAMADO") return textoDeEstadoConPedido("PENDIENTE_APROBACION", doc.requestedEstado);
    if (e === "RECHAZADO") return "Rechazado";
    return "Borrador";
  };

  const isPdf = archivo 
    ? archivo.name.toLowerCase().endsWith('.pdf') 
    : nombreArchivoActual.toLowerCase().endsWith('.pdf');

  // Papelera de lo rechazado: mandar a la Papelera y restaurar (solo el CM; se vacía sola a los 15 días).
  const papelera = usePapelera({
    descartar: (item) => descartarDocumento(item.id),
    restaurar: (item) => restaurarDocumento(item.id),
    recargar: async () => {
      if (typeof onRefreshDocs === "function") await onRefreshDocs();
    },
  });

  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición
  // (con confirmación) y el formulario se abre con la versión publicada, no con lo descartado.
  const editarPublicado = useEditarPublicado({
    editarPublicado: (item) => editarPublicadoDocumento(item.id),
    abrir: (item) => handleOpenEdit(item),
  });

  // Lo que se edita es (o fue) público: pasarlo a borrador lo retira del portal y necesita la aprobación del Admin.
  const docEditado = editingId ? (docsList || []).find((d) => String(d.id) === String(editingId)) : null;
  const editandoPublicado = Boolean(
    docEditado &&
      (["PUBLICADO", "APROBADO"].includes(String(docEditado.estado || "").toUpperCase()) ||
        ["PUBLICADO", "APROBADO"].includes(String(docEditado.previousEstado || "").toUpperCase()))
  );
  const docParaEliminar = (docsList || []).find((d) => d.id === docAEliminar) || null;

  // Conteo dinámico por pestañas
  const counts = useMemo(() => {
    const res = { PAPELERA: 0, PUBLICADOS: 0, PENDIENTES: 0, RECHAZADOS: 0, BORRADORES: 0 };
    (docsList || []).forEach((doc) => {
      if (doc.enPapelera) {
        res.PAPELERA++;
        return;
      }
      const e = (doc.estado || doc.status || "").toUpperCase();
      // Lo publicado con una versión nueva en revisión figura en Publicados y también en su pestaña de revisión.
      if (parteEnPapelera(doc)) res.PAPELERA++;
      if (tieneEliminacionRechazada(doc)) res.RECHAZADOS++;
      if (estaPublicadoEnPortal(doc)) res.PUBLICADOS++;
      // Pendientes: lo que espera al Admin, incluido lo publicado con pedido de eliminación.
      if (esperaRevision(doc) || e === "PROGRAMADO") res.PENDIENTES++;
      if (e === "RECHAZADO" && !doc.edicionEnPapelera) res.RECHAZADOS++;
      else if (e === "BORRADOR" || !e) res.BORRADORES++;
    });
    return res;
  }, [docsList]);

  // Filtrado según pestaña y término de búsqueda
  const docsFiltrados = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return (docsList || []).filter((doc) => {
      if (activeTab === "PAPELERA" ? !estaEnPapelera(doc) : doc.enPapelera) return false;
      const e = (doc.estado || doc.status || "").toUpperCase();
      let matchTab = false;
      if (activeTab === "TODOS" || activeTab === "PAPELERA") matchTab = true;
      else if (activeTab === "PUBLICADOS") matchTab = estaPublicadoEnPortal(doc);
      else if (activeTab === "PENDIENTES") matchTab = esperaRevision(doc) || e === "PROGRAMADO";
      else if (activeTab === "RECHAZADOS") matchTab = (e === "RECHAZADO" && !doc.edicionEnPapelera) || tieneEliminacionRechazada(doc);
      else if (activeTab === "BORRADORES") matchTab = e === "BORRADOR" || !e;

      const searchable = [
        doc.title || doc.titulo || "",
        doc.category || doc.categoria || "",
        doc.fileName || "",
        doc.editor || "",
      ].join(" ").toLowerCase();

      const matchCategoria = filtroCategoria === "TODAS" || doc.category === filtroCategoria;
      return matchTab && matchCategoria && (!term || searchable.includes(term));
    });
  }, [docsList, activeTab, searchTerm, filtroCategoria]);

  const paginacion = usePaginacion(vistaPublicados(docsFiltrados, activeTab === "PUBLICADOS", activeTab === "PAPELERA"), 10, [activeTab, searchTerm, filtroCategoria]);

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
                  activa={activeTab}
                  onCambiar={setActiveTab}
                  todos
                  onActualizar={onRefreshDocs}
                  actualizando={loading}
                  opciones={[
                    { clave: "PENDIENTES", tipo: "pendiente", cuenta: counts.PENDIENTES },
                    { clave: "PUBLICADOS", tipo: "publicado", cuenta: counts.PUBLICADOS },
                    { clave: "RECHAZADOS", tipo: "rechazado", cuenta: counts.RECHAZADOS },
                    { clave: "PAPELERA", tipo: "papelera", cuenta: counts.PAPELERA },
                    { clave: "BORRADORES", tipo: "borrador", cuenta: counts.BORRADORES },
          ]}
                />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading docs-view-header">
          <div>
            <h2 className="cms-card-title docs-view-title">Listado de documentos</h2>
            <p className="cms-card-subtitle docs-view-subtitle">Subí formularios y protocolos. Los documentos aprobados por el Administrador se publicarán en el portal.</p>
          </div>
          <span className="cms-result-count">
            {docsFiltrados.length} {docsFiltrados.length === 1 ? "resultado" : "resultados"}
          </span>
        </div>

      

      <BarraFiltros
        crear={{ texto: "+ AÑADIR DOCUMENTO", onClick: handleOpenCreate }}
        busqueda={{ etiqueta: "Buscar documento", placeholder: "Buscar por título, archivo o categoría...", valor: searchTerm, onCambio: setSearchTerm }}
        select={{
          etiqueta: "Categoría",
          valor: filtroCategoria,
          onCambio: setFiltroCategoria,
          opciones: [{ valor: "TODAS", texto: "Todas" }, ...CATEGORIAS.map((c) => ({ valor: c, texto: c }))],
        }}
      />

      {activeTab === "PAPELERA" && <AvisoPapelera />}
      <div className="cms-docs-table-container cms-tabla cms-tabla--documentos">
        <div className="activity-table-head docs-table-head">
          <div className="col-content">DOCUMENTO / ARCHIVO</div>
          <div>EDITOR / FECHA</div>
          <div className="col-categoria">CATEGORÍA / TIPO</div>
          <div className="col-estado">ESTADO</div>
          <div className="col-acciones" style={{ textAlign: "center" }}>ACCIONES</div>
        </div>

        <div className="activity-table-body">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando listado..." compact />
            </div>
          ) : docsFiltrados.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No hay documentos en esta sección.
            </div>
          ) : (
            paginacion.itemsPagina.map((doc) => (
              <div className="activity-row docs-table-row" key={doc.id}>
                <div className="col-content doc-content-cell">
                  <div className="doc-thumb-box">
                    <FileText size={20} aria-hidden="true" />
                  </div>
                  <div className="doc-info">
                    <div className="doc-title-row">
                      <span
                        className="doc-title doc-title-clickable"
                        onClick={() => setDocEnVista(versionParaVer(doc, activeTab === "PUBLICADOS", activeTab === "PAPELERA"))}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => activarConTeclado(e, () => setDocEnVista(versionParaVer(doc, activeTab === "PUBLICADOS", activeTab === "PAPELERA")))}
                        title="Ver el documento"
                      >
                        {tituloEnLista(doc, activeTab === "PUBLICADOS", doc.title, activeTab === "PAPELERA")}
                      </span>
                    </div>
                    
                    <span className="doc-filename">
                      {doc.fileName || doc.nombreArchivo || "documento.pdf"}
                    </span>
                    {doc.editedBy && <span className="doc-editado-por">Editado por {doc.editedBy}</span>}

                  </div>
                </div>
                
                <div className="col-editor" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontWeight: 600, color: '#0c2340' }}>{doc.editor || userName || "Usuario CMS"}</span>
                  <small style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}>
                    <CalendarDays size={13} aria-hidden="true" />
                    {fechaLegible(doc.createdAt || doc.updatedAt)}
                    {fueEditado(doc) && <MarcaEditado />}
                  </small>
                </div>

                <div className="col-categoria">
                  <EtiquetaCategoria categoria={doc.category} />
                  <small className="doc-type-size" style={{ marginTop: '2px' }}>
                    {(doc.fileType || "PDF").toUpperCase()}{doc.fileSize ? ` · ${doc.fileSize}` : ""}
                  </small>
                </div>
                
                <div className="col-estado estado-celda">
                  {doc.solicitudEliminacion && activeTab !== "PUBLICADOS" ? (
<EtiquetaEliminacion />
) : (
<>
<EtiquetaEstado estado={doc.estadoVista || doc.estado || doc.status} texto={getTextoEstado(doc)} />
                  <SiguePublicado item={doc} activo={activeTab === "PUBLICADOS"} />
<NotaPapelera item={doc} />
<MotivoRechazo item={doc} pestana={activeTab} />
                  {doc.solicitudEliminacion && (
                    <div style={{ marginTop: "4px" }}>
                      <EtiquetaEliminacion nota />
                    </div>
                  )}
                  {doc.eliminacionRechazada && <EtiquetaEliminacionRechazada item={doc} pestana={activeTab} />}
</>
)}
                </div>

                <div className="doc-actions-cell">
{(doc.enPapelera || (activeTab === "PAPELERA" && parteEnPapelera(doc))) ? (
<AccionesPapelera
  onRestaurar={() => papelera.restaurarItem(doc)}
  ocupado={papelera.ocupado}
/>
) : (
<>

                  <button type="button" title="Editar" onClick={() => editarPublicado.pedirEditar(doc)} className="doc-action-btn-edit">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  {/* Sin bote si ya espera un pedido de eliminación, o si se puede mandar a la Papelera (esa es la forma de deshacerlo). */}
                  {!(doc.solicitudEliminacion || soloSeDescarta(doc) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(doc))) && (
                  <button type="button" 
                    title="Eliminar" 
                    onClick={() => handleConfirmDeleteClick(doc.id)} 
                    className="doc-action-btn-delete"
                    disabled={deletingId === doc.id}
                  >
                    {deletingId === doc.id ? (
                      <div className="cms-spinner-red"></div>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                      </svg>
                    )}
                  </button>
                  )}
                
{(esDescartable(doc) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(doc))) && <BotonADescartar item={doc} onClick={() => papelera.descartarItem(doc)} ocupado={papelera.ocupado} />}
</>
)}
</div>
              </div>
            ))
          )}
          <Paginacion {...paginacion} etiqueta="documentos" />
        </div>
      </div>

      {/* MODAL PRINCIPAL DE DOCUMENTOS (RESTAURADO A COMO ESTABA ANTES) */}
      {showModal && (
        <div className="modal-overlay-docs" onClick={handleCloseAttempt}>
          <div className="modal-container-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <header className="modal-header-docs">
              <div className="header-content-docs">
                <h1 className="modal-title-docs">{editingId ? "EDITAR DOCUMENTO" : "AÑADIR DOCUMENTO"}</h1>
                <p className="modal-subtitle-docs">
                  {editingId 
                    ? "Modificá la información o el archivo del documento." 
                    : "Completá los campos y seleccioná el archivo a publicar."}
                </p>
              </div>
              <button type="button" className="close-button-docs" onClick={handleCloseAttempt} aria-label="Cerrar modal">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            </header>

            {/* Aviso si el documento fue previamente rechazado */}
            {rejectionReasonActual && (
              <div style={{
                margin: "16px 32px 0 32px",
                padding: "10px 14px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "8px",
                color: "#b91c1c",
                fontSize: "0.85rem"
              }}>
                <strong>Correcciones solicitadas por el Administrador:</strong> {rejectionReasonActual}
              </div>
            )}

            <form className="modal-body-split" onSubmit={handleSave}>
              <div className="form-column">
                <div className="form-group-docs">
                  <label htmlFor="doc-title" className="field-label-docs">
                    TÍTULO DEL DOCUMENTO <span className="field-required-docs">*</span>
                  </label>
                  <input
                    id="doc-title"
                    type="text"
                    className="text-input-docs"
                    value={titulo}
                    onChange={(e) => {
                      setTitulo(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Ej: Protocolos Clínicos y Asistenciales 2026"
                    required
                  />
                </div>

                <div className="form-row-grid-docs">
                  <div className="form-group-docs">
                    <label htmlFor="doc-category" className="field-label-docs">CATEGORÍA</label>
                    <div className="select-wrapper-docs">
                      <select 
                        id="doc-category" 
                        className="custom-select-docs" 
                        value={categoria} 
                        onChange={(e) => {
                          setCategoria(e.target.value);
                          setHasUnsavedChanges(true);
                        }}
                      >
                        {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <span className="select-arrow-docs" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                      </span>
                    </div>
                  </div>

                  <div className="form-group-docs">
                    <label htmlFor="doc-status" className="field-label-docs">ESTADO</label>
                    <div className="select-wrapper-docs">
                      <select 
                        id="doc-status" 
                        className="custom-select-docs" 
                        value={estado} 
                        onChange={(e) => {
                          setEstado(e.target.value);
                          setHasUnsavedChanges(true);
                        }}
                      >
                        <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                        <option value="BORRADOR">{editandoPublicado ? "Borrador (Enviar a aprobación)" : "Borrador"}</option>
                      </select>
                      <span className="select-arrow-docs" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="form-group-docs">
                  <div className="attachment-header">
                    <label className="field-label-docs">ARCHIVO ADJUNTO <span className="field-required-docs">*</span></label>
                    {(archivo || nombreArchivoActual) && (
                      <span className="file-status-badge">
                        <span className="badge-dot"></span> Archivo cargado
                      </span>
                    )}
                  </div>

                  {(archivo || nombreArchivoActual) && (
                    <div className="file-item-card">
                      <div className="file-icon-box">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e11d48" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                          <line x1="16" y1="13" x2="8" y2="13"></line>
                          <line x1="16" y1="17" x2="8" y2="17"></line>
                        </svg>
                      </div>
                      <div className="file-details">
                        <span className="file-name">{archivo ? archivo.name : nombreArchivoActual}</span>
                        <span className="file-meta">{archivo ? formatearTamano(archivo.size) : "Guardado"}</span>
                      </div>
                      <button type="button" className="delete-file-btn" onClick={handleRemoveFile} aria-label="Eliminar archivo">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"></polyline>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                          <line x1="10" y1="11" x2="10" y2="17"></line>
                          <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                      </button>
                    </div>
                  )}

                  <div className={`dropzone-compact ${isDragging ? 'is-dragging' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onClick={handleBrowseClick} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, handleBrowseClick)}>
                    <div className="dropzone-icon-circle">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="17 8 12 3 7 8"></polyline>
                        <line x1="12" y1="3" x2="12" y2="15"></line>
                      </svg>
                    </div>
                    <p className="dropzone-text"><strong>{archivo || nombreArchivoActual ? 'Arrastrá otro archivo para reemplazarlo' : 'Arrastrá tu archivo aquí o hacé clic'}</strong></p>
                    <p className="dropzone-sub">Formatos: PDF, DOCX (hasta 10 MB)</p>
                    <input ref={fileInputRef} type="file" className="hidden-file-input-docs" accept=".pdf,.docx" onChange={handleFileSelect} />
                  </div>
                </div>
              </div>

              <div className="preview-column">
                <div className="preview-header">
                  <div className="preview-heading-group">
                    <span className="field-label-docs">VISTA PREVIA DEL DOCUMENTO</span>
                    <span className="preview-subtext">{previewUrl ? (isPdf ? "Visualizador PDF integrado" : "Vista previa no disponible") : "Esperando archivo..."}</span>
                  </div>
                  <div className="preview-toolbar">
                    <button type="button" className="icon-tool-btn" onClick={() => { const safe = sanitizeUrl(previewUrl, "", { allowBlob: true }); if (safe) window.open(safe, '_blank', 'noopener,noreferrer'); }} disabled={!previewUrl} aria-label="Abrir en pestaña nueva">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <polyline points="9 21 3 21 3 15"></polyline>
                        <line x1="21" y1="3" x2="14" y2="10"></line>
                        <line x1="3" y1="21" x2="10" y2="14"></line>
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="sheet-container" style={{ padding: 0, backgroundColor: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {previewUrl ? (
                    isPdf ? (
                      <iframe 
                        src={`${previewUrl}#toolbar=0`} 
                        title="Vista previa del documento"
                        style={{ width: '100%', height: '100%', border: 'none', borderRadius: '8px' }}
                      />
                    ) : (
                      <div style={{ textAlign: 'center', color: '#64748b' }}>
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '10px' }}>
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                          <line x1="16" y1="13" x2="8" y2="13"></line>
                          <line x1="16" y1="17" x2="8" y2="17"></line>
                          <polyline points="10 9 9 9 8 9"></polyline>
                        </svg>
                        <p style={{ fontWeight: '600', margin: '0 0 5px 0', color: '#0d223f' }}>Archivo DOCX cargado</p>
                        <p style={{ fontSize: '0.85rem', margin: 0 }}>La vista previa en línea está disponible solo para formato PDF.</p>
                      </div>
                    )
                  ) : (
                    <div style={{ textAlign: 'center', color: '#94a3b8' }}>
                      <p>Subí un documento para previsualizarlo acá.</p>
                    </div>
                  )}
                </div>

                <div className="preview-status-footer">
                  {previewUrl ? (
                    <>
                      <span className="status-verified">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="9 12 11 14 15 10"></polyline></svg>
                        Archivo verificado
                      </span>
                      <span className="status-resolution">{archivo ? formatearTamano(archivo.size) : "Archivo actual"}</span>
                    </>
                  ) : (
                    <span className="status-resolution" style={{ marginLeft: 'auto' }}>Esperando archivo...</span>
                  )}
                </div>
              </div>
            </form>

            <footer className="modal-footer-docs">
              <button type="button" className="btn-secondary-docs" onClick={handleCloseAttempt} disabled={saving}>CANCELAR</button>
              <button 
                type="submit" 
                className="btn-primary-docs" 
                onClick={handleSave} 
                disabled={saving || (Boolean(editingId) && !hayCambios)}
                title={editingId && !hayCambios ? "No se detectaron cambios para actualizar" : ""}
              >
                {saving ? "GUARDANDO..." : "GUARDAR"}
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* MODAL DE ELIMINACIÓN */}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleExecuteDelete}
        itemType="el documento"
        title="Estás a punto de eliminar este documento"
        itemName={tituloEnLista(docParaEliminar, true, docParaEliminar?.title || "", false) || undefined}
        requiereAprobacion={requiereAprobacionParaEliminar(docParaEliminar)}
        isDeleting={deletingId === docAEliminar}
      />

      {/* VISTA DEL DOCUMENTO (al tocar el título) */}
      {docEnVista && (
        <CmsVistaPortalModal item={docEnVista} titulo="Vista del documento" ancho={900} onClose={() => setDocEnVista(null)}>
          <div className="cms-vista-documento">
            <dl className="cms-vista-documento-datos">
              <div className="es-ancho"><dt>Título</dt><dd>{docEnVista.title}</dd></div>
              <div><dt>Categoría</dt><dd>{docEnVista.category}</dd></div>
              <div><dt>Estado</dt><dd>{textoDeEstadoConPedido(String(docEnVista.estado || "").toUpperCase(), docEnVista.requestedEstado)}</dd></div>
              <div className="es-ancho">
                <dt>Archivo</dt>
                <dd>
                  {docEnVista.fileName}
                  {sanitizeUrl(docEnVista.fileUrl) && (
                    <a href={sanitizeUrl(docEnVista.fileUrl)} target="_blank" rel="noopener noreferrer">Abrir en pestaña nueva</a>
                  )}
                </dd>
              </div>
            </dl>
            {sanitizeUrl(docEnVista.fileUrl) && String(docEnVista.fileType || "").toUpperCase() === "PDF" ? (
              <iframe src={`${sanitizeUrl(docEnVista.fileUrl)}#toolbar=0`} title={`Documento ${docEnVista.title}`} />
            ) : (
              <p>La vista en línea está disponible solo para archivos PDF.</p>
            )}
          </div>
        </CmsVistaPortalModal>
      )}

      {/* MODAL CAMBIOS SIN GUARDAR */}
      <CmsUnsavedChangesModal
        isOpen={showUnsavedModal}
        onKeepEditing={() => setShowUnsavedModal(false)}
        onDiscard={handleForceClose}
        onSaveDraft={(e) => handleSave(e, "BORRADOR")}
        message="¿Qué querés hacer con el documento actual?"
      />

      {/* MODAL CONFIRMAR BORRADOR */}
      <CmsConfirmDraftModal
        isOpen={showConfirmDraftModal}
        onClose={() => setShowConfirmDraftModal(false)}
        onConfirm={(e) => handleSave(e, "BORRADOR", true)}
        title={editandoPublicado ? "Solicitar paso a borrador" : "Guardar como borrador"}
        message={
          editandoPublicado
            ? "Como este documento ya fue publicado, pasarlo a Borrador requiere la aprobación del administrador. Seguirá visible en el portal hasta que se apruebe el cambio. ¿Querés enviar la solicitud?"
            : undefined
        }
        confirmText={editandoPublicado ? "Enviar a aprobación" : "Sí, guardar borrador"}
        itemType="este documento"
        loading={saving}
      />
      </div>
    </>
  );
};

export default CmsDocsView;
