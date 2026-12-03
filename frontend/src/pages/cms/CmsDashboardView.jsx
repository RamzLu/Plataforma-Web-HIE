import MarcaEditado from "../../components/ui/MarcaEditado";
import { useState, useEffect } from "react";
import { getProfesionales } from "../../api/profesionales.api.js";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import CmsQuickAccess from "../../components/cms/CmsQuickAccess";
import CmsRecentActivity from "../../components/cms/CmsRecentActivity";
import PortalLoader from "../../components/ui/PortalLoader";
import DefaultNewsImage from "../../components/ui/DefaultNewsImage";
import { estaPublicadoEnPortal } from "../../utils/publicacion.js";
import "../../styles/components/cms/CmsDashboard.css";

const cleanHtmlText = (html) => {
  if (!html || typeof html !== "string") return "";
  let text = html;

  text = text.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (match, innerOl) => {
    let count = 1;
    return innerOl.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m, innerLi) => {
      return `\n${count++}. ${innerLi}`;
    });
  });

  text = text.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (match, innerUl) => {
    return innerUl.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (m, innerLi) => {
      return `\n• ${innerLi}`;
    });
  });

  return text
    .replace(/<\/p>|<\/div>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>?/gm, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
};

const calculateWeeklyDelta = (list) => {
  if (!list || !Array.isArray(list)) return 0;
  
  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  let currentWeekCount = 0;
  let previousWeekCount = 0;

  list.forEach((item) => {
    if (!item.createdAt) return;
    const itemDate = new Date(item.createdAt);
    
    if (itemDate >= oneWeekAgo) {
      currentWeekCount++;
    } else if (itemDate >= twoWeeksAgo && itemDate < oneWeekAgo) {
      previousWeekCount++;
    }
  });

  return currentWeekCount - previousWeekCount;
};

const DeltaBadge = ({ diff, customText }) => {
  const isPositive = diff > 0;
  const isNeutral = diff === 0;
  const isNegative = diff < 0;
  const badgeClass = isNegative ? "negative" : "positive";

  let text = customText;
  if (!text) {
    if (diff > 0) text = `${diff} ${diff === 1 ? "alta" : "altas"} más que la sem. pasada`;
    else if (diff < 0) text = `${-diff} ${diff === -1 ? "alta" : "altas"} menos que la sem. pasada`;
    else text = "Mismas altas que la sem. pasada";
  }

  return (
    <div className={`stat-badge ${badgeClass}`}>
      {isPositive && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
          <polyline points="17 6 23 6 23 12"></polyline>
        </svg>
      )}
      {isNegative && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="23 18 13.5 8.5 8.5 13.5 1 6"></polyline>
          <polyline points="17 18 23 18 23 12"></polyline>
        </svg>
      )}
      {isNeutral && (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      )}
      {text}
    </div>
  );
};

// Paleta de colores para gráficos dinámicos
const CHART_COLORS = [
  '#6d28d9', // Violeta
  '#0ea5e9', // Azul
  '#10b981', // Verde
  '#f59e0b', // Naranja
  '#f43f5e', // Rojo
  '#8b5cf6', // Violeta suave
  '#14b8a6', // Turquesa
  '#ec4899', // Fucsia
  '#6366f1', // Índigo
];

