import { textoDeEstadoConPedido } from "../../components/ui/estados.js";
import { fechaCorta } from "../../utils/fechas.js";
import Paginacion from "../../components/ui/Paginacion";
import { usePaginacion } from "../../hooks/usePaginacion";
import MarcaEditado from "../../components/ui/MarcaEditado";
import { NotaPapelera, AvisoPapelera } from "../../components/cms/Papelera";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import EtiquetaCategoria from "../../components/ui/EtiquetaCategoria";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import PortalLoader from "../../components/ui/PortalLoader";
import '../../styles/components/admin/AdminRevisionModal.css';
import SolicitudEliminacionAcciones, { EtiquetaEliminacion, EtiquetaEliminacionRechazada, AvisoEliminacionRechazada } from "../../components/admin/SolicitudEliminacionAcciones";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import SiguePublicado from "../../components/cms/SiguePublicado";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import { estaPublicadoEnPortal, tituloEnLista, vistaPublicados, abreVersionPublicada, comoVersionPublicada, sinPapelera, tieneEliminacionRechazada, estaEnPapelera, soloLoPublicado, pideRetiro } from "../../utils/publicacion.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  FileText,
  RefreshCw,
  Search,
  X,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import keycloak from '../../config/keycloak';
import { getDocumentos, revisarDocumento } from '../../api/documentos.api.js';
import { sanitizeUrl } from '../../utils/sanitizeUrl.js';
import { AdminCambiosPill, AdminCambiosResaltados } from '../../components/admin/AdminCambiosResaltados.jsx';
import '../../styles/pages/admin/AdminDocumentacionView.css';
import { CATEGORIAS_DOCUMENTOS } from '../../utils/categoriasDocumentos.js';

const statusLabels = {
  PENDIENTE: 'Pendiente de aprobación',
  APROBADO: 'Aprobado',
  PUBLICADO: 'Publicado',
  RECHAZADO: 'Rechazado',
  BORRADOR: 'Borrador',
};

const mapDocumentFromBackend = (doc) => {
  const estadoUpper = (doc.estado || 'PENDIENTE_APROBACION').toUpperCase();

  let statusKey = 'PENDIENTE';
  if (estadoUpper === 'PUBLICADO') statusKey = 'PUBLICADO';
  else if (estadoUpper === 'APROBADO') statusKey = 'APROBADO';
  else if (estadoUpper === 'RECHAZADO') statusKey = 'RECHAZADO';
  else if (estadoUpper === 'BORRADOR') statusKey = 'BORRADOR';

  const fechaFormateada = fechaCorta(doc.createdAt) || 'Reciente';

  return {
    id: doc.id?.toString() || '',
    title: doc.title || doc.titulo || 'Sin título',
    solicitudEliminacion: doc.solicitudEliminacion || null,
    enPapelera: Boolean(doc.enPapelera),
    avisoEnPapelera: Boolean(doc.avisoEnPapelera),
    edicionEnPapelera: Boolean(doc.edicionEnPapelera),
    eliminacionRechazada: doc.eliminacionRechazada || null,
    papeleraDesde: doc.papeleraDesde || null,
    papeleraVenceEl: doc.papeleraVenceEl || null,
    description: doc.description || doc.descripcion || '',
    category: doc.category || doc.categoria || 'Información institucional',
    fileName: doc.fileName || doc.nombreArchivo || 'documento.pdf',
    fileType: (doc.fileType || 'PDF').toUpperCase(),
    fileSize: doc.fileSize || '',
    fileUrl: doc.fileUrl || '',
    creator: doc.creator || doc.editor || 'Editor CMS',
    editedBy: doc.editedBy || null,
    createdAt: fechaFormateada,
    updatedAt: fechaCorta(doc.updatedAt) || fechaFormateada,
    // Igual que en Noticias: la fecha de la lista es la de creación, con "(Editado)" si se modificó después.
    editado: Boolean(doc.createdAt && doc.updatedAt && new Date(doc.updatedAt) - new Date(doc.createdAt) > 5000),
    status: statusKey,
    estado: estadoUpper,
    rejectionReason: doc.rejectionReason || '',
    previewText: doc.description || 'Documento institucional para revisión y evaluación.',
    cambios: Array.isArray(doc.cambios) ? doc.cambios : [],
    esActualizacion: Boolean(doc.esActualizacion),
    requestedEstado: doc.requestedEstado || null,
    visibleEnPortal: Boolean(doc.visibleEnPortal),
    tituloPublicado: doc.tituloPublicado || null,
    versionPublicada: doc.versionPublicada || null,
  };
};

