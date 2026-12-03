import { useState, useEffect, useRef, useCallback } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';

import '../../styles/pages/AdminPage.css'; 
import "../../styles/components/admin/AdminLayout.css"; 

import keycloak from '../../config/keycloak';
import { ROLES_ADMIN, tieneAlgunRol } from '../../utils/roles';
import PortalLoader from '../../components/ui/PortalLoader';
import { getNoticias } from '../../api/noticias.api';
import { getEspecialidades } from '../../api/especialidades.api';
import { getDocumentos } from '../../api/documentos.api';
import { getProfesionales } from '../../api/profesionales.api';
import { getResidencias } from '../../api/residencias.api';
import { getCapacitaciones } from '../../api/capacitaciones.api';
import { getContenidosGraficos } from '../../api/contenidoGrafico.api';
import { getContenidosInstitucionales } from '../../api/autoridades.api';
import { esperaRevision } from '../../utils/publicacion';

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
  const [pendingNoticiasCount, setPendingNoticiasCount] = useState(0);
  const [pendingEspecialidadesCount, setPendingEspecialidadesCount] = useState(0);
  const [pendingDocumentosCount, setPendingDocumentosCount] = useState(0);
  const [pendingProfesionalesCount, setPendingProfesionalesCount] = useState(0);
  const [pendingResidenciasCount, setPendingResidenciasCount] = useState(0);
  const [pendingCapacitacionesCount, setPendingCapacitacionesCount] = useState(0);
  const [pendingGraficosCount, setPendingGraficosCount] = useState(0);
  const [pendingInstitucionalCount, setPendingInstitucionalCount] = useState(0);
  
  const isKeycloakInitialized = useRef(false);


  useEffect(() => {
    if (!authenticated || !isAdmin) return;
    getNoticias(true)
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (n) => (n.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(n.solicitudEliminacion)
          ).length;
          setPendingNoticiasCount(pending);
        }
      })
      .catch(() => {});

    getEspecialidades(true)
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (e) => (e.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(e.solicitudEliminacion)
          ).length;
          setPendingEspecialidadesCount(pending);
        }
      })
      .catch(() => {});

    getDocumentos(true)
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (d) => (d.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(d.solicitudEliminacion)
          ).length;
          setPendingDocumentosCount(pending);
        }
      })
      .catch(() => {});

    getProfesionales(true)
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (p) => (p.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(p.solicitudEliminacion)
          ).length;
          setPendingProfesionalesCount(pending);
        }
      })
      .catch(() => {});

    getResidencias(true)
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (r) => (r.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(r.solicitudEliminacion)
          ).length;
          setPendingResidenciasCount(pending);
        }
      })
      .catch(() => {});
    getCapacitaciones()
      .then((data) => {
        if (Array.isArray(data)) {
          const pending = data.filter(
            (c) => (c.estado || "").toUpperCase() === "PENDIENTE_APROBACION" || Boolean(c.solicitudEliminacion)
          ).length;
          setPendingCapacitacionesCount(pending);
        }
      })
      .catch(() => {});
    getContenidosInstitucionales()
      .then((data) => setPendingInstitucionalCount(data.filter(esperaRevision).length))
      .catch(() => {});
    getContenidosGraficos()
      .then((data) => setPendingGraficosCount(data.filter((e) => e.estado === 'PENDIENTE_APROBACION').length))
      .catch(() => {});
  }, [authenticated, isAdmin]);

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
        pendingNoticiasCount={pendingNoticiasCount}
        pendingEspecialidadesCount={pendingEspecialidadesCount}
        pendingDocumentosCount={pendingDocumentosCount}
        pendingProfesionalesCount={pendingProfesionalesCount}
        pendingResidenciasCount={pendingResidenciasCount}
        pendingCapacitacionesCount={pendingCapacitacionesCount}
        pendingGraficosCount={pendingGraficosCount}
        pendingInstitucionalCount={pendingInstitucionalCount}
      />
      
      <div className="admin-main-wrapper">
        <AdminHeader 
          userName={userName} 
          onLogout={() => setShowLogoutModal(true)} 
          activeTab={activeTab}
        />
        
        <main className="admin-content-area">
          {/* RENDERIZADO MODULAR DE TUS VISTAS */}
          {activeTab === "dashboard" && <AdminDashboardView />}
          {activeTab === "noticias" && (
            <AdminNoticiasView onPendingCountChange={setPendingNoticiasCount} />
          )}
          {activeTab === "servicios" && (
            <AdminEspecialidadesServiciosView
              onPendingCountChange={setPendingEspecialidadesCount}
            />
          )}
          {activeTab === "profesionales" && (
            <AdminProfesionalesView
              onPendingCountChange={setPendingProfesionalesCount}
            />
          )}
          {activeTab === "documentacion" && (
            <AdminDocumentacionView
              onPendingCountChange={setPendingDocumentosCount}
            />
          )}
          {activeTab === "capacitaciones" && (
            <AdminCapacitacionesView onPendingCountChange={setPendingCapacitacionesCount} />
          )}
          {activeTab === "residencias" && (
            <AdminResidenciasView
              onPendingCountChange={setPendingResidenciasCount}
            />
          )}
          {activeTab === "graficos" && <AdminContenidoGraficoView onPendingCountChange={setPendingGraficosCount} />}
          {activeTab === "institucional" && <AdminInstitucionalView onPendingCountChange={setPendingInstitucionalCount} />}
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
