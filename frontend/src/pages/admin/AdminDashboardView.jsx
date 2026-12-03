import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Building,
  CheckCircle2,
  ChevronRight,
  Clock,
  Contact,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import PortalLoader from '../../components/ui/PortalLoader';
import { haceCuanto } from '../../utils/fechas';
import { agrupar, altasDelMes, publicados, solicitudesPendientes } from '../../utils/resumenAdmin';
import '../../styles/pages/admin/AdminDashboardView.css';

// Mismos nombres, orden e íconos que el menú.
const MODULOS = {
  noticias: { nombre: 'Noticias', Icono: FileText, color: '#0ea5e9' },
  documentacion: { nombre: 'Documentación', Icono: FolderOpen, color: '#10b981' },
  servicios: { nombre: 'Especialidades', Icono: Activity, color: '#e11d48' },
  profesionales: { nombre: 'Profesionales', Icono: Contact, color: '#0284c7' },
  residencias: { nombre: 'Residencias', Icono: GraduationCap, color: '#b45309' },
  capacitaciones: { nombre: 'Capacitaciones', Icono: BookOpen, color: '#059669' },
  graficos: { nombre: 'Contenido Gráfico', Icono: ImageIcon, color: '#7c3aed' },
  institucional: { nombre: 'Institucional', Icono: Building, color: '#475569' },
};

const GRAFICOS = {
  noticias: { opcion: 'Noticias', titulo: 'Noticias por clasificación', centro: 'Noticias', claveDe: (n) => n.category },
  documentacion: { opcion: 'Documentos', titulo: 'Documentos por categoría', centro: 'Documentos', claveDe: (d) => d.category },
  profesionales: { opcion: 'Profesionales', titulo: 'Profesionales por área', centro: 'Profesionales', claveDe: (p) => p.especialidadNombre },
};

const SOLICITUDES_A_LA_VISTA = 6;

const Tarjeta = ({ etiqueta, seccion, valor, pie }) => {
  const { Icono, color } = MODULOS[seccion];
  return (
    <div className="kpi-card-refined">
      <div className="kpi-card-top">
        <span className="kpi-label">{etiqueta}</span>
        <div className="kpi-icon-wrapper" style={{ color, backgroundColor: `${color}14` }}>
          <Icono size={20} strokeWidth={2.2} />
        </div>
      </div>
      <div className="kpi-value-row">
        <span className="kpi-value">{valor}</span>
      </div>
      <div className="kpi-footer-trend">{pie}</div>
    </div>
  );
};

const AltasDelMes = ({ lista }) => {
  const altas = altasDelMes(lista);
  return altas > 0 ? (
    <>
      <span className="trend-badge"><ArrowUpRight size={14} strokeWidth={3} /> +{altas}</span>
      <span className="trend-text">este mes</span>
    </>
  ) : (
    <span className="trend-text">Sin altas este mes</span>
  );
};

/** `listas`, `cargando`, `conError` y `recargar` vienen de useContenidosAdmin. */
const AdminDashboardView = ({ listas, cargando, conError, recargar, setActiveTab }) => {
  const [chartType, setChartType] = useState('noticias');
  const [verTodas, setVerTodas] = useState(false);

  const sinDatos = Object.keys(listas).length === 0;
  const visibles = Object.fromEntries(Object.keys(MODULOS).map((seccion) => [seccion, publicados(listas[seccion])]));
  const solicitudes = solicitudesPendientes(listas);
  const pendientesDe = (seccion) => solicitudes.filter((s) => s.seccion === seccion).length;
  // Sin la lista (no se pudo cargar) no se muestra un 0 que no es cierto.
  const cantidad = (seccion) => (listas[seccion] ? visibles[seccion].length : '—');

  const carrusel = listas.graficos?.find((espacio) => espacio.id === 'espacio-banner-inicio');
  const imagenesCarrusel = (carrusel?.versionPublicada || carrusel)?.imagenes;

  const grafico = GRAFICOS[chartType];
  const porciones = agrupar(visibles[chartType], grafico.claveDe);
  const total = solicitudes.length;
  const aLaVista = verTodas ? solicitudes : solicitudes.slice(0, SOLICITUDES_A_LA_VISTA);

  return (
    <div className="admin-dashboard-container">
      <div className="admin-page-title admin-view-heading">
        <div className="admin-title-content">
          <div className="admin-title-badge">PANEL DE CONTROL</div>
          <h1>Resumen del Portal</h1>
          <p>Vista general de lo publicado en el portal y de las solicitudes que esperan tu aprobación.</p>
        </div>

        {!sinDatos && (
          <div className={`admin-header-alert-box ${total === 0 ? 'al-dia' : ''}`}>
            <div className="alert-box-icon">
              {total === 0 ? <CheckCircle2 size={24} strokeWidth={2.2} /> : <AlertCircle size={24} strokeWidth={2.2} />}
            </div>
            <div className="alert-box-data">
              <div className="alert-box-top">
                <span className="alert-box-num">{total}</span>
                <span className="alert-box-label">{total === 1 ? 'Pendiente' : 'Pendientes'} de revisión</span>
              </div>
              <div className="alert-box-bottom">
                <span className="alert-warning-pill">{total === 0 ? 'Al día' : 'Acción requerida'}</span>
                <span>{total === 0 ? 'nada por revisar' : total === 1 ? 'solicitud en espera' : 'solicitudes en espera'}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {conError.length > 0 && (
        <p className="admin-dashboard-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          No se pudo actualizar: {conError.map((seccion) => MODULOS[seccion].nombre).join(', ')}. {' '}
          <button type="button" className="admin-refresh-btn" onClick={recargar} disabled={cargando}>Reintentar</button>
        </p>
      )}

      {sinDatos ? (
        cargando && <PortalLoader message="Cargando el resumen..." />
      ) : (
        <>
          <section className="dashboard-kpis-section" aria-label="Contenidos publicados">
            <div className="kpi-grid-redesigned">
              <Tarjeta etiqueta="Noticias publicadas" seccion="noticias" valor={cantidad('noticias')} pie={<AltasDelMes lista={visibles.noticias} />} />
              <Tarjeta etiqueta="Documentos activos" seccion="documentacion" valor={cantidad('documentacion')} pie={<AltasDelMes lista={visibles.documentacion} />} />
              <Tarjeta etiqueta="Profesionales activos" seccion="profesionales" valor={cantidad('profesionales')} pie={<AltasDelMes lista={visibles.profesionales} />} />
              <Tarjeta etiqueta="Capacitaciones" seccion="capacitaciones" valor={cantidad('capacitaciones')} pie={<AltasDelMes lista={visibles.capacitaciones} />} />
              <Tarjeta
                etiqueta="Imágenes del carrusel"
                seccion="graficos"
                valor={imagenesCarrusel?.length ?? '—'}
                pie={<span className="trend-text">En la portada del portal</span>}
              />
            </div>
          </section>

          <section className="dashboard-analytics-row">
            <div className="stat-card-chart">
              <div className="chart-header">
                <h3 className="chart-title">{grafico.titulo}</h3>
                <select className="chart-btn" aria-label="Qué mostrar en el gráfico" value={chartType} onChange={(e) => setChartType(e.target.value)}>
                  {Object.entries(GRAFICOS).map(([clave, { opcion }]) => (
                    <option key={clave} value={clave}>{opcion}</option>
                  ))}
                </select>
              </div>

              <div className="chart-body">
                {porciones.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Tooltip
                          wrapperStyle={{ zIndex: 100 }}
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '8px',
                            border: 'none',
                            boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)',
                            fontSize: '0.85rem',
                            fontWeight: '600',
                            color: '#4b5563',
                          }}
                          itemStyle={{ fontWeight: 'bold' }}
                        />
                        <Pie
                          data={porciones}
                          cx="50%"
                          cy="50%"
                          innerRadius={70}
                          outerRadius={95}
                          paddingAngle={porciones.length > 1 ? 4 : 0}
                          dataKey="value"
                          stroke="none"
                          cornerRadius={5}
                        >
                          {porciones.map((porcion) => (
                            <Cell key={porcion.name} fill={porcion.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="chart-center-text">
                      <span className="chart-total-num">{visibles[chartType].length}</span>
                      <span className="chart-total-label">{grafico.centro}</span>
                    </div>
                  </>
                ) : (
                  <p className="admin-dashboard-vacio">Todavía no hay nada publicado para mostrar.</p>
                )}
              </div>

              <div className="chart-legend">
                {porciones.map((porcion) => (
                  <div className="legend-item" key={porcion.name}>
                    <span className="legend-dot" style={{ backgroundColor: porcion.color }}></span>
                    <span className="legend-text">{porcion.name} ({porcion.value})</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="quick-nav-card">
              <div className="card-header-clean">
                <div>
                  <h3>Gestión y Accesos Directos</h3>
                  <p className="card-subtitle">Entrá a revisar cada módulo</p>
                </div>
              </div>

              <div className="quick-nav-grid">
                {Object.entries(MODULOS).map(([seccion, { nombre, Icono, color }]) => {
                  const porRevisar = pendientesDe(seccion);
                  return (
                    <button type="button" key={seccion} className="nav-shortcut-btn" onClick={() => setActiveTab(seccion)}>
                      <div className="shortcut-icon" style={{ color, backgroundColor: `${color}14` }}>
                        <Icono size={18} />
                      </div>
                      <div className="shortcut-meta">
                        <span className="shortcut-title">{nombre}</span>
                        <span className="shortcut-sub">
                          {cantidad(seccion)} en el portal
                          {porRevisar > 0 && <strong className="shortcut-pendientes"> · {porRevisar} por revisar</strong>}
                        </span>
                      </div>
                      <ChevronRight size={16} className="arrow-icon" />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="dashboard-bottom-section">
            <div className="section-header-modern">
              <div className="header-left">
                <div className="section-title-wrap">
                  <h2>Solicitudes pendientes</h2>
                  {total > 0 && <span className="badge-count">{total} {total === 1 ? 'pendiente' : 'pendientes'}</span>}
                </div>
                <p className="section-desc">Lo que enviaron los editores y espera tu decisión, lo más reciente primero</p>
              </div>
              <button type="button" className="admin-refresh-btn" onClick={recargar} disabled={cargando}>
                <RefreshCw size={15} className={cargando ? 'animate-spin' : ''} />
                Actualizar
              </button>
            </div>

            {total === 0 ? (
              <p className="admin-dashboard-vacio">
                <CheckCircle2 size={20} aria-hidden="true" />
                {conError.length > 0 ? 'No hay solicitudes en los módulos que se pudieron cargar.' : 'Está todo al día: no hay nada por revisar.'}
              </p>
            ) : (
              <div className="pending-list">
                {aLaVista.map(({ clave, seccion, titulo, pedido, autor, fecha }) => {
                  const { nombre, color } = MODULOS[seccion];
                  return (
                    <div key={clave} className="pending-list-row">
                      <div className="pending-item-details">
                        <div className="pending-primary-row">
                          <span className="pending-module-badge" style={{ color, backgroundColor: `${color}15` }}>{nombre}</span>
                          <span className="pending-title">{titulo}</span>
                        </div>
                        <div className="pending-secondary-row">
                          <span>{pedido}</span>
                          <span className="meta-separator">•</span>
                          <span className="meta-author">Enviado por <strong>{autor}</strong></span>
                          {fecha && (
                            <>
                              <span className="meta-separator">•</span>
                              <span className="meta-date"><Clock size={13} /> {haceCuanto(fecha)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button type="button" className="btn-review-action" onClick={() => setActiveTab(seccion)}>
                        <span>Revisar</span>
                        <ExternalLink size={15} />
                      </button>
                    </div>
                  );
                })}
                {total > SOLICITUDES_A_LA_VISTA && (
                  <button type="button" className="btn-review-action admin-dashboard-ver-todas" onClick={() => setVerTodas(!verTodas)}>
                    {verTodas ? 'Mostrar menos' : `Mostrar las ${total}`}
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default AdminDashboardView;
