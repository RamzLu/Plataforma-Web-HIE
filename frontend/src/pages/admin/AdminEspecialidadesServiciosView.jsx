import MarcaEditado from "../../components/ui/MarcaEditado";
import { NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import PortalLoader from "../../components/ui/PortalLoader";
import { EtiquetaTipo } from "../../components/ui/EtiquetaCategoria";
import '../../styles/components/admin/AdminRevisionModal.css';
import SolicitudEliminacionAcciones, { EtiquetaEliminacion, EtiquetaEliminacionRechazada, AvisoEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import SiguePublicado from "../../components/cms/SiguePublicado";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import VistaPortalEspecialidad from "../../components/ui/VistaPortalEspecialidad";

// Fecha corta dd/mm/aaaa, como en los demás módulos.
const fechaCorta = (valor) => {
  const fecha = valor ? new Date(valor) : null;
  return fecha && !Number.isNaN(fecha.getTime()) ? fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
};
import { estaPublicadoEnPortal, tituloEnLista, vistaPublicados, abreVersionPublicada, comoVersionPublicada, sinPapelera, tieneEliminacionRechazada, estaEnPapelera, edicionDescartadaFuera } from "../../utils/publicacion.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarDays,
  Check,
  RefreshCw,
  Search,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import keycloak from '../../config/keycloak';
import {
  getEspecialidades,
  revisarEspecialidad,
} from '../../api/especialidades.api.js';
import { AdminCambiosPill, AdminCambiosResaltados } from '../../components/admin/AdminCambiosResaltados.jsx';
import '../../styles/pages/admin/AdminEspecialidadesServiciosView.css';
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";

const mapItemFromBackend = (item) => {
  const estadoUpper = (item.estado || 'PENDIENTE_APROBACION').toUpperCase();
  let statusLabel = 'Pendiente de aprobación';
  if (estadoUpper === 'PUBLICADO' || estadoUpper === 'APROBADO') {
    statusLabel = 'Publicado';
  } else if (estadoUpper === 'RECHAZADO') {
    statusLabel = 'Rechazado';
  } else if (estadoUpper === 'ARCHIVADO') {
    statusLabel = 'Archivado';
  } else if (estadoUpper === 'BORRADOR') {
    statusLabel = 'Borrador';
  }

  const reqText = Array.isArray(item.requisitos)
    ? item.requisitos.join('\n')
    : item.requisitos || '';

  return {
    id: item.id,
    name: item.nombre || '',
    type: item.esServicio ? 'Servicio' : 'Especialidad',
    esServicio: Boolean(item.esServicio),
    solicitudEliminacion: item.solicitudEliminacion || null,
    enPapelera: Boolean(item.enPapelera),
    avisoEnPapelera: Boolean(item.avisoEnPapelera),
    edicionEnPapelera: Boolean(item.edicionEnPapelera),
    eliminacionRechazada: item.eliminacionRechazada || null,
    papeleraDesde: item.papeleraDesde || null,
    papeleraVenceEl: item.papeleraVenceEl || null,
    location: item.ubicacion || 'Sin ubicación asignada',
    description: item.descripcion || '',
    hours: item.horarios || '',
    requirements: reqText,
    documentation: item.documentacionNecesaria || '',
    referral: item.informacionDerivacion || '',
    editor: item.editor || 'Editor CMS',
    updatedAt: item.updatedAtFormatted || 'Reciente',
    // Quién la cargó y cuándo; quién la modificó por última vez (como en los demás módulos).
    creator: item.creator || item.editor || 'Editor CMS',
    editedBy: item.editedBy || null,
    fechaAlta: fechaCorta(item.fechaAlta) || 'Sin fecha',
    status: statusLabel,
    estado: estadoUpper,
    requestedEstado: item.requestedEstado || null,
    published: estadoUpper === 'PUBLICADO',
    active: item.activo !== false,
    rejectionReason: item.rejectionReason || null,
    cambios: Array.isArray(item.cambios) ? item.cambios : [],
    esActualizacion: Boolean(item.esActualizacion),
    visibleEnPortal: Boolean(item.visibleEnPortal),
    tituloPublicado: item.tituloPublicado || null,
    versionPublicada: item.versionPublicada || null,
  };
};

const AdminEspecialidadesServiciosView = ({ onPendingCountChange }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState(null);
  const [typeFilter, setTypeFilter] = useState('Todos');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [search, setSearch] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const syncPendingCount = useCallback(
    (list) => {
      if (typeof onPendingCountChange === 'function') {
        const count = list.filter(
          (item) => item.status === 'Pendiente de aprobación' || Boolean(item.solicitudEliminacion)
        ).length;
        onPendingCountChange(count);
      }
    },
    [onPendingCountChange]
  );

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerDatos = useCallback(
    (silent = false) =>
      getEspecialidades(true).then((data) => {
        if (Array.isArray(data)) {
          const filtradas = data
            // Los borradores son del CMS: el Admin no los revisa.
            .filter((item) => String(item.estado || '').toUpperCase() !== 'BORRADOR')
            .map(mapItemFromBackend)
            .sort((a, b) => {
              const aPending = a.status === 'Pendiente de aprobación' || a.solicitudEliminacion ? 0 : 1;
              const bPending = b.status === 'Pendiente de aprobación' || b.solicitudEliminacion ? 0 : 1;
              if (aPending !== bPending) return aPending - bPending;
              return a.name.localeCompare(b.name);
            });
          setItems(filtradas);
          syncPendingCount(filtradas);
        } else {
          setItems([]);
          syncPendingCount([]);
        }
      }).catch((error) => {
        if (!silent) {
          console.error('Error al cargar especialidades y servicios:', error);
          toast.error('No se pudieron cargar los servicios y especialidades.');
        }
      }).finally(() => {
        if (!silent) setLoading(false);
      }),
    [syncPendingCount]
  );

  // Recarga a pedido (botón, después de revisar): muestra la carga y después trae los datos.
  const cargarDatos = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      await traerDatos(silent);
    },
    [traerDatos]
  );

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerDatos(false);

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        traerDatos(true);
      }
    }, 60000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        traerDatos(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [traerDatos]);

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es');
    return (statusFilter === 'PAPELERA' ? items.filter(estaEnPapelera) : sinPapelera(items)).filter((item) => {
      const matchesType = typeFilter === 'Todos' || item.type === typeFilter;
      const matchesStatus =
        statusFilter === 'Todos' || statusFilter === 'PAPELERA' ||
        (statusFilter === 'PENDIENTE' &&
          (item.status === 'Pendiente de aprobación' || Boolean(item.solicitudEliminacion))) ||
        (statusFilter === 'PUBLICADO' && estaPublicadoEnPortal(item)) ||
        (statusFilter === 'RECHAZADO' && ((item.status === 'Rechazado' && !item.edicionEnPapelera) || tieneEliminacionRechazada(item))) ||
        (statusFilter === 'ARCHIVADO' && item.status === 'Archivado');
      const matchesSearch =
        !normalizedSearch ||
        `${item.name} ${item.location || ''} ${item.editor || ''}`
          .toLocaleLowerCase('es')
          .includes(normalizedSearch);
      return matchesType && matchesStatus && matchesSearch;
    });
  }, [items, search, statusFilter, typeFilter]);
  const paginacion = usePaginacion(vistaPublicados(filteredItems, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA'), 10, [search, statusFilter, typeFilter]);

  const retiro = selectedItem?.status === 'Pendiente de aprobación' && ['ARCHIVADO', 'BORRADOR'].includes(selectedItem.requestedEstado);

  const closeDetails = () => {
    setSelectedItem(null);
    setIsRejecting(false);
    setRejectReason('');
  };

  const handleApprove = async () => {
    if (!selectedItem || submitting) return;
    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }
      await revisarEspecialidad(selectedItem.id, 'APROBAR', '', selectedItem.esServicio);
      // Aprobar un pedido de paso a borrador (o de archivado) retira el contenido del portal: no lo publica.
      const mensaje = selectedItem.requestedEstado === 'BORRADOR'
        ? `“${selectedItem.name}” se retiró del portal y quedó como borrador.`
        : selectedItem.requestedEstado === 'ARCHIVADO'
        ? `“${selectedItem.name}” se retiró del portal y quedó archivad${selectedItem.esServicio ? 'o' : 'a'}.`
        : `“${selectedItem.name}” fue aprobad${selectedItem.esServicio ? 'o' : 'a'} y ya está visible en el portal.`;
      toast.success(mensaje);
      setFeedback(mensaje);
      closeDetails();
      await cargarDatos(true);
    } catch (error) {
      console.error('Error al aprobar:', error);
      toast.error(mensajeDeError(error, 'Error al aprobar la información.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedItem || submitting) return;
    if (!rejectReason.trim()) {
      toast.error('Ingresá un motivo para que el Editor CMS pueda corregir la información.');
      return;
    }
    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }
      await revisarEspecialidad(selectedItem.id, 'RECHAZAR', rejectReason.trim(), selectedItem.esServicio);
      toast.success(`“${selectedItem.name}” fue rechazad${selectedItem.esServicio ? 'o' : 'a'}.`);
      // Si era la edición de algo publicado, lo publicado no cambia: se aclara para que no parezca que se retiró.
      setFeedback(
        selectedItem.visibleEnPortal
          ? `Se rechazó ${retiro ? 'el pedido de retiro' : 'la edición'} de “${selectedItem.tituloPublicado || selectedItem.name}”: la versión publicada sigue en el portal y se enviaron las correcciones al CMS.`
          : `“${selectedItem.name}” fue rechazad${selectedItem.esServicio ? 'o' : 'a'} y se enviaron las correcciones al CMS.`
      );
      closeDetails();
      await cargarDatos(true);
    } catch (error) {
      console.error('Error al rechazar:', error);
      toast.error(mensajeDeError(error, 'Error al rechazar la información.'));
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = sinPapelera(items).filter(
    (item) => item.status === 'Pendiente de aprobación' || Boolean(item.solicitudEliminacion)
  ).length;
  const publishedCount = sinPapelera(items).filter(estaPublicadoEnPortal).length;
  const rejectedCount = sinPapelera(items).filter((item) => (item.status === 'Rechazado' && !item.edicionEnPapelera) || tieneEliminacionRechazada(item)).length;
  const archivedCount = sinPapelera(items).filter((item) => item.status === 'Archivado').length;
  const papeleraCount = items.filter(estaEnPapelera).length;

  const requisitosLista = selectedItem
    ? String(selectedItem.requirements || '').split('\n').map((r) => r.trim()).filter(Boolean)
    : [];

  return (
    <div className="admin-es-page">
      <header className="admin-es-page-header admin-view-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="admin-es-overtitle">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión de Servicios y Especialidades</h1>
            <p>Evaluá las solicitudes enviadas por el equipo de redacción del CMS para decidir su aprobación o rechazo.</p>
          </div>
          <button
            type="button"
            className="admin-refresh-btn"
            onClick={() => cargarDatos(false)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </header>

      {feedback && (
        <div className="admin-es-feedback" role="status">
          <span>{feedback}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setFeedback('')}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="admin-es-summary-toolbar">
        <button
          type="button"
          className={`admin-es-reset-filter ${statusFilter === 'Todos' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'Todos'}
          onClick={() => setStatusFilter('Todos')}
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
          { clave: "ARCHIVADO", tipo: "archivado", cuenta: archivedCount },
          { clave: "PAPELERA", tipo: "papelera", cuenta: papeleraCount },
      ]}
      />

      <section className="admin-es-card" aria-labelledby="admin-es-list-title">
        <div className="admin-es-card-heading">
          <div>
            <h2 id="admin-es-list-title">Listado de Servicios y Especialidades</h2>
            <p>Área de Revisión: Aprobación y rechazo de servicios y especialidades recibidos desde el CMS</p>
          </div>
          <span className="admin-es-result-count">
            {filteredItems.length} {filteredItems.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        <div className="admin-es-toolbar">
          <label className="admin-es-search">
            <Search size={18} aria-hidden="true" />
            <span className="admin-es-visually-hidden">Buscar por nombre, ubicación o editor</span>
            <input
              type="search"
              placeholder="Buscar servicios o especialidades..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="admin-es-filter">
            <select aria-label="Tipo" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
              <option>Todos</option>
              <option>Servicio</option>
              <option>Especialidad</option>
            </select>
          </label>
        </div>

        {statusFilter === 'PAPELERA' && <AvisoPapelera soloLectura />}
<div className="admin-es-table-wrap">
          {loading ? (
            <PortalLoader message="Cargando información médica y asistencial..." />
          ) : (
            <>
            <table className="admin-es-table">
              <thead>
                <tr>
                  <th scope="col">Servicio / Especialidad</th>
                  <th scope="col">Editor / fecha</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Ubicación</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {paginacion.itemsPagina.map((item) => (
                  <tr key={`${item.esServicio ? 'srv' : 'esp'}-${item.id}`}>
                    <td data-label="Servicio / Especialidad">
                      <button
                        type="button"
                        className="admin-es-name-button"
                        onClick={() => setSelectedItem(abreVersionPublicada(item, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA') ? comoVersionPublicada(item, mapItemFromBackend) : item)}
                      >
                        <span className="admin-es-item-icon">
                          <Stethoscope size={18} />
                        </span>
                        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                          <span>{tituloEnLista(item, statusFilter === 'PUBLICADO', item.name, statusFilter === 'PAPELERA')}</span>
                          <AdminCambiosPill oculto={statusFilter === 'PUBLICADO' || edicionDescartadaFuera(item, statusFilter === 'PAPELERA')} count={item.cambios?.length} esActualizacion={item.esActualizacion} />
                          {item.editedBy && <span className="admin-es-editado-por">Editado por {item.editedBy}</span>}
                        </span>
                      </button>
                    </td>
                    <td data-label="Editor / fecha">
                      <div className="admin-es-editor-cell" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        {/* Quién la cargó y cuándo; "(Editado)" si se modificó después. */}
                        <span style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>{item.creator}</span>
                        <small style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 500 }}>
                          <CalendarDays size={13} />
                          {item.fechaAlta}
                          {item.editedBy && <MarcaEditado />}
                        </small>
                      </div>
                    </td>
                    <td data-label="Tipo"><EtiquetaTipo esServicio={item.esServicio} /></td>
                    <td data-label="Ubicación">{item.location}</td>
                    <td data-label="Estado">
                      <div className="estado-celda">
                      {item.solicitudEliminacion && statusFilter !== 'PUBLICADO' ? (
<EtiquetaEliminacion />
) : (
<>
                          <EtiquetaEstado estado={item.statusVista || item.status} texto={item.statusVista || item.status} />
                          <SiguePublicado item={item} activo={statusFilter === 'PUBLICADO'} />
<NotaPapelera item={item} />
<MotivoRechazo item={item} enPapelera={statusFilter === 'PAPELERA'} />
                          {item.solicitudEliminacion && (
                            <div style={{ marginTop: '4px' }}>
                              <EtiquetaEliminacion nota />
                            </div>
                          )}
                          {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} enPapelera={statusFilter === 'PAPELERA'} />}
                        </>
)}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredItems.length === 0 && (
                  <tr>
                    <td className="admin-es-empty" colSpan="5">
                      No se encontraron servicios o especialidades.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <Paginacion {...paginacion} etiqueta="registros" />
            </>
          )}
        </div>
      </section>

      {selectedItem && (
        <div className="admin-es-modal-overlay admin-rev-overlay admin-es-rv-overlay" onClick={closeDetails}>
          <section
            className="admin-es-modal admin-rev-modal admin-es-rv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-es-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="admin-es-rv-header">
              <h2 id="admin-es-modal-title" className="admin-es-rv-title">
                Revisión de {selectedItem.esServicio ? 'servicio' : 'especialidad'}
              </h2>
              <button type="button" className="admin-es-rv-close" aria-label="Cerrar detalle" onClick={closeDetails}>
                <X size={20} />
              </button>
            </header>

            <div className="admin-es-rv-body">
              <section className="admin-es-rv-card admin-es-rv-status">
                <span className="admin-es-rv-status-label">Estado actual</span>
                <EtiquetaEstado estado={selectedItem.status} texto={selectedItem.status} />
              </section>

              {retiro && (
                <div className="admin-rev-alert">
                  <Archive size={18} />
                  <div>
                    <strong>Solicitud de retiro:</strong> el editor del CMS pide pasar {selectedItem.esServicio ? 'este servicio publicado' : 'esta especialidad publicada'} a{' '}
                    <strong>{selectedItem.requestedEstado === 'BORRADOR' ? 'Borrador' : 'Archivado'}</strong>. Si aprobás el pedido, deja de verse en el portal.
                  </div>
                </div>
              )}

              <AvisoVersionPublicada item={selectedItem} />
              {/* Un retiro sin cambios de contenido no tiene nada para comparar. */}
              {!(retiro && !selectedItem.cambios?.length) && (
                <AdminCambiosResaltados
                  cambios={selectedItem.cambios}
                  esActualizacion={selectedItem.esActualizacion}
                />
              )}

              {/* Vista previa: la tarjeta y la ficha con los mismos componentes que el portal (EspecialidadesPage). */}
              <section className="admin-rev-portal-preview" aria-label="Vista previa en el portal">
                <span className="admin-rev-portal-preview-label">{retiro ? 'Lo que se va a retirar del portal' : 'Así se verá en el portal'}</span>
                <VistaPortalEspecialidad
                  item={{
                    nombre: selectedItem.name,
                    esServicio: selectedItem.esServicio,
                    descripcion: selectedItem.description,
                    ubicacion: selectedItem.location === 'Sin ubicación asignada' ? '' : selectedItem.location,
                    horarios: selectedItem.hours,
                    requisitos: requisitosLista,
                    informacionDerivacion: selectedItem.referral,
                  }}
                />
              </section>

              <section className="admin-es-rv-card">
                <h3 className="admin-es-rv-name-label">Nombre</h3>
                <p className="admin-es-rv-name">{selectedItem.name}</p>
              </section>

              <section className="admin-es-rv-card">
                <h3 className="admin-es-rv-field-label">Descripción</h3>
                <p className="admin-es-rv-field-text">{selectedItem.description || 'Sin descripción cargada.'}</p>
              </section>

              <div className="admin-es-rv-grid">
                <section className="admin-es-rv-card">
                  <h3 className="admin-es-rv-field-label">Horarios</h3>
                  <p className="admin-es-rv-field-text">{selectedItem.hours || 'Sin información cargada.'}</p>
                </section>
                <section className="admin-es-rv-card">
                  <h3 className="admin-es-rv-field-label">Ubicación</h3>
                  <p className="admin-es-rv-field-text">{selectedItem.location || 'Sin información cargada.'}</p>
                </section>
              </div>

              <div>
                <section className="admin-es-rv-card">
                  <h3 className="admin-es-rv-field-label">Requisitos</h3>
                  {requisitosLista.length > 0 ? (
                    <ul className="admin-es-rv-list">
                      {requisitosLista.map((req, index) => (
                        <li key={`${index}-${req.slice(0, 20)}`}>{req}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="admin-es-rv-field-text">Sin información cargada.</p>
                  )}
                </section>
              </div>

              <section className="admin-es-rv-card">
                <h3 className="admin-es-rv-field-label">Información de derivación</h3>
                <p className="admin-es-rv-field-text is-muted">{selectedItem.referral || 'Sin información cargada.'}</p>
              </section>

              <section className="admin-es-rv-audit">
                <div>
                  Enviado por <strong>{selectedItem.editor}</strong>
                </div>
                <div>
                  Última modificación: <strong>{selectedItem.updatedAt}</strong>
                </div>
              </section>

              {selectedItem.rejectionReason && (
                <div className="admin-rev-note">
                  <strong>Motivo del rechazo</strong>
                  <p>{selectedItem.rejectionReason}</p>
                </div>
              )}

              {isRejecting && (
                <label className="admin-rev-field">
                  <span>Motivo del rechazo <b>(requerido)</b></span>
                  <textarea
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    placeholder="Indicá qué debe corregir el Editor CMS..."
                    rows="3"
                    autoFocus
                  />
                </label>
              )}

              <AvisoEliminacionRechazada item={selectedItem} />
            </div>
            {/* Fijo debajo del cuerpo, como el pie: las acciones se ven sin desplazarse. */}
            {selectedItem.solicitudEliminacion && (
              <div className="admin-rev-solicitud">
                <SolicitudEliminacionAcciones
                  solicitud={selectedItem.solicitudEliminacion}
                  entidad={selectedItem.esServicio ? 'servicio' : 'especialidad'}
                  id={selectedItem.id}
                  titulo={selectedItem.name}
                  onResuelto={async () => {
                    closeDetails();
                    await cargarDatos(true);
                  }}
                />
              </div>
            )}

            <footer className="admin-es-rv-footer">
              {selectedItem.status === 'Pendiente de aprobación' && !isRejecting && (
                <>
                  <button
                    type="button"
                    className="admin-es-rv-btn is-danger"
                    onClick={() => setIsRejecting(true)}
                    disabled={submitting}
                  >
                    <XCircle size={16} /> Rechazar
                  </button>
                  <button
                    type="button"
                    className="admin-es-rv-btn is-primary"
                    onClick={handleApprove}
                    disabled={submitting}
                  >
                    {selectedItem.requestedEstado === 'ARCHIVADO' ? (
                      <>
                        <Archive size={16} /> Aprobar archivado
                      </>
                    ) : (
                      <>
                        <Check size={16} strokeWidth={2.5} /> {selectedItem.requestedEstado === 'BORRADOR' ? 'Aprobar retiro' : 'Aprobar'}
                      </>
                    )}
                  </button>
                </>
              )}
              {isRejecting && (
                <>
                  <button
                    type="button"
                    className="admin-es-rv-btn is-secondary"
                    onClick={() => setIsRejecting(false)}
                    disabled={submitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="admin-es-rv-btn is-danger"
                    onClick={handleReject}
                    disabled={submitting}
                  >
                    Confirmar rechazo
                  </button>
                </>
              )}
              {selectedItem.status !== 'Pendiente de aprobación' && !isRejecting && (
                <button
                  type="button"
                  className="admin-es-rv-btn is-secondary"
                  onClick={closeDetails}
                >
                  Cerrar
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminEspecialidadesServiciosView;
