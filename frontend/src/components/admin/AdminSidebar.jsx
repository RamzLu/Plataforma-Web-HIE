import { useState } from "react";
import { 
  LayoutDashboard, 
  FileText, 
  FolderOpen, 
  Image as ImageIcon, 
  Building,
  Contact,
  Activity, 
  ChevronDown,
  GraduationCap,
  BookOpen
} from "lucide-react";
import logoOficial from "../../assets/logo-hie-oficial.png";
import { activarConTeclado } from "../../utils/accesibilidad.js";

const AdminSidebar = ({
  activeTab,
  setActiveTab,
  pendingNoticiasCount = 0,
  pendingEspecialidadesCount = 0,
  pendingDocumentosCount = 0,
  pendingProfesionalesCount = 0,
  pendingResidenciasCount = 0,
  pendingCapacitacionesCount = 0,
  pendingGraficosCount = 0,
  pendingInstitucionalCount = 0,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  const [expandedSection, setExpandedSection] = useState("Aprobación de Contenidos");

  const menuSections = [
    {
      title: "General",
      items: [
        { id: "dashboard", label: "Dashboard General", icon: <LayoutDashboard /> },
      ],
    },
    {
      title: "Aprobación de Contenidos",
      items: [
        { id: "noticias", label: "Noticias", icon: <FileText />, pendingCount: pendingNoticiasCount },
        { id: "documentacion", label: "Documentación", icon: <FolderOpen />, pendingCount: pendingDocumentosCount },
        { id: "servicios", label: "Especialidades", icon: <Activity />, pendingCount: pendingEspecialidadesCount },
        { id: "profesionales", label: "Profesionales", icon: <Contact />, pendingCount: pendingProfesionalesCount }, 
        { id: "residencias", label: "Residencias", icon: <GraduationCap />, pendingCount: pendingResidenciasCount },
        { id: "capacitaciones", label: "Capacitaciones", icon: <BookOpen />, pendingCount: pendingCapacitacionesCount },
        { id: "graficos", label: "Contenido Gráfico", icon: <ImageIcon />, pendingCount: pendingGraficosCount },
        { id: "institucional", label: "Institucional", icon: <Building />, pendingCount: pendingInstitucionalCount },
      ],
    },
  ];

  const handleToggleSection = (title) => {
    if (isCollapsed) {
      setIsCollapsed(false); 
    }
    setExpandedSection((prev) => (prev === title ? null : title));
  };

  return (
    <aside className={`admin-sidebar ${isCollapsed ? "collapsed" : ""}`}>
      {/* Área del Logo / Distintivo */}
      <div className="admin-sidebar-header">
        <div className="admin-logo-container-inner">
          <div 
            className="admin-logo"
            onClick={() => setActiveTab && setActiveTab("dashboard")} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => setActiveTab && setActiveTab("dashboard"))}
            style={{ cursor: "pointer" }}
            title="Hospital Interdistrital Evita Formosa"
          >
            {isCollapsed ? (
              <img
                src={logoOficial}
                alt="Hospital Interdistrital Evita Formosa"
                className="admin-logo-img"
              />
            ) : (
              <div className="admin-brand-lockup">
                <img
                  src={logoOficial}
                  alt="Hospital Interdistrital Evita"
                  className="admin-logo-completo"
                />
                <div className="admin-brand-text">
                  <span className="admin-brand-line">HOSPITAL</span>
                  <span className="admin-brand-line">INTERDISTRITAL</span>
                  <span className="admin-brand-evita">
                    EVITA <span className="admin-brand-formosa">FORMOSA</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
        <button type="button"
          className="admin-collapse-btn"
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {isCollapsed ? (
              <>
                <polyline points="13 17 18 12 13 7"></polyline>
                <polyline points="6 17 11 12 6 7"></polyline>
              </>
            ) : (
              <>
                <polyline points="11 17 6 12 11 7"></polyline>
                <polyline points="18 17 13 12 18 7"></polyline>
              </>
            )}
          </svg>
        </button>
      </div>

      {/* Navegación tipo Acordeón */}
      <nav className="admin-nav">
        {menuSections.map((section, idx) => {
          const isGeneral = section.title === "General";
          const isExpanded = expandedSection === section.title;

          return (
            <div className="admin-nav-group" key={idx}>
              
              {!isGeneral && !isCollapsed && (
                <div 
                  className={`admin-nav-group-header ${isExpanded ? "active" : ""}`}
                  onClick={() => handleToggleSection(section.title)} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => handleToggleSection(section.title))}
                >
                  <span className="admin-nav-group-title">{section.title}</span>
                  <ChevronDown size={16} className="accordion-icon" />
                </div>
              )}

              <ul className={`admin-nav-submenu ${isGeneral || isExpanded ? "expanded" : ""}`}>
                {section.items.map((item) => (
                  <li
                    key={item.id}
                    className={activeTab === item.id ? "active" : ""}
                    onClick={() => setActiveTab(item.id)} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => setActiveTab(item.id))}
                    title={isCollapsed ? item.label : ""}
                  >
                    <div className="admin-nav-item-left">
                      <div className="admin-nav-icon">{item.icon}</div>
                      {!isCollapsed && (
                        <span className="admin-nav-label">{item.label}</span>
                      )}
                    </div>

                    {/* RENDERIZADO CONDICIONAL ESTRICTO: Solo si pendingCount es mayor a 0 */}
                    {!isCollapsed && item.pendingCount > 0 && (
                      <span className="admin-nav-badge">
                        {item.pendingCount > 9 ? '+9' : item.pendingCount}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default AdminSidebar;
