import { NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import PortalLoader from "../../components/ui/PortalLoader";
import EtiquetaCategoria from "../../components/ui/EtiquetaCategoria";
import '../../styles/components/admin/AdminRevisionModal.css';
import { estaPublicadoEnPortal, tituloEnLista, vistaPublicados, sinPapelera, tieneEliminacionRechazada, estaEnPapelera, edicionDescartadaFuera, abreVersionPublicada } from '../../utils/publicacion.js';
import SolicitudEliminacionAcciones, { EtiquetaEliminacion, EtiquetaEliminacionRechazada, AvisoEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { mensajeDeError } from "../../utils/mensajeDeError";
import { useState, useEffect, useCallback } from 'react';
import BarraFiltros from '../../components/ui/BarraFiltros';
import { OPCIONES_FILTRO_CATEGORIA } from '../../utils/categoriasNoticias';
import { CheckCircle, XCircle, CalendarClock, CalendarDays, AlertTriangle, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';

import keycloak from '../../config/keycloak';
import { getNoticias, revisarNoticia } from '../../api/noticias.api';
import avatarHospital from '../../assets/logo-hie-oficial.png';
import DefaultNewsImage from '../../components/ui/DefaultNewsImage';
import { sanitizeHtml } from '../../utils/sanitizeHtml.js';
import { AdminCambiosPill, AdminCambiosResaltados } from '../../components/admin/AdminCambiosResaltados.jsx';
import '../../styles/pages/admin/AdminNoticiasView.css';
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import { activarConTeclado } from "../../utils/accesibilidad.js";

const AdminNoticiasView = ({ onPendingCountChange }) => {
  const [noticias, setNoticias] = useState([]);
  // Buscador y filtro por clasificación, igual que en el CMS.
  const [busqueda, setBusqueda] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('Todas');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedNews, setSelectedNews] = useState(null);
  const [statusFilter, setStatusFilter] = useState('TODOS');

  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [lightbox, setLightbox] = useState({
    isOpen: false,
    images: [],
    index: 0,
  });

  const openLightbox = (images, index) => {
    setLightbox({ isOpen: true, images, index });
  };

  const closeLightbox = () => {
    setLightbox({ isOpen: false, images: [], index: 0 });
  };

  const nextLightboxImage = useCallback((e) => {
    if (e) e.stopPropagation();
    setLightbox((prev) => ({
      ...prev,
      index: (prev.index + 1) % prev.images.length,
    }));
  }, []);

  const prevLightboxImage = useCallback((e) => {
    if (e) e.stopPropagation();
    setLightbox((prev) => ({
      ...prev,
      index: (prev.index - 1 + prev.images.length) % prev.images.length,
    }));
  }, []);

  useEffect(() => {
    if (!lightbox.isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeLightbox();
      } else if (e.key === 'ArrowRight' && lightbox.images.length > 1) {
        nextLightboxImage();
      } else if (e.key === 'ArrowLeft' && lightbox.images.length > 1) {
        prevLightboxImage();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox.isOpen, lightbox.images.length, nextLightboxImage, prevLightboxImage]);

  const syncPendingCount = useCallback(
    (list) => {
      if (typeof onPendingCountChange === 'function') {
        const count = list.filter(
          (item) =>
            (item.estado || '').toUpperCase() === 'PENDIENTE_APROBACION' ||
            Boolean(item.solicitudEliminacion)
        ).length;
        onPendingCountChange(count);
      }
    },
    [onPendingCountChange]
  );

  // Trae las noticias sin tocar el estado antes de la respuesta: así se puede llamar desde un efecto.
  const traerNoticias = useCallback(
    (silent = false) =>
      getNoticias(true).then((data) => {
        if (Array.isArray(data)) {
          const filtradas = data
            .filter((n) => (n.estado || '').toUpperCase() !== 'BORRADOR')
            .map((noticia) => {
              const estadoUpper = (noticia.estado || 'PENDIENTE_APROBACION').toUpperCase();
              let statusLabel = 'Pendiente de aprobación';
              if (estadoUpper === 'PUBLICADO') {
                statusLabel = 'Publicado';
              } else if (estadoUpper === 'APROBADO') {
                statusLabel = 'Aprobado';
              } else if (estadoUpper === 'RECHAZADO') {
                statusLabel = 'Rechazado';
              } else if (estadoUpper === 'PROGRAMADO') {
                statusLabel = 'Programado';
              }

              return {
                id: noticia.id,
                title: noticia.title || noticia.titulo,
                date:
                  noticia.date ||
                  (noticia.createdAt
                    ? new Date(noticia.createdAt).toLocaleDateString('es-AR')
                    : 'Hoy'),
                editor: noticia.editor || 'Editor CMS',
                editedBy: noticia.editedBy || null,
                category: noticia.category || 'Noticias',
                estado: estadoUpper,
                status: statusLabel,
                content: Array.isArray(noticia.body)
                  ? noticia.body.join('')
                  : noticia.contenido || noticia.body || '',
                fechaPublicacion: noticia.fechaPublicacion || null,
                scheduledDate: noticia.fechaPublicacion
                  ? new Date(noticia.fechaPublicacion).toLocaleString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }) + ' hs'
                  : null,
                createdAt: noticia.createdAt,
                updatedAt: noticia.updatedAt,
                images: noticia.images || [],
                rejectionReason: noticia.rejectionReason || null,
                requestedEstado: noticia.requestedEstado || null,
                previousEstado: noticia.previousEstado || null,
                solicitudEliminacion: noticia.solicitudEliminacion || null,
                enPapelera: Boolean(noticia.enPapelera),
                avisoEnPapelera: Boolean(noticia.avisoEnPapelera),
                edicionEnPapelera: Boolean(noticia.edicionEnPapelera),
                eliminacionRechazada: noticia.eliminacionRechazada || null,
                papeleraDesde: noticia.papeleraDesde || null,
                papeleraVenceEl: noticia.papeleraVenceEl || null,
                cambios: Array.isArray(noticia.cambios) ? noticia.cambios : [],
                esActualizacion: Boolean(noticia.esActualizacion),
                visibleEnPortal: Boolean(noticia.visibleEnPortal),
                tituloPublicado: noticia.tituloPublicado || null,
                versionPublicada: noticia.versionPublicada || null,
              };
            })
            .sort((a, b) => {
              const aPending = a.estado === 'PENDIENTE_APROBACION' || a.solicitudEliminacion ? 0 : 1;
              const bPending = b.estado === 'PENDIENTE_APROBACION' || b.solicitudEliminacion ? 0 : 1;
              if (aPending !== bPending) return aPending - bPending;
              return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            });

          setNoticias(filtradas);
          syncPendingCount(filtradas);
        } else {
          setNoticias([]);
          syncPendingCount([]);
        }
      }).catch((error) => {
        if (!silent) {
          console.error('Error al cargar noticias en el panel de administración:', error);
          toast.error('No se pudieron cargar las noticias para revisión.');
        }
      }).finally(() => {
        if (!silent) setLoading(false);
      }),
    [syncPendingCount]
  );

  // Recarga a pedido (botón, después de revisar): muestra la carga y después trae los datos.
  const cargarNoticias = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      await traerNoticias(silent);
    },
    [traerNoticias]
  );

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerNoticias(false);

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        traerNoticias(true);
      }
    }, 60000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        traerNoticias(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [traerNoticias]);

  const handleOpenModal = (noticia) => {
    // Se abre lo que ve el portal, no la edición, desde "Visibles al público" (hay una actualización en revisión o
    // rechazada) y desde cualquier lista menos la Papelera si la edición rechazada ya se descartó: así, al revisar un
    // pedido de eliminación, el Admin ve (y confirma borrar) lo que está publicado.
    const publicada = abreVersionPublicada(noticia, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA') ? noticia.versionPublicada : null;
    setSelectedNews(
      publicada
        ? {
            ...noticia,
            estado: 'PUBLICADO',
            status: 'Publicado',
            title: publicada.titulo,
            content: publicada.contenido,
            category: publicada.category || noticia.category,
            images: publicada.images || [],
            cambios: [],
            esActualizacion: false,
            rejectionReason: null,
            requestedEstado: null,
            actualizacionEnRevision: noticia.edicionEnPapelera ? null : noticia.estado,
          }
        : noticia
    );
    setIsRejecting(false);
    setRejectReason('');
  };

  const handleCloseModal = () => {
    if (submitting) return;
    closeLightbox();
    setSelectedNews(null);
    setIsRejecting(false);
    setRejectReason('');
  };

  const handleApprove = async () => {
    if (!selectedNews || selectedNews.estado !== 'PENDIENTE_APROBACION' || submitting) return;
    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => { });
      }

      const response = await revisarNoticia(selectedNews.id, 'APROBAR');

      const estadoFinal = (response?.data?.estado || 'APROBADO').toUpperCase();

      if (estadoFinal === 'BORRADOR') {
        const updatedList = noticias.filter((item) => item.id !== selectedNews.id);
        setNoticias(updatedList);
        syncPendingCount(updatedList);
        toast.success(
          `Cambio aprobado: la noticia "${selectedNews.title}" pasó a estado Borrador en el CMS.`
        );
        handleCloseModal();
        return;
      }

      const nuevoStatusLabel =
        estadoFinal === 'PUBLICADO'
          ? 'Publicado'
          : estadoFinal === 'PROGRAMADO'
            ? 'Programado'
            : 'Aprobado';

      const updatedList = noticias.map((item) =>
        item.id === selectedNews.id
          ? {
            ...item,
            estado: estadoFinal,
            status: nuevoStatusLabel,
            requestedEstado: null,
            rejectionReason: null,
            fechaPublicacion:
              response?.data?.fechaPublicacion ?? item.fechaPublicacion,
            updatedAt: response?.data?.updatedAt || new Date().toISOString(),
          }
          : item
      );

      setNoticias(updatedList);
      syncPendingCount(updatedList);

      if (estadoFinal === 'PROGRAMADO') {
        toast.success(`Noticia "${selectedNews.title}" APROBADA y programada exitosamente.`);
      } else if (estadoFinal === 'PUBLICADO') {
        toast.success(`Noticia "${selectedNews.title}" fue publicada por el CMS.`);
      } else {
        toast.success(
          `Noticia "${selectedNews.title}" APROBADA. El CMS ya puede gestionar su publicación.`
        );
      }

      handleCloseModal();
    } catch (error) {
      console.error('Error al aprobar la noticia:', error);
      toast.error(
        mensajeDeError(error, 'Ocurrió un error al aprobar la noticia.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTriggerReject = () => {
    if (!selectedNews || selectedNews.estado !== 'PENDIENTE_APROBACION') return;
    setIsRejecting(true);
  };

  const handleConfirmReject = async () => {
    if (!selectedNews || selectedNews.estado !== 'PENDIENTE_APROBACION' || submitting) return;
    if (!rejectReason.trim()) {
      toast.error('Debes ingresar obligatoriamente un motivo para enviar la corrección al Editor CMS.');
      return;
    }

    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => { });
      }

      const motivoLimpio = rejectReason.trim();
      const response = await revisarNoticia(selectedNews.id, 'RECHAZAR', motivoLimpio);

      const updatedList = noticias.map((item) =>
        item.id === selectedNews.id
          ? {
            ...item,
            estado: 'RECHAZADO',
            status: 'Rechazado',
            rejectionReason: motivoLimpio,
            updatedAt: response?.data?.updatedAt || new Date().toISOString(),
          }
          : item
      );

      setNoticias(updatedList);
      syncPendingCount(updatedList);

      toast.success('Noticia RECHAZADA. El motivo fue enviado al equipo de redacción (CMS).');
      handleCloseModal();
    } catch (error) {
      console.error('Error al rechazar la noticia:', error);
      toast.error(
        mensajeDeError(error, 'Ocurrió un error al rechazar la noticia.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Las solicitudes de eliminación también esperan respuesta del admin: cuentan como pendientes.
  const pendingCount = sinPapelera(noticias).filter(
    (n) => n.estado === 'PENDIENTE_APROBACION' || Boolean(n.solicitudEliminacion)
  ).length;
  const publishedCount = sinPapelera(noticias).filter(
    (n) => estaPublicadoEnPortal(n) || n.estado === 'APROBADO' || n.estado === 'PROGRAMADO'
  ).length;
  const rejectedCount = sinPapelera(noticias).filter((n) => (n.estado === 'RECHAZADO' && !n.edicionEnPapelera) || tieneEliminacionRechazada(n)).length;
  const papeleraCount = noticias.filter(estaEnPapelera).length;

  const textoBuscado = busqueda.trim().toLocaleLowerCase('es');
  const filteredNoticias = (statusFilter === 'PAPELERA' ? noticias.filter(estaEnPapelera) : sinPapelera(noticias)).filter((item) => {
    if (filtroCategoria !== 'Todas' && (item.category || 'General') !== filtroCategoria) return false;
    if (textoBuscado && !String(item.title || '').toLocaleLowerCase('es').includes(textoBuscado)) return false;
    if (statusFilter === 'PENDIENTE') {
      return item.estado === 'PENDIENTE_APROBACION' || Boolean(item.solicitudEliminacion);
    }
    if (statusFilter === 'PUBLICADO') {
      return estaPublicadoEnPortal(item) || item.estado === 'APROBADO' || item.estado === 'PROGRAMADO';
    }
    if (statusFilter === 'RECHAZADO') {
      return (item.estado === 'RECHAZADO' && !item.edicionEnPapelera) || tieneEliminacionRechazada(item);
    }
    return true;
  });
  const paginacion = usePaginacion(vistaPublicados(filteredNoticias, statusFilter === 'PUBLICADO'), 10, [statusFilter, busqueda, filtroCategoria]);

  return (
    <div className="admin-review-container-admin">
      <div className="admin-page-header-admin admin-view-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="admin-overtitle-admin">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión Editorial</h1>
            <p>Evalúa las solicitudes de publicación enviadas por el equipo de redactores del CMS.</p>
          </div>
          <button
            type="button"
            className="admin-refresh-btn"
            onClick={() => cargarNoticias(false)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="admin-news-summary-toolbar">
        <button
          type="button"
          className={`admin-news-reset-filter ${statusFilter === 'TODOS' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'TODOS'}
          onClick={() => setStatusFilter('TODOS')}
        >
          Todos
        </button>
      </div>
      <FiltrosEstado
        activa={statusFilter}
        onCambiar={setStatusFilter}
        opciones={[
          { clave: "PENDIENTE", tipo: "pendiente", cuenta: pendingCount },
          { clave: "PUBLICADO", tipo: "publicado", cuenta: publishedCount },
          { clave: "RECHAZADO", tipo: "rechazado", cuenta: rejectedCount },
          { clave: "PAPELERA", tipo: "papelera", cuenta: papeleraCount },
      ]}
      />

      <div className="dashboard-card-admin">
        <div className="admin-news-card-heading">
          <div>
            <h2 className="dashboard-card-title-admin">Listado de Noticias</h2>
            <p className="news-view-subtitle-admin">
              Área de Revisión: Aprobación y rechazo de noticias recibidas desde el CMS
            </p>
          </div>
          <span className="admin-news-result-count">
            {filteredNoticias.length} {filteredNoticias.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>
        <BarraFiltros
          busqueda={{ etiqueta: 'Buscar noticia', placeholder: 'Buscar por título...', valor: busqueda, onCambio: setBusqueda }}
          select={{ etiqueta: 'Clasificación', valor: filtroCategoria, onCambio: setFiltroCategoria, opciones: OPCIONES_FILTRO_CATEGORIA }}
        />
        {statusFilter === 'PAPELERA' && <AvisoPapelera soloLectura />}
<div className="data-table-container-admin">
          <div className="data-table-header-admin">
            <div className="data-table-col-admin">CONTENIDO</div>
            <div className="data-table-col-admin">EDITOR / FECHA</div>
            <div className="data-table-col-admin">CLASIFICACIÓN</div>
            <div className="data-table-col-admin">ESTADO</div>
          </div>

          <div className="data-table-body-admin">
            {loading ? (
              <PortalLoader message="Cargando solicitudes de noticias..." />
            ) : filteredNoticias.length === 0 ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b' }}>
                {statusFilter === 'PENDIENTE'
                  ? 'No hay noticias pendientes de aprobación en este momento.'
                  : statusFilter === 'APROBADO'
                    ? 'No hay noticias aprobadas registradas.'
                    : statusFilter === 'PUBLICADO'
                      ? 'No hay noticias publicadas registradas.'
                      : statusFilter === 'RECHAZADO'
                        ? 'No hay noticias rechazadas registradas.'
                        : 'No hay noticias registradas.'}
              </div>
            ) : (
              paginacion.itemsPagina.map((item) => {
                const wasEdited =
                  item.updatedAt &&
                  item.createdAt &&
                  new Date(item.updatedAt).getTime() >
                  new Date(item.createdAt).getTime() + 5000;

                return (
                  <div className="activity-row-admin" key={item.id}>
                    <div className="col-content-admin-box">
                      <div
                        className="news-thumb-box-admin"
                        onClick={() => handleOpenModal(item)} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => handleOpenModal(item))}
                      >
                        {item.images && item.images.length > 0 && item.images[0] ? (
                          <img
                            src={item.images[0]}
                            alt="Miniatura"
                            className="news-thumb-img-admin"
                          />
                        ) : (
                          <DefaultNewsImage alt="Miniatura" compact />
                        )}
                      </div>
                      <button
                        type="button"
                        className="news-title-interactive-admin"
                        onClick={() => handleOpenModal(item)}
                      >
                        <span className="news-title-clamped-admin" title={tituloEnLista(item, statusFilter === 'PUBLICADO', item.title, statusFilter === 'PAPELERA')}>
                          {tituloEnLista(item, statusFilter === 'PUBLICADO', item.title, statusFilter === 'PAPELERA')}
                        </span>
                        {item.editedBy && <span className="news-editado-por-admin">Editado por {item.editedBy}</span>}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                          <AdminCambiosPill oculto={statusFilter === 'PUBLICADO' || edicionDescartadaFuera(item, statusFilter === 'PAPELERA')} count={item.cambios?.length} esActualizacion={item.esActualizacion} />
                        </div>
                      </button>
                    </div>

                    <div
                      className="col-text-admin"
                      style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}
                    >
                      <span style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>{item.editor}</span>
                      <small style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 500 }}>
                        <CalendarDays size={13} />
                        {item.date}
                        {wasEdited && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              color: '#64748b',
                              fontStyle: 'italic',
                              marginLeft: '3px',
                            }}
                          >
                            (Editado)
                          </span>
                        )}
                      </small>
                    </div>

                    <div className="col-categoria-data-admin col-text-admin">
                      <EtiquetaCategoria categoria={item.category || 'General'} />
                    </div>

                    <div className="estado-celda">
                      {item.solicitudEliminacion && statusFilter !== 'PUBLICADO' ? (
                        <EtiquetaEliminacion />
                      ) : (
                        <>
                          <EtiquetaEstado estado={item.statusVista || item.status} texto={item.statusVista || item.status} />
                          <SiguePublicado item={item} activo={statusFilter === 'PUBLICADO'} />
<NotaPapelera item={item} />
<MotivoRechazo item={item} enPapelera={statusFilter === 'PAPELERA'} />
                          {item.solicitudEliminacion && <EtiquetaEliminacion nota />}
                          {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} enPapelera={statusFilter === 'PAPELERA'} />}
                        </>
                      )}
                      {item.estado === 'PENDIENTE_APROBACION' &&
                        item.requestedEstado === 'BORRADOR' && (
                          <span
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              color: '#b45309',
                            }}
                          >
                            Solicita pasar a Borrador
                          </span>
                        )}
                      {(item.estado === 'PROGRAMADO' || item.estado === 'APROBADO') &&
                        item.fechaPublicacion && (
                          <span className="status-programmed-date-admin">
                            Para:{' '}
                            {new Date(item.fechaPublicacion).toLocaleDateString('es-AR')} -{' '}
                            {new Date(item.fechaPublicacion).toLocaleTimeString('es-AR', {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                            })}{' '}
                            hs
                          </span>
                        )}
                    </div>

                  </div>
                );
              })
            )}
            <Paginacion {...paginacion} etiqueta="noticias" />
          </div>
        </div>
      </div>

      {selectedNews && (
        <div className="modal-overlay-admin admin-rev-overlay" onClick={handleCloseModal}>
          <div className="modal-content-esp-admin admin-rev-modal admin-rev-modal--noticia" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-esp-admin admin-rev-header">
              <div>
                <span className="admin-rev-kicker">Información pública</span>
                <h2 className="admin-rev-title">Revisión de noticia</h2>
              </div>
              <button
                className="btn-close-modal-admin admin-rev-close"
                aria-label="Cerrar detalle"
                onClick={handleCloseModal}
                disabled={submitting}
              >
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>
            </div>

            <div className="modal-body-esp-admin admin-rev-body">
              {selectedNews.actualizacionEnRevision && (
                <div className="admin-rev-alert">
                  <AlertTriangle size={18} />
                  <div>
                    Esta es la versión publicada, la que ve el portal.{' '}
                    {selectedNews.actualizacionEnRevision === 'RECHAZADO'
                      ? 'La actualización enviada por el CMS fue rechazada.'
                      : 'Hay una actualización pendiente de aprobación.'}{' '}
                    Para verla, buscala en el filtro {selectedNews.actualizacionEnRevision === 'RECHAZADO' ? 'Rechazados' : 'Pendientes'}.
                  </div>
                </div>
              )}
              {selectedNews.estado === 'PENDIENTE_APROBACION' &&
                selectedNews.requestedEstado === 'BORRADOR' && (
                  <div className="admin-rev-alert">
                    <AlertTriangle size={18} />
                    <div>
                      <strong>Solicitud de cambio de estado:</strong> El editor del CMS solicita pasar esta noticia
                      publicada a <strong>Borrador</strong> (retirarla del portal público).
                    </div>
                  </div>
                )}

              {selectedNews.scheduledDate &&
                (selectedNews.estado === 'PENDIENTE_APROBACION' ||
                  selectedNews.estado === 'PROGRAMADO') && (
                  <div className="admin-rev-alert is-info">
                    <CalendarClock size={18} />
                    <div>
                      <strong>Publicación programada:</strong> Esta noticia está programada para publicarse
                      automáticamente el {selectedNews.scheduledDate}.
                    </div>
                  </div>
                )}

              {selectedNews.esActualizacion && selectedNews.cambios?.length > 0 && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <AdminCambiosResaltados
                    cambios={selectedNews.cambios}
                    esActualizacion={selectedNews.esActualizacion}
                  />
                </div>
              )}
              {/* Vista previa: mismo HTML y CSS que el modal público de Noticias (NoticiasPage.css). */}
              <section className="admin-rev-portal-preview" aria-label="Vista previa de la noticia en el portal">
                <span className="admin-rev-portal-preview-label">Así se verá en el portal</span>
                <div className="modal-content-esp vista-portal">
                <div className="modal-body-esp">
                  <div className="modal-left-content">
                    <div className="modal-author-row">
                      <div className="hospital-avatar"><img src={avatarHospital} alt="Avatar Hospital" /></div>
                      <div className="author-meta">
                        <h3>Hospital Interdistrital Evita Formosa</h3>
                        <span>{selectedNews.date}</span>
                      </div>
                    </div>
                    <h3 className="news-modal-title">{selectedNews.title}</h3>
                    <div className="news-modal-body-text">
                      <div className="info-text" dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedNews.content) }} />
                    </div>
                  </div>
                  {selectedNews.images && selectedNews.images.length > 0 && selectedNews.images[0] ? (
                    <div className={`mosaic-gallery layout-${Math.min(selectedNews.images.length, 4)}`}>
                      {selectedNews.images.slice(0, 4).map((img, idx) => {
                        const imageUrls = selectedNews.images.map((i) => i.url || i);
                        const isLastAndHidden = idx === 3 && selectedNews.images.length > 4;
                        return (
                          <div
                            key={idx}
                            className="mosaic-item"
                            onClick={() => openLightbox(imageUrls, idx)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => activarConTeclado(e, () => openLightbox(imageUrls, idx))}
                            title="Haga clic para maximizar la imagen"
                          >
                            <img src={img.url || img} alt={`Foto noticia ${idx + 1}`} />
                            {isLastAndHidden && (
                              <div className="mosaic-overlay">
                                <span>+{selectedNews.images.length - 4}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="news-modal-default-img-wrap">
                      <DefaultNewsImage alt={selectedNews.title} />
                    </div>
                  )}
                </div>
                </div>
              </section>

              {selectedNews.estado === 'RECHAZADO' && selectedNews.rejectionReason && (
                <div className="admin-rev-note">
                  <label>
                    <AlertTriangle
                      size={16}
                      style={{ display: 'inline', verticalAlign: 'text-bottom' }}
                    />{' '}
                    Motivo del rechazo enviado al CMS:
                  </label>
                  <p style={{ margin: 0, color: '#7f1d1d', fontSize: '0.92rem' }}>
                    {selectedNews.rejectionReason}
                  </p>
                </div>
              )}

              {selectedNews.estado === 'PENDIENTE_APROBACION' && isRejecting && (
                <div className="admin-rev-field">
                  <label htmlFor="rejection-reason">
                    <AlertTriangle
                      size={16}
                      style={{ display: 'inline', verticalAlign: 'text-bottom' }}
                    />{' '}
                    Mensaje de Justificación (Requerido):
                  </label>
                  <textarea
                    id="rejection-reason"
                    className="rejection-textarea-admin"
                    placeholder="Explica al editor el motivo del rechazo para que pueda corregirlo..."
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    autoFocus
                    disabled={submitting}
                  />
                </div>
              )}
              <AvisoEliminacionRechazada item={selectedNews} />
              {selectedNews.solicitudEliminacion && (
                <div className="admin-rev-solicitud">
                  <SolicitudEliminacionAcciones
                    solicitud={selectedNews.solicitudEliminacion}
                    entidad="noticia"
                    id={selectedNews.id}
                    titulo={selectedNews.title}
                    onResuelto={async () => {
                      handleCloseModal();
                      await cargarNoticias(true);
                    }}
                  />
                </div>
              )}
            </div>


            {selectedNews.estado === 'PENDIENTE_APROBACION' && (
              <div className="modal-footer-esp-admin admin-rev-footer">
                {!isRejecting ? (
                  <>
                    <button
                      className="btn-modal-admin btn-modal-danger-admin admin-rev-button is-danger"
                      onClick={handleTriggerReject}
                      disabled={submitting}
                    >
                      <XCircle size={18} /> Rechazar
                    </button>
                    <button
                      className="btn-modal-admin btn-modal-success-admin admin-rev-button is-primary"
                      onClick={handleApprove}
                      disabled={submitting}
                    >
                      <CheckCircle size={18} />{' '}
                      {submitting
                        ? 'Procesando...'
                        : selectedNews.requestedEstado === 'BORRADOR'
                          ? 'Aprobar paso a Borrador'
                          : `Aprobar ${selectedNews.scheduledDate ? 'y Programar' : ''}`}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="btn-modal-admin btn-modal-cancel-admin admin-rev-button is-secondary"
                      onClick={() => setIsRejecting(false)}
                      disabled={submitting}
                    >
                      Cancelar
                    </button>
                    <button
                      className="btn-modal-admin btn-modal-confirm-reject-admin admin-rev-button is-danger"
                      onClick={handleConfirmReject}
                      disabled={submitting}
                    >
                      {submitting ? 'Enviando...' : 'Confirmar Rechazo'}
                    </button>
                  </>
                )}
              </div>
            )}

          </div>
        </div>
      )}

      {lightbox.isOpen && (
        <div className="lightbox-overlay-admin" onClick={closeLightbox}>
          <button
            type="button"
            className="lightbox-close-admin"
            onClick={closeLightbox}
            aria-label="Cerrar imagen maximizada"
          >
            &times;
          </button>
          <div
            className="lightbox-content-admin"
            onClick={(e) => e.stopPropagation()}
          >
            {lightbox.images.length > 1 && (
              <button
                type="button"
                className="lightbox-arrow-admin lb-left-admin"
                onClick={prevLightboxImage}
                aria-label="Imagen anterior"
              >
                &#10094;
              </button>
            )}
            <img
              src={lightbox.images[lightbox.index]}
              alt={`Vista ampliada ${lightbox.index + 1}`}
              className="lightbox-img-admin"
            />
            {lightbox.images.length > 1 && (
              <button
                type="button"
                className="lightbox-arrow-admin lb-right-admin"
                onClick={nextLightboxImage}
                aria-label="Imagen siguiente"
              >
                &#10095;
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminNoticiasView;
