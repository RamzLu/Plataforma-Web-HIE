import { mensajeDeError } from "../../utils/mensajeDeError";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import React, { useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { recordCmsActivity } from "../../utils/cmsActivityLogger.js";
import { sanitizeUrl } from "../../utils/sanitizeUrl.js";
import { esHoraFutura, esFechaProgramable, MENSAJE_FECHA_PASADA } from "../../utils/programacion.js";
import {
  FileText,
  Upload,
  X,
  File,
  Image as ImageIcon,
  ExternalLink,
  CalendarDays,
} from "lucide-react";
import Paginacion from "../../components/ui/Paginacion";
import VistaPortalResidencia from "../../components/ui/VistaPortalResidencia";
import { usePaginacion } from "../../hooks/usePaginacion";
import keycloak from "../../config/keycloak";
import {
  getResidencias,
  createResidencia,
  updateResidencia,
  deleteResidencia,
} from "../../api/residencias.api";

import DatePicker, { registerLocale } from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { isToday } from "date-fns";
import es from "date-fns/locale/es";

registerLocale("es", es);

// Categoría por defecto: la misma que usa el servidor.
const CATEGORIA_POR_DEFECTO = "Formación Médica de Posgrado - Ministerio de Desarrollo Humano";
const REGLAMENTO_POR_DEFECTO = "Descargá el cronograma de actividades, régimen de guardias docentes y plan de evaluación de Residencia.";
// Límites de los archivos y de cada campo (los mismos que acepta el servidor).
const MAX_BANNER_MB = 5;
const MAX_DOCUMENTO_MB = 15;
const MAX = { nombre: 200, categoria: 255, descripcion: 5000, descripcionPrograma: 50000, requisitos: 50000, reglamentoRotacion: 5000 };

// Duración: en el formulario solo se escribe el número de años; "años" se agrega solo (siempre el mismo formato).
const MAX_ANIOS = 15;
const aniosDeDuracion = (duracion) => String(duracion || "").match(/^\s*(\d{1,2})/)?.[1] || "";
const textoDuracion = (anios) => (anios ? `${anios} ${Number(anios) === 1 ? "año" : "años"}` : "");

// Fecha "aaaa-mm-dd" (o ISO) a dd/mm/aaaa, como en los demás módulos.
const fechaCorta = (valor) => {
  if (!valor) return "";
  const partes = String(valor).slice(0, 10).split("-");
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
};

// Se modificó después de cargarla (más de 5 segundos entre el alta y la última modificación).
const fueEditada = (item) => {
  const creado = new Date(item?.createdAt);
  const modificado = new Date(item?.updatedAt);
  return !isNaN(creado) && !isNaN(modificado) && modificado - creado > 5000;
};

const CustomScheduleInput = React.forwardRef(
  ({ value, onClick, icon, placeholder, isDate }, ref) => {
    let displayValue = value || placeholder;

    if (isDate && value) {
      const [dia, mes, anio] = value.split("/");
      const dateObj = new Date(parseInt(anio), parseInt(mes) - 1, parseInt(dia));
      if (!isNaN(dateObj) && isToday(dateObj)) {
        displayValue = "Hoy";
      }
    }

    return (
      <button className="schedule-custom-btn" onClick={onClick} ref={ref} type="button">
        <span className="schedule-icon">{icon}</span>
        <span className="schedule-text">{displayValue}</span>
        <svg
          className="schedule-chevron"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
    );
  }
);

import "../../styles/components/cms/CmsDashboard.css";
import "../../styles/components/cms/CmsModals.css";
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsEspecialidadesView.css";
import "../../styles/pages/cms/CmsResidenciasView.css";
import {
  CmsDeleteModal,
  CmsConfirmDraftModal,
  CmsUnsavedChangesModal,
} from "../../components/cms/CmsModals";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { EtiquetaEliminacion, EtiquetaEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import { estaPublicadoEnPortal, requiereAprobacionParaEliminar, tituloEnLista, vistaPublicados, esDescartable, soloSeDescarta, esperaRevision, tieneEliminacionRechazada, estaEnPapelera, parteEnPapelera } from "../../utils/publicacion.js";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import { usePapelera } from "../../hooks/usePapelera";
import { AccionesPapelera, BotonADescartar, NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import { descartarResidencia, restaurarResidencia, editarPublicadoResidencia } from "../../api/residencias.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import { textoDeEstado } from "../../components/ui/estados.js";
import { useCambiosReales } from "../../hooks/useCambiosReales";

const CmsResidenciasView = ({ initialCreateModal = false, onModalOpened }) => {
  // Lista de residencias de la BD
  const [residencias, setResidencias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("TODOS"); 
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroCategoria] = useState("TODOS");

  // Modales
  // Si se llegó desde un acceso rápido del dashboard, el modal de crear arranca abierto
  // (los demás campos ya empiezan con los valores de un contenido nuevo).
  const [showModal, setShowModal] = useState(Boolean(initialCreateModal));
  const [editingId, setEditingId] = useState(null);
  // Si lo que se edita está (o estuvo) publicado, retirarlo del portal se pide archivándolo, no pasándolo a borrador.
  const editandoPublicado = (() => {
    const actual = (Array.isArray(residencias) ? residencias : []).find((r) => r.id === editingId);
    return Boolean(actual && (["PUBLICADO", "PROGRAMADO", "APROBADO"].includes(actual.estado) || actual.esActualizacion));
  })();
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showConfirmDraftModal, setShowConfirmDraftModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemAEliminar, setItemAEliminar] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Referencias para carga de archivos
  const bannerInputRef = useRef(null);
  const docInputRef = useRef(null);
  const [isDraggingBanner, setIsDraggingBanner] = useState(false);
  const [isDraggingDoc, setIsDraggingDoc] = useState(false);

  // Estados de archivos seleccionados
  const [bannerSeleccionado, setBannerSeleccionado] = useState(null);
  const [eliminarBannerFlag, setEliminarBannerFlag] = useState(false);
  const [documentoSeleccionado, setDocumentoSeleccionado] = useState(null);
  const [eliminarDocumentoFlag, setEliminarDocumentoFlag] = useState(false);
  const [fechaProgramada, setFechaProgramada] = useState(null);

  // Formulario según los campos solicitados para la vista del portal
  const initialForm = {
    nombre: "", // Nombre de la residencia
    categoria: CATEGORIA_POR_DEFECTO, // Categoría
    fechaInicio: "", // Fecha de Inicio / Apertura
    fechaConvocatoria: "", // Fecha Límite / Fecha de Examen
    convocatoria: "Abierta",
    descripcion: "", // Resumen breve / copete
    descripcionPrograma: "", // Descripción del Programa Académico
    duracion: "", // Duración Oficial
    requisitos: "", // Requisitos para la Postulación Provincial
    reglamentoRotacion: REGLAMENTO_POR_DEFECTO, // Reglamento y Programa de Rotación
    // Igual que en Noticias y Documentación: lo nuevo arranca en "Publicar (Enviar a aprobación)".
    estado: "PUBLICADO",

    // Banner
    bannerNombre: "",
    bannerUrl: "",

    // Documento
    documentoNombre: "",
    documentoTamano: "",
    documentoTipo: "PDF",
    documentoUrl: "",
  };

  const [formData, setFormData] = useState(initialForm);

  // Cambios reales: si se edita algo y se vuelve a dejar como estaba, el botón de guardar se vuelve a deshabilitar.
  const hayCambios = useCambiosReales(hasUnsavedChanges, { formData, bannerSeleccionado, eliminarBannerFlag, documentoSeleccionado, eliminarDocumentoFlag, fechaProgramada });

  // Cargar residencias desde la BD
  // Trae la lista y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerResidencias = () =>
    getResidencias(true)
      .then((data) => setResidencias(Array.isArray(data) ? data : []))
      .catch((error) => {
        console.error("Error al cargar residencias:", error);
        toast.error("No se pudieron cargar las residencias.");
      })
      .finally(() => setLoading(false));

  // Recarga a pedido: muestra la carga y después trae la lista.
  const cargarResidencias = async () => {
    setLoading(true);
    await traerResidencias();
  };

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerResidencias();
  }, []);

  // Procesamiento de Imagen de Banner
  const procesarBanner = (file) => {
    if (!file) return;
    const extension = file.name.split(".").pop().toLowerCase();
    if (!["jpg", "jpeg", "png", "webp"].includes(extension)) {
      return toast.error("La imagen de banner debe ser JPG, PNG o WEBP.");
    }
    if (file.size > MAX_BANNER_MB * 1024 * 1024) {
      return toast.error(`La imagen de banner no puede superar los ${MAX_BANNER_MB} MB.`);
    }

    setBannerSeleccionado(file);
    setEliminarBannerFlag(false);
    setFormData((prev) => ({
      ...prev,
      bannerNombre: file.name,
      bannerUrl: URL.createObjectURL(file),
    }));
    setHasUnsavedChanges(true);
    toast.success("Imagen de banner seleccionada.");
  };

  const handleBannerChange = (e) => {
    const file = e.target.files?.[0];
    // Se limpia el campo para poder volver a elegir el mismo archivo.
    e.target.value = "";
    if (file) procesarBanner(file);
  };

  const handleRemoveBanner = (e) => {
    if (e) e.stopPropagation();
    setBannerSeleccionado(null);
    setEliminarBannerFlag(true);
    setFormData((prev) => ({
      ...prev,
      bannerNombre: "",
      bannerUrl: "",
    }));
    setHasUnsavedChanges(true);
    if (bannerInputRef.current) bannerInputRef.current.value = "";
  };

  // Procesamiento de Documento (PDF / DOC)
  const procesarDocumento = (file) => {
    if (!file) return;
    const extension = file.name.split(".").pop().toLowerCase();
    if (!["pdf", "doc", "docx"].includes(extension)) {
      return toast.error("El documento debe ser formato PDF, DOC o DOCX.");
    }
    if (file.size > MAX_DOCUMENTO_MB * 1024 * 1024) {
      return toast.error(`El documento no puede superar los ${MAX_DOCUMENTO_MB} MB.`);
    }

    const sizeFormatted =
      file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(0)} KB`;

    setDocumentoSeleccionado(file);
    setEliminarDocumentoFlag(false);
    setFormData((prev) => ({
      ...prev,
      documentoNombre: file.name,
      documentoTamano: sizeFormatted,
      documentoTipo: extension.toUpperCase(),
      documentoUrl: URL.createObjectURL(file),
    }));
    setHasUnsavedChanges(true);
    toast.success("Documento cargado correctamente.");
  };

  const handleDocChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) procesarDocumento(file);
  };

  const handleRemoveDoc = (e) => {
    if (e) e.stopPropagation();
    setDocumentoSeleccionado(null);
    setEliminarDocumentoFlag(true);
    setFormData((prev) => ({
      ...prev,
      documentoNombre: "",
      documentoTamano: "",
      documentoTipo: "PDF",
      documentoUrl: "",
    }));
    setHasUnsavedChanges(true);
    if (docInputRef.current) docInputRef.current.value = "";
  };

  // Apertura modal alta
  const handleOpenCreate = () => {
    setEditingId(null);
    setBannerSeleccionado(null);
    setEliminarBannerFlag(false);
    setDocumentoSeleccionado(null);
    setEliminarDocumentoFlag(false);
    setFechaProgramada(null);
    setFormData(initialForm);
    if (bannerInputRef.current) bannerInputRef.current.value = "";
    if (docInputRef.current) docInputRef.current.value = "";
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  // El modal ya arrancó abierto (ver el estado inicial de showModal): solo se avisa al panel para que no lo reabra.
  useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  // Apertura modal edición
  const handleOpenEdit = (res) => {
    setEditingId(res.id);
    setBannerSeleccionado(null);
    setEliminarBannerFlag(false);
    setDocumentoSeleccionado(null);
    setEliminarDocumentoFlag(false);

    if (res.fechaPublicacion) {
      setFechaProgramada(new Date(res.fechaPublicacion));
    } else {
      setFechaProgramada(null);
    }

    let convVal = "Abierta";
    if (res.convocatoria) {
      const norm = res.convocatoria.toLowerCase().trim();
      if (norm.includes("cerrad")) convVal = "Cerrada";
      else if (norm.includes("proxim") || norm.includes("próxim")) convVal = "Proximamente";
      else if (norm.includes("abiert")) convVal = "Abierta";
      else convVal = res.convocatoria;
    }

    const estadoInicial =
      res.estado === "PROGRAMADO"
        ? "PROGRAMADO"
        : res.fechaPublicacion
        ? "PROGRAMADO"
        : ["BORRADOR", "ARCHIVADO", "PUBLICADO"].includes(res.estado)
        ? res.estado
        : // Pendiente, rechazada o aprobada: lo que el CM puede volver a pedir es publicar o archivar.
          res.requestedEstado === "ARCHIVADO"
        ? "ARCHIVADO"
        : "PUBLICADO";

    setFormData({
      nombre: res.nombre || "",
      categoria: res.categoria || CATEGORIA_POR_DEFECTO,
      fechaInicio: res.fechaInicio || res.fechaInicioVigencia || "",
      fechaConvocatoria: res.fechaConvocatoria || "",
      convocatoria: convVal,
      descripcion: res.descripcion || "",
      descripcionPrograma: res.descripcionPrograma || "",
      // Sin inventar datos: lo que no se cargó queda vacío (antes se completaba "4 Años • Sede…").
      duracion: aniosDeDuracion(res.duracion),
      requisitos: res.requisitos || "",
      reglamentoRotacion: res.reglamentoRotacion || "",
      estado: estadoInicial,

      bannerNombre: res.bannerNombre || "",
      bannerUrl: res.bannerUrl || "",

      documentoNombre: res.documentoNombre || "",
      documentoTamano: res.documentoTamano || "",
      documentoTipo: res.documentoTipo || "PDF",
      documentoUrl: res.documentoUrl || "",
    });
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  // Control de cierre modal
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

  // Guardar en la BD (Crear o Actualizar)
  const handleSave = async (e, forcedEstado, bypassDraftWarning = false) => {
    if (e) e.preventDefault();
    if (editingId && !hayCambios) {
      return toast.error("No se detectaron cambios para actualizar.");
    }
    if (!formData.nombre.trim()) {
      setShowUnsavedModal(false);
      return toast.error("El nombre de la residencia es obligatorio.");
    }

    if (formData.duracion && (Number(formData.duracion) < 1 || Number(formData.duracion) > MAX_ANIOS)) {
      setShowUnsavedModal(false);
      return toast.error(`La duración tiene que ser un número de años entre 1 y ${MAX_ANIOS}.`);
    }

    const estadoFinal = forcedEstado || formData.estado || "BORRADOR";

    if (estadoFinal === "PROGRAMADO" && !fechaProgramada) {
      return toast.error("Elegí la fecha y la hora para programar la publicación.");
    }

    if (estadoFinal === "PROGRAMADO" && !esFechaProgramable(fechaProgramada)) {
      return toast.error(MENSAJE_FECHA_PASADA);
    }

    if (estadoFinal === "BORRADOR" && !bypassDraftWarning) {
      setShowUnsavedModal(false);
      setShowConfirmDraftModal(true);
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading(
      editingId
        ? "Actualizando residencia..."
        : "Guardando residencia...",
    );

    try {
      const dataForm = new FormData();
      dataForm.append("nombre", formData.nombre.trim());
      dataForm.append("categoria", formData.categoria.trim());
      dataForm.append("fechaInicio", formData.fechaInicio || "");
      dataForm.append("fechaConvocatoria", formData.fechaConvocatoria || "");
      dataForm.append("convocatoria", formData.convocatoria.trim());
      dataForm.append("descripcion", formData.descripcion.trim());
      dataForm.append("descripcionPrograma", formData.descripcionPrograma.trim());
      dataForm.append("duracion", formData.duracion);
      dataForm.append("requisitos", formData.requisitos.trim());
      dataForm.append("reglamentoRotacion", formData.reglamentoRotacion.trim());
      dataForm.append("estado", estadoFinal);

      if (estadoFinal === "PROGRAMADO" && fechaProgramada) {
        dataForm.append("fechaPublicacion", fechaProgramada.toISOString());
      }

      dataForm.append(
        "editor",
        keycloak?.tokenParsed?.name ||
          keycloak?.idTokenParsed?.name ||
          keycloak?.tokenParsed?.preferred_username ||
          "Editor CMS"
      );

      // Archivo de Banner (imagen)
      if (bannerSeleccionado) {
        dataForm.append("banner", bannerSeleccionado);
      } else if (eliminarBannerFlag) {
        dataForm.append("eliminarBanner", "true");
      }

      // Archivo de Documento (PDF / DOC)
      if (documentoSeleccionado) {
        dataForm.append("documento", documentoSeleccionado);
      } else if (eliminarDocumentoFlag) {
        dataForm.append("eliminarDocumento", "true");
      }

      let resp;
      if (editingId) {
        resp = await updateResidencia(editingId, dataForm);
      } else {
        resp = await createResidencia(dataForm);
      }

      const resObj = resp?.data || resp;
      const estadoResultante = (resObj?.estado || estadoFinal).toUpperCase();

      if (estadoResultante === "PENDIENTE_APROBACION") {
        const esArchivado =
          estadoFinal === "ARCHIVADO" || resObj?.requestedEstado === "ARCHIVADO";
        const esProgramado =
          estadoFinal === "PROGRAMADO" || resObj?.requestedEstado === "PROGRAMADO";
        toast.success(
          esArchivado
            ? "Solicitud de archivado enviada a revisión del administrador."
            : esProgramado
            ? "Residencia programada enviada a revisión del administrador."
            : editingId
            ? "Modificaciones enviadas a revisión del administrador."
            : "Residencia enviada a revisión del administrador para su aprobación.",
          { id: toastId },
        );
        setActiveTab("PENDIENTES");
      } else if (estadoFinal === "PROGRAMADO") {
        toast.success(
          editingId
            ? "Residencia programada actualizada con éxito."
            : "Residencia programada con éxito.",
          { id: toastId },
        );
        setActiveTab("PROGRAMADOS");
      } else if (estadoFinal === "BORRADOR") {
        toast.success(
          editingId
            ? "Borrador actualizado con éxito."
            : "Borrador guardado con éxito.",
          { id: toastId },
        );
        setActiveTab("BORRADORES");
      } else {
        toast.success(
          editingId
            ? "Residencia actualizada con éxito."
            : "Residencia creada con éxito.",
          { id: toastId },
        );
        setActiveTab(estadoFinal === "ARCHIVADO" ? "ARCHIVADOS" : "PUBLICADOS");
      }

      await cargarResidencias();
      setShowModal(false);
      setShowConfirmDraftModal(false);
      setShowUnsavedModal(false);
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Error al guardar residencia:", error);
      const msg =
        mensajeDeError(error, "Error al guardar la residencia.");
      toast.error(msg, { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  // Eliminar residencia
  const confirmDelete = (item) => {
    setItemAEliminar(item);
    setShowDeleteModal(true);
  };

  const executeDelete = async () => {
    if (!itemAEliminar) return;
    setIsDeleting(true);
    const toastId = toast.loading("Eliminando residencia...");

    try {
      const respuesta = await deleteResidencia(itemAEliminar.id);
      // Si el contenido está publicado, el backend no lo borra: queda una solicitud para el administrador.
      if (respuesta?.solicitudEliminacion) {
        toast.success(respuesta.message, { id: toastId, duration: 6000 });
        setShowDeleteModal(false);
        setItemAEliminar(null);
        // El pedido queda registrado en el servidor: se vuelve a pedir la lista para que la fila lo muestre.
        cargarResidencias();
        return;
      }
      recordCmsActivity({
        titulo: `Eliminó residencia: "${itemAEliminar.nombre || "Residencia"}"`,
        categoria: "Residencias",
        editor: keycloak?.tokenParsed?.name || "Editor CMS",
        estado: "ELIMINADO",
      });
      toast.success("Residencia eliminada con éxito.", {
        id: toastId,
      });
      setShowDeleteModal(false);
      setItemAEliminar(null);
      await cargarResidencias();
    } catch (error) {
      console.error("Error al eliminar residencia:", error);
      const msg =
        mensajeDeError(error, "Error al eliminar la residencia.");
      toast.error(msg, { id: toastId });
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtrado de datos
  // Papelera de lo rechazado: mandar a la Papelera y restaurar (solo el CM; se vacía sola a los 15 días).
  const papelera = usePapelera({
    descartar: (item) => descartarResidencia(item.id),
    restaurar: (item) => restaurarResidencia(item.id),
    recargar: cargarResidencias,
  });

  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición
  // (con confirmación) y el formulario se abre con la versión publicada, no con lo descartado.
  const editarPublicado = useEditarPublicado({
    editarPublicado: (item) => editarPublicadoResidencia(item.id),
    recargar: cargarResidencias,
    lista: residencias,
    abrir: (item) => handleOpenEdit(item),
  });

  // Cantidad por filtro (lo publicado con una actualización en revisión cuenta también como publicado).
  const cuentas = { PAPELERA: 0, PUBLICADOS: 0, PROGRAMADOS: 0, PENDIENTES: 0, BORRADORES: 0, RECHAZADOS: 0, ARCHIVADOS: 0 };
  (Array.isArray(residencias) ? residencias : []).forEach((res) => {
    if (!res) return;
    const e = (res.estado || "PUBLICADO").toUpperCase();
    if (res.enPapelera) {
      cuentas.PAPELERA++;
      return;
    }
    if (parteEnPapelera(res)) cuentas.PAPELERA++;
    if (tieneEliminacionRechazada(res)) cuentas.RECHAZADOS++;
    if (estaPublicadoEnPortal(res)) cuentas.PUBLICADOS++;
    if (esperaRevision(res)) cuentas.PENDIENTES++;
    if (e === "PROGRAMADO") cuentas.PROGRAMADOS++;
    else if (e === "BORRADOR") cuentas.BORRADORES++;
    else if (e === "RECHAZADO" && !res.edicionEnPapelera) cuentas.RECHAZADOS++;
    else if (e === "ARCHIVADO") cuentas.ARCHIVADOS++;
  });

  const datosFiltrados = (Array.isArray(residencias) ? residencias : []).filter((res) => {
    if (!res) return false;
    if (activeTab === "PAPELERA" ? !estaEnPapelera(res) : res.enPapelera) return false;
    const estadoItem = (res.estado || "PUBLICADO").toUpperCase();
    let matchEstado = false;
    if (activeTab === "TODOS" || activeTab === "PAPELERA") {
      matchEstado = true;
    } else if (activeTab === "PUBLICADOS") {
      matchEstado = estaPublicadoEnPortal(res);
    } else if (activeTab === "PROGRAMADOS") {
      matchEstado = estadoItem === "PROGRAMADO";
    } else if (activeTab === "PENDIENTES") {
      matchEstado = esperaRevision(res);
    } else if (activeTab === "BORRADORES") {
      matchEstado = estadoItem === "BORRADOR";
    } else if (activeTab === "RECHAZADOS") {
      matchEstado = (estadoItem === "RECHAZADO" && !res.edicionEnPapelera) || tieneEliminacionRechazada(res);
    } else if (activeTab === "ARCHIVADOS") {
      matchEstado = estadoItem === "ARCHIVADO";
    }

    const matchCategoria =
      filtroCategoria === "TODOS" ? true : res.categoria === filtroCategoria;

    const query = (searchTerm || "").toLowerCase().trim();
    const matchSearch =
      !query ||
      (res.nombre && res.nombre.toLowerCase().includes(query)) ||
      (res.categoria && res.categoria.toLowerCase().includes(query)) ||
      (res.convocatoria && res.convocatoria.toLowerCase().includes(query)) ||
      (res.descripcion && res.descripcion.toLowerCase().includes(query));

    return matchEstado && matchCategoria && matchSearch;
  });

  const paginacion = usePaginacion(vistaPublicados(datosFiltrados, activeTab === "PUBLICADOS", activeTab === "PAPELERA"), 10, [activeTab, searchTerm]);

  const getInicialesResidencia = (nombre) => {
    if (!nombre) return "RC";
    const palabras = nombre.trim().split(/\s+/).filter(Boolean);
    if (palabras.length >= 2) {
      return `${palabras[0].charAt(0)}${palabras[1].charAt(0)}`.toUpperCase();
    }
    return nombre.slice(0, 2).toUpperCase();
  };

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
                    activa={activeTab}
                    onCambiar={setActiveTab}
                    todos
                    onActualizar={cargarResidencias}
                    opciones={[
                      { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuentas.PENDIENTES },
                      { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuentas.PUBLICADOS },
                      { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuentas.RECHAZADOS },
                      { clave: "ARCHIVADOS", tipo: "archivado", cuenta: cuentas.ARCHIVADOS },
                      { clave: "PAPELERA", tipo: "papelera", cuenta: cuentas.PAPELERA },
                      { clave: "BORRADORES", tipo: "borrador", cuenta: cuentas.BORRADORES },
                      { clave: "PROGRAMADOS", tipo: "programado", cuenta: cuentas.PROGRAMADOS },
          ]}
                  />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading news-view-header">
          <div>
            <h3 className="cms-card-title news-view-title">
              Listado de residencias
            </h3>
            <p className="news-view-subtitle">
              Cargá los programas, convocatorias y reglamentos. Las residencias aprobadas por el Administrador se publicarán en el portal.
            </p>
          </div>
          <span className="cms-result-count">{datosFiltrados.length} {datosFiltrados.length === 1 ? "resultado" : "resultados"}</span>
        </div>

      {/* Barra de herramientas: Pestañas a la izquierda, buscador a la derecha */}
      <BarraFiltros
        crear={{ texto: "+ AÑADIR RESIDENCIA", onClick: handleOpenCreate }}
          busqueda={{ etiqueta: "Buscar residencia", placeholder: "Buscar por programa o categoría...", valor: searchTerm, onCambio: setSearchTerm }}
        />

      {/* Tabla Unificada con diseño armonizado idéntico a Profesionales */}
      {activeTab === "PAPELERA" && <AvisoPapelera />}
<div className="cms-news-table-container cms-tabla cms-tabla--residencias">
        <div
          className="activity-table-head news-table-head"
        >
          <div>PROGRAMA Y CATEGORÍA</div>
          <div>EDITOR / FECHA</div>
          <div>CONVOCATORIA</div>
          <div>ESTADO</div>
          <div style={{ textAlign: "center" }}>ACCIONES</div>
        </div>

        <div className="activity-table-body">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando residencias..." compact />
            </div>
          ) : datosFiltrados.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No se encontraron residencias registradas.
            </div>
          ) : (
            paginacion.itemsPagina.map((res) => (
              <div
                className="activity-row news-table-row"
                key={res.id}
              >
                {/* Columna PROGRAMA Y CATEGORÍA */}
                <div
                  className="col-content"
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: "15px",
                  }}
                >
                  <div className="news-thumb-box">
                    {res.bannerUrl ? (
                      <img
                        src={res.bannerUrl}
                        alt={res.nombre}
                        className="news-thumb-img"
                        style={{ objectFit: "cover" }}
                      />
                    ) : (
                      <div className="news-thumb-mock">
                        {getInicialesResidencia(res.nombre)}
                      </div>
                    )}
                  </div>
                  <div className="news-title-interactive">
                    <span
                      className="activity-title"
                      style={{
                        fontWeight: "600",
                        color: "#0c2340",
                        fontSize: "0.95rem",
                        display: "block",
                      }}
                    >
                      {tituloEnLista(res, activeTab === "PUBLICADOS", res.nombre, activeTab === "PAPELERA")}
                    </span>
                    {res.editedBy && (
                      <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>
                        Editado por {res.editedBy}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "#64748b",
                        marginTop: "4px",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span>{res.categoria}</span>
                      {res.documentoNombre && (
                        <a
                          href={sanitizeUrl(res.documentoUrl) || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            color: "#0284c7",
                            fontWeight: "600",
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                          }}
                          onClick={(e) => {
                            if (!sanitizeUrl(res.documentoUrl)) e.preventDefault();
                          }}
                        >
                          • {res.documentoTipo || "PDF"}{" "}
                          <ExternalLink size={11} />
                        </a>
                      )}
                      {res.bannerUrl && (
                        <span
                          style={{
                            color: "#10b981",
                            fontWeight: "600",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "3px",
                          }}
                        >
                          • Banner <ImageIcon size={11} />
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Columna EDITOR / FECHA (quién la cargó y cuándo, como en Noticias y Documentación) */}
                <div className="col-editor" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <span style={{ fontWeight: 600, color: "#1e293b" }}>{res.creator || res.editor || "Editor CMS"}</span>
                  <small style={{ color: "#64748b", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem" }}>
                    <CalendarDays size={12} aria-hidden="true" />
                    {fechaCorta(res.createdAt) || res.fechaCarga}
                    {fueEditada(res) && (
                      <span style={{ fontSize: "0.7rem", color: "#64748b", fontStyle: "italic", marginLeft: "3px" }}>(Editado)</span>
                    )}
                  </small>
                </div>

                {/* Columna FECHA LÍMITE Y CONVOCATORIA */}
                <div
                  className="col-area"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-start",
                    alignItems: "flex-start",
                    gap: "2px",
                  }}
                >
                  {/* Solo la duración ("4 Años"): lo que sigue al "•" es la sede, que no va en la tabla. */}
                  {res.duracion && (
                    <span style={{ color: "#0f172a", fontWeight: "600", fontSize: "0.80rem" }}>
                      Duración: {res.duracion}
                    </span>
                  )}
                  {res.estado === "PROGRAMADO" && res.fechaPublicacion ? (
                    <span style={{ color: "#2563eb", fontWeight: "700", fontSize: "0.82rem" }}>
                      Publicación: {new Date(res.fechaPublicacion).toLocaleDateString("es-AR")} {new Date(res.fechaPublicacion).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  ) : (
                    <>
                      {res.fechaInicio && (
                        <span style={{ color: "#0c2340", fontWeight: "600", fontSize: "0.80rem" }}>
                          Inicio del programa: {fechaCorta(res.fechaInicio)}
                        </span>
                      )}
                      <span style={{ color: "#475569", fontWeight: "500", fontSize: "0.80rem" }}>
                        Cierre de inscripción: {fechaCorta(res.fechaConvocatoria) || "sin fecha"}
                      </span>
                    </>
                  )}
                  <span
                    style={{
                      fontSize: "0.75rem",
                      color:
                        (res.convocatoria || "").toLowerCase().includes("cerrad")
                          ? "#ef4444"
                          : (res.convocatoria || "").toLowerCase().includes("proxim")
                          ? "#d97706"
                          : "#0284c7",
                      fontWeight: "700",
                      marginTop: "2px",
                      display: "inline-block",
                    }}
                  >
                    {/* Mismo texto en todas las filas (algunas se guardaron como "Convocatoria Abierta" y otras como "Abierta"). */}
                    {(res.convocatoria || "").toLowerCase().includes("cerrad")
                      ? "Cerrada"
                      : (res.convocatoria || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes("proxim")
                      ? "Próximamente"
                      : !res.convocatoria || res.convocatoria.toLowerCase().includes("abiert")
                      ? "Abierta"
                      : res.convocatoria}
                  </span>
                </div>

                {/* Columna ESTADO */}
                <div className="estado-celda">
                  {res.solicitudEliminacion && activeTab !== "PUBLICADOS" ? (
<EtiquetaEliminacion />
) : (
<>
{(() => {
                    const estadoMostrado = res.estadoVista || res.estado;
                    if (estadoMostrado === "PENDIENTE_APROBACION") {
                      return (
                        <EtiquetaEstado
                          estado={estadoMostrado}
                          texto={
                            res.requestedEstado === "ARCHIVADO"
                              ? "Archivado solicitado"
                              : res.requestedEstado === "BORRADOR"
                              ? "Retiro solicitado"
                              : res.requestedEstado === "PROGRAMADO"
                              ? "Programación en revisión"
                              : textoDeEstado(estadoMostrado)
                          }
                        />
                      );
                    }
                    if (estadoMostrado === "PROGRAMADO") {
                      return (
                        <span title={res.fechaPublicacion ? `Programado para: ${new Date(res.fechaPublicacion).toLocaleString("es-AR")}` : "Programado"}>
                          <EtiquetaEstado estado={estadoMostrado} texto={textoDeEstado(estadoMostrado)} />
                        </span>
                      );
                    }
                    return <EtiquetaEstado estado={estadoMostrado} texto={textoDeEstado(estadoMostrado)} />;
                  })()}
                  <SiguePublicado item={res} activo={activeTab === "PUBLICADOS"} />
<NotaPapelera item={res} />
<MotivoRechazo item={res} enPapelera={activeTab === "PAPELERA"} />
                  {res.solicitudEliminacion && (
                    <div style={{ marginTop: "4px" }}>
                      <EtiquetaEliminacion nota />
                    </div>
                  )}
                  {res.eliminacionRechazada && <EtiquetaEliminacionRechazada item={res} enPapelera={activeTab === "PAPELERA"} />}
</>
)}
                </div>

                {/* Columna ACCIONES */}
                <div
                  className="news-actions-cell"
                  style={{
                    justifyContent: "center",
                    gap: "8px",
                  }}
                >
{(res.enPapelera || (activeTab === "PAPELERA" && parteEnPapelera(res))) ? (
<AccionesPapelera
  onRestaurar={() => papelera.restaurarItem(res)}
  ocupado={papelera.ocupado}
/>
) : (
<>

                  <button
                    type="button"
                    onClick={() => editarPublicado.pedirEditar(res)}
                    className="news-action-btn-edit"
                    title="Editar"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  {/* Sin bote si ya espera un pedido de eliminación, o si se puede mandar a la Papelera (esa es la forma de deshacerlo). */}
                  {!(res.solicitudEliminacion || soloSeDescarta(res) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(res))) && (
                  <button
                    type="button"
                    onClick={() => confirmDelete(res)}
                    className="news-action-btn-delete"
                    title="Eliminar"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      <line x1="10" y1="11" x2="10" y2="17"></line>
                      <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                  </button>
                  )}
                
{(esDescartable(res) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(res))) && <BotonADescartar item={res} onClick={() => papelera.descartarItem(res)} ocupado={papelera.ocupado} />}
</>
)}
</div>
              </div>
            ))
          )}
          <Paginacion {...paginacion} etiqueta="residencias" />
        </div>
      </div>

      {/* MODAL REHECHO CON LOS CAMPOS DE LA VISTA DEL PORTAL */}
      {showModal && (
        <div className="modal-overlay" onClick={handleCloseAttempt}>
          <div
            className="modal-content-esp esp-modal-wrapper cms-res-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div className="modal-header-esp">
              <h2>{editingId ? "Editar residencia" : "Añadir residencia"}</h2>
              <button
                type="button"
                className="btn-close-modal"
                onClick={handleCloseAttempt}
                aria-label="Cerrar modal"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="24"
                  height="24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>

            {/* Formulario */}
            <form
              onSubmit={handleSave}
              style={{
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              <div className="esp-modal-body">
                <div className="esp-form-grid">
                  {/* 1. Nombre de la residencia */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Nombre de la Residencia{" "}
                      <span className="esp-asterisk">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={MAX.nombre}
                      value={formData.nombre}
                      onChange={(e) => {
                        setFormData({ ...formData, nombre: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      placeholder="Ej: Residencia en Clínica Médica"
                      required
                    />
                  </div>

                  {/* 2. Categoría */}
                  <div>
                    <label className="esp-form-label">Categoría Institucional</label>
                    <input
                      type="text"
                      maxLength={MAX.categoria}
                      value={formData.categoria}
                      onChange={(e) => {
                        setFormData({ ...formData, categoria: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      placeholder="Ej: Formación Médica de Posgrado - Ministerio de Desarrollo Humano"
                    />
                  </div>

                  {/* Fecha de Inicio / Apertura */}
                  <div>
                    <label className="esp-form-label">
                      Inicio del programa
                    </label>
                    <input
                      type="date"
                      value={formData.fechaInicio}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          fechaInicio: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                    />
                  </div>

                  {/* Fecha Límite / Fecha de Examen */}
                  <div>
                    <label className="esp-form-label">
                      Cierre de inscripción / examen
                    </label>
                    <input
                      type="date"
                      value={formData.fechaConvocatoria}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          fechaConvocatoria: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                    />
                  </div>

                  {/* Estado de Convocatoria */}
                  <div>
                    <label className="esp-form-label">
                      Estado de la Convocatoria
                    </label>
                    <select
                      value={formData.convocatoria}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          convocatoria: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                    >
                      <option value="Abierta">Abierta</option>
                      <option value="Cerrada">Cerrada</option>
                      <option value="Proximamente">Próximamente</option>
                      {formData.convocatoria &&
                        !["Abierta", "Cerrada", "Proximamente", "Próximamente"].includes(formData.convocatoria) && (
                          <option value={formData.convocatoria}>
                            {formData.convocatoria}
                          </option>
                        )}
                    </select>
                  </div>

                  {/* Estado de Publicación */}
                  <div>
                    <label className="esp-form-label">
                      Estado de Publicación en Portal
                    </label>
                    <select
                      value={formData.estado}
                      onChange={(e) => {
                        setFormData({ ...formData, estado: e.target.value });
                        setHasUnsavedChanges(true);
                        if (e.target.value !== "PROGRAMADO") setFechaProgramada(null);
                      }}
                      className="esp-form-input"
                    >
                      <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                      {!editandoPublicado && <option value="BORRADOR">Borrador</option>}
                      <option value="PROGRAMADO">Programado (Enviar a aprobación)</option>
                      {editingId && (
                        <option value="ARCHIVADO">
                          {editandoPublicado ? "Archivar (pedir retiro del portal)" : "Archivado"}
                        </option>
                      )}
                    </select>
                  </div>

                  {formData.estado === "PROGRAMADO" && (
                    <div className="esp-full-width" style={{ marginBottom: "15px" }}>
                      <label
                        className="esp-form-label"
                        style={{ display: "block", marginBottom: "8px" }}
                      >
                        Publicar el:
                      </label>
                      <div className="schedule-picker-container">
                        <DatePicker
                          selected={fechaProgramada}
                          onChange={(date) => {
                            if (fechaProgramada && date) {
                              date.setHours(fechaProgramada.getHours());
                              date.setMinutes(fechaProgramada.getMinutes());
                            }
                            setFechaProgramada(date);
                            setHasUnsavedChanges(true);
                          }}
                          minDate={new Date()}
                          locale="es"
                          dateFormat="dd/MM/yyyy"
                          portalId="root-portal"
                          customInput={
                            <CustomScheduleInput
                              isDate={true}
                              placeholder="Elegir fecha"
                              icon={
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                >
                                  <rect
                                    x="3"
                                    y="4"
                                    width="18"
                                    height="18"
                                    rx="2"
                                    ry="2"
                                  ></rect>
                                  <line x1="16" y1="2" x2="16" y2="6"></line>
                                  <line x1="8" y1="2" x2="8" y2="6"></line>
                                  <line x1="3" y1="10" x2="21" y2="10"></line>
                                </svg>
                              }
                            />
                          }
                        />

                        <DatePicker
                          selected={fechaProgramada}
                          onChange={(date) => {
                            setFechaProgramada(date);
                            setHasUnsavedChanges(true);
                          }}
                          showTimeSelect
                          showTimeSelectOnly
                          filterTime={esHoraFutura}
                          timeIntervals={5}
                          timeCaption="Hora"
                          dateFormat="HH:mm"
                          portalId="root-portal"
                          customInput={
                            <CustomScheduleInput
                              placeholder="Elegir hora"
                              icon={
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                >
                                  <circle cx="12" cy="12" r="10"></circle>
                                  <polyline points="12 6 12 12 16 14"></polyline>
                                </svg>
                              }
                            />
                          }
                        />
                      </div>
                    </div>
                  )}

                  {/* Resumen breve introductorio */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Resumen Breve del Encabezado
                    </label>
                    <textarea
                      maxLength={MAX.descripcion}
                      value={formData.descripcion}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          descripcion: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      rows="2"
                      placeholder="Ej: Entrenamiento clínico intensivo en salas de internación general, cuidados intermedios y consultorios de orientación diagnóstica..."
                      style={{ resize: "vertical" }}
                    />
                    <span className="res-helper-text">
                      Texto que acompaña la categoría y fecha en el encabezado superior de la tarjeta.
                    </span>
                  </div>
                  {/* 4. Descripción del Programa Académico */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Descripción del Programa Académico
                    </label>
                    <textarea
                      maxLength={MAX.descripcionPrograma}
                      value={formData.descripcionPrograma}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          descripcionPrograma: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      rows="3"
                      placeholder="Ej: El programa formativo del Servicio de Clínica Médica del Hospital Interdistrital Evita prepara a los médicos para abordar patologías clínicas complejas de alta prevalencia y cuadros atípicos, con enfoque en medicina humanizada y soporte multidisciplinario..."
                      style={{ resize: "vertical" }}
                    />
                  </div>

                  {/* Duración Oficial */}
                  <div className="esp-full-width">
                    <label className="esp-form-label" htmlFor="res-duracion">Duración Oficial</label>
                    {/* Solo el número: "años" se agrega solo, así todas las residencias usan el mismo formato. */}
                    <div className="cms-res-duracion">
                      <input
                        id="res-duracion"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max={MAX_ANIOS}
                        step="1"
                        value={formData.duracion}
                        onKeyDown={(e) => {
                          // Solo dígitos: sin signo, decimales ni notación científica.
                          if (["e", "E", "+", "-", ".", ","].includes(e.key)) e.preventDefault();
                        }}
                        onChange={(e) => {
                          const soloDigitos = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setFormData({ ...formData, duracion: soloDigitos });
                          setHasUnsavedChanges(true);
                        }}
                        className="esp-form-input"
                        placeholder="Ej: 4"
                      />
                      <span className="cms-res-duracion-sufijo">{Number(formData.duracion) === 1 ? "año" : "años"}</span>
                    </div>
                  </div>

                  {/* 7. Requisitos para la Postulación Provincial */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Requisitos para la Postulación Provincial
                    </label>
                    <textarea
                      maxLength={MAX.requisitos}
                      value={formData.requisitos}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          requisitos: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      rows="4"
                      placeholder={"Título de Médico habilitado nacional o convalidado.\nInscripción formal en el Sistema Único de Residencias de Formosa.\nMatrícula profesional de la provincia de Formosa (o en trámite oficial).\nAprobación de la entrevista con el Comité Docente e Investigación."}
                      style={{ resize: "vertical" }}
                    />
                    <span className="res-helper-text">
                      Escribí un requisito por línea. En el portal se muestran como una lista con tilde (✓).
                    </span>
                  </div>
                  {/* 10. Imagen de banner */}
                  <div className="esp-full-width">
                    <label
                      className="esp-form-label"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>Imagen de Banner / Portada</span>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "#94a3b8",
                          textTransform: "none",
                          fontWeight: "normal",
                        }}
                      >
                        Fotografía representativa (JPG, PNG, WEBP)
                      </span>
                    </label>

                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleBannerChange}
                      style={{ display: "none" }}
                    />

                    {formData.bannerUrl ? (
                      <div className="res-banner-card">
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <img
                            src={formData.bannerUrl}
                            alt="Preview banner"
                            className="res-banner-thumb"
                          />
                          <div>
                            <div className="res-file-name" title={formData.bannerNombre || "Banner de la residencia"}>
                              {formData.bannerNombre || "Banner de la residencia"}
                            </div>
                            <span className="res-file-size">
                              Imagen cargada para el lateral derecho del portal
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={() => { const safe = sanitizeUrl(formData.bannerUrl, "", { allowBlob: true }); if (safe) window.open(safe, "_blank", "noopener,noreferrer"); }}
                            title="Ver imagen en tamaño completo"
                            style={{ color: "#0284c7" }}
                          >
                            <ExternalLink size={16} />
                          </button>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={() => bannerInputRef.current?.click()}
                            title="Cambiar imagen"
                          >
                            <Upload size={16} />
                          </button>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={handleRemoveBanner}
                            title="Quitar banner"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`res-file-upload-zone ${isDraggingBanner ? "drag-active" : ""}`}
                        onClick={() => bannerInputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => bannerInputRef.current?.click())}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingBanner(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingBanner(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingBanner(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) procesarBanner(f);
                        }}
                      >
                        <div className="res-file-icon-wrap">
                          <ImageIcon size={22} color="#2b5b94" />
                        </div>
                        <p className="res-file-upload-title">
                          Cargar imagen de banner para la tarjeta
                        </p>
                        <p className="res-file-upload-sub">
                          Arrastrá una foto acá o <strong>hacé clic para elegirla</strong> (JPG, PNG o WEBP de hasta {MAX_BANNER_MB} MB; se recomienda 800x500px)
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 8. Reglamento y Programa de Rotación */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Leyenda de Reglamento y Programa de Rotación
                    </label>
                    <input
                      type="text"
                      maxLength={MAX.reglamentoRotacion}
                      value={formData.reglamentoRotacion}
                      onChange={(e) => {
                        setFormData({
                          ...formData,
                          reglamentoRotacion: e.target.value,
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      placeholder="Ej: Descargá el cronograma de actividades, régimen de guardias docentes y plan de evaluación de Residencia..."
                    />
                    <span className="res-helper-text">
                      Descripción breve que se ubica justo encima del botón de descarga del documento.
                    </span>
                  </div>

                  {/* 9. Carga de documentos */}
                  <div className="esp-full-width">
                    <label
                      className="esp-form-label"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>Carga de Documentos (PDF o Word)</span>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "#94a3b8",
                          textTransform: "none",
                          fontWeight: "normal",
                        }}
                      >
                        Programa formativo, cronograma o bases
                      </span>
                    </label>

                    <input
                      ref={docInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleDocChange}
                      style={{ display: "none" }}
                    />

                    {formData.documentoNombre ? (
                      <div className="res-file-selected-card">
                        <div className="res-file-selected-left">
                          <div
                            className={`res-file-type-icon ${formData.documentoNombre.toLowerCase().endsWith(".pdf") ? "pdf" : "doc"}`}
                          >
                            <FileText size={18} />
                          </div>
                          <div className="res-file-meta">
                            <span
                              className="res-file-name"
                              title={formData.documentoNombre}
                            >
                              {formData.documentoNombre}
                            </span>
                            <span className="res-file-size">
                              {formData.documentoTamano || "Documento disponible"} • Formato{" "}
                              {formData.documentoTipo || "PDF"}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          {sanitizeUrl(formData.documentoUrl, "", { allowBlob: true }) && (
                            <button
                              type="button"
                              className="res-file-remove-btn"
                              onClick={() => { const safe = sanitizeUrl(formData.documentoUrl, "", { allowBlob: true }); if (safe) window.open(safe, "_blank", "noopener,noreferrer"); }}
                              title="Visualizar documento"
                              style={{ color: "#0284c7" }}
                            >
                              <File size={16} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={() => docInputRef.current?.click()}
                            title="Reemplazar archivo"
                          >
                            <Upload size={16} />
                          </button>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={handleRemoveDoc}
                            title="Quitar archivo"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`res-file-upload-zone ${isDraggingDoc ? "drag-active" : ""}`}
                        onClick={() => docInputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => docInputRef.current?.click())}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingDoc(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingDoc(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingDoc(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) procesarDocumento(f);
                        }}
                      >
                        <div className="res-file-icon-wrap">
                          <Upload size={20} />
                        </div>
                        <p className="res-file-upload-title">
                          Cargar documento del programa (PDF, DOC o DOCX)
                        </p>
                        <p className="res-file-upload-sub">
                          Arrastrá el archivo acá o <strong>hacé clic para elegirlo</strong> (hasta {MAX_DOCUMENTO_MB} MB)
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Vista previa: la tarjeta del portal con el programa desplegado, con lo que se está cargando. */}
                <section className="cms-res-vista-previa" aria-label="Vista previa en el portal">
                  <span className="cms-res-vista-previa-titulo">Así se verá en el portal</span>
                  <VistaPortalResidencia
                    residencia={{
                      nombre: formData.nombre.trim() || "Nombre de la residencia",
                      categoria: formData.categoria.trim(),
                      convocatoria: formData.convocatoria,
                      fechaConvocatoria: formData.fechaConvocatoria,
                      descripcion: formData.descripcion.trim(),
                      descripcionPrograma: formData.descripcionPrograma.trim(),
                      duracion: textoDuracion(formData.duracion),
                      requisitos: formData.requisitos,
                      reglamentoRotacion: formData.reglamentoRotacion.trim(),
                      bannerUrl: formData.bannerUrl,
                      documentoUrl: formData.documentoUrl,
                      documentoNombre: formData.documentoNombre,
                      documentoTipo: formData.documentoTipo,
                    }}
                  />
                </section>
              </div>

              {/* Footer del Modal */}
              <div className="modal-footer-esp">
                <button
                  type="button"
                  className="btn-cancelar-gris"
                  onClick={handleCloseAttempt}
                  disabled={isSaving}
                >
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
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <div
                        className="cms-spinner"
                        style={{
                          width: "16px",
                          height: "16px",
                          borderWidth: "2px",
                          borderTopColor: "white",
                          borderColor: "rgba(255,255,255,0.3)",
                        }}
                      ></div>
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

      {/* MODAL DE CAMBIOS SIN GUARDAR */}
      <CmsUnsavedChangesModal
        isOpen={showUnsavedModal}
        onKeepEditing={() => setShowUnsavedModal(false)}
        onDiscard={handleForceClose}
        // Lo publicado no se pasa a borrador: se retira del portal archivándolo (con aprobación del Admin).
        onSaveDraft={editandoPublicado ? undefined : (e) => handleSave(e, "BORRADOR")}
        message="¿Qué querés hacer con la residencia actual?"
      />

      {/* MODAL DE CONFIRMACIÓN: GUARDAR COMO BORRADOR */}
      <CmsConfirmDraftModal
        isOpen={showConfirmDraftModal}
        onClose={() => setShowConfirmDraftModal(false)}
        onConfirm={(e) => handleSave(e, "BORRADOR", true)}
        itemType="esta residencia"
        loading={isSaving}
      />

      {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN */}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={showDeleteModal && !!itemAEliminar}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDelete}
        title="Estás a punto de eliminar esta residencia"
        itemName={tituloEnLista(itemAEliminar, true, itemAEliminar?.nombre || "", false) || undefined}
        itemType="esta residencia"
        requiereAprobacion={requiereAprobacionParaEliminar(itemAEliminar)}
        isDeleting={isDeleting}
      />
      </div>
    </>
  );
};

export default CmsResidenciasView;
