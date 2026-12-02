import MarcaEditado from "../../components/ui/MarcaEditado";
import DefaultNewsImage from "../../components/ui/DefaultNewsImage";
import VistaPortalCapacitacion from "../../components/ui/VistaPortalCapacitacion";
import CmsVistaPortalModal from "../../components/cms/CmsVistaPortalModal";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import { SelectorFecha, SelectorHora } from "../../components/ui/SelectorFecha";
import { EtiquetaModalidad } from "../../components/ui/EtiquetaCategoria";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import { mensajeDeError } from "../../utils/mensajeDeError";
import { useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { recordCmsActivity } from "../../utils/cmsActivityLogger.js";
import {
  CalendarDays,
  Video,
  FileText,
  Upload,
  X,
  PlayCircle,
  Image as ImageIcon,
} from "lucide-react";

import "../../styles/components/cms/CmsDashboard.css";
import "../../styles/components/cms/CmsModals.css";
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsResidenciasView.css";
import "../../styles/pages/cms/CmsCapacitacionesView.css";

import {
  CmsDeleteModal,
  CmsConfirmDraftModal,
  CmsUnsavedChangesModal,
} from "../../components/cms/CmsModals";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { EtiquetaEliminacion, EtiquetaEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import { estaPublicadoEnPortal, requiereAprobacionParaEliminar, tituloEnLista, vistaPublicados, esDescartable, soloSeDescarta, esperaRevision, tieneEliminacionRechazada, estaEnPapelera, parteEnPapelera, versionParaVer } from "../../utils/publicacion.js";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import { usePapelera } from "../../hooks/usePapelera";
import { AccionesPapelera, BotonADescartar, NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import { descartarCapacitacion, restaurarCapacitacion, editarPublicadoCapacitacion } from "../../api/capacitaciones.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import keycloak from "../../config/keycloak";
import {
  getCapacitaciones,
  createCapacitacion,
  updateCapacitacion,
  deleteCapacitacion,
} from "../../api/capacitaciones.api";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import { textoDeEstado } from "../../components/ui/estados.js";
import { useCambiosReales } from "../../hooks/useCambiosReales";

// Límites de los archivos y de cada campo (los mismos que acepta el servidor).
const MAX_MB = { imagen: 5, documento: 15, video: 50 };
const EXTENSIONES = {
  imagen: ["jpg", "jpeg", "png", "webp", "gif"],
  documento: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx"],
  video: ["mp4", "webm"],
};
const MAX = { titulo: 200, descripcion: 10000, contenido: 100000, ubicacion: 255, disertantes: 1000, videoUrl: 2048 };
const ETIQUETA_MATERIAL = { video: "Video", documento: "Documento", imagen: "Infografía" };

const extensionDe = (archivo) => archivo.name.split(".").pop().toLowerCase();

// Fecha "aaaa-mm-dd" (o ISO) a dd/mm/aaaa, como en los demás módulos.
const fechaCorta = (valor) => {
  const partes = String(valor || "").slice(0, 10).split("-");
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
};

const esEnlaceValido = (texto) => {
  try {
    return ["http:", "https:"].includes(new URL(texto).protocol);
  } catch {
    return false;
  }
};

const CmsCapacitacionesView = ({ initialCreateModal = false, onModalOpened }) => {
  const [capacitaciones, setCapacitaciones] = useState([]);
  // Contenido que se está viendo como en el portal (al tocar su título en la lista).
  const [itemEnVista, setItemEnVista] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("TODOS"); // PUBLICADOS, PENDIENTES, RECHAZADOS, BORRADORES, ARCHIVADOS
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroModalidad, setFiltroModalidad] = useState("TODAS");

  // Modales
  // Si se llegó desde un acceso rápido del dashboard, el modal de crear arranca abierto
  // (los demás campos ya empiezan con los valores de un contenido nuevo).
  const [showModal, setShowModal] = useState(Boolean(initialCreateModal));
  const [editingId, setEditingId] = useState(null);
  // Si lo que se edita está (o estuvo) publicado, retirarlo del portal se pide archivándolo, no pasándolo a borrador.
  const editandoPublicado = (() => {
    const actual = capacitaciones.find((c) => c.id === editingId);
    return Boolean(actual && (["PUBLICADO", "APROBADO"].includes(actual.estado) || actual.esActualizacion));
  })();
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showConfirmDraftModal, setShowConfirmDraftModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [itemAEliminar, setItemAEliminar] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Referencia y estados para BANNER / PORTADA (Tarjeta y cabecera)
  const bannerInputRef = useRef(null);
  const [isDraggingBanner, setIsDraggingBanner] = useState(false);
  const [bannerSeleccionado, setBannerSeleccionado] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [eliminarBannerFlag, setEliminarBannerFlag] = useState(false);

  // Referencia y estados para ARCHIVO DE CONTENIDO / MATERIAL DIDÁCTICO (Video, Documento o Imagen)
  const fileInputRef = useRef(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [archivoSeleccionado, setArchivoSeleccionado] = useState(null);
  const [eliminarArchivoFlag, setEliminarArchivoFlag] = useState(false);

  // Formulario según los campos de schema.prisma y el portal público
  const initialForm = {
    titulo: "",
    estado: "PUBLICADO", // BORRADOR, PUBLICADO, ARCHIVADO
    modalidad: "Presencial",
    tipoRecurso: "presencial",
    fechaInicio: "",
    fechaFin: "",
    horario: "",
    ubicacion: "",
    disertantes: "",
    videoUrl: "",
    archivoTipo: "", // "video" | "documento" | "imagen"
    archivoNombre: "",
    archivoTamano: "",
    archivoUrl: "",
    imagenUrl: "",
    bannerUrl: "",
    bannerNombre: "",
    descripcion: "",
    contenido: "",
    activo: true,
  };

  const [formData, setFormData] = useState(initialForm);

  // Cambios reales: si se edita algo y se vuelve a dejar como estaba, el botón de guardar se vuelve a deshabilitar.
  const hayCambios = useCambiosReales(hasUnsavedChanges, { formData, bannerSeleccionado, eliminarBannerFlag, archivoSeleccionado, eliminarArchivoFlag });

  // Cargar capacitaciones desde el backend
  // Trae la lista y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerCapacitaciones = () =>
    getCapacitaciones()
      .then((data) => setCapacitaciones(Array.isArray(data) ? data : []))
      .catch((error) => {
        console.error("Error al cargar capacitaciones:", error);
        toast.error("No se pudieron cargar las capacitaciones desde el servidor.");
      })
      .finally(() => setLoading(false));

  // Recarga a pedido: muestra la carga y después trae la lista.
  const cargarCapacitaciones = async () => {
    setLoading(true);
    await traerCapacitaciones();
  };

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerCapacitaciones();
  }, []);

  // Procesamiento de BANNER / PORTADA (Imagen de tarjeta y cabecera)
  const procesarBanner = (file) => {
    if (!file) return;

    if (!EXTENSIONES.imagen.includes(extensionDe(file))) {
      return toast.error("La portada tiene que ser una imagen JPG, PNG, WEBP o GIF.");
    }
    if (file.size > MAX_MB.imagen * 1024 * 1024) {
      return toast.error(`La portada no puede superar los ${MAX_MB.imagen} MB.`);
    }

    const blobUrl = URL.createObjectURL(file);
    setBannerSeleccionado(file);
    setBannerPreview(blobUrl);
    setEliminarBannerFlag(false);
    setFormData((prev) => ({
      ...prev,
      bannerUrl: blobUrl,
      bannerNombre: file.name,
      imagenUrl: blobUrl,
    }));
    setHasUnsavedChanges(true);
    toast.success("Imagen de portada / banner seleccionada.");
  };

  const handleQuitarBanner = () => {
    setBannerSeleccionado(null);
    setBannerPreview("");
    setEliminarBannerFlag(true);
    setFormData((prev) => ({
      ...prev,
      bannerUrl: "",
      bannerNombre: "",
      imagenUrl: "",
    }));
    if (bannerInputRef.current) bannerInputRef.current.value = "";
    setHasUnsavedChanges(true);
  };

  // Procesamiento de ARCHIVO DE CONTENIDO / MATERIAL DIDÁCTICO (Video, Documento o Imagen)
  const procesarArchivoUnificado = (file) => {
    if (!file) return;

    const extension = extensionDe(file);
    const tipo = Object.keys(EXTENSIONES).find((clave) => EXTENSIONES[clave].includes(extension));
    if (!tipo) {
      return toast.error("El material tiene que ser un video (MP4, WEBM), un documento (PDF, Word, Excel, PowerPoint) o una imagen (JPG, PNG, WEBP, GIF).");
    }
    if (file.size > MAX_MB[tipo] * 1024 * 1024) {
      return toast.error(`${{ video: "El video", documento: "El documento", imagen: "La imagen" }[tipo]} no puede superar los ${MAX_MB[tipo]} MB.`);
    }

    const sizeFormatted =
      file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(0)} KB`;

    const blobUrl = URL.createObjectURL(file);
    setArchivoSeleccionado(file);
    setEliminarArchivoFlag(false);
    setFormData((prev) => ({
      ...prev,
      archivoTipo: tipo,
      archivoNombre: file.name,
      archivoTamano: sizeFormatted,
      archivoUrl: blobUrl,
      tipoRecurso: tipo === "documento" ? "pdf" : tipo,
      // El video subido ocupa el lugar del enlace: se muestra uno solo.
      videoUrl: tipo === "video" ? "" : prev.videoUrl,
    }));
    setHasUnsavedChanges(true);
    toast.success(
      tipo === "video"
        ? "Video seleccionado para carga."
        : tipo === "imagen"
        ? "Infografía / Imagen de contenido seleccionada."
        : "Documento seleccionado para carga."
    );
  };

  const handleQuitarArchivo = () => {
    setArchivoSeleccionado(null);
    setEliminarArchivoFlag(true);
    setFormData((prev) => ({
      ...prev,
      archivoTipo: "",
      archivoNombre: "",
      archivoTamano: "",
      archivoUrl: "",
      tipoRecurso: "presencial",
    }));
    if (fileInputRef.current) fileInputRef.current.value = "";
    setHasUnsavedChanges(true);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setBannerSeleccionado(null);
    setBannerPreview("");
    setEliminarBannerFlag(false);
    setArchivoSeleccionado(null);
    setEliminarArchivoFlag(false);
    setFormData(initialForm);
    if (bannerInputRef.current) bannerInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
    setHasUnsavedChanges(false);
    setShowModal(true);
  };

  // El modal ya arrancó abierto (ver el estado inicial de showModal): solo se avisa al panel para que no lo reabra.
  useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  const handleOpenEdit = (item) => {
    setEditingId(item.id);
    setBannerSeleccionado(null);
    const existingBanner = item.bannerUrl || item.imagenUrl || "";
    setBannerPreview(existingBanner);
    setEliminarBannerFlag(false);
    setArchivoSeleccionado(null);
    setEliminarArchivoFlag(false);
    if (bannerInputRef.current) bannerInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";

    const horaExtraida = item.horario?.match(/\d{1,2}:\d{2}/)?.[0].padStart(5, "0") || "";

    let tipoArch = item.archivoTipo || "";
    if (!tipoArch) {
      if (item.videoUrl && item.videoUrl.match(/\.(mp4|webm|mov)$/i)) tipoArch = "video";
      else if ((item.archivoNombre && item.archivoNombre.match(/\.(png|jpg|jpeg|webp|gif|svg)$/i)) || (item.archivoUrl && item.archivoUrl.match(/\.(png|jpg|jpeg|webp|gif|svg)$/i))) tipoArch = "imagen";
      else if (item.archivoNombre || (item.archivoUrl && item.archivoUrl.match(/\.(pdf|doc|docx)$/i))) tipoArch = "documento";
    }

    setFormData({
      titulo: item.titulo || "",
      estado: ["BORRADOR", "ARCHIVADO"].includes(item.estado) ? item.estado : "PUBLICADO",
      modalidad: item.modalidad || "Presencial",
      tipoRecurso: (() => {
        if (tipoArch === "documento") return "pdf";
        if (tipoArch === "video") return "video";
        if (tipoArch === "imagen") return "imagen";
        return item.tipoRecurso || "presencial";
      })(),
      fechaInicio: item.fechaInicio || "",
      fechaFin: item.fechaFin || "",
      horario: horaExtraida,
      ubicacion: item.ubicacion || "",
      disertantes: item.disertantes || "",
      // Si el material es un video subido, ya figura como material: el campo del enlace queda vacío.
      videoUrl: tipoArch === "video" && item.archivoUrl ? "" : item.videoUrl || "",
      archivoTipo: tipoArch,
      archivoNombre: item.archivoNombre || "",
      archivoTamano: item.archivoTamano || "",
      archivoUrl: item.archivoUrl || "",
      imagenUrl: existingBanner,
      bannerUrl: existingBanner,
      bannerNombre: item.bannerNombre || "",
      descripcion: item.descripcion || "",
      contenido: item.contenido || "",
      activo: item.activo !== false,
    });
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

  // Guardar
  const handleSave = async (e, forcedEstado, bypassDraftWarning = false) => {
    if (e) e.preventDefault();
    if (isSaving) return;
    if (editingId && !hayCambios) {
      return toast.error("No se han detectado cambios para actualizar.");
    }
    if (!formData.titulo.trim()) {
      setShowUnsavedModal(false);
      return toast.error("El título de la capacitación es obligatorio.");
    }
    if (formData.fechaInicio && formData.fechaFin && formData.fechaFin < formData.fechaInicio) {
      setShowUnsavedModal(false);
      return toast.error("La fecha de finalización no puede ser anterior a la de inicio.");
    }
    if (formData.videoUrl.trim() && !esEnlaceValido(formData.videoUrl.trim())) {
      setShowUnsavedModal(false);
      return toast.error("El enlace del video no es válido: tiene que empezar con https://");
    }

    const estadoFinal = forcedEstado || formData.estado || "PUBLICADO";
    if (estadoFinal === "BORRADOR" && !bypassDraftWarning) {
      setShowUnsavedModal(false);
      setShowConfirmDraftModal(true);
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading(editingId ? "Actualizando capacitación..." : "Guardando capacitación...");

    try {
      const dataToSend = new FormData();
      dataToSend.append("titulo", formData.titulo.trim());
      dataToSend.append("estado", estadoFinal);
      dataToSend.append("modalidad", formData.modalidad || "Presencial");
      dataToSend.append("tipoRecurso", formData.tipoRecurso || "presencial");
      dataToSend.append("fechaInicio", formData.fechaInicio || "");
      dataToSend.append("fechaFin", formData.fechaFin || "");
      dataToSend.append("horario", formData.horario || "");
      dataToSend.append("ubicacion", formData.ubicacion.trim());
      dataToSend.append("disertantes", formData.disertantes.trim());
      dataToSend.append("descripcion", formData.descripcion.trim());
      dataToSend.append("contenido", formData.contenido.trim());

      const cleanVideoUrl = formData.videoUrl && !formData.videoUrl.startsWith("blob:") ? formData.videoUrl.trim() : "";
      const cleanArchivoUrl = formData.archivoUrl && !formData.archivoUrl.startsWith("blob:") ? formData.archivoUrl.trim() : "";
      const cleanBannerUrl = formData.bannerUrl && !formData.bannerUrl.startsWith("blob:") ? formData.bannerUrl.trim() : "";

      dataToSend.append("videoUrl", cleanVideoUrl);
      dataToSend.append("archivoTipo", formData.archivoTipo || "");
      dataToSend.append("archivoNombre", formData.archivoNombre || "");
      dataToSend.append("archivoTamano", formData.archivoTamano || "");
      dataToSend.append("archivoUrl", cleanArchivoUrl);
      dataToSend.append("bannerUrl", cleanBannerUrl);
      dataToSend.append("imagenUrl", cleanBannerUrl);
      dataToSend.append("bannerNombre", formData.bannerNombre || "");

      // 1. Banner / Portada
      if (bannerSeleccionado) {
        dataToSend.append("banner", bannerSeleccionado);
      }
      if (eliminarBannerFlag) {
        dataToSend.append("eliminarBanner", "true");
      }

      // 2. Archivo de contenido / Material Didáctico
      if (archivoSeleccionado) {
        dataToSend.append("archivo", archivoSeleccionado);
      }
      if (eliminarArchivoFlag) {
        dataToSend.append("eliminarArchivo", "true");
      }

      const resp = editingId
        ? await updateCapacitacion(editingId, dataToSend)
        : await createCapacitacion(dataToSend);
      if (resp?.data?.estado === "PENDIENTE_APROBACION") {
        toast.success(resp.message, { id: toastId });
        setActiveTab("PENDIENTES");
      } else if (estadoFinal === "BORRADOR") {
        toast.success(editingId ? "Borrador actualizado con éxito." : "Borrador guardado con éxito.", { id: toastId });
        setActiveTab("BORRADORES");
      } else {
        toast.success(editingId ? "Capacitación actualizada con éxito." : "Capacitación creada con éxito.", { id: toastId });
        setActiveTab(estadoFinal === "ARCHIVADO" ? "ARCHIVADOS" : "PUBLICADOS");
      }

      await cargarCapacitaciones();
      setShowModal(false);
      setShowConfirmDraftModal(false);
      setShowUnsavedModal(false);
      setHasUnsavedChanges(false);
      setBannerSeleccionado(null);
      setArchivoSeleccionado(null);
    } catch (error) {
      console.error("Error al guardar capacitación:", error);
      toast.error(mensajeDeError(error, "Error al guardar la capacitación."), { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  // Eliminación de registro
  const confirmDelete = (item) => {
    setItemAEliminar(item);
    setShowDeleteModal(true);
  };

  const executeDelete = async () => {
    if (!itemAEliminar || isDeleting) return;
    setIsDeleting(true);
    try {
      const respuesta = await deleteCapacitacion(itemAEliminar.id);
      // Si el contenido está publicado, el backend no lo borra: queda una solicitud para el administrador.
      if (respuesta?.solicitudEliminacion) {
        toast.success(respuesta.message, { duration: 6000 });
        // El pedido queda registrado en el servidor: se vuelve a pedir la lista para que la fila lo muestre.
        cargarCapacitaciones();
        return;
      }
      recordCmsActivity({
        titulo: `Eliminó capacitación: "${itemAEliminar.titulo || "Capacitación"}"`,
        categoria: "Capacitaciones",
        editor: keycloak?.tokenParsed?.name || "Editor CMS",
        estado: "ELIMINADO",
      });
      toast.success("Capacitación eliminada correctamente.");
      await cargarCapacitaciones();
    } catch (error) {
      console.error("Error al eliminar capacitación:", error);
      toast.error(mensajeDeError(error, "No se pudo eliminar la capacitación."));
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
      setItemAEliminar(null);
    }
  };

  // Filtrado de datos
  // Papelera de lo rechazado: mandar a la Papelera y restaurar (solo el CM; se vacía sola a los 15 días).
  const papelera = usePapelera({
    descartar: (item) => descartarCapacitacion(item.id),
    restaurar: (item) => restaurarCapacitacion(item.id),
    recargar: cargarCapacitaciones,
  });

  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición
  // (con confirmación) y el formulario se abre con la versión publicada, no con lo descartado.
  const editarPublicado = useEditarPublicado({
    editarPublicado: (item) => editarPublicadoCapacitacion(item.id),
    recargar: cargarCapacitaciones,
    lista: capacitaciones,
    abrir: (item) => handleOpenEdit(item),
  });

  // Cantidad por filtro (lo publicado con una actualización en revisión cuenta también como publicado).
  const cuentas = { PAPELERA: 0, PUBLICADOS: 0, PENDIENTES: 0, RECHAZADOS: 0, BORRADORES: 0, ARCHIVADOS: 0 };
  capacitaciones.forEach((item) => {
    if (item.enPapelera) {
      cuentas.PAPELERA++;
      return;
    }
    if (parteEnPapelera(item)) cuentas.PAPELERA++;
    if (tieneEliminacionRechazada(item)) cuentas.RECHAZADOS++;
    if (estaPublicadoEnPortal(item)) cuentas.PUBLICADOS++;
    if (esperaRevision(item)) cuentas.PENDIENTES++;
    if (item.estado === "RECHAZADO" && !item.edicionEnPapelera) cuentas.RECHAZADOS++;
    else if (item.estado === "BORRADOR") cuentas.BORRADORES++;
    else if (item.estado === "ARCHIVADO") cuentas.ARCHIVADOS++;
  });

  const datosFiltrados = capacitaciones.filter((item) => {
    if (activeTab === "PAPELERA" ? !estaEnPapelera(item) : item.enPapelera) return false;
    const matchEstado =
      activeTab === "TODOS" || activeTab === "PAPELERA"
        ? true
        : activeTab === "PUBLICADOS"
        ? estaPublicadoEnPortal(item)
        : activeTab === "PENDIENTES"
        ? esperaRevision(item)
        : activeTab === "RECHAZADOS"
        ? (item.estado === "RECHAZADO" && !item.edicionEnPapelera) || tieneEliminacionRechazada(item)
        : activeTab === "BORRADORES"
        ? item.estado === "BORRADOR"
        : item.estado === "ARCHIVADO";

    const matchModalidad =
      filtroModalidad === "TODAS" ? true : item.modalidad === filtroModalidad;

    const query = searchTerm.toLowerCase().trim();
    const matchSearch =
      !query ||
      item.titulo.toLowerCase().includes(query) ||
      (item.disertantes && item.disertantes.toLowerCase().includes(query)) ||
      (item.descripcion && item.descripcion.toLowerCase().includes(query)) ||
      (item.ubicacion && item.ubicacion.toLowerCase().includes(query));

    return matchEstado && matchModalidad && matchSearch;
  });

  const paginacion = usePaginacion(
    vistaPublicados(datosFiltrados, activeTab === "PUBLICADOS", activeTab === "PAPELERA"),
    10,
    [activeTab, searchTerm, filtroModalidad]
  );

  // Muestra el contenido como en el portal (en "Visibles al público", lo publicado).
  const verItem = (item) => setItemEnVista(versionParaVer(item, activeTab === "PUBLICADOS", activeTab === "PAPELERA"));

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
                  activa={activeTab}
                  onCambiar={setActiveTab}
                  todos
                  onActualizar={cargarCapacitaciones}
                  opciones={[
                    { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuentas.PENDIENTES },
                    { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuentas.PUBLICADOS },
                    { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuentas.RECHAZADOS },
                    { clave: "ARCHIVADOS", tipo: "archivado", cuenta: cuentas.ARCHIVADOS },
                    { clave: "PAPELERA", tipo: "papelera", cuenta: cuentas.PAPELERA },
                    { clave: "BORRADORES", tipo: "borrador", cuenta: cuentas.BORRADORES },
          ]}
                />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading news-view-header">
          <div>
            <h3 className="cms-card-title news-view-title">
              Listado de capacitaciones
            </h3>
            <p className="news-view-subtitle">
              Cargá los cursos, talleres y jornadas del hospital. Las capacitaciones aprobadas por el Administrador se publicarán en el portal.
            </p>
          </div>
          <span className="cms-result-count">{datosFiltrados.length} {datosFiltrados.length === 1 ? "resultado" : "resultados"}</span>
        </div>

      

      <BarraFiltros
        crear={{ texto: "+ AÑADIR CAPACITACIÓN", onClick: handleOpenCreate }}
        busqueda={{ etiqueta: "Buscar capacitación", placeholder: "Buscar por título o contenido...", valor: searchTerm, onCambio: setSearchTerm }}
        select={{
          etiqueta: "Modalidad",
          valor: filtroModalidad,
          onCambio: setFiltroModalidad,
          opciones: [
            { valor: "TODAS", texto: "Todas" },
            { valor: "Presencial", texto: "Presencial" },
            { valor: "Virtual", texto: "Virtual" },
            { valor: "Híbrida", texto: "Híbrida" },
          ],
        }}
      />

      {/* Contenedor de la tabla idéntico al estilo de Profesionales y Noticias */}
      {activeTab === "PAPELERA" && <AvisoPapelera />}
<div className="cms-news-table-container cms-tabla cms-tabla--capacitaciones">
        <div
          className="activity-table-head news-table-head"
        >
          <div>CAPACITACIÓN Y TEMÁTICA</div>
          <div className="cms-col-secundaria">EDITOR / FECHA</div>
          <div>MODALIDAD</div>
          <div>FECHA Y LUGAR</div>
          <div>ESTADO</div>
          <div style={{ textAlign: "center" }}>ACCIONES</div>
        </div>

        <div className="activity-table-body">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando capacitaciones..." compact />
            </div>
          ) : datosFiltrados.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No se encontraron capacitaciones registradas con este criterio.
            </div>
          ) : (
            paginacion.itemsPagina.map((item) => (
              <div
                className="activity-row news-table-row"
                key={item.id}
              >
                {/* Columna CAPACITACIÓN con thumbnail interactivo */}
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
                    {item.imagenUrl ? (
                      <img
                        src={item.imagenUrl}
                        alt={item.titulo}
                        className="news-thumb-img"
                        style={{ objectFit: "cover" }}
                      />
                    ) : (
                      <DefaultNewsImage alt="" compact />
                    )}
                  </div>
                  <div className="news-title-interactive" onClick={() => verItem(item)} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => verItem(item))} title="Ver cómo se ve en el portal">
                    <span
                      className="activity-title news-title-clamped"
                      style={{
                        fontWeight: "600",
                        color: "#0c2340",
                        fontSize: "0.95rem",
                        display: "block",
                      }}
                    >
                      {tituloEnLista(item, activeTab === "PUBLICADOS", item.titulo, activeTab === "PAPELERA")}
                    </span>
                    {item.editedBy && (
                      <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>
                        Editado por {item.editedBy}
                      </span>
                    )}
                    {item.disertantes && (
                      <span
                        style={{
                          fontSize: "0.78rem",
                          color: "#0284c7",
                          fontWeight: "500",
                          marginTop: "2px",
                          display: "block",
                        }}
                      >
                        Dictado por: {item.disertantes}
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
                      <span className="cms-dato-secundario" style={{ width: "100%", marginTop: 0 }}>
                        {item.creator} · {fechaCorta(item.createdAt) || "Sin fecha"}
                      </span>
                      <span>
                        {item.descripcion && item.descripcion.length > 55
                          ? `${item.descripcion.substring(0, 55)}...`
                          : item.descripcion || "Sin descripción"}
                      </span>
                      {(item.archivoTipo === "video" || item.videoUrl) && (
                        <span className="cap-resource-pill video">
                          <PlayCircle size={11} /> Video
                        </span>
                      )}
                      {item.archivoTipo === "documento" && (
                        <span className="cap-resource-pill pdf">
                          <FileText size={11} /> Documento
                        </span>
                      )}
                      {item.archivoTipo === "imagen" && (
                        <span className="cap-resource-pill link">
                          <ImageIcon size={11} /> Infografía
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Columna EDITOR / FECHA (quién la cargó y cuándo, como en los demás módulos) */}
                <div className="col-editor cms-col-secundaria" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <span style={{ fontWeight: 600, color: "#1e293b" }}>{item.creator}</span>
                  <small style={{ color: "#64748b", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem" }}>
                    <CalendarDays size={12} aria-hidden="true" />
                    {fechaCorta(item.createdAt) || "Sin fecha"}
                    {item.editedBy && <MarcaEditado />}
                  </small>
                </div>

                {/* Columna MODALIDAD */}
                <div style={{ display: "flex", alignItems: "center" }}>
                  <EtiquetaModalidad modalidad={item.modalidad} />
                </div>

                {/* Columna FECHA Y LUGAR */}
                <div
                  className="col-area"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "flex-start",
                  }}
                >
                  <span style={{ color: "#0c2340", fontWeight: "600", fontSize: "0.88rem" }}>
                    {fechaCorta(item.fechaInicio) || "Fecha a confirmar"}{item.horario ? ` - ${item.horario} hs` : ""}
                  </span>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      color: "#64748b",
                      marginTop: "2px",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <span title={item.ubicacion}>
                      {item.ubicacion && item.ubicacion.length > 24
                        ? `${item.ubicacion.substring(0, 24)}...`
                        : item.ubicacion || "Lugar a confirmar"}
                    </span>
                  </span>
                </div>

                {/* Columna ESTADO INTERACTIVO */}
                <div className="estado-celda">
                  {item.solicitudEliminacion && activeTab !== "PUBLICADOS" ? (
<EtiquetaEliminacion />
) : (
<>
{(item.estadoVista || item.estado) === "PENDIENTE_APROBACION" || (item.estadoVista || item.estado) === "RECHAZADO" ? (
                    <span title={(item.estadoVista || item.estado) === "RECHAZADO" ? item.motivoRechazo || "" : undefined}>
                      <EtiquetaEstado
                        estado={(item.estadoVista || item.estado)}
                        texto={
                          (item.estadoVista || item.estado) === "RECHAZADO"
                            ? "Rechazado"
                            : item.requestedEstado === "ARCHIVADO"
                            ? "Archivado solicitado"
                            : item.requestedEstado === "BORRADOR"
                            ? "Retiro solicitado"
                            : textoDeEstado(item.estadoVista || item.estado)
                        }
                      />
                    </span>
                  ) : (
                    <EtiquetaEstado
                      estado={(item.estadoVista || item.estado)}
                      texto={textoDeEstado(item.estadoVista || item.estado)}
                    />
                  )}
                  <SiguePublicado item={item} activo={activeTab === "PUBLICADOS"} />
<NotaPapelera item={item} />
<MotivoRechazo item={item} enPapelera={activeTab === "PAPELERA"} />
                  {item.solicitudEliminacion && (
                    <div style={{ marginTop: "4px" }}>
                      <EtiquetaEliminacion nota />
                    </div>
                  )}
                  {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} enPapelera={activeTab === "PAPELERA"} />}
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
{(item.enPapelera || (activeTab === "PAPELERA" && parteEnPapelera(item))) ? (
<AccionesPapelera
  onRestaurar={() => papelera.restaurarItem(item)}
  ocupado={papelera.ocupado}
/>
) : (
<>

                  <button
                    type="button"
                    onClick={() => editarPublicado.pedirEditar(item)}
                    className="news-action-btn-edit"
                    title="Editar capacitación"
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
                  {!(item.solicitudEliminacion || soloSeDescarta(item) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(item))) && (
                  <button
                    type="button"
                    onClick={() => confirmDelete(item)}
                    className="news-action-btn-delete"
                    title="Eliminar capacitación"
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
                
{(esDescartable(item) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(item))) && <BotonADescartar item={item} onClick={() => papelera.descartarItem(item)} ocupado={papelera.ocupado} />}
</>
)}
</div>
              </div>
            ))
          )}
          <Paginacion {...paginacion} etiqueta="capacitaciones" />
        </div>
      </div>

      {/* MODAL DE ALTA / EDICIÓN (ARMONIZADO CON CMSMODALS) */}
      {showModal && (
        <div className="modal-overlay" onClick={handleCloseAttempt}>
          <div
            className="modal-content-esp esp-modal-wrapper cms-res-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div className="modal-header-esp">
              <h2>{editingId ? "Editar capacitación" : "Añadir capacitación"}</h2>
              <button
                type="button"
                className="btn-close-modal"
                onClick={handleCloseAttempt}
                aria-label="Cerrar modal"
              >
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div className="esp-modal-body">
                <div className="esp-form-grid">
                  {/* Título de la Capacitación */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Título de la Capacitación / Jornada <span className="esp-asterisk">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.titulo}
                      onChange={(e) => {
                        setFormData({ ...formData, titulo: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      maxLength={MAX.titulo}
                      placeholder="Ej: Abordaje Inicial del ACV Isquémico en Guardia"
                    />
                  </div>

                  {/* Estado de Publicación (luego del título) */}
                  <div>
                    <label className="esp-form-label">
                      Estado de Publicación en Portal
                    </label>
                    <select
                      value={formData.estado}
                      onChange={(e) => {
                        setFormData({ ...formData, estado: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                    >
                      <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                      {!editandoPublicado && <option value="BORRADOR">Borrador</option>}
                      {editingId && (
                        <option value="ARCHIVADO">
                          {editandoPublicado ? "Archivar (pedir retiro del portal)" : "Archivado"}
                        </option>
                      )}
                    </select>
                  </div>

                  {/* Modalidad de Dictado */}
                  <div>
                    <label className="esp-form-label">Modalidad de Dictado</label>
                    <select
                      value={formData.modalidad}
                      onChange={(e) => {
                        setFormData({ ...formData, modalidad: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                    >
                      <option value="Presencial">Presencial</option>
                      <option value="Virtual">Virtual</option>
                      <option value="Híbrida">Híbrida (Presencial y Virtual)</option>
                    </select>
                  </div>

                  {/* Fecha de Inicio */}
                  <div>
                    <label className="esp-form-label">Fecha de Inicio / Encuentro</label>
                    <SelectorFecha
                      etiqueta="Fecha de inicio"
                      valor={formData.fechaInicio}
                      onChange={(valor) => {
                        setFormData({ ...formData, fechaInicio: valor });
                        setHasUnsavedChanges(true);
                      }}
                    />
                  </div>

                  {/* Fecha de Fin (Opcional) */}
                  <div>
                    <label className="esp-form-label">Fecha de Finalización (Opcional)</label>
                    <SelectorFecha
                      etiqueta="Fecha de finalización"
                      valor={formData.fechaFin}
                      onChange={(valor) => {
                        setFormData({ ...formData, fechaFin: valor });
                        setHasUnsavedChanges(true);
                      }}
                    />
                  </div>

                  {/* Horario (mismo formato tipo tiempo que la fecha) */}
                  <div>
                    <label className="esp-form-label">Horario</label>
                    <SelectorHora
                      etiqueta="Horario"
                      valor={formData.horario}
                      onChange={(valor) => {
                        setFormData({ ...formData, horario: valor });
                        setHasUnsavedChanges(true);
                      }}
                    />
                  </div>

                  {/* Ubicación o Plataforma */}
                  <div>
                    <label className="esp-form-label">Lugar / Plataforma</label>
                    <input
                      type="text"
                      value={formData.ubicacion}
                      onChange={(e) => {
                        setFormData({ ...formData, ubicacion: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      maxLength={MAX.ubicacion}
                      placeholder="Ej: SUM Hospital Evita o Zoom / Telesalud"
                    />
                  </div>

                  {/* Nombres de quienes dictan la capacitación (Opcional) */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Disertantes / Docentes a cargo (Opcional)
                    </label>
                    <input
                      type="text"
                      value={formData.disertantes}
                      onChange={(e) => {
                        setFormData({ ...formData, disertantes: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      maxLength={MAX.disertantes}
                      placeholder="Ej: Dr. Marcelo Morales, Dra. Elena Vega (Nombres de quienes dictan la capacitación)"
                    />
                  </div>

                  {/* Enlace de Video Online (Opcional) */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">
                      Enlace a Video / Clase Virtual (YouTube, Vimeo o URL directa)
                    </label>
                    <input
                      type="text"
                      inputMode="url"
                      value={formData.videoUrl}
                      maxLength={MAX.videoUrl}
                      disabled={formData.archivoTipo === "video"}
                      onChange={(e) => {
                        setFormData({ ...formData, videoUrl: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      placeholder="Ej: https://www.youtube.com/watch?v=... o https://vimeo.com/..."
                    />
                    {formData.archivoTipo === "video" && (
                      <small style={{ display: "block", marginTop: "6px", color: "#475569" }}>
                        Ya hay un video cargado como material. Quitalo si preferís usar un enlace.
                      </small>
                    )}
                  </div>

                  {/* Descripción breve (Copete) */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">Descripción Breve (Resumen para la tarjeta)</label>
                    <textarea
                      value={formData.descripcion}
                      onChange={(e) => {
                        setFormData({ ...formData, descripcion: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      rows="2"
                      maxLength={MAX.descripcion}
                      placeholder="Resumen introductorio que acompaña la tarjeta en el portal público..."
                      style={{ resize: "vertical" }}
                    />
                  </div>

                  {/* Contenido / Temario detallado */}
                  <div className="esp-full-width">
                    <label className="esp-form-label">Temario y Contenidos Académicos</label>
                    <textarea
                      value={formData.contenido}
                      onChange={(e) => {
                        setFormData({ ...formData, contenido: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="esp-form-input"
                      rows="3"
                      maxLength={MAX.contenido}
                      placeholder="Detalle de módulos, ejes temáticos, disertantes y metodología de evaluación..."
                      style={{ resize: "vertical" }}
                    />
                  </div>

                  {/* CAMPO 1: BANNER / PORTADA DE LA TARJETA */}
                  <div className="esp-full-width">
                    <label
                      className="esp-form-label"
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <ImageIcon size={16} color="#0c2340" />
                        <strong>Banner / Portada de la Tarjeta</strong>
                      </span>
                      <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: "normal" }}>
                        Opcional • JPG, PNG, WEBP o GIF de hasta {MAX_MB.imagen} MB (se recomienda 1200x600 px)
                      </span>
                    </label>

                    <input
                      ref={bannerInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.gif"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        // Se limpia el campo para poder volver a elegir el mismo archivo.
                        e.target.value = "";
                        if (file) procesarBanner(file);
                      }}
                      style={{ display: "none" }}
                    />

                    {bannerPreview || formData.bannerUrl ? (
                      <div className="cap-banner-preview-card">
                        <div className="cap-banner-preview-left">
                          <img
                            src={bannerPreview || formData.bannerUrl}
                            alt="Portada elegida"
                            className="cap-banner-preview-thumb"
                          />
                          <div className="cap-banner-preview-info">
                            <span className="cap-banner-preview-title" title={formData.bannerNombre || "Banner de portada"}>
                              {formData.bannerNombre || "Imagen de portada"}
                            </span>
                            <span className="cap-banner-preview-sub">
                              <span className="cap-banner-badge">PORTADA ACTIVA</span>
                              <span>• Portada visible en la tarjeta y cabecera</span>
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={() => bannerInputRef.current?.click()}
                            title="Cambiar imagen de portada"
                          >
                            <Upload size={16} />
                          </button>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={handleQuitarBanner}
                            title="Quitar portada"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`cap-banner-upload-zone ${isDraggingBanner ? "drag-active" : ""}`}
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
                        <div className="cap-banner-icon-wrap">
                          <ImageIcon size={22} />
                        </div>
                        <p className="res-file-upload-title" style={{ color: "#0c2340", fontWeight: "700" }}>
                          Cargar Imagen de Portada / Banner
                        </p>
                        <p className="res-file-upload-sub">
                          Arrastrá la imagen acá o <strong>hacé clic para elegirla</strong>. Sin portada se usa la imagen predeterminada del hospital.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* CAMPO 2: ARCHIVO DE CONTENIDO / MATERIAL DIDÁCTICO */}
                  <div className="esp-full-width">
                    <label
                      className="esp-form-label"
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <FileText size={16} color="#0c2340" />
                        <strong>Material Didáctico Adjunto (Contenido)</strong>
                      </span>
                      <span style={{ fontSize: "0.75rem", color: "#64748b", fontWeight: "normal" }}>
                        Opcional • Un solo archivo
                      </span>
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".mp4,.webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.gif"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        // Se limpia el campo para poder volver a elegir el mismo archivo.
                        e.target.value = "";
                        if (file) procesarArchivoUnificado(file);
                      }}
                      style={{ display: "none" }}
                    />

                    {formData.archivoNombre ? (
                      <div className="res-file-selected-card">
                        <div className="res-file-selected-left">
                          <div
                            className="res-file-type-icon"
                            style={{
                              backgroundColor:
                                formData.archivoTipo === "video"
                                  ? "#fee2e2"
                                  : formData.archivoTipo === "imagen"
                                  ? "#fef3c7"
                                  : "#e0f2fe",
                              color:
                                formData.archivoTipo === "video"
                                  ? "#dc2626"
                                  : formData.archivoTipo === "imagen"
                                  ? "#d97706"
                                  : "#0284c7",
                            }}
                          >
                            {formData.archivoTipo === "video" ? (
                              <Video size={18} />
                            ) : formData.archivoTipo === "imagen" ? (
                              <ImageIcon size={18} />
                            ) : (
                              <FileText size={18} />
                            )}
                          </div>
                          <div className="res-file-meta">
                            <span className="res-file-name" title={formData.archivoNombre}>
                              {formData.archivoNombre}
                            </span>
                            <span className="res-file-size">
                              {formData.archivoTamano || "Archivo adjunto"} •{" "}
                              {ETIQUETA_MATERIAL[formData.archivoTipo] || "Archivo"}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={() => fileInputRef.current?.click()}
                            title="Reemplazar archivo"
                          >
                            <Upload size={16} />
                          </button>
                          <button
                            type="button"
                            className="res-file-remove-btn"
                            onClick={handleQuitarArchivo}
                            title="Quitar archivo"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`res-file-upload-zone ${isDraggingFile ? "drag-active" : ""}`}
                        onClick={() => fileInputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => fileInputRef.current?.click())}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(true);
                        }}
                        onDragLeave={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingFile(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) procesarArchivoUnificado(f);
                        }}
                      >
                        <div className="res-file-icon-wrap">
                          <Upload size={20} />
                        </div>
                        <p className="res-file-upload-title">
                          Cargar Video, Documento o Infografía Didáctica
                        </p>
                        <p className="res-file-upload-sub">
                          Arrastrá el archivo acá o <strong>hacé clic para elegirlo</strong> (video MP4 o WEBM de hasta {MAX_MB.video} MB, documento PDF, Word, Excel o PowerPoint de hasta {MAX_MB.documento} MB, o imagen de hasta {MAX_MB.imagen} MB)
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Vista previa: la tarjeta y la ficha del portal, con lo que se está cargando. */}
                <section className="cms-res-vista-previa cms-cap-vista-previa" aria-label="Vista previa en el portal">
                  <span className="cms-res-vista-previa-titulo">Así se verá en el portal</span>
                  <VistaPortalCapacitacion
                    item={{ ...formData, titulo: formData.titulo.trim() || "Título de la capacitación", temario: formData.contenido }}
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
                  title={editingId && !hayCambios ? "No se han detectado cambios para actualizar" : ""}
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

      {/* MODAL DE CAMBIOS SIN GUARDAR (UNIFICADO) */}
      <CmsUnsavedChangesModal
        isOpen={showUnsavedModal}
        onKeepEditing={() => setShowUnsavedModal(false)}
        onDiscard={handleForceClose}
        // Lo publicado no se pasa a borrador: se retira del portal archivándolo (con aprobación del Admin).
        onSaveDraft={editandoPublicado ? undefined : (e) => handleSave(e, "BORRADOR")}
        message="¿Qué querés hacer con la capacitación actual?"
      />

      <CmsConfirmDraftModal
        isOpen={showConfirmDraftModal}
        onClose={() => setShowConfirmDraftModal(false)}
        onConfirm={(e) => handleSave(e, "BORRADOR", true)}
        itemType="esta capacitación"
        loading={isSaving}
      />

      {itemEnVista && (
        <CmsVistaPortalModal item={itemEnVista} titulo="Vista de la capacitación" ancho={860} onClose={() => setItemEnVista(null)}>
          <VistaPortalCapacitacion item={itemEnVista} />
        </CmsVistaPortalModal>
      )}

      {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN (UNIFICADO) */}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={showDeleteModal && !!itemAEliminar}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDelete}
        title="Estás a punto de eliminar esta capacitación"
        itemName={tituloEnLista(itemAEliminar, true, itemAEliminar?.titulo || "", false) || undefined}
        itemType="esta capacitación"
        isDeleting={isDeleting}
        requiereAprobacion={requiereAprobacionParaEliminar(itemAEliminar)}
      />
      </div>
    </>
  );
};

export default CmsCapacitacionesView;
