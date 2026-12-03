import MarcaEditado from "../../components/ui/MarcaEditado";
import DefaultNewsImage from "../../components/ui/DefaultNewsImage";
import { NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import PortalLoader from "../../components/ui/PortalLoader";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import { EtiquetaModalidad } from "../../components/ui/EtiquetaCategoria";
import SolicitudEliminacionAcciones, { EtiquetaEliminacion, EtiquetaEliminacionRechazada, AvisoEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import SiguePublicado from "../../components/cms/SiguePublicado";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import VistaPortalCapacitacion from "../../components/ui/VistaPortalCapacitacion";
import { estaPublicadoEnPortal, tituloEnLista, vistaPublicados, abreVersionPublicada, comoVersionPublicada, sinPapelera, tieneEliminacionRechazada, estaEnPapelera, edicionDescartadaFuera } from "../../utils/publicacion.js";
import { AdminCambiosPill, AdminCambiosResaltados } from '../../components/admin/AdminCambiosResaltados.jsx';
import { mensajeDeError } from "../../utils/mensajeDeError";
import { sanitizeUrl } from '../../utils/sanitizeUrl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, CalendarDays, Check, ExternalLink, RefreshCw, Search, X, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';

import { getCapacitaciones, revisarCapacitacion } from '../../api/capacitaciones.api';
import '../../styles/components/admin/AdminRevisionModal.css';
// Misma lista y misma ventana de revisión que Especialidades: se comparten sus estilos (admin-es-*).
import '../../styles/pages/admin/AdminEspecialidadesServiciosView.css';
import '../../styles/pages/admin/AdminCapacitacionesView.css';

const ESTADOS = {
  PENDIENTE_APROBACION: 'Pendiente de aprobación',
  APROBADO: 'Publicado',
  PUBLICADO: 'Publicado',
  RECHAZADO: 'Rechazado',
  ARCHIVADO: 'Archivado',
};
const textoEstado = (estado) => ESTADOS[estado] || estado || 'Sin estado';

const esperaDecision = (item) => item.estado === 'PENDIENTE_APROBACION' || Boolean(item.solicitudEliminacion);
const estaRechazada = (item) => (item.estado === 'RECHAZADO' && !item.edicionEnPapelera) || tieneEliminacionRechazada(item);

// Fecha "aaaa-mm-dd" (o ISO) a dd/mm/aaaa, como en los demás módulos.
const fechaCorta = (valor) => {
  const partes = String(valor || '').slice(0, 10).split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : '';
};

const periodo = ({ fechaInicio, fechaFin }) => {
  const desde = fechaCorta(fechaInicio);
  const hasta = fechaCorta(fechaFin);
  if (!desde) return hasta ? `Hasta el ${hasta}` : 'Fecha a confirmar';
  return hasta && hasta !== desde ? `${desde} al ${hasta}` : desde;
};

const Dato = ({ titulo, children }) => (
  <section className="admin-es-rv-card">
    <h3 className="admin-es-rv-field-label">{titulo}</h3>
    <div className="admin-es-rv-field-text admin-cap-dato">{children}</div>
  </section>
);

const Enlace = ({ url, children }) => {
  const segura = sanitizeUrl(url);
  return segura ? (
    <a href={segura} target="_blank" rel="noopener noreferrer">
      {children} <ExternalLink size={13} aria-hidden="true" />
    </a>
  ) : (
    children
  );
};

const AdminCapacitacionesView = ({ onPendingCountChange } = {}) => {
  const [capacitaciones, setCapacitaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerCapacitaciones = useCallback(
    () =>
      getCapacitaciones()
        .then((data) => {
          // Los borradores son del CMS: el Admin no los revisa. Primero lo que espera una decisión.
          const lista = (Array.isArray(data) ? data : []).filter((item) => item.estado !== 'BORRADOR');
          lista.sort((a, b) => Number(esperaDecision(b)) - Number(esperaDecision(a)));
          setCapacitaciones(lista);
          if (typeof onPendingCountChange === 'function') onPendingCountChange(sinPapelera(lista).filter(esperaDecision).length);
        })
        .catch((error) => {
          console.error('Error al cargar capacitaciones para revisión:', error);
          toast.error('No se pudieron cargar las capacitaciones.');
        })
        .finally(() => setLoading(false)),
    [onPendingCountChange],
  );

  // Recarga a pedido: muestra la carga y después trae los datos.
  const cargarCapacitaciones = async () => {
    setLoading(true);
    await traerCapacitaciones();
  };

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerCapacitaciones();
  }, [traerCapacitaciones]);

  const enPapelera = statusFilter === 'PAPELERA';
  const enPublicadas = statusFilter === 'PUBLICADO';

  const filtradas = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es');
    return (enPapelera ? capacitaciones.filter(estaEnPapelera) : sinPapelera(capacitaciones)).filter((item) => {
      const coincideEstado =
        statusFilter === 'TODOS' ||
        enPapelera ||
        (statusFilter === 'PENDIENTE_APROBACION' && esperaDecision(item)) ||
        (enPublicadas && estaPublicadoEnPortal(item)) ||
        (statusFilter === 'RECHAZADO' && estaRechazada(item)) ||
        (statusFilter === 'ARCHIVADO' && item.estado === 'ARCHIVADO');
      const contenido = [item.titulo, item.descripcion, item.contenido, item.modalidad, item.ubicacion, item.disertantes, item.creator]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es');
      return coincideEstado && (!query || contenido.includes(query));
    });
  }, [capacitaciones, search, statusFilter, enPapelera, enPublicadas]);
  const paginacion = usePaginacion(vistaPublicados(filtradas, enPublicadas, enPapelera), 10, [search, statusFilter]);

  const fueraDePapelera = sinPapelera(capacitaciones);

  const closeDetails = () => {
    setSelectedItem(null);
    setIsRejecting(false);
    setRejectReason('');
  };

  const revisar = async (decision) => {
    if (!selectedItem || submitting) return;
    const motivo = rejectReason.trim();
    if (decision === 'RECHAZAR' && !motivo) {
      toast.error('Ingresá un motivo para que el Editor CMS pueda corregir la información.');
      return;
    }
    setSubmitting(true);
    try {
      const respuesta = await revisarCapacitacion(selectedItem.id, decision, motivo);
      const estado = respuesta?.data?.estado;
      const titulo = selectedItem.titulo;
      // Aprobar un pedido de archivado (o de paso a borrador) retira el contenido del portal: no lo publica.
      const mensaje =
        decision === 'RECHAZAR'
          ? selectedItem.visibleEnPortal
            ? `Se rechazó ${retiro ? 'el pedido de retiro' : 'la edición'} de “${selectedItem.tituloPublicado || titulo}”: la versión publicada sigue en el portal y se enviaron las correcciones al CMS.`
            : `“${titulo}” fue rechazada y se enviaron las correcciones al CMS.`
          : estado === 'ARCHIVADO'
          ? `“${titulo}” se retiró del portal y quedó archivada.`
          : estado === 'BORRADOR'
          ? `“${titulo}” se retiró del portal y quedó como borrador.`
          : `“${titulo}” fue aprobada y ya está visible en el portal.`;
      toast.success(decision === 'RECHAZAR' ? `“${titulo}” fue rechazada.` : mensaje);
      setFeedback(mensaje);
      closeDetails();
      await traerCapacitaciones();
    } catch (error) {
      console.error('Error al revisar la capacitación:', error);
      toast.error(mensajeDeError(error, 'No se pudo actualizar la capacitación.'));
    } finally {
      setSubmitting(false);
    }
  };

  const pendiente = selectedItem?.estado === 'PENDIENTE_APROBACION';
  const retiro = pendiente && ['ARCHIVADO', 'BORRADOR'].includes(selectedItem.requestedEstado);
  const motivoRechazo = selectedItem?.estado === 'RECHAZADO' ? selectedItem.motivoRechazo : '';

  return (
    <div className="admin-es-page">
      <header className="admin-es-page-header admin-view-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="admin-es-overtitle">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Gestión de Capacitaciones Públicas</h1>
            <p>Revisá los contenidos y recursos antes de aprobarlos para su publicación en el portal.</p>
          </div>
          <button type="button" className="admin-refresh-btn" onClick={cargarCapacitaciones} disabled={loading}>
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
          className={`admin-es-reset-filter ${statusFilter === 'TODOS' ? 'is-active' : ''}`}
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
          { clave: "PENDIENTE_APROBACION", tipo: "pendiente", cuenta: fueraDePapelera.filter(esperaDecision).length },
          { clave: "PUBLICADO", tipo: "publicado", cuenta: fueraDePapelera.filter(estaPublicadoEnPortal).length },
          { clave: "RECHAZADO", tipo: "rechazado", cuenta: fueraDePapelera.filter(estaRechazada).length },
          { clave: "ARCHIVADO", tipo: "archivado", cuenta: fueraDePapelera.filter((item) => item.estado === 'ARCHIVADO').length },
          { clave: "PAPELERA", tipo: "papelera", cuenta: capacitaciones.filter(estaEnPapelera).length },
        ]}
      />

      <section className="admin-es-card" aria-labelledby="admin-cap-list-title">
        <div className="admin-es-card-heading">
          <div>
            <h2 id="admin-cap-list-title">Listado de Capacitaciones</h2>
            <p>Área de Revisión: Aprobación y rechazo de capacitaciones recibidas desde el CMS</p>
          </div>
          <span className="admin-es-result-count">
            {filtradas.length} {filtradas.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        <div className="admin-es-toolbar">
          <label className="admin-es-search">
            <Search size={18} aria-hidden="true" />
            <span className="admin-es-visually-hidden">Buscar capacitaciones</span>
            <input
              type="search"
              placeholder="Buscar por título, contenido o disertante..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        {enPapelera && <AvisoPapelera soloLectura />}
        <div className="admin-es-table-wrap">
          {loading ? (
            <PortalLoader message="Cargando capacitaciones..." />
          ) : (
            <>
              <table className="admin-es-table">
                <thead>
                  <tr>
                    <th scope="col">Capacitación</th>
                    <th scope="col">Editor / fecha</th>
                    <th scope="col">Modalidad</th>
                    <th scope="col">Fecha y lugar</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {paginacion.itemsPagina.map((item) => (
                    <tr key={item.id}>
                      <td data-label="Capacitación">
                        <button
                          type="button"
                          className="admin-es-name-button"
                          onClick={() => setSelectedItem(abreVersionPublicada(item, enPublicadas, enPapelera) ? comoVersionPublicada(item) : item)}
                        >
                          <span className="admin-cap-miniatura">
                            {sanitizeUrl(item.bannerUrl) ? (
                              <img src={sanitizeUrl(item.bannerUrl)} alt="" loading="lazy" />
                            ) : (
                              <DefaultNewsImage alt="" compact />
                            )}
                          </span>
                          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                            <span>{tituloEnLista(item, enPublicadas, item.titulo, enPapelera)}</span>
                            <AdminCambiosPill
                              oculto={enPublicadas || edicionDescartadaFuera(item, enPapelera)}
                              count={item.cambios?.length}
                              esActualizacion={item.esActualizacion}
                            />
                            {item.editedBy && <span className="admin-es-editado-por">Editado por {item.editedBy}</span>}
                          </span>
                        </button>
                      </td>
                      <td data-label="Editor / fecha">
                        <div className="admin-es-editor-cell" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {/* Quién la cargó y cuándo; "Editado" si se modificó después. */}
                          <span style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>{item.creator}</span>
                          <small style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 500 }}>
                            <CalendarDays size={13} />
                            {fechaCorta(item.createdAt) || 'Sin fecha'}
                            {item.editedBy && <MarcaEditado />}
                          </small>
                        </div>
                      </td>
                      <td data-label="Modalidad"><EtiquetaModalidad modalidad={item.modalidad} /></td>
                      <td data-label="Fecha y lugar">
                        {periodo(item)}
                        <br />
                        <small>{item.ubicacion || 'Lugar a confirmar'}</small>
                      </td>
                      <td data-label="Estado">
                        <div className="estado-celda">
                          {item.solicitudEliminacion && !enPublicadas ? (
                            <EtiquetaEliminacion />
                          ) : (
                            <>
                              <EtiquetaEstado estado={item.estadoVista || item.estado} texto={textoEstado(item.estadoVista || item.estado)} />
                              <SiguePublicado item={item} activo={enPublicadas} />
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
                  ))}
                  {filtradas.length === 0 && (
                    <tr>
                      <td className="admin-es-empty" colSpan="5">No se encontraron capacitaciones.</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <Paginacion {...paginacion} etiqueta="capacitaciones" />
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
            aria-labelledby="admin-cap-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="admin-es-rv-header">
              <h2 id="admin-cap-modal-title" className="admin-es-rv-title">Revisión de capacitación</h2>
              <button type="button" className="admin-es-rv-close" aria-label="Cerrar detalle" onClick={closeDetails}>
                <X size={20} />
              </button>
            </header>

            <div className="admin-es-rv-body">
              <section className="admin-es-rv-card admin-es-rv-status">
                <span className="admin-es-rv-status-label">Estado actual</span>
                <EtiquetaEstado estado={selectedItem.estado} texto={textoEstado(selectedItem.estado)} />
              </section>

              {retiro && (
                <div className="admin-rev-alert">
                  <Archive size={18} />
                  <div>
                    <strong>Solicitud de retiro:</strong> el editor del CMS pide pasar esta capacitación publicada a{' '}
                    <strong>{selectedItem.requestedEstado === 'BORRADOR' ? 'Borrador' : 'Archivado'}</strong>. Si la aprobás, deja de verse en el portal.
                  </div>
                </div>
              )}

              <AvisoVersionPublicada item={selectedItem} />
              {/* Un retiro sin cambios de contenido no tiene nada para comparar. */}
              {!(retiro && !selectedItem.cambios?.length) && (
                <AdminCambiosResaltados cambios={selectedItem.cambios} esActualizacion={selectedItem.esActualizacion} />
              )}

              {/* Vista previa: la tarjeta y la ficha con los mismos componentes que el portal (CapacitacionPage). */}
              <section className="admin-rev-portal-preview" aria-label="Vista previa en el portal">
                <span className="admin-rev-portal-preview-label">{retiro ? 'Lo que se va a retirar del portal' : 'Así se verá en el portal'}</span>
                <VistaPortalCapacitacion item={selectedItem} />
              </section>

              <div className="admin-es-rv-grid">
                <Dato titulo="Fecha">{periodo(selectedItem)}</Dato>
                <Dato titulo="Horario">{selectedItem.horario ? `${selectedItem.horario} hs` : 'A confirmar'}</Dato>
                <Dato titulo="Modalidad">{selectedItem.modalidad}</Dato>
                <Dato titulo="Lugar / plataforma">{selectedItem.ubicacion || 'A confirmar'}</Dato>
              </div>
              <Dato titulo="Disertantes">{selectedItem.disertantes || 'Sin información cargada.'}</Dato>
              <Dato titulo="Material didáctico">
                {selectedItem.archivoUrl ? (
                  <Enlace url={selectedItem.archivoUrl}>
                    {selectedItem.archivoNombre || 'Abrir archivo'}
                    {selectedItem.archivoTamano ? ` (${selectedItem.archivoTamano})` : ''}
                  </Enlace>
                ) : (
                  'No se adjuntó material.'
                )}
              </Dato>
              {selectedItem.videoUrl && selectedItem.archivoTipo !== 'video' && (
                <Dato titulo="Enlace de video">
                  <Enlace url={selectedItem.videoUrl}>{selectedItem.videoUrl}</Enlace>
                </Dato>
              )}

              <section className="admin-es-rv-audit">
                <div>
                  Enviado por <strong>{selectedItem.editor || selectedItem.editedBy || selectedItem.creator}</strong>
                </div>
                <div>
                  Última modificación: <strong>{fechaCorta(selectedItem.updatedAt) || 'Sin fecha'}</strong>
                </div>
              </section>

              {motivoRechazo && (
                <div className="admin-rev-note">
                  <strong>Motivo del rechazo</strong>
                  <p>{motivoRechazo}</p>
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
                    maxLength="1000"
                    autoFocus
                  />
                </label>
              )}

              <AvisoEliminacionRechazada item={selectedItem} pestana={statusFilter} />
            </div>

            {/* Fijo debajo del cuerpo, como el pie: las acciones se ven sin desplazarse. */}
            {selectedItem.solicitudEliminacion && (
              <div className="admin-rev-solicitud">
                <SolicitudEliminacionAcciones
                  solicitud={selectedItem.solicitudEliminacion}
                  entidad="capacitacion"
                  id={selectedItem.id}
                  titulo={selectedItem.titulo}
                  onResuelto={async () => {
                    closeDetails();
                    await traerCapacitaciones();
                  }}
                />
              </div>
            )}

            <footer className="admin-es-rv-footer">
              {isRejecting ? (
                <>
                  <button type="button" className="admin-es-rv-btn is-secondary" onClick={() => setIsRejecting(false)} disabled={submitting}>
                    Cancelar
                  </button>
                  <button type="button" className="admin-es-rv-btn is-danger" onClick={() => revisar('RECHAZAR')} disabled={submitting}>
                    Confirmar rechazo
                  </button>
                </>
              ) : pendiente ? (
                <>
                  <button type="button" className="admin-es-rv-btn is-danger" onClick={() => setIsRejecting(true)} disabled={submitting}>
                    <XCircle size={16} /> Rechazar
                  </button>
                  <button type="button" className="admin-es-rv-btn is-primary" onClick={() => revisar('APROBAR')} disabled={submitting}>
                    {retiro ? <Archive size={16} /> : <Check size={16} strokeWidth={2.5} />}
                    {selectedItem.requestedEstado === 'ARCHIVADO' ? 'Aprobar archivado' : retiro ? 'Aprobar retiro' : 'Aprobar'}
                  </button>
                </>
              ) : (
                <button type="button" className="admin-es-rv-btn is-secondary" onClick={closeDetails}>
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

export default AdminCapacitacionesView;