const AdminDocumentacionView = ({ onPendingCountChange }) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [verPublicada, setVerPublicada] = useState(false);
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [categoryFilter, setCategoryFilter] = useState('TODOS');
  const [search, setSearch] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const syncPendingCount = useCallback(
    (list) => {
      if (typeof onPendingCountChange === 'function') {
        const count = list.filter((doc) => doc.status === 'PENDIENTE' || Boolean(doc.solicitudEliminacion)).length;
        onPendingCountChange(count);
      }
    },
    [onPendingCountChange]
  );

  // Trae los datos y aplica el resultado al responder la API, así se puede llamar desde un efecto.
  const traerDocumentos = useCallback(
    (silent = false) =>
      getDocumentos(true).then((data) => {
        if (Array.isArray(data)) {
          const mapeados = data
            .filter((doc) => (doc.estado || '').toUpperCase() !== 'BORRADOR')
            .map(mapDocumentFromBackend)
            .sort((a, b) => {
              const aPending = a.status === 'PENDIENTE' || a.solicitudEliminacion ? 0 : 1;
              const bPending = b.status === 'PENDIENTE' || b.solicitudEliminacion ? 0 : 1;
              if (aPending !== bPending) return aPending - bPending;
              return a.title.localeCompare(b.title);
            });

          setDocuments(mapeados);
          syncPendingCount(mapeados);
        } else {
          setDocuments([]);
          syncPendingCount([]);
        }
      }).catch((error) => {
        if (!silent) {
          console.error('Error al cargar documentos en el panel de administración:', error);
          toast.error('No se pudieron cargar los documentos para revisión.');
        }
      }).finally(() => {
        if (!silent) setLoading(false);
      }),
    [syncPendingCount]
  );

  // Recarga a pedido (botón, después de revisar): muestra la carga y después trae los datos.
  const cargarDocumentos = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      await traerDocumentos(silent);
    },
    [traerDocumentos]
  );

  useEffect(() => {
    // "loading" ya empieza en true: la primera carga no necesita marcarlo.
    traerDocumentos(false);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        traerDocumentos(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [traerDocumentos]);

  // Las mismas categorías que ofrece el CMS (y alguna vieja que tenga un documento, para poder filtrarla igual).
  const categories = useMemo(() => {
    const set = new Set(CATEGORIAS_DOCUMENTOS);
    documents.forEach((d) => {
      if (d.category) set.add(d.category);
    });
    return Array.from(set);
  }, [documents]);

  const selectedDocument = useMemo(() => {
    const base = documents.find((doc) => doc.id === selectedId) || null;
    return base && verPublicada && base.versionPublicada ? comoVersionPublicada(base, mapDocumentFromBackend) : base;
  }, [documents, selectedId, verPublicada]);

  const isPdf = useMemo(() => {
    if (!selectedDocument) return false;
    const name = (selectedDocument.fileName || '').toLowerCase();
    const type = (selectedDocument.fileType || '').toLowerCase();
    const url = (selectedDocument.fileUrl || '').toLowerCase();
    return name.endsWith('.pdf') || type === 'pdf' || url.includes('.pdf');
  }, [selectedDocument]);

  const safeFileUrl = useMemo(() => {
    if (!selectedDocument?.fileUrl) return '';
    return sanitizeUrl(selectedDocument.fileUrl, '', { allowBlob: true });
  }, [selectedDocument]);

  const filteredDocuments = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es');

    return (statusFilter === 'PAPELERA' ? documents.filter(estaEnPapelera) : sinPapelera(documents)).filter((doc) => {
      let matchesStatus = true;
      if (statusFilter === 'PENDIENTE') matchesStatus = doc.status === 'PENDIENTE' || Boolean(doc.solicitudEliminacion);
      else if (statusFilter === 'PUBLICADO') matchesStatus = estaPublicadoEnPortal(doc) || doc.status === 'APROBADO';
      else if (statusFilter === 'RECHAZADO') matchesStatus = (doc.status === 'RECHAZADO' && !soloLoPublicado(doc)) || tieneEliminacionRechazada(doc);

      const matchesCategory =
        categoryFilter === 'TODOS' || doc.category === categoryFilter;

      const searchableText = [
        doc.title,
        doc.description,
        doc.category,
        doc.fileName,
        doc.creator,
      ]
        .join(' ')
        .toLocaleLowerCase('es');

      return (
        matchesStatus &&
        matchesCategory &&
        (!normalizedSearch || searchableText.includes(normalizedSearch))
      );
    });
  }, [categoryFilter, documents, search, statusFilter]);

  const pendingCount = useMemo(
    () => sinPapelera(documents).filter((doc) => doc.status === 'PENDIENTE' || Boolean(doc.solicitudEliminacion)).length,
    [documents]
  );
  const publishedCount = useMemo(
    () => sinPapelera(documents).filter((doc) => estaPublicadoEnPortal(doc) || doc.status === 'APROBADO').length,
    [documents]
  );
  const rejectedCount = useMemo(
    () => sinPapelera(documents).filter((doc) => (doc.status === 'RECHAZADO' && !soloLoPublicado(doc)) || tieneEliminacionRechazada(doc)).length,
    [documents]
  );
  const papeleraCount = useMemo(() => documents.filter(estaEnPapelera).length, [documents]);

  const closeDetails = () => {
    setSelectedId(null);
    setVerPublicada(false);
    setIsRejecting(false);
    setRejectReason('');
  };

  const retiro = pideRetiro(selectedDocument);

  const paginacion = usePaginacion(
    vistaPublicados(filteredDocuments, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA'),
    10,
    [statusFilter, search, categoryFilter]
  );

  const handleApprove = async () => {
    if (!selectedDocument || selectedDocument.status !== 'PENDIENTE' || submitting) return;

    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }

      await revisarDocumento(selectedDocument.id, 'APROBAR');

      // Aprobar un pedido de paso a borrador retira el documento del portal (no lo publica).
      if (selectedDocument.requestedEstado === 'BORRADOR') {
        toast.success(`“${selectedDocument.title}” se retiró del portal y quedó como borrador.`, { duration: 6000 });
      } else {
        toast.success(`“${selectedDocument.title}” fue aprobado y ya está visible en el portal.`, { duration: 6000 });
      }
      closeDetails();
      await cargarDocumentos(true);
    } catch (error) {
      console.error('Error al aprobar documento:', error);
      toast.error(mensajeDeError(error, 'Error al aprobar el documento.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedDocument || selectedDocument.status !== 'PENDIENTE' || submitting) return;
    const reason = rejectReason.trim();
    if (!reason) {
      toast.error('Ingresá un motivo para que el Editor CMS pueda corregir el documento.');
      return;
    }

    try {
      setSubmitting(true);
      if (keycloak.authenticated) {
        await keycloak.updateToken(30).catch(() => {});
      }

      await revisarDocumento(selectedDocument.id, 'RECHAZAR', reason);

      // Si era la edición de algo publicado, lo publicado no cambia: se aclara para que no parezca que se retiró.
      toast.success(
        selectedDocument.visibleEnPortal
          ? `Se rechazó ${retiro ? 'el pedido de retiro' : 'la edición'} de “${selectedDocument.tituloPublicado || selectedDocument.title}”: la versión publicada sigue en el portal y se enviaron las correcciones al CMS.`
          : `“${selectedDocument.title}” fue rechazado y se enviaron las correcciones al CMS.`,
        { duration: 6000 }
      );
      closeDetails();
      await cargarDocumentos(true);
    } catch (error) {
      console.error('Error al rechazar documento:', error);
      toast.error(mensajeDeError(error, 'Error al rechazar el documento.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-doc-page">
      <header className="admin-doc-header admin-view-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span className="admin-doc-overtitle">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión de Documentación</h1>
            <p>Consultá y evaluá los documentos públicos enviados por el CMS para su aprobación.</p>
          </div>
          <button
            type="button"
            className="admin-doc-button admin-rev-button is-secondary"
            onClick={() => cargarDocumentos(false)}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', alignSelf: 'center' }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>
      </header>

      <div className="admin-doc-summary-toolbar">
        <button
          type="button"
          className={`admin-doc-reset-filter ${statusFilter === 'TODOS' ? 'is-active' : ''}`}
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

      <section className="admin-doc-card" aria-labelledby="admin-doc-list-title">
        <div className="admin-doc-card-heading">
          <div>
            <h2 id="admin-doc-list-title">Listado de documentos</h2>
            <p>Área de revisión: aprobación y rechazo de documentos recibidos desde el CMS</p>
          </div>
          <span className="admin-doc-result-count">
            {filteredDocuments.length} {filteredDocuments.length === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>

        <div className="admin-doc-toolbar">
          <label className="admin-doc-search">
            <Search size={18} aria-hidden="true" />
            <span className="admin-doc-visually-hidden">Buscar documentos</span>
            <input
              type="search"
              placeholder="Buscar por título, categoría, archivo o creador..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="admin-doc-filter">
            <select aria-label="Categoría" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="TODOS">Todas</option>
              {categories.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </label>
        </div>

        {statusFilter === 'PAPELERA' && <AvisoPapelera soloLectura />}
<div className="admin-doc-table-wrap">
          {loading ? (
            <PortalLoader message="Cargando documentos para revisión..." />
          ) : (
            <>
            <table className="admin-doc-table">
              <thead>
                <tr>
                  <th scope="col">Documento / archivo</th>
                  <th scope="col">Editor / fecha</th>
                  <th scope="col">Categoría / tipo</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {paginacion.itemsPagina.map((doc) => (
                  <tr key={doc.id}>
                    <td data-label="Documento / archivo">
                      <div className="admin-doc-title-cell">
                        <span className={`admin-doc-file-icon is-${doc.fileType.toLowerCase()}`}>
                          <FileText size={18} />
                        </span>
                        <span>
                          <button
                            type="button"
                            className="admin-doc-title-button"
                            onClick={() => {
                              setSelectedId(doc.id);
                              setVerPublicada(abreVersionPublicada(doc, statusFilter === 'PUBLICADO', statusFilter === 'PAPELERA'));
                            }}
                          >
                            {tituloEnLista(doc, statusFilter === 'PUBLICADO', doc.title, statusFilter === 'PAPELERA')}
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
                            <small>{doc.fileName}</small>
                            <AdminCambiosPill oculto={statusFilter === 'PUBLICADO' || soloLoPublicado(doc, statusFilter === 'PAPELERA') || (pideRetiro(doc) && !doc.cambios?.length)} count={doc.cambios?.length} esActualizacion={doc.esActualizacion} />
                          </div>
                          {doc.editedBy && <span className="admin-doc-editado-por">Editado por {doc.editedBy}</span>}
                        </span>
                      </div>
                    </td>
                    <td data-label="Editor / fecha">
                      <div className="admin-doc-creator-cell" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <span style={{ fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>{doc.editor || doc.creator}</span>
                        <small style={{ color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 500 }}><CalendarDays size={13} />{doc.createdAt}{doc.editado && <MarcaEditado />}</small>
                      </div>
                    </td>
                    <td data-label="Categoría / tipo">
                      <div className="admin-doc-category-cell">
                        <EtiquetaCategoria categoria={doc.category} />
                        <small>{doc.fileType} {doc.fileSize ? `· ${doc.fileSize}` : ''}</small>
                      </div>
                    </td>
                    <td data-label="Estado">
                      <div className="estado-celda">
                      {doc.solicitudEliminacion && statusFilter !== 'PUBLICADO' ? (
<EtiquetaEliminacion />
) : (
<>
                          <EtiquetaEstado estado={doc.statusVista || doc.status} texto={textoDeEstadoConPedido(doc.statusVista || doc.status, doc.requestedEstado, statusLabels[doc.statusVista || doc.status])} />
                          <SiguePublicado item={doc} activo={statusFilter === 'PUBLICADO'} />
<NotaPapelera item={doc} />
<MotivoRechazo item={doc} pestana={statusFilter} />
                          {doc.solicitudEliminacion && (
                            <div style={{ marginTop: '4px' }}>
                              <EtiquetaEliminacion nota />
                            </div>
                          )}
                          {doc.eliminacionRechazada && <EtiquetaEliminacionRechazada item={doc} pestana={statusFilter} />}
                        </>
)}
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredDocuments.length === 0 && (
                  <tr>
                    <td className="admin-doc-empty" colSpan="4">
                      No se encontraron documentos en esta vista.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <Paginacion {...paginacion} etiqueta="documentos" />
            </>
          )}
        </div>
      </section>

      {selectedDocument && (
        <div className="admin-doc-overlay admin-rev-overlay admin-doc-rv-overlay" onClick={closeDetails}>
          <section
            className="admin-doc-modal admin-rev-modal admin-doc-rv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-doc-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="admin-doc-rv-header">
              <h2 id="admin-doc-modal-title" className="admin-doc-rv-title">Revisión de documento</h2>
              <button type="button" className="admin-doc-rv-close" aria-label="Cerrar detalle" onClick={closeDetails}>
                <X size={20} />
              </button>
            </header>

            <div className="admin-doc-rv-body">
              <section className="admin-doc-rv-card admin-doc-rv-status">
                <span className="admin-doc-rv-status-label">Estado actual</span>
                <EtiquetaEstado estado={selectedDocument.status} texto={textoDeEstadoConPedido(selectedDocument.status, selectedDocument.requestedEstado, statusLabels[selectedDocument.status])} />
              </section>

              {retiro && (
                <div className="admin-doc-rv-alert" role="note">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div>
                    <strong>Solicitud de retiro:</strong> el editor del CMS pide pasar este documento publicado a{' '}
                    <strong>Borrador</strong>. Si lo aprobás, deja de verse en el portal.
                  </div>
                </div>
              )}

              <AvisoVersionPublicada item={selectedDocument} />
              {/* Un retiro sin cambios de contenido no tiene nada para comparar. */}
              {!(retiro && !selectedDocument.cambios?.length) && (
                <AdminCambiosResaltados cambios={selectedDocument.cambios} esActualizacion={selectedDocument.esActualizacion} />
              )}

              <section className="admin-doc-rv-card admin-doc-rv-title-card">
                <div className="admin-doc-rv-title-label">Título del documento</div>
                <h3 className="admin-doc-rv-doc-title">{selectedDocument.title}</h3>
              </section>

              {/* El CMS no carga descripción: solo se muestra si un documento la tiene. */}
              {selectedDocument.description && (
                <section className="admin-doc-rv-card admin-doc-rv-field">
                  <div className="admin-doc-rv-field-label">Descripción</div>
                  <p className="admin-doc-rv-field-text">{selectedDocument.description}</p>
                </section>
              )}

              <div className="admin-doc-rv-grid">
                <section className="admin-doc-rv-card admin-doc-rv-field">
                  <div className="admin-doc-rv-field-label">Categoría</div>
                  <p className="admin-doc-rv-field-text is-strong">{selectedDocument.category}</p>
                </section>
                <section className="admin-doc-rv-card admin-doc-rv-field">
                  <div className="admin-doc-rv-field-label">Tipo de documento</div>
                  <p className="admin-doc-rv-field-text is-strong is-upper">{selectedDocument.fileType}</p>
                </section>
              </div>

              <section className="admin-doc-rv-card admin-doc-rv-field">
                <div className="admin-doc-rv-field-label">Subido por</div>
                <p className="admin-doc-rv-field-text is-strong">{selectedDocument.creator}</p>
              </section>

              <section className="admin-doc-rv-card admin-doc-rv-field">
                <div className="admin-doc-rv-field-label">Archivo adjunto</div>
                {safeFileUrl ? (
                  <div className="admin-doc-rv-file">
                    <svg className="admin-doc-rv-file-icon" width="16" height="16" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                      <path
                        clipRule="evenodd"
                        fillRule="evenodd"
                        d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z"
                      />
                    </svg>
                    <span className="admin-doc-rv-file-name">{selectedDocument.fileName}</span>
                    {selectedDocument.fileSize && <span className="admin-doc-rv-file-size">· {selectedDocument.fileSize}</span>}
                  </div>
                ) : (
                  <p className="admin-doc-rv-field-text">Sin archivo adjunto</p>
                )}
              </section>

              <section className="admin-doc-rv-card admin-doc-rv-preview" aria-label="Vista previa del documento">
                <div className="admin-doc-rv-preview-header">
                  <div>
                    <h3 className="admin-doc-rv-preview-title">Vista previa del documento</h3>
                    <p className="admin-doc-rv-preview-sub">
                      {safeFileUrl
                        ? isPdf
                          ? 'Visualizador PDF integrado'
                          : 'Vista previa no disponible para este formato'
                        : 'Esperando archivo...'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="admin-doc-rv-expand"
                    onClick={() => {
                      if (safeFileUrl) window.open(safeFileUrl, '_blank', 'noopener,noreferrer');
                    }}
                    disabled={!safeFileUrl}
                    aria-label="Abrir en pestaña nueva"
                    title="Abrir archivo en pestaña nueva"
                  >
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>

                <div className="admin-doc-rv-viewer">
                  {safeFileUrl ? (
                    isPdf ? (
                      <iframe src={`${safeFileUrl}#toolbar=0`} title="Vista previa del documento" />
                    ) : (
                      <div className="admin-doc-rv-viewer-msg">
                        <FileText size={40} strokeWidth={1.5} />
                        <p>Archivo {selectedDocument.fileType || 'DOCX'} adjunto</p>
                        <span>La vista previa integrada está disponible para formato PDF. Usá el botón de arriba para abrir o descargar el archivo.</span>
                      </div>
                    )
                  ) : (
                    <div className="admin-doc-rv-viewer-msg">
                      <span>No hay archivo disponible para previsualizar.</span>
                    </div>
                  )}
                </div>
              </section>

              <section className="admin-doc-rv-card admin-doc-rv-audit">
                <div>
                  Enviado por <strong>{selectedDocument.editedBy || selectedDocument.creator}</strong>
                </div>
                <div>
                  Última modificación: <span className="admin-doc-rv-audit-date">{selectedDocument.updatedAt}</span>
                </div>
              </section>

              {selectedDocument.rejectionReason && (
                <div className="admin-rev-note">
                  <strong>Motivo del rechazo</strong>
                  <p>{selectedDocument.rejectionReason}</p>
                </div>
              )}

              {isRejecting && (
                <label className="admin-rev-field">
                  <span>Motivo del rechazo <b>(requerido)</b></span>
                  <textarea
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    placeholder="Indicá qué debe corregir el Editor CMS en este documento..."
                    rows="3"
                    maxLength="1000"
                    autoFocus
                  />
                </label>
              )}

              <AvisoEliminacionRechazada item={selectedDocument} pestana={statusFilter} />
            </div>
            {/* Fijo debajo del cuerpo, como el pie: las acciones se ven sin desplazarse. */}
            {selectedDocument.solicitudEliminacion && (
              <div className="admin-rev-solicitud">
                <SolicitudEliminacionAcciones
                  solicitud={selectedDocument.solicitudEliminacion}
                  entidad="documento"
                  id={selectedDocument.id}
                  titulo={selectedDocument.title}
                  onResuelto={async () => {
                    closeDetails();
                    await cargarDocumentos(true);
                  }}
                />
              </div>
            )}

            {selectedDocument.status === 'PENDIENTE' && (
              <footer className="admin-doc-rv-footer">
                {!isRejecting ? (
                  <>
                    <button
                      type="button"
                      className="admin-doc-rv-btn is-danger"
                      onClick={() => setIsRejecting(true)}
                      disabled={submitting}
                    >
                      <XCircle size={16} /> Rechazar
                    </button>
                    <button
                      type="button"
                      className="admin-doc-rv-btn is-primary"
                      onClick={handleApprove}
                      disabled={submitting}
                    >
                      <Check size={16} strokeWidth={2.5} /> {submitting ? 'Aprobando...' : retiro ? 'Aprobar retiro' : 'Aprobar'}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="admin-doc-rv-btn is-secondary"
                      onClick={() => {
                        setIsRejecting(false);
                        setRejectReason('');
                      }}
                      disabled={submitting}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="admin-doc-rv-btn is-danger"
                      onClick={handleReject}
                      disabled={submitting || !rejectReason.trim()}
                    >
                      {submitting ? 'Rechazando...' : 'Confirmar rechazo'}
                    </button>
                  </>
                )}
              </footer>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminDocumentacionView;
