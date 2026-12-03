import MarcaEditado from "../../components/ui/MarcaEditado";
import EtiquetaCategoria, { EtiquetaTipo } from "../../components/ui/EtiquetaCategoria";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import { mensajeDeError } from "../../utils/mensajeDeError";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import { useState, useEffect } from "react";
import keycloak from "../../config/keycloak";
import toast from "react-hot-toast";
import { recordCmsActivity } from "../../utils/cmsActivityLogger.js";
import { getEspecialidades } from "../../api/especialidades.api.js";
import {
  getProfesionales,
  createProfesional,
  updateProfesional,
  deleteProfesional,
} from "../../api/profesionales.api.js";
import Cropper from "react-easy-crop";
import "../../styles/components/cms/CmsDashboard.css";
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsProfesionalesView.css";
import "../../styles/pages/cms/CmsResidenciasView.css";
import {
  CmsDeleteModal,
  CmsUnsavedChangesModal,
  CmsConfirmDraftModal,
} from "../../components/cms/CmsModals";
import { CalendarDays } from "lucide-react";
import VistaPortalProfesional from "../../components/ui/VistaPortalProfesional";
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
import { descartarProfesional, restaurarProfesional, editarPublicadoProfesional } from "../../api/profesionales.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import { useCambiosReales } from "../../hooks/useCambiosReales";

// Límite de la foto (el mismo que acepta el servidor para imágenes).
const MAX_FOTO_MB = 5;
const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
// Largos máximos de cada campo (los mismos que acepta el servidor).
const MAX = { nombre: 100, apellido: 100, cargo: 100, matricula: 50, descripcion: 5000 };

// Fecha corta dd/mm/aaaa, como en Noticias y Documentación.
const fechaCorta = (valor) => {
  const fecha = new Date(valor);
  return isNaN(fecha) ? "" : fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

// Se modificó después de cargarlo (más de 5 segundos entre el alta y la última modificación).
const fueEditado = (prof) => {
  const creado = new Date(prof?.createdAt);
  const modificado = new Date(prof?.updatedAt);
  return !isNaN(creado) && !isNaN(modificado) && modificado - creado > 5000;
};

const esBorrador = (prof) => String(prof?.estado || "").toUpperCase() === "BORRADOR";

const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (error) => reject(error));
    image.setAttribute("crossOrigin", "anonymous");
    image.src = url;
  });

async function getCroppedImg(imageSrc, pixelCrop, fileName = "foto-perfil.jpg") {
  const image = await createImage(imageSrc);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  if (!ctx) return null;

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  ctx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(null);
      const file = new File([blob], fileName, { type: "image/jpeg" });
      resolve({ file, url: URL.createObjectURL(blob) });
    }, "image/jpeg", 0.9);
  });
}

const CmsProfesionalesView = ({ initialCreateModal = false, onModalOpened }) => {
  const [profesionales, setProfesionales] = useState([]);
  // Contenido que se está viendo como en el portal (al tocar su título en la lista).
  const [itemEnVista, setItemEnVista] = useState(null);
  const [areasDisponibles, setAreasDisponibles] = useState([]); 
  const [activeTab, setActiveTab] = useState("TODOS");
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("Todos"); 
  const [loading, setLoading] = useState(true);

  // Si se llegó desde un acceso rápido del dashboard, el modal de crear arranca abierto
  // (los demás campos ya empiezan con los valores de un contenido nuevo).
  const [isModalOpen, setIsModalOpen] = useState(Boolean(initialCreateModal));
  const [editingId, setEditingId] = useState(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [profesionalToDelete, setProfesionalToDelete] = useState(null);
  
  const [formData, setFormData] = useState({
    nombre: "",
    apellido: "",
    matricula: "",
    tipoFiltroModal: "ESPECIALIDAD", 
    especialidadId: "", 
    cargo: "",
    descripcion: "",
    // "PUBLICADO" (se envía a aprobación) o "BORRADOR". Igual que en Noticias y Documentación.
    estado: "PUBLICADO",
  });
  const [showConfirmDraftModal, setShowConfirmDraftModal] = useState(false);
  
  const [archivoFoto, setArchivoFoto] = useState(null);

  // Cambios reales: si se edita algo y se vuelve a dejar como estaba, el botón de guardar se vuelve a deshabilitar.
  const hayCambios = useCambiosReales(hasUnsavedChanges, { formData, archivoFoto });
  const [fotoPreview, setFotoPreview] = useState(null);
  const [imageSrc, setImageSrc] = useState(null);       
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [isCropping, setIsCropping] = useState(false);

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerDatos = () =>
    Promise.all([getProfesionales(true), getEspecialidades(true)])
      .then(([dataProf, dataAreas]) => {
        if (Array.isArray(dataProf)) {
          setProfesionales(dataProf);
        }
        setAreasDisponibles(Array.isArray(dataAreas) ? dataAreas : []);
      })
      .catch(() => toast.error("Error al cargar los datos."))
      .finally(() => setLoading(false));

  // Recarga a pedido: muestra la carga y después trae los datos.
  const fetchDatos = async () => {
    setLoading(true);
    await traerDatos();
  };

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerDatos();
  }, []);

  // Papelera de lo rechazado: mandar a la Papelera y restaurar (solo el CM; se vacía sola a los 15 días).
  const papelera = usePapelera({
    descartar: (item) => descartarProfesional(item.id),
    restaurar: (item) => restaurarProfesional(item.id),
    recargar: fetchDatos,
  });

  // Editar lo publicado cuando su edición rechazada está en la Papelera: primero se descarta esa edición
  // (con confirmación) y el formulario se abre con la versión publicada, no con lo descartado.
  const editarPublicado = useEditarPublicado({
    editarPublicado: (item) => editarPublicadoProfesional(item.id),
    recargar: fetchDatos,
    lista: profesionales,
    abrir: (item) => handleOpenEdit(item),
  });

  // Cantidad por filtro (lo publicado con una actualización en revisión cuenta también como publicado).
  const cuentas = { PAPELERA: 0, PUBLICADOS: 0, PENDIENTES: 0, RECHAZADOS: 0, BORRADORES: 0 };
  profesionales.forEach((prof) => {
    if (prof.enPapelera) {
      cuentas.PAPELERA++;
      return;
    }
    const e = (prof.estado || (prof.publicado ? "PUBLICADO" : "PENDIENTE_APROBACION")).toUpperCase();
    if (parteEnPapelera(prof)) cuentas.PAPELERA++;
    if (tieneEliminacionRechazada(prof)) cuentas.RECHAZADOS++;
    if (estaPublicadoEnPortal(prof)) cuentas.PUBLICADOS++;
    if (esperaRevision({ ...prof, estado: e })) cuentas.PENDIENTES++;
    if (e === "RECHAZADO" && !prof.edicionEnPapelera) cuentas.RECHAZADOS++;
    else if (e === "BORRADOR") cuentas.BORRADORES++;
  });

  const profesionalesFiltrados = profesionales.filter(prof => {
    if (activeTab === "PAPELERA" ? !estaEnPapelera(prof) : prof.enPapelera) return false;
    const estadoItem = (
      prof.estado || (prof.publicado ? "PUBLICADO" : "PENDIENTE_APROBACION")
    ).toUpperCase();
    let matchEstado = false;
    if (activeTab === "TODOS" || activeTab === "PAPELERA") {
      matchEstado = true;
    } else if (activeTab === "PUBLICADOS") {
      matchEstado = estaPublicadoEnPortal(prof);
    } else if (activeTab === "PENDIENTES") {
      matchEstado = esperaRevision({ ...prof, estado: estadoItem });
    } else if (activeTab === "RECHAZADOS") {
      matchEstado = (estadoItem === "RECHAZADO" && !prof.edicionEnPapelera) || tieneEliminacionRechazada(prof);
    } else if (activeTab === "BORRADORES") {
      matchEstado = estadoItem === "BORRADOR";
    }

    const query = searchTerm.trim().toLowerCase();
    const coincideBusqueda =
      !searchTerm ||
      `${prof.nombre} ${prof.apellido}`.toLowerCase().includes(query) ||
      (prof.matricula && prof.matricula.toLowerCase().includes(query)) ||
      (prof.especialidadNombre && prof.especialidadNombre.toLowerCase().includes(query));
    let coincideTipo = true;
    if (filtroTipo === "ESPECIALIDAD") coincideTipo = prof.esServicioClave === false;
    if (filtroTipo === "SERVICIO") coincideTipo = prof.esServicioClave === true;
    return matchEstado && coincideBusqueda && coincideTipo;
  });
  const paginacion = usePaginacion(vistaPublicados(profesionalesFiltrados, activeTab === "PUBLICADOS", activeTab === "PAPELERA"), 10, [activeTab, searchTerm, filtroTipo]);

  const handleCloseAttempt = () => {
    if (hayCambios) {
      setShowUnsavedModal(true);
    } else {
      setIsModalOpen(false);
    }
  };

  const handleForceClose = () => {
    setShowUnsavedModal(false);
    setIsModalOpen(false);
    setHasUnsavedChanges(false);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData({ 
      nombre: "", apellido: "", matricula: "", tipoFiltroModal: "ESPECIALIDAD", 
      especialidadId: "", cargo: "", descripcion: "", estado: "PUBLICADO"
    });
    setArchivoFoto(null);
    setFotoPreview(null);
    setHasUnsavedChanges(false);
    setIsModalOpen(true);
  };

  // El modal ya arrancó abierto (ver el estado inicial de isModalOpen): solo se avisa al panel para que no lo reabra.
  useEffect(() => {
    if (initialCreateModal && onModalOpened) onModalOpened();
  }, [initialCreateModal, onModalOpened]);

  const handleOpenEdit = (prof) => {
    setEditingId(prof.id);
    setFormData({
      nombre: prof.nombre || "",
      apellido: prof.apellido || "",
      matricula: prof.matricula || "",
      tipoFiltroModal: prof.esServicioClave ? "SERVICIO" : "ESPECIALIDAD",
      especialidadId: prof.especialidadId || "",
      cargo: prof.cargo || "",
      descripcion: prof.descripcion || "",
      // Igual que en Noticias: un borrador sigue en borrador, lo pendiente conserva lo que se había pedido y lo
      // demás (publicado o rechazado, que se corrige para reenviarlo) arranca en publicar.
      estado:
        esBorrador(prof) ||
        (String(prof.estado || "").toUpperCase() === "PENDIENTE_APROBACION" && String(prof.requestedEstado || "").toUpperCase() === "BORRADOR")
          ? "BORRADOR"
          : "PUBLICADO",
    });
    setArchivoFoto(null);
    setFotoPreview(prof.imagenUrl || null);
    setHasUnsavedChanges(false);
    setIsModalOpen(true);
  };

  const confirmDelete = (prof) => {
    setProfesionalToDelete(prof);
    setShowDeleteModal(true);
  };

  const executeDelete = async () => {
    if (!profesionalToDelete) return;
    
    setIsSaving(true);
    const toastId = toast.loading("Eliminando profesional...");
    
    try {
      const respuesta = await deleteProfesional(profesionalToDelete.id);
      // Si el contenido está publicado, el backend no lo borra: queda una solicitud para el administrador.
      if (respuesta?.solicitudEliminacion) {
        toast.success(respuesta.message, { id: toastId, duration: 6000 });
        setShowDeleteModal(false);
        // El pedido queda registrado en el servidor: se vuelve a pedir la lista para que la fila lo muestre.
        fetchDatos();
        return;
      }
      
      const nombreCompleto = `${profesionalToDelete.nombre || ""} ${profesionalToDelete.apellido || ""}`.trim() || "Profesional";
      recordCmsActivity({
        titulo: `Eliminó al profesional ${nombreCompleto}`,
        categoria: profesionalToDelete.especialidadNombre || "Profesionales",
        editor: keycloak?.tokenParsed?.name || "Editor CMS",
        estado: "ELIMINADO",
      });

      setProfesionales(profesionales.filter(p => p.id !== profesionalToDelete.id));
      toast.success("Profesional eliminado correctamente.", { id: toastId });
      setShowDeleteModal(false);
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo eliminar el profesional."), { id: toastId });
    } finally {
      setIsSaving(false);
      setProfesionalToDelete(null);
    }
  };


  const handleFileChange = (e) => {
    const file = e.target.files[0];
    // Se limpia el campo para poder volver a elegir la misma imagen (por ejemplo, después de cancelar el recorte).
    e.target.value = "";
    if (!file) return;
    if (!TIPOS_FOTO.includes(file.type)) {
      toast.error("La fotografía tiene que ser una imagen JPG, PNG o WEBP.");
      return;
    }
    if (file.size > MAX_FOTO_MB * 1024 * 1024) {
      toast.error(`La fotografía no puede superar los ${MAX_FOTO_MB} MB.`);
      return;
    }
    setCrop({ x: 0, y: 0 });
    setZoom(1);

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      setImageSrc(reader.result);
      setIsCropping(true); 
    };
    reader.onerror = () => toast.error("No se pudo leer la imagen. Probá con otro archivo.");
  };

  const onCropComplete = (croppedArea, croppedAreaPx) => {
    setCroppedAreaPixels(croppedAreaPx);
  };

  const handleSaveCrop = async () => {
    try {
      const recorte = await getCroppedImg(imageSrc, croppedAreaPixels);
      if (!recorte) throw new Error("Sin recorte");
      const { file, url } = recorte;
      setArchivoFoto(file);
      setFotoPreview(url);
      setHasUnsavedChanges(true);
      setIsCropping(false);
      setImageSrc(null);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo recortar la imagen. Probá con otra.");
    }
  };


  const handleSave = async (e, forcedEstado = null, bypassDraftWarning = false) => {
    e?.preventDefault?.();
    if (editingId && !hayCambios) {
      return toast.error("No se detectaron cambios para actualizar.");
    }
    // "Guardar como borrador" desde el aviso de cambios sin guardar también exige los campos obligatorios.
    if (!formData.nombre.trim() || !formData.apellido.trim() || !formData.especialidadId) {
      setShowUnsavedModal(false);
      return toast.error("Completá el nombre, el apellido y el área asignada.");
    }
    const estadoFinal = forcedEstado || formData.estado;
    if (estadoFinal === "BORRADOR" && !bypassDraftWarning) {
      setShowUnsavedModal(false);
      setShowConfirmDraftModal(true);
      return;
    }
    setShowConfirmDraftModal(false);
    setShowUnsavedModal(false);
    setIsSaving(true);
    const toastId = toast.loading(editingId ? "Actualizando profesional..." : "Creando profesional...");

    try {
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }
      const editorNombre =
        keycloak?.tokenParsed?.name ||
        keycloak?.idTokenParsed?.name ||
        keycloak?.tokenParsed?.preferred_username ||
        "Editor CMS";

      const dataForm = new FormData();
      dataForm.append("nombre", formData.nombre.trim());
      dataForm.append("apellido", formData.apellido.trim());
      dataForm.append("matricula", formData.matricula.trim());
      dataForm.append("cargo", formData.cargo.trim());
      dataForm.append("descripcion", formData.descripcion.trim());
      dataForm.append("estado", estadoFinal);
      dataForm.append("especialidadId", formData.especialidadId);
      dataForm.append("esServicio", formData.tipoFiltroModal === "SERVICIO"); 
      dataForm.append("editor", editorNombre);

      if (archivoFoto) {
        dataForm.append("archivo", archivoFoto);
      }

      const resultado = editingId
        ? await updateProfesional(editingId, dataForm)
        : await createProfesional(dataForm);
      
      const profGuardado = resultado?.data;
      // Lo que quedó guardado: pasar a borrador algo publicado no lo deja en borrador, queda pendiente del Admin.
      const quedoEnBorrador = esBorrador(profGuardado);

      toast.success(
        quedoEnBorrador
          ? editingId ? "Borrador actualizado con éxito." : "Borrador guardado con éxito."
          : estadoFinal === "BORRADOR"
          ? "Solicitud para pasar el profesional a Borrador enviada al administrador para su aprobación."
          : editingId
          ? "Modificaciones enviadas a revisión del administrador."
          : "Profesional enviado a revisión del administrador para su aprobación.",
        { id: toastId }
      );
      setActiveTab(quedoEnBorrador ? "BORRADORES" : "PENDIENTES");

      setHasUnsavedChanges(false);
      setIsModalOpen(false);
      await fetchDatos();
    } catch (error) {
      toast.error(
        mensajeDeError(error, "Ocurrió un error al guardar el profesional."),
        { id: toastId }
      );
    } finally {
      setIsSaving(false);
    }
  };

  const getIniciales = (nombre, apellido) => {
    return `${nombre?.charAt(0) || ""}${apellido?.charAt(0) || ""}`.toUpperCase();
  };

  // Solo lo que el Admin ya aprobó (lo publicado, aunque tenga una edición en revisión). Al editar se conserva
  // el área que ya tenía el profesional, para que el select no quede vacío.
  // Lo que se edita es (o fue) público: pasarlo a borrador lo retira del portal y necesita la aprobación del Admin.
  const profEditado = editingId ? profesionales.find((p) => String(p.id) === String(editingId)) : null;
  const editandoPublicado = Boolean(profEditado && (estaPublicadoEnPortal(profEditado) || profEditado.visibleEnPortal));

  const areasParaElSelect = areasDisponibles.filter(area =>
    (formData.tipoFiltroModal === "ESPECIALIDAD" ? area.esServicio === false : area.esServicio === true) &&
    (estaPublicadoEnPortal(area) || String(area.id) === String(formData.especialidadId))
  );

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
                  activa={activeTab}
                  onCambiar={setActiveTab}
                  todos
                  onActualizar={fetchDatos}
                  opciones={[
                    { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuentas.PENDIENTES },
                    { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuentas.PUBLICADOS },
                    { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuentas.RECHAZADOS },
                    { clave: "PAPELERA", tipo: "papelera", cuenta: cuentas.PAPELERA },
                    { clave: "BORRADORES", tipo: "borrador", cuenta: cuentas.BORRADORES },
          ]}
                />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading news-view-header">
          <div>
            <h3 className="cms-card-title news-view-title">
              Listado del personal
            </h3>
            <p className="news-view-subtitle">
              Cargá las fichas del equipo. Los profesionales aprobados por el Administrador se publicarán en el portal.
            </p>
          </div>
          <span className="cms-result-count">{profesionalesFiltrados.length} {profesionalesFiltrados.length === 1 ? "resultado" : "resultados"}</span>
        </div>

      

      <BarraFiltros
        crear={{ texto: "+ AÑADIR PROFESIONAL", onClick: handleOpenCreate }}
        busqueda={{ etiqueta: "Buscar profesional", placeholder: "Buscar por nombre, matrícula o área...", valor: searchTerm, onCambio: setSearchTerm }}
        select={{
          etiqueta: "Clasificación",
          valor: filtroTipo,
          onCambio: setFiltroTipo,
          opciones: [
            { valor: "Todos", texto: "Todas" },
            { valor: "ESPECIALIDAD", texto: "Especialidades Médicas" },
            { valor: "SERVICIO", texto: "Servicios Clave" },
          ],
        }}
      />

      {activeTab === "PAPELERA" && <AvisoPapelera />}
