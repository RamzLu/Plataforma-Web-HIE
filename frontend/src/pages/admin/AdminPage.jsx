import { useState, useEffect, useRef, useCallback } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import '../../styles/pages/AdminPage.css'; 
import "../../styles/components/admin/AdminLayout.css"; 

import keycloak from '../../config/keycloak';
import { ROLES_ADMIN, tieneAlgunRol } from '../../utils/roles';
import PortalLoader from '../../components/ui/PortalLoader';
import { useContenidosAdmin } from '../../hooks/useContenidosAdmin';

import AdminSidebar from '../../components/admin/AdminSidebar';
import AdminHeader from '../../components/admin/AdminHeader';
import AccessDeniedScreen from '../../components/ui/AccessDeniedScreen';
import LogoutModal from '../../components/ui/LogoutModal';
// IMPORTAMOS TUS NUEVAS VISTAS MODULARES
import AdminDashboardView from '../admin/AdminDashboardView';
import AdminNoticiasView from '../admin/AdminNoticiasView';
import AdminEspecialidadesServiciosView from '../admin/AdminEspecialidadesServiciosView';
import AdminProfesionalesView from '../admin/AdminProfesionalesView';
import AdminDocumentacionView from '../admin/AdminDocumentacionView';
import AdminCapacitacionesView from '../admin/AdminCapacitacionesView';
import AdminResidenciasView from '../admin/AdminResidenciasView';
import AdminContenidoGraficoView from '../admin/AdminContenidoGraficoView';
import AdminInstitucionalView from '../admin/AdminInstitucionalView';
import { usePageMeta } from "../../hooks/usePageMeta.js";

const SECCIONES_ADMIN = [
  "dashboard", "noticias", "documentacion", "servicios", "profesionales",
  "residencias", "capacitaciones", "graficos", "institucional",
];

const AdminPage = () => {
  usePageMeta("Panel de administración");
  // La sección activa sale de la URL (/admin/noticias, /admin/profesionales...).
  const { seccion } = useParams();
  const navigate = useNavigate();
  const activeTab = seccion || "dashboard";
  const setActiveTab = useCallback(
    (tab) => navigate(!tab || tab === "dashboard" ? "/admin" : `/admin/${tab}`),
    [navigate]
  );

  // Si Keycloak ya tiene sesión al entrar (por ejemplo, al venir desde /cms), se arranca con ella.
  const [initialized, setInitialized] = useState(() => Boolean(keycloak.authenticated));
  const [authenticated, setAuthenticated] = useState(() => Boolean(keycloak.authenticated));
  const [isAdmin, setIsAdmin] = useState(() => Boolean(keycloak.authenticated) && tieneAlgunRol(ROLES_ADMIN));
  const [userName, setUserName] = useState(() =>
    keycloak.authenticated
      ? keycloak.tokenParsed?.name || keycloak.tokenParsed?.preferred_username || "Administrador de TI"
      : "Cargando..."
  );
  const { listas, pendientes, conError, cargando, recargar, alCambiarPendientes } = useContenidosAdmin(
    authenticated && isAdmin,
    activeTab === "dashboard"
  );

  const isKeycloakInitialized = useRef(false);

  useEffect(() => {
    const checkAdminRole = () => tieneAlgunRol(ROLES_ADMIN);

    // Si Keycloak ya tenía sesión (por ejemplo, al venir desde /cms), el estado ya se armó con ella al montar.
    if (isKeycloakInitialized.current || keycloak.authenticated) return;

    isKeycloakInitialized.current = true;

    keycloak.init({ onLoad: "login-required", checkLoginIframe: false })
      .then((auth) => {
        setInitialized(true);
        setAuthenticated(auth);
        
        if (auth) {
          setIsAdmin(checkAdminRole()); 
          const name = keycloak.tokenParsed?.name || keycloak.tokenParsed?.preferred_username || "Administrador de TI";
          setUserName(name);
        }
      })
      .catch((err) => {
        console.error("Error al inicializar Keycloak en panel Admin:", err);
        setInitialized(true); 
      });
  }, []);

  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const handleLogout = () => {
    if (keycloak && typeof keycloak.logout === 'function') {
      keycloak.logout({ redirectUri: window.location.origin });
    } else {
      window.location.href = "/";
    }
  };

  // Una sección que no existe (link viejo o mal escrito) vuelve al dashboard.
  if (!SECCIONES_ADMIN.includes(activeTab)) {
    return <Navigate to="/admin" replace />;
  }

  if (!initialized) {
    return (
      <div className="panel-scope" style={{ 
        display: 'flex', 
        flexDirection: 'column',
        justifyContent: 'center', 
        alignItems: 'center', 
        height: 'calc(100vh / var(--panel-zoom, 1))', 
        backgroundColor: '#f8fafc',
        fontFamily: "var(--font-sans)"
      }}>
        <PortalLoader message="Iniciando sesión en el panel..." />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="panel-scope" style={{ 
        display: 'flex', 
        flexDirection: 'column',
        justifyContent: 'center', 
        alignItems: 'center', 
        height: 'calc(100vh / var(--panel-zoom, 1))', 
        backgroundColor: '#f8fafc',
        fontFamily: "var(--font-sans)"
      }}>
        <PortalLoader message="Redirigiendo a inicio de sesión..." />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <AccessDeniedScreen
        userName={userName}
        requiredPanel="el Panel de Administración (TI)"
      />
    );
  }

  return (
    <div className="admin-layout panel-scope">
      <AdminSidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        pendientes={pendientes}
      />
      
      <div className="admin-main-wrapper">
        <AdminHeader 
          userName={userName} 
          onLogout={() => setShowLogoutModal(true)} 
          activeTab={activeTab}
        />
        
        <main className="admin-content-area">
          {/* RENDERIZADO MODULAR DE TUS VISTAS */}
          {activeTab === "dashboard" && (
            <AdminDashboardView
              listas={listas}
              cargando={cargando}
              conError={conError}
              recargar={recargar}
              setActiveTab={setActiveTab}
            />
          )}
          {activeTab === "noticias" && (
            <AdminNoticiasView onPendingCountChange={alCambiarPendientes.noticias} />
          )}
          {activeTab === "servicios" && (
            <AdminEspecialidadesServiciosView
              onPendingCountChange={alCambiarPendientes.servicios}
            />
          )}
          {activeTab === "profesionales" && (
            <AdminProfesionalesView
              onPendingCountChange={alCambiarPendientes.profesionales}
            />
          )}
          {activeTab === "documentacion" && (
            <AdminDocumentacionView
              onPendingCountChange={alCambiarPendientes.documentacion}
            />
          )}
          {activeTab === "capacitaciones" && (
            <AdminCapacitacionesView onPendingCountChange={alCambiarPendientes.capacitaciones} />
          )}
          {activeTab === "residencias" && (
            <AdminResidenciasView
              onPendingCountChange={alCambiarPendientes.residencias}
            />
          )}
          {activeTab === "graficos" && <AdminContenidoGraficoView onPendingCountChange={alCambiarPendientes.graficos} />}
          {activeTab === "institucional" && <AdminInstitucionalView onPendingCountChange={alCambiarPendientes.institucional} />}
        </main>
      </div>

      <LogoutModal
        abierto={showLogoutModal}
        onCerrar={() => setShowLogoutModal(false)}
        onConfirmar={handleLogout}
        rol="Administrador"
        panel="panel de administración"
        usuario={keycloak?.tokenParsed?.email || userName}
      />
    </div>
  );
};

export default AdminPage;
