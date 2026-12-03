import FechaProgramada from "../../components/ui/FechaProgramada";
import { textoDeEstadoConPedido } from "../../components/ui/estados.js";
import { fechaCorta } from "../../utils/fechas.js";
import MarcaEditado from "../../components/ui/MarcaEditado";
import { NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import PortalLoader from "../../components/ui/PortalLoader";
import '../../styles/components/admin/AdminRevisionModal.css';
import SolicitudEliminacionAcciones, { EtiquetaEliminacion, EtiquetaEliminacionRechazada, AvisoEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import SiguePublicado from "../../components/cms/SiguePublicado";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import DefaultNewsImage from "../../components/ui/DefaultNewsImage";
import VistaPortalResidencia from "../../components/ui/VistaPortalResidencia";
import { estaPublicadoEnPortal, tituloEnLista, vistaPublicados, abreVersionPublicada, comoVersionPublicada, sinPapelera, tieneEliminacionRechazada, estaEnPapelera, soloLoPublicado, tituloVistaPrevia, pideRetiro, estaProgramado } from "../../utils/publicacion.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CheckCircle,
  Clock3,
  ExternalLink,
  File,
  FileText,
  Image as ImageIcon,
  ListChecks,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { revisarResidencia, getResidencias } from '../../api/residencias.api';
import { sanitizeUrl } from '../../utils/sanitizeUrl';
import {
  AdminCambiosPill,
  AdminCambiosResaltados,
} from '../../components/admin/AdminCambiosResaltados';
import '../../styles/pages/admin/AdminResidenciasView.css';
import toast from 'react-hot-toast';
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";

const STATUS_LABELS = {
  PENDIENTE_APROBACION: 'Pendiente de aprobación',
  APROBADO: 'Aprobado',
  PUBLICADO: 'Publicado',
  RECHAZADO: 'Rechazado',
  ARCHIVADO: 'Archivado',
  BORRADOR: 'Borrador',
  PROGRAMADO: 'Programado',
};

const parseDate = (value) => {
  if (!value) return null;
  const dateKey = String(value).slice(0, 10);
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? new Date(`${dateKey}T00:00:00`)
    : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDate = (value) => {
  const date = parseDate(value);
  if (!date) return 'A confirmar';
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

// Se modificó después de cargarla (más de 5 segundos entre el alta y la última modificación).
const fueEditada = (item) => {
  const creado = new Date(item?.createdAt);
  const modificado = new Date(item?.updatedAt);
  return !Number.isNaN(creado.getTime()) && !Number.isNaN(modificado.getTime()) && modificado - creado > 5000;
};

// Sin fecha de inicio cargada no se usa otra (antes se mostraba la fecha de carga como si fuera el inicio).
const getStartDateValue = (residencia) => residencia?.fechaInicio || residencia?.fechaInicioVigencia || '';

const normalizeConvocatoria = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return 'Abierta';
  const lower = raw.toLowerCase();
  if (lower.includes('cerrad')) return 'Cerrada';
  if (lower.includes('proxim') || lower.includes('próxim')) return 'Próximamente';
  if (lower.includes('abiert') || lower.includes('activ')) return 'Abierta';
  return raw;
};

const isConvocatoriaVigente = (residencia, hoy = new Date()) => {
  if (!residencia) return false;
  if (residencia.estado === 'ARCHIVADO' || residencia.estado === 'RECHAZADO') return false;
  const etiqueta = normalizeConvocatoria(residencia?.convocatoria);
  if (etiqueta !== 'Abierta') return false;

  const fin = parseDate(residencia?.fechaConvocatoria);
  if (!fin) return true;

  const finDelDia = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate(), 23, 59, 59);
  return hoy <= finDelDia;
};

const formatVigencia = (residencia) => {
  if (!residencia) return 'Fechas a confirmar';
  const startRaw = getStartDateValue(residencia);
  const inicio = startRaw ? formatDate(startRaw) : '';
  const fin = residencia?.fechaConvocatoria
    ? formatDate(residencia.fechaConvocatoria)
    : '';

  if (inicio && fin) return `Cierre de inscripción: ${fin} · Inicio del programa: ${inicio}`;
  if (inicio) return `Inicio del programa: ${inicio}`;
  if (fin) return `Cierre de inscripción: ${fin}`;
  return 'Fechas a confirmar';
};

const normalizeResidenciaRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const estadoUpper = String(raw.estado || 'PENDIENTE_APROBACION')
    .trim()
    .toUpperCase();
  const startDate = raw.fechaInicio || raw.fechaInicioVigencia || '';

  return {
    ...raw,
    id: raw.id ? String(raw.id) : `res-${Math.random().toString(36).slice(2, 9)}`,
    nombre: raw.nombre || 'Residencia sin título',
    categoria:
      raw.categoria ||
      'Formación Médica de Posgrado - Ministerio de Desarrollo Humano',
    fechaInicio: startDate,
    fechaInicioVigencia: startDate,
    fechaConvocatoria: raw.fechaConvocatoria || '',
    convocatoria: normalizeConvocatoria(raw.convocatoria),
    descripcion: raw.descripcion || '',
    descripcionPrograma: raw.descripcionPrograma || '',
    // Sin inventar datos: lo que el CMS no cargó queda vacío.
    duracion: raw.duracion || '',
    requisitos: raw.requisitos || '',
    reglamentoRotacion: raw.reglamentoRotacion || '',
    estado: STATUS_LABELS[estadoUpper] ? estadoUpper : 'PENDIENTE_APROBACION',
    bannerNombre: raw.bannerNombre || '',
    bannerUrl: raw.bannerUrl || '',
    documentoNombre: raw.documentoNombre || '',
    documentoTamano: raw.documentoTamano || '',
    documentoTipo: raw.documentoTipo || 'PDF',
    documentoUrl: raw.documentoUrl || '',
    fechaPublicacion: raw.fechaPublicacion || raw.fechaProgramada || null,
    requestedEstado: raw.requestedEstado || null,
    motivoRechazo: raw.motivoRechazo || raw.rejectionReason || '',
    rejectionReason: raw.rejectionReason || raw.motivoRechazo || '',
    editor: raw.editor || 'Editor CMS',
    creator: raw.creator || raw.editor || 'Editor CMS',
    editedBy: raw.editedBy || null,
    fechaCarga: raw.fechaCarga || 'Reciente',
    fechaActualizacion: raw.fechaActualizacion || raw.fechaCarga || 'Reciente',
    cambios: Array.isArray(raw.cambios) ? raw.cambios : [],
    esActualizacion: Boolean(raw.esActualizacion),
    visibleEnPortal: Boolean(raw.visibleEnPortal),
    enPapelera: Boolean(raw.enPapelera),
    avisoEnPapelera: Boolean(raw.avisoEnPapelera),
    edicionEnPapelera: Boolean(raw.edicionEnPapelera),
    eliminacionRechazada: raw.eliminacionRechazada || null,
    papeleraDesde: raw.papeleraDesde || null,
    papeleraVenceEl: raw.papeleraVenceEl || null,
    tituloPublicado: raw.tituloPublicado || null,
    versionPublicada: raw.versionPublicada || null,
  };
};

const AdminResidenciasView = ({ onPendingCountChange } = {}) => {
  // null: todavía no se cargaron (o falló la carga).
  const [residencias, setResidencias] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [verPublicada, setVerPublicada] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerResidencias = useCallback((silencioso = false) => getResidencias(true).then((data) => {
      if (!Array.isArray(data)) {
        setResidencias([]);
        return;
      }

      const normalizadas = data
        .map(normalizeResidenciaRecord)
        .filter(Boolean);

      setResidencias(normalizadas);
    }).catch((loadError) => {
      console.error('Error al cargar residencias:', loadError);
      if (!silencioso) {
        setResidencias(null);
        toast.error('No se pudieron cargar las residencias.');
      }
    }).finally(() => {
      setLoading(false);
    }), []);

  // Recarga a pedido: muestra la carga y después trae los datos.
  const cargarResidencias = useCallback(async () => {
    setLoading(true);
    await traerResidencias();
  }, [traerResidencias]);

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerResidencias();
  }, [traerResidencias]);

  const residenciasVisibles = useMemo(
    () =>
      (Array.isArray(residencias) ? residencias : []).filter(
        (item) => item && item.estado !== 'BORRADOR',
      ),
    [residencias],
  );

  const counts = useMemo(
    () => ({
      // Las solicitudes de eliminación también esperan respuesta del admin: cuentan como pendientes.
      pending: sinPapelera(residenciasVisibles).filter(
        (r) => r?.estado === 'PENDIENTE_APROBACION' || Boolean(r?.solicitudEliminacion)
      ).length,
      approved: sinPapelera(residenciasVisibles).filter((r) => r?.estado === 'APROBADO').length,
      published: sinPapelera(residenciasVisibles).filter(estaPublicadoEnPortal).length,
      scheduled: sinPapelera(residenciasVisibles).filter((r) => r?.estado === 'PROGRAMADO').length,
      rejected: sinPapelera(residenciasVisibles).filter((r) => (r?.estado === 'RECHAZADO' && !soloLoPublicado(r)) || tieneEliminacionRechazada(r)).length,
      archived: sinPapelera(residenciasVisibles).filter((r) => r?.estado === 'ARCHIVADO').length,
      papelera: residenciasVisibles.filter(estaEnPapelera).length,
    }),
    [residenciasVisibles],
  );

  useEffect(() => {
    // Sin la lista no se sabe cuántas hay: informar 0 borraría el aviso del menú.
    if (residencias && typeof onPendingCountChange === 'function') {
      onPendingCountChange(counts.pending);
    }
  }, [residencias, counts.pending, onPendingCountChange]);

  const filteredResidencias = useMemo(() => {
    const query = (search || '').trim().toLocaleLowerCase('es');
    return (statusFilter === 'PAPELERA' ? residenciasVisibles.filter(estaEnPapelera) : sinPapelera(residenciasVisibles)).filter((item) => {
      const matchesStatus =
        statusFilter === 'TODOS' || statusFilter === 'PAPELERA' ||
        (statusFilter === 'PUBLICADO' ? estaPublicadoEnPortal(item) : item?.estado === statusFilter && !(statusFilter === 'RECHAZADO' && soloLoPublicado(item))) ||
        (statusFilter === 'PENDIENTE_APROBACION' && Boolean(item?.solicitudEliminacion)) ||
        (statusFilter === 'RECHAZADO' && tieneEliminacionRechazada(item));
      const searchableContent = [
        item?.nombre,
        item?.categoria,
        item?.convocatoria,
        item?.descripcion,
        item?.descripcionPrograma,
        item?.duracion,
        item?.documentoNombre,
        item?.fechaInicio,
        item?.fechaConvocatoria,
        item?.editor,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es');

      return matchesStatus && (!query || searchableContent.includes(query));
    });
  }, [residenciasVisibles, search, statusFilter]);

  const paginacion = usePaginacion(
    vistaPublicados(filteredResidencias, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA'),
    10,
    [search, statusFilter],
  );

  const selectedResidencia = useMemo(() => {
    const base = residenciasVisibles.find((item) => item?.id === selectedId) || null;
    return base && verPublicada && base.versionPublicada ? comoVersionPublicada(base, normalizeResidenciaRecord) : base;
  }, [residenciasVisibles, selectedId, verPublicada]);

  const closeDetails = () => {
    setSelectedId(null);
    setVerPublicada(false);
    setShowRejectForm(false);
    setRejectReason('');
    setActionError('');
  };

  useEffect(() => {
    if (!selectedResidencia) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSaving) {
        closeDetails();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedResidencia, isSaving]);

  const openReview = (id) => {
    if (!id) return;
    setSelectedId(id);
    setVerPublicada(abreVersionPublicada(residenciasVisibles.find((item) => item?.id === id), statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA'));
    setShowRejectForm(false);
    setRejectReason('');
    setActionError('');
  };

  const resetFilters = () => {
    setStatusFilter('TODOS');
    setSearch('');
  };

  const retiro = pideRetiro(selectedResidencia);

  const handleApprove = async () => {
    if (!selectedResidencia || isSaving) return;
    setIsSaving(true);
    setActionError('');

    try {
      const isArchiving = selectedResidencia?.requestedEstado === 'ARCHIVADO';
      const isScheduling = estaProgramado(selectedResidencia);
      const isUnpublishing = selectedResidencia?.requestedEstado === 'BORRADOR';

      await revisarResidencia(selectedResidencia.id, 'APROBAR');

      const nombre = selectedResidencia?.nombre || 'Residencia';
      const mensaje = isArchiving
        ? `“${nombre}” se retiró del portal y quedó archivada.`
        : isUnpublishing
        ? `“${nombre}” se retiró del portal y quedó como borrador.`
        : isScheduling
        ? `“${nombre}” fue aprobada y se publicará en la fecha programada.`
        : `“${nombre}” fue aprobada y ya está visible en el portal.`;
      // Igual que en los demás módulos: un aviso y la lista actualizada desde el servidor.
      toast.success(mensaje, { duration: 6000 });
      closeDetails();
      await traerResidencias(true);
    } catch (err) {
      console.error('Error al aprobar la residencia:', err);
      setActionError(
        mensajeDeError(err, 'No se pudo aprobar la solicitud de residencia.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!selectedResidencia || isSaving) return;
    const reason = (rejectReason || '').trim();
    if (!reason) {
      setActionError('Ingresá el motivo del rechazo para notificar al editor del CMS.');
      return;
    }

    setIsSaving(true);
    setActionError('');

    try {
      await revisarResidencia(selectedResidencia.id, 'RECHAZAR', reason);

      const nombre = selectedResidencia?.nombre || 'Residencia';
      // Si era la edición de algo publicado, lo publicado no cambia: se aclara para que no parezca que se retiró.
      toast.success(
        selectedResidencia.visibleEnPortal
          ? `Se rechazó ${retiro ? 'el pedido de retiro' : 'la edición'} de “${selectedResidencia.tituloPublicado || nombre}”: la versión publicada sigue en el portal y se enviaron las correcciones al CMS.`
          : `“${nombre}” fue rechazada y se enviaron las correcciones al CMS.`,
        { duration: 6000 }
      );
      closeDetails();
      await traerResidencias(true);
    } catch (err) {
      console.error('Error al rechazar la residencia:', err);
      setActionError(
        mensajeDeError(err, 'No se pudo registrar el rechazo de la residencia.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const requisitosList = useMemo(() => {
    const raw = selectedResidencia?.requisitos || '';
    return String(raw)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }, [selectedResidencia]);

  const bannerUrlSafe = sanitizeUrl(selectedResidencia?.bannerUrl);
  const documentoUrlSafe = sanitizeUrl(selectedResidencia?.documentoUrl);
  const isSelectedPending = selectedResidencia?.estado === 'PENDIENTE_APROBACION';
  const isSelectedVigente = selectedResidencia ? isConvocatoriaVigente(selectedResidencia) : false;

  const convLabelSelected = selectedResidencia ? normalizeConvocatoria(selectedResidencia?.convocatoria) : 'Abierta';
  const convSlugSelected = convLabelSelected
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return (
    <div className="admin-res-page-admin admin-review-container-admin">
      <header className="admin-page-header-admin admin-view-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="admin-overtitle-admin">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión de Residencias</h1>
            <p>
              Revisá las convocatorias, programas formativos y documentación antes de aprobarlos para su publicación en el portal.
            </p>
          </div>
          <button
            type="button"
            className="admin-refresh-btn"
            onClick={cargarResidencias}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </header>

      <div className="admin-res-summary-toolbar-admin">
        <button
          type="button"
          className={`admin-res-reset-filter-admin ${statusFilter === 'TODOS' && !search ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'TODOS' && !search}
          onClick={resetFilters}
        >
          Todos
        </button>
      </div>

      <FiltrosEstado
        activa={statusFilter}
        onCambiar={setStatusFilter}
        opciones={[
          { clave: "PENDIENTE_APROBACION", tipo: "pendiente", cuenta: counts.pending },
          { clave: "PUBLICADO", tipo: "publicado", cuenta: counts.published },
          { clave: "RECHAZADO", tipo: "rechazado", cuenta: counts.rejected },
          { clave: "PAPELERA", tipo: "papelera", cuenta: counts.papelera },
          { clave: "PROGRAMADO", tipo: "programado", cuenta: counts.scheduled },
          { clave: "ARCHIVADO", tipo: "archivado", cuenta: counts.archived },
      ]}
      />

      <section
        className="dashboard-card-admin admin-res-card-admin"
        aria-labelledby="admin-res-list-title"
      >
        <div className="admin-res-card-heading-admin">
          <div>
            <h2 className="dashboard-card-title-admin" id="admin-res-list-title">
              Listado de residencias
            </h2>
            <p className="news-view-subtitle-admin">
              Área de revisión: aprobación y rechazo de residencias recibidas desde el CMS
            </p>
          </div>
          <span className="admin-res-result-count-admin">
            {filteredResidencias.length}{' '}
            {filteredResidencias.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        <div className="admin-res-toolbar-admin">
          <label className="admin-res-search-admin">
            <Search size={18} aria-hidden="true" />
            <span className="admin-res-visually-hidden-admin">Buscar residencias</span>
            <input
              type="search"
              placeholder="Buscar por residencia, especialidad, categoría, editor o convocatoria..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        {statusFilter === 'PAPELERA' && <AvisoPapelera soloLectura />}
<div className="admin-res-table-wrap-admin">
          <table className="admin-res-table-admin">
            <thead>
              <tr>
                <th scope="col">Residencia / Especialidad</th>
                <th scope="col">Editor / Fecha</th>
                <th scope="col">Convocatoria</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="admin-res-empty-admin" colSpan="5">
                    <PortalLoader message="Cargando residencias..." compact />
                  </td>
                </tr>
              ) : filteredResidencias.length === 0 ? (
                <tr>
                  <td className="admin-res-empty-admin" colSpan="5">
                    No se encontraron residencias con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                paginacion.itemsPagina.map((item) => {
                  const vigente = isConvocatoriaVigente(item);
                  const convLabel = normalizeConvocatoria(item?.convocatoria);
                  const convSlug = convLabel
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '');
                  const thumbUrl = sanitizeUrl(item?.bannerUrl);

                  return (
                    <tr
                      key={item?.id}
                      className={`admin-res-row-clickable-admin ${vigente ? 'is-vigente' : ''}`}
                      onClick={() => openReview(item?.id)}
                    >
                      <td data-label="Residencia / Especialidad">
                        <div className="admin-res-title-cell-admin">
                          {thumbUrl ? (
                            <img src={thumbUrl} alt="" loading="lazy" />
                          ) : (
                            <span
                              className="admin-res-placeholder-admin"
                              aria-hidden="true"
                            >
                              <DefaultNewsImage alt="" compact />
                            </span>
                          )}
                          <span>
                            <button
                              type="button"
                              className="admin-res-title-button-admin"
                              onClick={(event) => {
                                event.stopPropagation();
                                openReview(item?.id);
                              }}
                            >
                              {tituloEnLista(item, statusFilter === 'PUBLICADO', item?.nombre, statusFilter === 'PAPELERA') || 'Residencia sin nombre'}
                            </button>
                            <small>
                              {item?.categoria || 'Formación Médica de Posgrado'}
                              {item?.duracion ? ` • ${item.duracion}` : ''}
                            </small>
                            <AdminCambiosPill oculto={statusFilter === 'PUBLICADO' || soloLoPublicado(item, statusFilter === 'PAPELERA') || (pideRetiro(item) && !item.cambios?.length)}
                              count={item?.cambios?.length}
                              esActualizacion={item?.esActualizacion}
                            />
                            {item?.editedBy && <span className="admin-res-editado-por">Editado por {item.editedBy}</span>}
                          </span>
                        </div>
                      </td>

                      <td data-label="Editor / Fecha">
                        <div className="admin-res-editor-cell" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {/* Quién la cargó y cuándo; "(Editado)" si se modificó después (como en los demás módulos). */}
                          <span style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.88rem' }}>
                            {item?.creator || item?.editor || 'Editor CMS'}
                          </span>
                          <small style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: 500 }}>
                            <CalendarDays size={13} />
                            {fechaCorta(item?.createdAt) || item?.fechaCarga || 'Reciente'}
                            {fueEditada(item) && <MarcaEditado />}
                          </small>
                        </div>
                      </td>

                      <td data-label="Convocatoria">
                        <div className="admin-res-conv-cell-admin">
                          <span className={`admin-res-call-badge-admin is-${convSlug}`}>
                            {convLabel}
                          </span>
                          <small className="admin-res-fechas-meta-admin">
                            <CalendarDays size={13} aria-hidden="true" />
                            {formatVigencia(item)}
                          </small>
                        </div>
                      </td>

                      <td data-label="Estado">
                        <div className="estado-celda">
                        {item.solicitudEliminacion && statusFilter !== 'PUBLICADO' ? (
<EtiquetaEliminacion />
) : (
<>
                            <EtiquetaEstado
                              estado={item?.estadoVista || item?.estado || 'BORRADOR'}
                              texto={textoDeEstadoConPedido(item?.estadoVista || item?.estado, item?.requestedEstado, STATUS_LABELS[item?.estadoVista || item?.estado])}
                            />
                            <FechaProgramada item={item} />
                            <SiguePublicado item={item} activo={statusFilter === 'PUBLICADO'} />
<NotaPapelera item={item} />
<MotivoRechazo item={item} pestana={statusFilter} />
                          {item.solicitudEliminacion && (
                            <div style={{ marginTop: '4px' }}>
                              <EtiquetaEliminacion nota />
                            </div>
                          )}
                          {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} pestana={statusFilter} />}
                        </>
)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <Paginacion {...paginacion} etiqueta="residencias" />
        </div>
      </section>

      {/* MODAL DE REVISIÓN REDISEÑADO • ELEGANTE, CLARO Y ARMONIOSO */}
      {selectedResidencia && (
        <div className="admin-res-overlay-admin admin-rev-overlay" onClick={closeDetails}>
          <section
            className="admin-res-modal-admin admin-rev-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-res-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Header del Modal */}
            <header className="admin-res-modal-header-admin admin-rev-header">
              <div className="admin-res-modal-heading-admin">
                <span className="admin-res-modal-kicker-admin admin-rev-kicker">Información pública</span>
                <h2 id="admin-res-modal-title" className="admin-rev-title">Revisión de residencia</h2>
              </div>
              <button
                type="button"
                className="admin-res-modal-close-btn admin-rev-close"
                aria-label="Cerrar detalle"
                onClick={closeDetails}
              >
                <X size={20} />
              </button>
            </header>

            {/* Cuerpo del Modal */}
            <div className="admin-res-modal-body-admin admin-rev-body">
              {/* Nombre y etiquetas de la residencia */}
              <div className="admin-res-title-card admin-rev-card">
                <h3 className="admin-res-title-card-name">
                  {selectedResidencia?.nombre || 'Residencia'}
                </h3>
                <div className="admin-res-title-row-admin">
                  <EtiquetaEstado
                    estado={selectedResidencia?.estado || 'BORRADOR'}
                    texto={textoDeEstadoConPedido(selectedResidencia?.estado, selectedResidencia?.requestedEstado, STATUS_LABELS[selectedResidencia?.estado])}
                  />
                  <span className={`admin-res-call-badge-admin is-${convSlugSelected}`}>
                    {convLabelSelected}
                  </span>
                  {isSelectedVigente && (
                    <span className="admin-res-vigente-badge-admin">
                      <span className="admin-res-pulse-admin" aria-hidden="true" />
                      Convocatoria vigente
                    </span>
                  )}
                </div>
              </div>

              {/* Alerta de Solicitud de Archivado */}
              {isSelectedPending && selectedResidencia?.requestedEstado === 'ARCHIVADO' && (
                <div className="admin-rev-alert">
                  <Archive size={18} />
                  <div>
                    <strong>Solicitud de archivado:</strong> El editor del CMS solicita archivar esta residencia y retirarla del portal público.
                  </div>
                </div>
              )}

              {isSelectedPending && selectedResidencia?.requestedEstado === 'BORRADOR' && (
                <div className="admin-rev-alert">
                  <Archive size={18} />
                  <div>
                    <strong>Solicitud de retiro:</strong> El editor del CMS pide pasar esta residencia publicada a Borrador. Si la aprobás, deja de verse en el portal.
                  </div>
                </div>
              )}

              {/* Alerta de Publicación Programada */}
              {estaProgramado(selectedResidencia) && (
                <div className="admin-rev-alert is-info">
                  <Clock3 size={18} />
                  <div>
                    <strong>Publicación programada:</strong> Esta residencia se publicará automáticamente en el portal el{' '}
                    <strong>{fechaCorta(selectedResidencia.fechaPublicacion)} a las {new Date(selectedResidencia.fechaPublicacion).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })} hs</strong>.
                    {selectedResidencia.visibleEnPortal && ' Si la aprobás, la versión publicada deja de verse en el portal hasta esa fecha.'}
                  </div>
                </div>
              )}

              {/* Cambios resaltados de edición */}
              <AvisoVersionPublicada item={selectedResidencia} />
              {/* Un retiro sin cambios de contenido no tiene nada para comparar. */}
              {!(retiro && !selectedResidencia.cambios?.length) && (
                <AdminCambiosResaltados cambios={selectedResidencia.cambios} esActualizacion={selectedResidencia.esActualizacion} />
              )}

              {/* Alerta de Rechazo Previo */}
              {(selectedResidencia?.motivoRechazo || selectedResidencia?.rejectionReason) && (
                <div className="admin-res-rejection-note-admin admin-rev-note">
                  <strong>Motivo del rechazo</strong>
                  <p>{selectedResidencia?.motivoRechazo || selectedResidencia?.rejectionReason}</p>
                </div>
              )}

              {/* Vista previa: la tarjeta con el mismo componente que el portal (ResidenciasPage). */}
              <section className="admin-rev-portal-preview" aria-label="Vista previa de la residencia en el portal">
                <span className="admin-rev-portal-preview-label">{tituloVistaPrevia(selectedResidencia)}</span>
                <VistaPortalResidencia residencia={selectedResidencia} />
              </section>

              {/* BLOQUE 1: Ficha Clave / Datos de Convocatoria (4 columnas limpias) */}
              <div className="admin-res-summary-strip admin-rev-card">
                <div className="admin-res-summary-strip-item">
                  <div className="admin-res-strip-icon-wrap">
                    <Building2 size={16} />
                  </div>
                  <div className="admin-res-strip-info">
                    <span className="admin-res-strip-label">Categoría Institucional</span>
                    <strong className="admin-res-strip-value" title={selectedResidencia?.categoria}>
                      {selectedResidencia?.categoria || 'Formación Médica de Posgrado'}
                    </strong>
                  </div>
                </div>

                <div className="admin-res-summary-strip-item">
                  <div className="admin-res-strip-icon-wrap">
                    <CalendarDays size={16} />
                  </div>
                  <div className="admin-res-strip-info">
                    <span className="admin-res-strip-label">Cierre de inscripción / Inicio del programa</span>
                    <strong className="admin-res-strip-value">
                      {formatDate(selectedResidencia?.fechaConvocatoria)} / {formatDate(getStartDateValue(selectedResidencia))}
                    </strong>
                  </div>
                </div>

                <div className="admin-res-summary-strip-item">
                  <div className="admin-res-strip-icon-wrap">
                    <Clock3 size={16} />
                  </div>
                  <div className="admin-res-strip-info">
                    <span className="admin-res-strip-label">Duración</span>
                    <strong className="admin-res-strip-value">
                      {selectedResidencia?.duracion || 'Sin duración cargada'}
                    </strong>
                  </div>
                </div>

                <div className="admin-res-summary-strip-item">
                  <div className="admin-res-strip-icon-wrap">
                    <CheckCircle size={16} />
                  </div>
                  <div className="admin-res-strip-info">
                    <span className="admin-res-strip-label">Estado del Llamado</span>
                    <strong className="admin-res-strip-value">
                      {convLabelSelected}
                    </strong>
                  </div>
                </div>
              </div>

              {/* BLOQUE 2: Contenido y Programa Académico */}
              <div className="admin-res-section-card admin-rev-card is-flush">
                <div className="admin-res-section-card-header">
                  <div className="admin-res-section-card-title">
                    <BookOpen size={18} />
                    <h3>Programa Formativo y Contenido Académico</h3>
                  </div>
                </div>
                <div className="admin-res-section-card-body">
                  {selectedResidencia?.descripcion && (
                    <div className="admin-res-lead-callout">
                      <span className="admin-res-lead-callout-tag">Resumen Breve del Encabezado</span>
                      <p>{selectedResidencia.descripcion}</p>
                    </div>
                  )}

                  <div className="admin-res-program-desc">
                    <h4 className="admin-res-subheading">Descripción del Programa Académico</h4>
                    <p className="admin-res-preline-admin">
                      {selectedResidencia?.descripcionPrograma ||
                        'Sin descripción detallada del programa académico informada por el editor.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* BLOQUE 3: Requisitos de Postulación */}
              <div className="admin-res-section-card admin-rev-card is-flush">
                <div className="admin-res-section-card-header">
                  <div className="admin-res-section-card-title">
                    <ListChecks size={18} />
                    <h3>Requisitos para la Postulación Provincial</h3>
                  </div>
                  {requisitosList.length > 0 && (
                    <span className="admin-res-counter-badge">
                      {requisitosList.length} {requisitosList.length === 1 ? 'requisito' : 'requisitos'}
                    </span>
                  )}
                </div>
                <div className="admin-res-section-card-body">
                  {requisitosList.length > 0 ? (
                    <ul className="admin-res-checklist">
                      {requisitosList.map((reqItem, index) => (
                        <li key={`${index}-${reqItem.slice(0, 20)}`} className="admin-res-checklist-item">
                          <span className="admin-res-check-icon">
                            <Check size={14} />
                          </span>
                          <span>{reqItem}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="admin-res-empty-hint">No se registraron requisitos específicos para esta postulación.</p>
                  )}
                </div>
              </div>

              {/* BLOQUE 4: Recursos y Documentos Oficiales (2 columnas armonizadas) */}
              <div className="admin-res-section-card admin-rev-card is-flush">
                <div className="admin-res-section-card-header">
                  <div className="admin-res-section-card-title">
                    <FileText size={18} />
                    <h3>Recursos y Documentos Asociados</h3>
                  </div>
                </div>
                <div className="admin-res-resources-split">
                  {/* Banner / Portada */}
                  <div className="admin-res-resource-box">
                    <span className="admin-res-resource-box-title">Imagen de Banner / Portada</span>
                    {bannerUrlSafe ? (
                      <div className="admin-res-banner-preview-box">
                        <img
                          src={bannerUrlSafe}
                          alt={selectedResidencia?.bannerNombre || 'Imagen de portada'}
                          className="admin-res-banner-img"
                        />
                        <div className="admin-res-banner-meta">
                          <span className="admin-res-banner-name" title={selectedResidencia?.bannerNombre}>
                            <ImageIcon size={14} />
                            {selectedResidencia?.bannerNombre || 'Banner de portada'}
                          </span>
                          <a
                            href={bannerUrlSafe}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="admin-res-open-link"
                          >
                            Ver completa <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <div className="admin-res-banner-placeholder">
                        <ImageIcon size={28} />
                        <span>No se adjuntó imagen de portada: se usa la predeterminada del hospital.</span>
                      </div>
                    )}
                  </div>

                  {/* Documento y Leyenda */}
                  <div className="admin-res-resource-box">
                    <span className="admin-res-resource-box-title">Reglamento y Documento Oficial</span>
                    <div className="admin-res-doc-card">
                      <div className="admin-res-doc-legend">
                        <span className="admin-res-legend-label">Leyenda configurada en CMS:</span>
                        <p>
                          {selectedResidencia?.reglamentoRotacion || 'Sin leyenda cargada.'}
                        </p>
                      </div>

                      {documentoUrlSafe || selectedResidencia?.documentoNombre ? (
                        <div className="res-file-selected-card">
                          <div className="res-file-selected-left">
                            <div
                              className={`res-file-type-icon ${String(selectedResidencia?.documentoNombre || '').toLowerCase().endsWith('.doc') || String(selectedResidencia?.documentoNombre || '').toLowerCase().endsWith('.docx') ? 'doc' : 'pdf'}`}
                            >
                              <FileText size={18} />
                            </div>
                            <div className="res-file-meta">
                              <span
                                className="res-file-name"
                                title={selectedResidencia?.documentoNombre || 'Documento adjunto'}
                              >
                                {selectedResidencia?.documentoNombre || 'Documento adjunto'}
                              </span>
                              <span className="res-file-size">
                                {selectedResidencia?.documentoTamano || 'Documento disponible'} • Formato{' '}
                                {selectedResidencia?.documentoTipo || 'PDF'}
                              </span>
                            </div>
                          </div>

                          {documentoUrlSafe && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <a
                                href={documentoUrlSafe}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="admin-res-file-btn"
                                title="Visualizar documento"
                              >
                                <File size={16} />
                              </a>
                              <a
                                href={documentoUrlSafe}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="admin-res-file-btn secondary"
                                title="Abrir en pestaña nueva"
                              >
                                <ExternalLink size={16} />
                              </a>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="admin-res-doc-empty">
                          <FileText size={20} />
                          <span>No se adjuntó documento PDF del programa.</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* BLOQUE 5: Metadatos Editoriales */}
              <div className="admin-res-review-meta admin-rev-meta">
                <span>
                  Enviado por: <strong>{selectedResidencia.editor || 'Editor CMS'}</strong>
                </span>
                <span>
                  Última modificación: <strong>{selectedResidencia.fechaActualizacion || 'Reciente'}</strong>
                </span>
              </div>

              {/* Formulario de Rechazo inline */}
              {isSelectedPending && showRejectForm && (
                <div
                  className="admin-res-confirmation-admin admin-rev-field"
                  role="group"
                  aria-label="Formulario de justificación de rechazo"
                >
                  <label htmlFor="admin-res-reject-textarea">
                    <span>
                      Motivo del rechazo <b>(requerido)</b>
                    </span>
                    <textarea
                      id="admin-res-reject-textarea"
                      value={rejectReason}
                      onChange={(event) => setRejectReason(event.target.value)}
                      rows="3"
                      maxLength="1000"
                      required
                      placeholder="Indicá qué debe corregir el Editor CMS en esta residencia..."
                    />
                  </label>
                  <p>
                    Al confirmar, la residencia pasará a estado Rechazada y el editor del CMS podrá visualizar esta justificación en su panel.
                  </p>
                  {actionError && (
                    <p className="admin-res-error-admin" role="alert">
                      {actionError}
                    </p>
                  )}
                </div>
              )}

              {!showRejectForm && actionError && (
                <p className="admin-res-error-admin" role="alert">
                  {actionError}
                </p>
              )}
              <AvisoEliminacionRechazada item={selectedResidencia} pestana={statusFilter} />
            </div>
            {/* Fijo debajo del cuerpo, como el pie: las acciones se ven sin desplazarse. */}
            {selectedResidencia.solicitudEliminacion && (
              <div className="admin-rev-solicitud">
                <SolicitudEliminacionAcciones
                  solicitud={selectedResidencia.solicitudEliminacion}
                  entidad="residencia"
                  id={selectedResidencia.id}
                  titulo={selectedResidencia.nombre}
                  onResuelto={async () => {
                    closeDetails();
                    await cargarResidencias();
                  }}
                />
              </div>
            )}


            {/* Footer de Acciones */}
            {isSelectedPending && (
              <footer className="admin-res-modal-footer-admin admin-rev-footer">
                <div className="admin-res-footer-pending-admin">
                  <div className="admin-res-review-actions-admin">
                    {showRejectForm ? (
                      <>
                    <button
                      type="button"
                      className="admin-res-cancel-btn-admin admin-rev-button is-secondary"
                      onClick={() => {
                        setShowRejectForm(false);
                        setRejectReason('');
                        setActionError('');
                      }}
                      disabled={isSaving}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="admin-res-action-btn-admin is-reject admin-rev-button is-danger"
                      onClick={handleConfirmReject}
                      disabled={isSaving || !rejectReason.trim()}
                    >
                      <XCircle size={17} />
                      {isSaving ? 'Guardando...' : 'Confirmar rechazo'}
                    </button>
                      </>
                    ) : (
                      <>
                    <button
                      type="button"
                      className="admin-res-action-btn-admin is-reject admin-rev-button is-danger"
                      onClick={() => {
                        setShowRejectForm(true);
                        setActionError('');
                      }}
                      disabled={isSaving}
                    >
                      <XCircle size={17} />
                      Rechazar
                    </button>
                    <button
                      type="button"
                      className="admin-res-action-btn-admin is-approve admin-rev-button is-primary"
                      onClick={handleApprove}
                      disabled={isSaving}
                    >
                      {selectedResidencia?.requestedEstado === 'ARCHIVADO' ? (
                        <>
                          <Archive size={17} />
                          {isSaving ? 'Archivando...' : 'Aprobar archivado'}
                        </>
                      ) : (
                        <>
                          <CheckCircle size={17} />
                          {isSaving
                            ? 'Aprobando...'
                            : retiro ? 'Aprobar retiro' : estaProgramado(selectedResidencia) ? 'Aprobar y programar' : 'Aprobar'}
                        </>
                      )}
                    </button>
                      </>
                    )}
                  </div>
                </div>
              </footer>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminResidenciasView;
