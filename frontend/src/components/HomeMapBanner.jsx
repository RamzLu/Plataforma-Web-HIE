import { Link } from "react-router-dom";
import "../styles/sections/HomeMapBanner.css";
import AnimatedContent from "./ui/AnimatedContent";
import planoThumb from "../assets/plano-hospital-actual.webp";

const HomeMapBanner = () => {
  return (
    <section className="home-map-banner-section">
      <div className="home-map-banner-container">
        <AnimatedContent distance={45} direction="vertical" delay={0.1}>
          <div className="home-map-banner-card">
            <div className="home-map-banner-text">
              <span className="banner-tag">INSTALACIONES Y SERVICIOS</span>
              <h2 className="banner-title">PLANO Y DISTRIBUCIÓN POR ÁREAS</h2>
              <p className="banner-desc">
                Conocé la ubicación de cada servicio médico, consultorios
                ambulatorios, quirófanos y accesos principales dentro del Hospital
                Interdistrital Evita.
              </p>
              <Link 
                to="/plano" 
                onClick={() => window.scrollTo(0, 0)}
                className="banner-btn"
              >
                <span>EXPLORAR PLANO INTERACTIVO</span>
                <span className="arrow">→</span>
              </Link>
            </div>

            <div className="home-map-banner-preview">
              <img src={planoThumb} alt="Plano de la planta baja del hospital con sus sectores y accesos" loading="lazy" decoding="async" />
            </div>
          </div>
        </AnimatedContent>
      </div>
    </section>
  );
};

export default HomeMapBanner;