const processProfesionalesData = (profesionales) => {
  if (!profesionales || !Array.isArray(profesionales) || profesionales.length === 0) return [];
  const counts = {};

  profesionales.forEach((prof) => {
    const esp = prof.especialidadNombre || "Sin Asignar";
    counts[esp] = (counts[esp] || 0) + 1;
  });

  return Object.keys(counts).map((key, index) => ({
    name: key,
    value: counts[key],
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));
};

const processDocsData = (docs) => {
  if (!docs || !Array.isArray(docs) || docs.length === 0) return [];
  const counts = {};
  
  docs.forEach((doc) => {
    const cat = doc.category || doc.categoria || "General";
    counts[cat] = (counts[cat] || 0) + 1;
  });

  return Object.keys(counts).map((key, index) => ({
    name: key,
    value: counts[key],
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));
};

const processNewsCategoriesData = (newsList) => {
  if (!newsList || !Array.isArray(newsList) || newsList.length === 0) return [];
  const counts = {};
  
  newsList.forEach((news) => {
    const cat = news.category || "General";
    counts[cat] = (counts[cat] || 0) + 1;
  });

  return Object.keys(counts).map((key, index) => ({
    name: key,
    value: counts[key],
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));
};

const CmsDashboardView = ({
  latestNews,
  newsList,
  docsList,
  profesionalesList,
  dashboardStats,
  setSelectedNews,
  handleQuickAction,
  loading,
  userName,
}) => {
  // Estado para controlar qué muestra el gráfico ("profesionales", "documentacion" o "noticias")
  const [chartType, setChartType] = useState("profesionales");
  const [fallbackProfs, setFallbackProfs] = useState([]);

  useEffect(() => {
    if (!profesionalesList || profesionalesList.length === 0) {
      getProfesionales(true)
        .then((data) => {
          if (Array.isArray(data)) setFallbackProfs(data);
        })
        .catch((err) => console.error("Error cargando profesionales:", err));
    }
  }, [profesionalesList]);

  const activeProfs =
    profesionalesList && profesionalesList.length > 0
      ? profesionalesList
      : fallbackProfs;

  // 1. Noticias publicadas
  const noticiasPublicadas = (newsList && newsList.length > 0)
    ? newsList.filter(estaPublicadoEnPortal).length
    : (dashboardStats?.contenidoPublicado || 0);

  // 2. Documentos activos
  const documentosActivos = (docsList && docsList.length > 0)
    ? docsList.filter(estaPublicadoEnPortal).length
    : (dashboardStats?.documentosActivos || 0);

  // 3. Profesionales listados
  const profesionalesTotal = (activeProfs && activeProfs.length > 0)
    ? activeProfs.filter(estaPublicadoEnPortal).length
    : (dashboardStats?.profesionalesActivos || 0);

  // 4. Tasa de publicación activa (% de noticias publicadas vs total)
  const totalNoticias = (newsList && newsList.length > 0)
    ? newsList.length
    : (noticiasPublicadas + (dashboardStats?.borradores || 0));

  const actividadPorcentaje = totalNoticias > 0
    ? Math.round((noticiasPublicadas / totalNoticias) * 100)
    : 0;

  // Variaciones semanales reales calculadas por fecha de creación
  const noticiasDelta = calculateWeeklyDelta(newsList);
  const docsDelta = calculateWeeklyDelta(docsList);
  const profsDelta = calculateWeeklyDelta(activeProfs);

  // Determinamos los datos del gráfico según la selección del usuario
  let currentChartData;
  let chartTitle;
  let chartCenterLabel;

  if (chartType === "documentacion") {
    currentChartData = processDocsData(docsList);
    chartTitle = "Total Documentos";
    chartCenterLabel = "TOTAL DOCS.";
  } else if (chartType === "noticias") {
    currentChartData = processNewsCategoriesData(newsList);
    chartTitle = "Noticias por Clasificación";
    chartCenterLabel = "TOTAL NOT.";
  } else {
    currentChartData = processProfesionalesData(activeProfs);
    chartTitle = "Total Profesionales";
    chartCenterLabel = "TOTAL PROF.";
  }

  const chartTotal = currentChartData.reduce((acc, curr) => acc + curr.value, 0);

  return (
    <div className="cms-dashboard-wrapper">
      
      <div className="cms-dashboard-top-row">
        
        {/* --- LADO IZQUIERDO: GRILLA 2x2 DE ESTADÍSTICAS --- */}
        <div className="cms-dashboard-stats-grid">
          <div className="kpi-card-refined stat-card-violet">
            <div className="kpi-card-top stat-header">
              <span className="kpi-label stat-label">Noticias publicadas</span>
              <div className="kpi-icon-wrapper stat-icon" style={{ color: '#0ea5e9', backgroundColor: 'rgba(14, 165, 233, 0.08)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1m2 13a2 2 0 0 1-2-2V7m2 13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"></path></svg>
              </div>
            </div>
            <div className="kpi-value-row">
              <h3 className="kpi-value stat-value">{noticiasPublicadas}</h3>
            </div>
            <div className="kpi-footer-trend" style={{ marginTop: "auto" }}>
              <DeltaBadge diff={noticiasDelta} />
            </div>
          </div>

          <div className="kpi-card-refined stat-card-violet">
            <div className="kpi-card-top stat-header">
              <span className="kpi-label stat-label">Documentos activos</span>
              <div className="kpi-icon-wrapper stat-icon" style={{ color: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.08)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
              </div>
            </div>
            <div className="kpi-value-row">
              <h3 className="kpi-value stat-value">{documentosActivos}</h3>
            </div>
            <div className="kpi-footer-trend" style={{ marginTop: "auto" }}>
              <DeltaBadge diff={docsDelta} />
            </div>
          </div>

          <div className="kpi-card-refined stat-card-violet">
            <div className="kpi-card-top stat-header">
              <span className="kpi-label stat-label">Profesionales listados</span>
              <div className="kpi-icon-wrapper stat-icon" style={{ color: '#6366f1', backgroundColor: 'rgba(99, 102, 241, 0.08)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              </div>
            </div>
            <div className="kpi-value-row">
              <h3 className="kpi-value stat-value">{profesionalesTotal}</h3>
            </div>
            <div className="kpi-footer-trend" style={{ marginTop: "auto" }}>
              <DeltaBadge diff={profsDelta} />
            </div>
          </div>

          <div className="kpi-card-refined stat-card-violet">
            <div className="kpi-card-top stat-header">
              <span className="kpi-label stat-label">Tasa de publicación</span>
              <div className="kpi-icon-wrapper stat-icon" style={{ color: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.08)' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
              </div>
            </div>
            <div className="kpi-value-row">
              <h3 className="kpi-value stat-value">{actividadPorcentaje}%</h3>
            </div>
            <div className="kpi-footer-trend" style={{ marginTop: "auto" }}>
              <DeltaBadge
                diff={actividadPorcentaje >= 75 ? 1 : actividadPorcentaje >= 50 ? 0 : -1}
                customText={actividadPorcentaje >= 75 ? "Óptimo" : actividadPorcentaje >= 50 ? "Regular" : "Requiere atención"}
              />
            </div>
          </div>
        </div>

        {/* --- LADO DERECHO: GRÁFICO DINÁMICO (RECHARTS) --- */}
        <div className="stat-card-chart">
          <div className="chart-header">
            <h3 className="chart-title">{chartTitle}</h3>
            {/* Selector de tipo de gráfico con la nueva opción de Noticias */}
            <select 
              className="chart-btn"
              value={chartType}
              onChange={(e) => setChartType(e.target.value)}
            >
              <option value="profesionales">Profesionales</option>
              <option value="documentacion">Documentos</option>
              <option value="noticias">Noticias</option>
            </select>
          </div>
          
          <div className="chart-body">
            {currentChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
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
                      color: '#4b5563'
                    }}
                    itemStyle={{ fontWeight: 'bold' }}
                  />

                  <Pie
                    data={currentChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={65}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                    cornerRadius={5}
                  >
                    {currentChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            ) : (
               <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: '#9f8fc3', fontSize: '0.9rem' }}>
                  Sin datos para graficar
               </div>
            )}
            
            {/* Texto en el centro de la dona */}
            {currentChartData.length > 0 && (
              <div className="chart-center-text">
                <span className="chart-total-num">{chartTotal}</span>
                <span className="chart-total-label">{chartCenterLabel}</span>
              </div>
            )}
          </div>

          {/* Leyenda inferior dinámica */}
          <div className="chart-legend">
            {currentChartData.map((entry, index) => (
              <div className="legend-item" key={index}>
                <span className="legend-dot" style={{ backgroundColor: entry.color }}></span>
                <span className="legend-text" title={entry.name}>{entry.name}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* --- SECCIÓN ORIGINAL DE NOTICIAS --- */}
      <div className="cms-dashboard-card" style={{ marginBottom: "30px" }}>
        <div className="cms-card-heading" style={{ alignItems: "center", marginBottom: "20px" }}>
          <div>
            <h3 className="cms-card-title" style={{ margin: 0 }}>Últimas Noticias del Portal</h3>
            <p className="cms-card-subtitle">Publicaciones recientes aprobadas y en circulación</p>
          </div>
          <button type="button" className="cms-btn-outline" onClick={() => handleQuickAction && handleQuickAction("noticias", false)} style={{ padding: "8px 16px", borderRadius: "8px", border: "1px solid var(--color-slate-300)", background: "white", cursor: "pointer", fontWeight: "600", fontSize: "0.85rem", color: "var(--color-primary)" }}>
            Gestionar todas
          </button>
        </div>
        
        <div className="cms-news-grid">
          {loading ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <PortalLoader message="Cargando últimas noticias..." compact />
            </div>
          ) : latestNews && latestNews.length > 0 ? (
            latestNews.map((news) => (
              <div key={news.id} className="cms-news-card-wrapper">
                <div className="cms-news-item">
                  <div className="cms-news-img-placeholder">
                    {news.images && news.images.length > 0 && news.images[0] ? (
                      <img
                        src={news.images[0]}
                        alt={news.title}
                        className="cms-real-news-img"
                      />
                    ) : (
                      <DefaultNewsImage alt={news.title} />
                    )}
                  </div>

                  <div className="cms-news-content">
                    <div className="cms-news-date-badge">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                      </svg>
                      <span>{news.date}</span>
                      {news.updatedAt && news.createdAt && new Date(news.updatedAt) - new Date(news.createdAt) > 5000 && (
                        <MarcaEditado />
                      )}
                    </div>

                    <h4 className="cms-real-news-title">{news.title}</h4>

                    <p style={{ wordBreak: "break-word", overflowWrap: "break-word" }}>
                      {cleanHtmlText(news.body[0]).substring(0, 80)}...
                    </p>
                  </div>
                </div>

                <button type="button"
                  className="cms-btn-ver-mas-fuera"
                  onClick={() => setSelectedNews(news)}
                >
                  <span>Ver comunicado completo</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </button>
              </div>
            ))
          ) : (
            <p style={{ color: "#64748b", gridColumn: "1 / -1", textAlign: "center" }}>
              No hay noticias registradas.
            </p>
          )}
        </div>
      </div>

      <CmsQuickAccess onActionClick={handleQuickAction} />
      <CmsRecentActivity
        newsList={newsList}
        docsList={docsList}
        profesionalesList={activeProfs}
        userName={userName}
      />
    </div>
  );
};

export default CmsDashboardView;