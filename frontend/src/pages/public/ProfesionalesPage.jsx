import { useState, useEffect, useRef, useMemo } from "react";
import { useBloquearScrollFondo } from "../../hooks/useBloquearScrollFondo.js";
import { useDialogo } from "../../hooks/useDialogo.js";
import { createPortal } from "react-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import { Pause, Play } from "lucide-react";

import "swiper/css";
import "../../styles/pages/ProfesionalesPage.css";

import PageBanner from "../../components/PageBanner";
import AnimatedContent from "../../components/ui/AnimatedContent";
import { TarjetaProfesional, FichaProfesional } from "../../components/profesionales/ProfesionalPortal";
import PortalLoader from "../../components/ui/PortalLoader";
import { getProfesionales } from "../../api/profesionales.api";
import { usePageMeta } from "../../hooks/usePageMeta.js";
import { activarConTeclado } from "../../utils/accesibilidad.js";

// Orden alfabético en español (las tildes no mandan al final de la lista).
const ordenarNombres = (lista) => [...lista].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));

const normalizeText = (text) => {
  if (!text) return "";
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
};

const SpecialtyRow = ({ especialidad, profesionales, onSelectProf }) => {
  
  // Guardamos el carrusel para mover con las flechas
  const swiperRef = useRef(null);

  // Pausa del movimiento automático (WCAG 2.2.2): con el botón, si la persona pidió reducir
  // el movimiento en su sistema, o mientras el foco del teclado está en el carrusel.
  const [pausado, setPausado] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  const [conFoco, setConFoco] = useState(false);

  useEffect(() => {
    const autoplay = swiperRef.current?.autoplay;
    if (!autoplay) return;
    if (pausado || conFoco) autoplay.stop();
    else autoplay.start();
  }, [pausado, conFoco]);

  // Con 3 o más profesionales: carrusel infinito con el del medio destacado.
  // Con 1 o 2: se muestran todos juntos y centrados, sin loop.
  const isCarousel = profesionales.length >= 3;

  // Swiper necesita varios slides de sobra para hacer el loop.
  // Si hay pocos, repetimos la lista hasta tener al menos 6.
  let slides = profesionales;
  if (isCarousel) {
    while (slides.length < 6) slides = [...slides, ...profesionales];
  }

  return (
    <div className="specialty-active-header" style={{ marginBottom: "60px" }}>
      <div className="specialty-badge">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
          <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
          <circle cx="20" cy="10" r="2" />
        </svg>
        <span>{profesionales[0]?.esServicioClave ? "SERVICIO CLAVE" : "ESPECIALIDAD MÉDICA"}</span>
      </div>
      <h2 className="active-specialty-title">{especialidad}</h2>
      <p className="active-specialty-subtitle">Staff de Profesionales</p>
      {isCarousel && (
        <button
          type="button"
          className="specialty-pausa-btn"
          onClick={() => setPausado((p) => !p)}
          aria-pressed={pausado}
          aria-label={`${pausado ? "Reanudar" : "Pausar"} el movimiento de los profesionales de ${especialidad}`}
        >
          {pausado ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
          <span aria-hidden="true">{pausado ? "Reanudar" : "Pausar"}</span>
        </button>
      )}

      <div
        className="carousel-viewport-wrapper"
        onFocus={() => setConFoco(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setConFoco(false);
        }}
      >
        {profesionales.length > 1 && (
          <button
            type="button"
            className="carousel-nav-btn prev-btn"
            onClick={() => swiperRef.current?.slidePrev()}
            aria-label={`Ver profesional anterior de ${especialidad}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        <div className={`doctors-cards-track ${profesionales.length <= 1 ? "single-slide-track" : ""}`}>
          <Swiper
            modules={[Autoplay]}
            onSwiper={(swiper) => {
              swiperRef.current = swiper;
              if (pausado) swiper.autoplay?.stop();
            }}
            spaceBetween={28}
            slidesPerView={1}
            speed={750}
            centeredSlides={isCarousel}
            loop={isCarousel}
            watchSlidesProgress
            autoplay={
              isCarousel
                ? {
                    delay: 3200,
                    disableOnInteraction: false,
                    pauseOnMouseEnter: true,
                  }
                : false
            }
            breakpoints={{
              640: {
                slidesPerView: isCarousel ? 2 : profesionales.length,
                centeredSlides: false,
              },
              1024: {
                slidesPerView: isCarousel ? 3 : profesionales.length,
                centeredSlides: isCarousel,
              },
            }}
            className={isCarousel ? "mySwiper" : "mySwiper few-slides"}
          >
            {slides.map((prof, i) => (
              <SwiperSlide key={`${prof.id}-${i}`} className="doctor-swiper-slide">
                <TarjetaProfesional
                  prof={prof}
                  onClick={() => onSelectProf(prof)}
                  onKeyDown={(e) => activarConTeclado(e, () => onSelectProf(prof))}
                />
              </SwiperSlide>
            ))}
          </Swiper>
        </div>

        {profesionales.length > 1 && (
          <button
            type="button"
            className="carousel-nav-btn next-btn"
            onClick={() => swiperRef.current?.slideNext()}
            aria-label={`Ver profesional siguiente de ${especialidad}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

const ProfesionalesPage = () => {
  usePageMeta("Profesionales", "Equipo de profesionales del Hospital Interdistrital Evita, organizado por especialidad.");
  const [profesionalesDb, setProfesionalesDb] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedService, setSelectedService] = useState("Todos los Servicios");
  const [selectedSpecialty, setSelectedSpecialty] = useState("Especialidades (Todas)");
  const [selectedProf, setSelectedProf] = useState(null);
  useBloquearScrollFondo(Boolean(selectedProf));

  const searchInputRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    const fetchProfesionales = async () => {
      try {
        // Cliente compartido (api/axiosConfig.js): misma URL base y timeout que el resto del portal.
        const data = await getProfesionales();
        if (isMounted) {
          setProfesionalesDb((Array.isArray(data) ? data : []).filter((p) => p.publicado));
        }
      } catch (error) {
        console.error("Error al cargar los profesionales:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchProfesionales();
    return () => {
      isMounted = false;
    };
  }, []);

  // La opción "todos" va siempre primera; el resto, en orden alfabético.
  const serviciosList = useMemo(
    () => ["Todos los Servicios", ...ordenarNombres(new Set(profesionalesDb.filter((p) => p.esServicioClave).map((p) => p.especialidadNombre)))],
    [profesionalesDb]
  );

  const especialidadesList = useMemo(
    () => ["Especialidades (Todas)", ...ordenarNombres(new Set(profesionalesDb.filter((p) => !p.esServicioClave).map((p) => p.especialidadNombre)))],
    [profesionalesDb]
  );

  const fichaRef = useDialogo(Boolean(selectedProf));

  // Escape cierra la ficha del profesional.
  useEffect(() => {
    if (!selectedProf) return undefined;
    const alPresionar = (e) => {
      if (e.key === "Escape") setSelectedProf(null);
    };
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [selectedProf]);

  const handleReset = () => {
    setSearchQuery("");
    setSelectedService("Todos los Servicios");
    setSelectedSpecialty("Especialidades (Todas)");
    searchInputRef.current?.focus();
  };

  const scrollToSearch = () => {
    searchInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    searchInputRef.current?.focus();
  };

  const handleServiceChange = (e) => {
    setSelectedService(e.target.value);
    if (e.target.value !== "Todos los Servicios") setSelectedSpecialty("Especialidades (Todas)");
  };
  const handleSpecialtyChange = (e) => {
    setSelectedSpecialty(e.target.value);
    if (e.target.value !== "Especialidades (Todas)") setSelectedService("Todos los Servicios");
  };

  const normalizedSearch = normalizeText(searchQuery.trim());

  const groupedData = profesionalesDb.reduce((acc, prof) => {
    const key = prof.especialidadNombre;
    if (!acc[key]) acc[key] = { especialidad: key, isServicio: prof.esServicioClave, profesionales: [] };
    acc[key].profesionales.push(prof);
    return acc;
  }, {});

  const filteredData = Object.values(groupedData)
    .map((area) => {
      const filteredProfs = area.profesionales.filter((p) => {
        const full = normalizeText(`${p.nombre} ${p.apellido} ${p.matricula || ""} ${p.cargo || ""} ${p.especialidadNombre || ""}`);
        return full.includes(normalizedSearch);
      });
      return { ...area, profesionales: filteredProfs };
    })
    .filter((area) => {
      let matchArea = true;
      if (selectedService !== "Todos los Servicios") matchArea = area.especialidad === selectedService;
      else if (selectedSpecialty !== "Especialidades (Todas)") matchArea = area.especialidad === selectedSpecialty;
      return matchArea && area.profesionales.length > 0;
    });

  const isDefaultView = !searchQuery && selectedService === "Todos los Servicios" && selectedSpecialty === "Especialidades (Todas)";
  const dataToRender = isDefaultView ? filteredData.slice(0, 4) : filteredData;

  return (
    <main id="contenido" tabIndex={-1} className="profesionales-page medical-directory-container">

      <PageBanner
        currentPage="Profesionales"
        title="NUESTRO EQUIPO MÉDICO"
        subtitle="Conocé a los profesionales que forman parte de nuestra institución."
      />

      <AnimatedContent distance={30} direction="vertical" delay={0.1}>
        <section className="search-filter-section" aria-label="Búsqueda de profesionales y especialidades">
          <div className="search-input-wrapper">
            <svg className="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              className="search-input-field"
              aria-label="Buscar profesional por nombre, matrícula, cargo o especialidad"
              placeholder="Buscar por nombre, matrícula, cargo o especialidad..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="filter-dropdowns-row">
            <div className="custom-select-box">
              <select className="select-element" aria-label="Filtrar por servicio" value={selectedService} onChange={handleServiceChange}>
                {serviciosList.map((srv, idx) => (
                  <option key={idx} value={srv}>{srv}</option>
                ))}
              </select>
              <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>

            <div className="custom-select-box">
              <select className="select-element" aria-label="Filtrar por especialidad" value={selectedSpecialty} onChange={handleSpecialtyChange}>
                {especialidadesList.map((esp, idx) => (
                  <option key={idx} value={esp}>{esp}</option>
                ))}
              </select>
              <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>

            <button type="button" className="btn-reset-filters" onClick={handleReset}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <polyline points="3 3 3 8 8 8" />
              </svg>
              <span>Restablecer</span>
            </button>
          </div>
        </section>
      </AnimatedContent>

      {/* Avisa al lector de pantalla cuántos resultados hay al buscar o filtrar (WCAG 4.1.3). */}
      <p className="solo-lector" role="status" aria-live="polite">
        {loading || isDefaultView
          ? ""
          : `${filteredData.reduce((total, area) => total + area.profesionales.length, 0)} profesionales encontrados`}
      </p>

      <div style={{ width: "100%", maxWidth: "1600px", padding: "0 20px" }}>
        {loading ? (
          <PortalLoader message="Cargando directorio médico..." />
        ) : dataToRender.length > 0 ? (
          dataToRender.map((area, index) => (
            <AnimatedContent key={area.especialidad} distance={24} direction="vertical" delay={Math.min(index * 0.06, 0.2)}>
              <SpecialtyRow
                especialidad={area.especialidad}
                profesionales={area.profesionales}
                onSelectProf={setSelectedProf}
              />
            </AnimatedContent>
          ))
        ) : (
          <div style={{ textAlign: "center", padding: "60px 0", color: "#64748b" }}>
            <svg width="50" height="50" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" style={{ marginBottom: "15px", opacity: 0.5 }}>
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <h2>No se encontraron profesionales.</h2>
            <p>Probá cambiando los filtros o el texto de búsqueda.</p>
          </div>
        )}
      </div>

      {!loading && filteredData.length > 0 && (
        <div className="bottom-explore-action">
          <button type="button" className="btn-explore-specialties" onClick={scrollToSearch}>
            <svg className="explore-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span>Explorar más especialidades y servicios</span>
            <svg className="explore-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
          </button>
        </div>
      )}

      {selectedProf &&
        createPortal(
          <div className="prof-modal-overlay" onClick={() => setSelectedProf(null)}>
            <div
              className="prof-modal-content"
              onClick={(e) => e.stopPropagation()}
              ref={fichaRef}
              role="dialog"
              aria-modal="true"
              aria-label={`Ficha de ${[selectedProf.nombre, selectedProf.apellido].filter(Boolean).join(" ") || "profesional"}`}
              tabIndex={-1}
            >
              <button
                type="button"
                className="prof-modal-close"
                onClick={() => setSelectedProf(null)}
                title="Cerrar ventana"
                aria-label="Cerrar ventana"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6L6 18M6 6l12 12"></path>
                </svg>
              </button>

              <FichaProfesional prof={selectedProf} />
            </div>
          </div>,
          document.body
        )}
    </main>
  );
};

export default ProfesionalesPage;