<div className="cms-news-table-container cms-tabla cms-tabla--profesionales">
        <div className="activity-table-head news-table-head">
          <div>PROFESIONAL</div>
          <div className="cms-col-secundaria">CARGO O FUNCIÓN</div>
          <div>EDITOR / FECHA</div>
          <div>ÁREA / CLASIFICACIÓN</div>
          <div>ESTADO</div>
          <div style={{ textAlign: "center" }}>ACCIONES</div>
        </div>

        <div className="activity-table-body">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando profesionales..." compact />
            </div>
          ) : profesionalesFiltrados.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No se encontraron profesionales registrados en esta sección.
            </div>
          ) : (
            paginacion.itemsPagina.map((prof) => {
              const estadoProf = (
                prof.estado || (prof.publicado ? "PUBLICADO" : "PENDIENTE_APROBACION")
              ).toUpperCase();
              return (
              <div className="activity-row news-table-row" key={prof.id}>
                
                <div className="col-content" style={{ flexDirection: "row", alignItems: "center", gap: "15px" }}>
                  <div className="news-thumb-box">
                    {prof.imagenUrl ? (
                      <img src={prof.imagenUrl} alt="Avatar" className="news-thumb-img" style={{ objectFit: 'cover' }} />
                    ) : (
                      <div className="news-thumb-mock">{getIniciales(prof.nombre, prof.apellido)}</div>
                    )}
                  </div>
                  <div
                    className="news-title-interactive"
                    onClick={() => setItemEnVista(versionParaVer(prof, activeTab === "PUBLICADOS", activeTab === "PAPELERA"))}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => activarConTeclado(e, () => setItemEnVista(versionParaVer(prof, activeTab === "PUBLICADOS", activeTab === "PAPELERA")))}
                    title="Ver cómo se ve en el portal"
                  >
                    <span className="activity-title news-title-clamped" style={{ fontWeight: "600", color: "#0c2340", fontSize: "0.95rem" }}>
                      {tituloEnLista(prof, activeTab === "PUBLICADOS", `${prof.nombre} ${prof.apellido}`, activeTab === "PAPELERA")}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>
                      {prof.matricula || "Sin matrícula"}
                    </span>
                    {/* En tablas angostas la columna "Cargo o función" se oculta y se muestra acá (CmsTabla.css). */}
                    {prof.cargo && <span className="cms-dato-secundario">{prof.cargo}</span>}
                    {prof.editedBy && (
                      <span style={{ display: "block", fontSize: "0.75rem", color: "#64748b", marginTop: "4px" }}>
                        Editado por {prof.editedBy}
                      </span>
                    )}
                  </div>
                </div>

                <div className="col-cargo cms-col-secundaria" style={{ color: "#0f172a", fontWeight: "500" }}>
                  {prof.cargo || "-"}
                </div>

                <div className="col-editor" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <span style={{ fontWeight: 600, color: "#1e293b" }}>{prof.creator || prof.editor || "Editor CMS"}</span>
                  <small style={{ color: "#64748b", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem" }}>
                    <CalendarDays size={12} aria-hidden="true" />
                    {fechaCorta(prof.createdAt) || prof.fechaCarga}
                    {fueEditado(prof) && (
                      <MarcaEditado />
                    )}
                  </small>
                </div>

                <div className="col-area" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "6px" }}>
                  <EtiquetaCategoria categoria={prof.especialidadNombre || "Sin asignar"} tono="gris" />
                  <EtiquetaTipo esServicio={prof.esServicioClave} />
                </div>

                <div className="estado-celda">
                  {prof.solicitudEliminacion && activeTab !== "PUBLICADOS" ? (
<EtiquetaEliminacion />
) : (
<>
<EtiquetaEstado estado={prof.estadoVista || estadoProf} texto={textoDeEstadoConPedido(prof.estadoVista || estadoProf, prof.requestedEstado)} />
                  <SiguePublicado item={prof} activo={activeTab === "PUBLICADOS"} />
<NotaPapelera item={prof} />
<MotivoRechazo item={prof} enPapelera={activeTab === "PAPELERA"} />
                  {prof.solicitudEliminacion && (
                    <div style={{ marginTop: "4px" }}>
                      <EtiquetaEliminacion nota />
                    </div>
                  )}
                  {prof.eliminacionRechazada && <EtiquetaEliminacionRechazada item={prof} enPapelera={activeTab === "PAPELERA"} />}
</>
)}
                </div>

                <div className="news-actions-cell" style={{ justifyContent: "center", gap: "8px" }}>
{(prof.enPapelera || (activeTab === "PAPELERA" && parteEnPapelera(prof))) ? (
<AccionesPapelera
  onRestaurar={() => papelera.restaurarItem(prof)}
  ocupado={papelera.ocupado}
/>
) : (
<>

                  <button type="button" title="Editar" onClick={() => editarPublicado.pedirEditar(prof)} className="news-action-btn-edit">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  {/* Sin bote si ya espera un pedido de eliminación, o si se puede mandar a la Papelera (esa es la forma de deshacerlo). */}
                  {!(prof.solicitudEliminacion || soloSeDescarta(prof) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(prof))) && (
                  <button type="button" title="Eliminar" onClick={() => confirmDelete(prof)} className="news-action-btn-delete">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      <line x1="10" y1="11" x2="10" y2="17"></line>
                      <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                  </button>
                  )}
                
{(esDescartable(prof) || (activeTab === "RECHAZADOS" && tieneEliminacionRechazada(prof))) && <BotonADescartar item={prof} onClick={() => papelera.descartarItem(prof)} ocupado={papelera.ocupado} />}
</>
)}
</div>
              </div>
            );
            })
          )}
          <Paginacion {...paginacion} etiqueta="profesionales" />
        </div>
      </div>

      {/* MODAL DE CREACIÓN / EDICIÓN */}
      {isModalOpen && (
        <div className="modal-overlay cms-prof-modal-overlay" onClick={handleCloseAttempt}>
          <div className="modal-content-esp esp-modal-wrapper cms-prof-modal-wrapper" onClick={e => e.stopPropagation()}>
            <div className="modal-header-esp cms-prof-modal-header">
              <h2>{editingId ? "Editar profesional" : "Añadir profesional"}</h2>
              <button type="button" className="btn-close-modal" onClick={handleCloseAttempt} aria-label="Cerrar modal">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
              <div className="cms-prof-modal-columnas">
              <div className="esp-modal-body cms-prof-modal-body">
                {/* BLOQUE 1: Tarjeta de Cabecera / Identidad con Avatar y Datos Principales */}
                <div className="cms-prof-soft-card cms-prof-identity-card">
                  <div className="cms-prof-photo-col">
                    <div className="cms-prof-avatar-box">
                      {fotoPreview ? (
                        <img
                          src={fotoPreview}
                          alt="Preview"
                          className="cms-prof-avatar-img"
                        />
                      ) : (
                        <span>
                          {formData.nombre || formData.apellido ? getIniciales(formData.nombre, formData.apellido) : "?"}
                        </span>
                      )}
                    </div>
                    <div className="cms-prof-upload-actions">
                      <label className="esp-form-label cms-prof-photo-label">
                        Fotografía <span className="cms-prof-optional">(opcional)</span>
                      </label>
                      <label htmlFor="prof-file-input" className="cms-prof-upload-btn">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                          <polyline points="17 8 12 3 7 8"></polyline>
                          <line x1="12" y1="3" x2="12" y2="15"></line>
                        </svg>
                        {fotoPreview ? "Cambiar imagen..." : "Seleccionar imagen..."}
                      </label>
                      <input id="prof-file-input" type="file" accept="image/*" style={{ display: "none" }} onChange={handleFileChange} />
                      <span className="cms-prof-upload-hint">
                        {archivoFoto ? "Foto recortada lista para guardar." : `JPG, PNG o WEBP (hasta ${MAX_FOTO_MB} MB). Sin foto, el portal muestra una imagen genérica.`}
                      </span>
                    </div>
                  </div>

                  <div className="cms-prof-identity-grid">
                    <div>
                      <label className="esp-form-label">Nombre <span className="esp-asterisk">*</span></label>
                      <input
                        type="text"
                        className="esp-form-input"
                        placeholder="Ej. Marcela"
                        required
                        maxLength={MAX.nombre}
                        value={formData.nombre}
                        onChange={e => {setFormData({...formData, nombre: e.target.value}); setHasUnsavedChanges(true);}}
                      />
                    </div>

                    <div>
                      <label className="esp-form-label">Apellido <span className="esp-asterisk">*</span></label>
                      <input
                        type="text"
                        className="esp-form-input"
                        placeholder="Ej. Ferreyra"
                        required
                        maxLength={MAX.apellido}
                        value={formData.apellido}
                        onChange={e => {setFormData({...formData, apellido: e.target.value}); setHasUnsavedChanges(true);}}
                      />
                    </div>

                    <div>
                      <label className="esp-form-label">Cargo o función</label>
                      <input
                        type="text"
                        className="esp-form-input"
                        placeholder="Ej. Jefa de Área / Especialista de Planta"
                        maxLength={MAX.cargo}
                        value={formData.cargo}
                        onChange={e => {setFormData({...formData, cargo: e.target.value}); setHasUnsavedChanges(true);}}
                      />
                    </div>

                    <div>
                      <label className="esp-form-label">Matrícula</label>
                      <input
                        type="text"
                        className="esp-form-input"
                        placeholder="Ej. MP 00.000"
                        maxLength={MAX.matricula}
                        value={formData.matricula}
                        onChange={e => {setFormData({...formData, matricula: e.target.value}); setHasUnsavedChanges(true);}}
                      />
                    </div>
                  </div>
                </div>

                {/* BLOQUE 2: Clasificación (define qué áreas se pueden elegir), área asignada y estado */}
                <div className="cms-prof-cards-grid-2">
                  <div className="cms-prof-soft-card">
                    <label className="esp-form-label">Clasificación general</label>
                    <select
                      className="esp-form-input"
                      value={formData.tipoFiltroModal}
                      onChange={e => {setFormData({...formData, tipoFiltroModal: e.target.value, especialidadId: ''}); setHasUnsavedChanges(true);}}
                    >
                      <option value="ESPECIALIDAD">Especialidad médica</option>
                      <option value="SERVICIO">Servicio clave</option>
                    </select>
                  </div>

                  <div className="cms-prof-soft-card">
                    <label className="esp-form-label">Área asignada <span className="esp-asterisk">*</span></label>
                    <select
                      className="esp-form-input"
                      required
                      value={formData.especialidadId}
                      onChange={e => {setFormData({...formData, especialidadId: e.target.value}); setHasUnsavedChanges(true);}}
                    >
                      <option value="" disabled>-- Seleccioná de la lista --</option>
                      {areasParaElSelect.length === 0 ? (
                        <option value="" disabled>No hay {formData.tipoFiltroModal === "ESPECIALIDAD" ? "especialidades" : "servicios"} publicados</option>
                      ) : (
                        areasParaElSelect.map(area => (
                          <option key={area.id} value={area.id}>{area.nombre}</option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="cms-prof-soft-card">
                    <label className="esp-form-label" htmlFor="prof-estado">Estado</label>
                    <select
                      id="prof-estado"
                      className="esp-form-input"
                      value={formData.estado}
                      onChange={e => {setFormData({...formData, estado: e.target.value}); setHasUnsavedChanges(true);}}
                    >
                      <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                      <option value="BORRADOR">{editandoPublicado ? "Borrador (Enviar a aprobación)" : "Borrador"}</option>
                    </select>
                  </div>
                </div>

                {/* BLOQUE 3: Tarjeta Dedicada para Descripción / Perfil Profesional */}
                <div className="cms-prof-soft-card">
                  <label className="esp-form-label">Descripción o perfil profesional</label>
                  <textarea
                    className="esp-form-input"
                    placeholder="Breve reseña o trayectoria del profesional..."
                    rows="3"
                    maxLength={MAX.descripcion}
                    value={formData.descripcion}
                    onChange={e => {setFormData({...formData, descripcion: e.target.value}); setHasUnsavedChanges(true);}}
                    style={{ resize: "none" }}
                  ></textarea>
                </div>
              </div>

              {/* Vista previa: cómo se va a ver en el portal, con lo que se está cargando. */}
              <aside className="cms-prof-vista-previa" aria-label="Vista previa en el portal">
                <VistaPortalProfesional
                  prof={{
                    nombre: formData.nombre.trim() || "Nombre",
                    apellido: formData.apellido.trim() || "Apellido",
                    cargo: formData.cargo.trim(),
                    matricula: formData.matricula.trim(),
                    descripcion: formData.descripcion.trim(),
                    especialidadNombre: areasDisponibles.find((a) => String(a.id) === String(formData.especialidadId))?.nombre || "",
                    imagenUrl: fotoPreview,
                  }}
                />
              </aside>
              </div>

              <div className="modal-footer-esp cms-prof-modal-footer">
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

      {/* OVERLAY DEL CROPPER DE IMAGEN */}
      {isCropping && imageSrc && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.9)', zIndex: "var(--z-lightbox)", display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          
          <h2 style={{ color: "#fff", marginBottom: "20px", fontWeight: "300", letterSpacing: "1px" }}>Encuadrá la foto del profesional</h2>
          
          <div style={{ position: 'relative', width: '90%', maxWidth: '400px', height: '400px', backgroundColor: '#333', borderRadius: '12px', overflow: 'hidden', boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}>
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          </div>
          
          {/* Controles de Zoom (los botones usan los mismos colores que el resto del panel) */}
          <div style={{ width: "90%", maxWidth: "400px", marginTop: "20px", display: "flex", alignItems: "center", gap: "15px" }}>
            <span style={{ color: "#94a3b8", fontSize: "14px" }}>Zoom</span>
            <input 
              type="range" 
              value={zoom} 
              min={1} 
              max={3} 
              step={0.1} 
              aria-label="Zoom de la foto"
              onChange={(e) => setZoom(Number(e.target.value))} 
              style={{ flex: 1, cursor: "pointer" }} 
            />
          </div>

          <div style={{ marginTop: '30px', display: 'flex', gap: '15px' }}>
            <button type="button" onClick={() => { setIsCropping(false); setImageSrc(null); }} style={{ padding: '12px 28px', borderRadius: '50px', backgroundColor: '#cbd5e1', color: '#1e293b', border: 'none', cursor: 'pointer', fontWeight: "700", textTransform: "uppercase", fontSize: "0.95rem" }}>
              Cancelar
            </button>
            <button type="button" onClick={handleSaveCrop} style={{ padding: '12px 36px', borderRadius: '50px', backgroundColor: '#2b5b94', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: "700", textTransform: "uppercase", fontSize: "0.95rem" }}>
              Recortar
            </button>
          </div>
        </div>
      )}

      {/* MODAL DE ADVERTENCIA DE CAMBIOS SIN GUARDAR */}
      <CmsUnsavedChangesModal
        isOpen={showUnsavedModal}
        onKeepEditing={() => setShowUnsavedModal(false)}
        onDiscard={handleForceClose}
        onSaveDraft={(e) => handleSave(e, "BORRADOR")}
        message="¿Qué querés hacer con el profesional actual?"
      />

      <CmsConfirmDraftModal
        isOpen={showConfirmDraftModal}
        onClose={() => setShowConfirmDraftModal(false)}
        onConfirm={(e) => handleSave(e, "BORRADOR", true)}
        title={editandoPublicado ? "Solicitar paso a borrador" : "Guardar como borrador"}
        message={
          editandoPublicado
            ? "Como este profesional ya fue publicado, pasarlo a Borrador requiere la aprobación del administrador. Seguirá visible en el portal hasta que se apruebe el cambio. ¿Querés enviar la solicitud?"
            : undefined
        }
        confirmText={editandoPublicado ? "Enviar a aprobación" : "Sí, guardar borrador"}
        itemType="este profesional"
        loading={isSaving}
      />

      {/* MODAL GLOBAL DE ELIMINACIÓN */}
      {itemEnVista && (
        <CmsVistaPortalModal item={itemEnVista} titulo="Vista del profesional" ancho={640} onClose={() => setItemEnVista(null)}>
          <VistaPortalProfesional prof={itemEnVista} />
        </CmsVistaPortalModal>
      )}
      {editarPublicado.modal}
      <CmsDeleteModal
        isOpen={showDeleteModal && !!profesionalToDelete}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={executeDelete}
        title="Estás a punto de eliminar este profesional"
        itemName={tituloEnLista(profesionalToDelete, true, `${profesionalToDelete?.nombre || ""} ${profesionalToDelete?.apellido || ""}`.trim(), false) || undefined}
        itemType="este profesional"
        requiereAprobacion={requiereAprobacionParaEliminar(profesionalToDelete)}
        isDeleting={isSaving}
      />

      </div>
    </>
  );
};

export default CmsProfesionalesView;