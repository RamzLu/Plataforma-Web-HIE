import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { MapPin, Map as MapIcon, Menu, X } from "lucide-react";
import "../../styles/layout/Header.css";
import logoCompleto from "../../assets/logo-hie-oficial.png";
import HospitalLocationModal from "../ui/HospitalLocationModal"; 

const SECCIONES = [
  { ruta: "/", nombre: "INICIO" },
  { ruta: "/especialidades", nombre: "ESPECIALIDADES" },
  { ruta: "/noticias", nombre: "NOTICIAS" },
  { ruta: "/documentacion", nombre: "DOCUMENTACIÓN" },
  { ruta: "/capacitacion", nombre: "CAPACITACIÓN" },
  { ruta: "/residencias", nombre: "RESIDENCIAS" },
  { ruta: "/profesionales", nombre: "PROFESIONALES" },
  { ruta: "/acerca-de", nombre: "ACERCA DE" },
];

// Lleva el foco al contenido de la página sin pasar por el menú (WCAG 2.4.1).
const saltarAlContenido = (e) => {
  const contenido = document.getElementById("contenido");
  if (!contenido) return;
  e.preventDefault();
  contenido.focus({ preventScroll: true });
  contenido.scrollIntoView({ block: "start" });
};

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false); 
  const location = useLocation();
  const isActive = (path) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const sidebarRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    const handleOpenModal = () => setIsLocationModalOpen(true);
    window.addEventListener("openLocationModal", handleOpenModal);
    
    return () => window.removeEventListener("openLocationModal", handleOpenModal);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        isMenuOpen &&
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target)
      ) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isMenuOpen]);

  const handleNavClick = () => {
    window.scrollTo(0, 0);
    setIsMenuOpen(false);
  };

  return (
    <header className="hospital-header-container">
      <a href="#contenido" className="saltar-contenido" onClick={saltarAlContenido}>
        Saltar al contenido
      </a>
      <div className="hospital-main-nav">
        <Link to="/" className="brand-container" onClick={handleNavClick}>
          <img src={logoCompleto} alt="Hospital Interdistrital Evita" className="header-logo-img" />
          <div className="header-brand-text">
            <span className="header-brand-line">HOSPITAL</span>
            <span className="header-brand-line">INTERDISTRITAL</span>
            <span className="header-brand-evita">
              EVITA <span className="header-brand-formosa">FORMOSA</span>
            </span>
          </div>
        </Link>
        <div 
          ref={sidebarRef} 
          className={`nav-content-wrapper ${isMenuOpen ? "active" : ""}`}
        >
          <nav aria-label="Menú principal">
            <ul className="nav-menu-list" id="menu-principal">
              {SECCIONES.map(({ ruta, nombre }) => (
                <li key={ruta}>
                  <Link
                    to={ruta}
                    onClick={handleNavClick}
                    className={`nav-link-item ${isActive(ruta) ? "active" : ""}`}
                    aria-current={isActive(ruta) ? "page" : undefined}
                  >
                    {nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="header-controls">
          <div className="nav-actions-group">
            <button 
              type="button"
              onClick={() => {
                handleNavClick(); 
                setIsLocationModalOpen(true); 
              }} 
              className="btn-location-action" 
              title="Ubicación"
            >
              <div className="action-icon-bubble">
                <MapPin size={15} strokeWidth={2.5} aria-hidden="true" />
              </div>
              <div className="action-text-wrapper">
                <span className="action-eyebrow">ACCESO</span>
                <span className="action-title">Ubicación</span>
              </div>
            </button>

            <Link to="/plano" onClick={handleNavClick} className="btn-blueprint-action" title="Plano Institucional">
              <MapIcon size={18} strokeWidth={2.2} className="blueprint-icon" aria-hidden="true" />
              <div className="action-text-wrapper">
                <span className="action-eyebrow">EDIFICIO</span>
                <span className="action-title">Plano Institucional</span>
              </div>
            </Link>
          </div>

          <button type="button" 
            ref={buttonRef}
            className="mobile-menu-btn" 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isMenuOpen}
            aria-controls="menu-principal"
          >
            {isMenuOpen ? <X size={28} aria-hidden="true" /> : <Menu size={28} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="hospital-bottom-gradient-border"></div>
      <HospitalLocationModal 
        isOpen={isLocationModalOpen} 
        onClose={() => setIsLocationModalOpen(false)} 
      />
    </header>
  );
};

export default Header;