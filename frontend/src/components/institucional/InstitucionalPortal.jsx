import { useRef } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import "swiper/css";
import "../../styles/pages/AboutPage.css";
import fotoSede from "../../assets/foto-sede.jpg";
import fotoAutoridad from "../../assets/imagen-temporal-autoridades.jpg";
import { DEFAULT_SEDE_CENTRAL } from "../../utils/contenidoGraficoPresets.js";

// Piezas de "Acerca de" que se administran desde Institucional. Las usan el portal (pages/public/AboutPage.jsx) y la
// vista previa de los paneles (components/ui/VistaPortalInstitucional.jsx), así se ven iguales.

/** Tarjeta de la sede central. Sin datos todavía (cargando), muestra los predeterminados. */
export const TarjetaSede = ({ sede }) => {
  const datos = sede || DEFAULT_SEDE_CENTRAL;
  return (
    <div className="single-sede-card">
      <div className="sede-img-box">
        <img src={datos.imagenUrl || fotoSede} alt={datos.altText} />
      </div>

      <div className="sede-description-box">
        <span className="sede-tag">{datos.tagSuperior}</span>
        <h3 className="sede-title">{datos.titulo}</h3>
        <p className="sede-address">
          <strong>Ubicación:</strong> {datos.direccion}
        </p>
        <p className="sede-desc-text">{datos.parrafoDescripcion}</p>
        {datos.badgeAtencion && (
          <div className="sede-badge-list">
            <span className="badge-item">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              {datos.badgeAtencion}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const TarjetaAutoridad = ({ autoridad }) => (
  <article className="authority-card">
    <div className="authority-img-box">
      <img
        src={autoridad.imagenUrl || fotoAutoridad}
        alt={autoridad.nombre}
        onError={(e) => {
          e.target.src = fotoAutoridad;
        }}
      />
    </div>
    <div className="authority-info">
      <span className="authority-role">{autoridad.cargo}</span>
      <h3 className="authority-name">{autoridad.nombre}</h3>
      {autoridad.descripcion && <p className="authority-spec">{autoridad.descripcion}</p>}
    </div>
  </article>
);

/** Carrusel de autoridades. `automatico` en false: en la vista previa no avanza solo, para poder revisar el orden. */
export const CarruselAutoridades = ({ autoridades, automatico = true }) => {
  const swiperRef = useRef(null);
  const varias = autoridades.length > 1;
  return (
    <div className="authorities-carousel-wrap">
      {varias && (
        <button
          type="button"
          className="authorities-nav-btn prev-btn"
          onClick={() => swiperRef.current?.slidePrev()}
          aria-label="Ver autoridad anterior"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      <div className="authorities-cards-track">
        <Swiper
          modules={[Autoplay]}
          onSwiper={(swiper) => {
            swiperRef.current = swiper;
          }}
          spaceBetween={28}
          slidesPerView={1}
          speed={750}
          loop={autoridades.length > 3}
          autoplay={automatico && varias ? { delay: 3200, disableOnInteraction: false, pauseOnMouseEnter: true } : false}
          breakpoints={{
            640: { slidesPerView: Math.min(2, autoridades.length) },
            992: { slidesPerView: Math.min(3, autoridades.length) },
          }}
          className="authorities-swiper"
        >
          {autoridades.map((item) => (
            <SwiperSlide key={item.id ?? item.registroId} className="authorities-slide">
              <TarjetaAutoridad autoridad={item} />
            </SwiperSlide>
          ))}
        </Swiper>
      </div>

      {varias && (
        <button
          type="button"
          className="authorities-nav-btn next-btn"
          onClick={() => swiperRef.current?.slideNext()}
          aria-label="Ver autoridad siguiente"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}
    </div>
  );
};
