import { Link } from "react-router-dom"; 
import "../styles/sections/NewsSection.css";
import AnimatedContent from "../components/ui/AnimatedContent";

import { MapPin, Info, Navigation } from "lucide-react";

const NewsSection = () => {
  return (
    <section className="news-section" id="como-sacar-turno">
      <div className="news-container">
        {/* ENCABEZADO */}
        <AnimatedContent distance={40} direction="vertical" delay={0.1}>
          <div className="news-header">
            <div className="news-title-group">
              <span className="news-subtitle">REQUISITOS Y PROCEDIMIENTOS</span>
              <h2 className="news-title" id="turno-encabezado">CÓMO SACAR TURNO</h2>
            </div>
          </div>
        </AnimatedContent>

        <section className="editorial-columns-grid" aria-label="Información y servicios del hospital">
          
          {/* COLUMNA 1: ¿VENÍS POR PRIMERA VEZ? */}
          <AnimatedContent distance={50} direction="vertical" delay={0.15}>
            <section
              className="editorial-column"
              tabIndex={0}
              role="group"
              aria-labelledby="turno-encabezado turno-titulo-1"
              aria-describedby="turno-texto-1"
            >
              <div className="column-top-meta">
                <span className="category-tag">DERIVACIÓN</span>
              </div>

              <h3 className="editorial-title" id="turno-titulo-1">
                ¿VENÍS POR <br />
                <span className="title-light-blue">PRIMERA VEZ?</span>
              </h3>

              <p className="editorial-lead-text" id="turno-texto-1">
                Para la atención en consultorios de las diferentes especialidades, los pedidos son solicitados por sistema de <strong>referencia y contrarreferencia</strong> emitido por el Centro de Salud más cercano a tu domicilio.
              </p>

              <nav className="editorial-links-list" aria-label="Enlaces de derivación">
                {/* Usamos etiqueta <a> para garantizar el salto hacia el #autoridades */}
                <a href="/acerca-de#autoridades" className="editorial-sublink">
                  <span>CONOCÉ NUESTRAS AUTORIDADES</span>
                  <span className="link-arrow" aria-hidden="true">→</span>
                </a>
                
                {/* Como no tiene hash, usamos Link de React Router */}
                <Link to="/noticias" className="editorial-sublink">
                  <span>NUESTRAS NOTICIAS</span>
                  <span className="link-arrow" aria-hidden="true">→</span>
                </Link>
              </nav>

            </section>
          </AnimatedContent>

          {/* COLUMNA 2: PACIENTES INSTITUCIONALES */}
          <AnimatedContent distance={50} direction="vertical" delay={0.25}>
            <section
              className="editorial-column"
              tabIndex={0}
              role="group"
              aria-labelledby="turno-titulo-2"
              aria-describedby="turno-texto-2 turno-datos-2"
            >
              <div className="column-top-meta">
                <span className="category-tag">PRESENCIAL</span>
              </div>

              <h3 className="editorial-title" id="turno-titulo-2">
                PACIENTES <br />
                <span className="title-light-blue">INSTITUCIONALES</span>
              </h3>

              <p className="editorial-lead-text" id="turno-texto-2">
                Se brindan turnos con cada especialista según nuestro calendario mensual. Para su gestión presencial debés presentar:
              </p>

              <div className="meta-info-grid" id="turno-datos-2">
                <div className="meta-card">
                  <span className="meta-label">DOCUMENTO<span className="solo-lector">: </span></span>
                  <span className="meta-value">D.N.I. del paciente<span className="solo-lector">. </span></span>
                </div>
                <div className="meta-card">
                  <span className="meta-label">ORDEN<span className="solo-lector">: </span></span>
                  <span className="meta-value">Interconsulta<span className="solo-lector">. </span></span>
                </div>
                <div className="meta-card">
                  <span className="meta-label">HORARIO<span className="solo-lector">: </span></span>
                  <span className="meta-value">Desde las 06:00 Hs.<span className="solo-lector"> </span></span>
                </div>
                <div className="meta-card">
                  <span className="meta-label">VENTANILLA<span className="solo-lector">: </span></span>
                  <span className="meta-value">Av. 28 de Junio Nº 250<span className="solo-lector">. </span></span>
                </div>
              </div>

              <nav className="editorial-links-list" aria-label="Especialidades">
                <Link to="/especialidades" className="editorial-sublink">
                  <span>ESPECIALIDADES MÉDICAS ACTIVAS</span>
                  <span className="link-arrow" aria-hidden="true">→</span>
                </Link>
              </nav>

            </section>
          </AnimatedContent>

          {/* COLUMNA 3: INFORMACIÓN IMPORTANTE */}
          <AnimatedContent distance={50} direction="vertical" delay={0.35}>
            <section
              className="editorial-column"
              tabIndex={0}
              role="group"
              aria-labelledby="turno-titulo-3"
              aria-describedby="turno-alerta-3 turno-texto-3"
            >
              <div className="column-top-meta">
                <span className="category-tag alert-tag">PROTOCOLO</span>
              </div>

              <h3 className="editorial-title" id="turno-titulo-3">
                INFORMACIÓN <br />
                <span className="title-light-red">IMPORTANTE</span>
              </h3>

              <div className="editorial-alert-box">
                <p className="alert-text" id="turno-alerta-3">
                  Los turnos <strong>NO SE BRINDAN TELEFÓNICAMENTE</strong> a pacientes.
                </p>
              </div>

              <p className="editorial-lead-text" id="turno-texto-3">
                Para reagendar o cancelar un turno otorgado, debés dar aviso presencial o telefónico con al menos <strong>24 hs. de anticipación</strong> para disponer del cupo.
              </p>

              <nav className="editorial-links-list" aria-label="Enlaces institucionales">
                <a href="/noticias#articulos-medicos" className="editorial-sublink">
                  <span>ARTÍCULOS MÉDICOS</span>
                  <span className="link-arrow" aria-hidden="true">→</span>
                </a>
                <a href="/acerca-de#video" className="editorial-sublink">
                  <span>VIDEO INSTITUCIONAL</span>
                  <span className="link-arrow" aria-hidden="true">→</span>
                </a>
              </nav>

            </section>
          </AnimatedContent>
        </section>

        <AnimatedContent distance={50} direction="vertical" delay={0.45}>
          <section className="location-banner" aria-label="Información de la sede">
            <div className="location-left-group">
              <div className="location-icon-bubble" aria-hidden="true">
                <MapPin size={22} strokeWidth={2.2} />
              </div>
              <div className="location-text-group">
                <span className="location-subtitle">SEDE HOSPITALARIA CENTRAL</span>
                <h3 className="location-title">Ubicación e información de la Sede</h3>
                <p className="location-address" id="sede-direccion">
                  Av. José de Luca Barberis Nº 250, Formosa, Argentina
                </p>
              </div>
            </div>

            <div className="location-actions">
              <Link 
                to="/acerca-de#sede-central" 
                className="btn-building-info" 
                style={{ textDecoration: 'none' }}
              >
                <Info size={16} strokeWidth={2.2} />
                Información del Edificio
              </Link>

              {/* Botón 2: Dispara el evento que abre el Modal de Ubicación */}
              <button 
                type="button"
                onClick={() => window.dispatchEvent(new Event("openLocationModal"))}
                className="btn-how-to-arrive" 
                aria-describedby="sede-direccion"
                style={{ cursor: 'pointer' }}
              >
                <Navigation size={16} strokeWidth={2.2} />
                Cómo llegar
              </button>
            </div>
          </section>
        </AnimatedContent>

      </div>
    </section>
  );
};

export default NewsSection;