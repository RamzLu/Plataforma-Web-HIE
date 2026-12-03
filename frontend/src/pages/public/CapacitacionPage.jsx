import { useState, useEffect, useMemo, useRef } from "react";
import { useDialogo } from "../../hooks/useDialogo.js";
import { useBloquearScrollFondo } from "../../hooks/useBloquearScrollFondo.js";
import { createPortal } from "react-dom";
import "../../styles/pages/CapacitacionPage.css";
import { TarjetaCapacitacion, FichaCapacitacion } from "../../components/capacitaciones/CapacitacionPortal";
import { prepararCapacitacion, claveDeModalidad } from "../../utils/capacitacionPortal.js";
import AnimatedContent from "../../components/ui/AnimatedContent";
import PortalLoader from "../../components/ui/PortalLoader";
import PageBanner from "../../components/PageBanner";

import fondoBanner from "../../assets/banner_capacitaciones.png";
import { getCapacitacionesPublicas } from "../../api/capacitaciones.api";
import { sanitizeUrl } from "../../utils/sanitizeUrl";
import { usePageMeta } from "../../hooks/usePageMeta.js";

const FILTROS_FORMATO = [
  { id: "all", label: "TODOS", icon: "grid_view" },
  { id: "video", label: "VIDEO", icon: "play_circle" },
  { id: "imagen", label: "IMAGEN", icon: "image" },
  { id: "pdf", label: "DOCUMENTO", icon: "picture_as_pdf" },
];

const FILTROS_MODALIDAD = [
  { id: "all", label: "TODAS", icon: "dashboard" },
  { id: "presencial", label: "PRESENCIAL", icon: "apartment" },
  { id: "virtual", label: "VIRTUAL", icon: "laptop_chromebook" },
  { id: "hibrido", label: "HÍBRIDO", icon: "hub" },
];

const parseVideoUrl = (url) => {
  if (!url || typeof url !== "string") return { isEmbed: false, isVertical: false, src: "" };
  const clean = url.trim();

  const ytShortMatch = clean.match(/(?:youtube\.com\/shorts\/)([\w-]{11})/i);
  if (ytShortMatch && ytShortMatch[1]) {
    return {
      isEmbed: true,
      isVertical: true,
      src: `https://www.youtube-nocookie.com/embed/${ytShortMatch[1]}?autoplay=1&rel=0&modestbranding=1`,
    };
  }

  const ytMatch = clean.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/i);
  if (ytMatch && ytMatch[1]) {
    return {
      isEmbed: true,
      isVertical: false,
      src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=1&rel=0&modestbranding=1`,
    };
  }

  const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      isEmbed: true,
      isVertical: false,
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`,
    };
  }

  const safeDirectSrc = sanitizeUrl(clean);
  return {
    isEmbed: false,
    isVertical: false,
    src: safeDirectSrc,
  };
};

const CapacitacionPage = () => {
  usePageMeta("Capacitación", "Cursos, jornadas y recursos de capacitación para profesionales de la salud del Hospital Interdistrital Evita.");
  const [capacitaciones, setCapacitaciones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [formatoFilter, setFormatoFilter] = useState("all");
  const [modalidadFilter, setModalidadFilter] = useState("all");
  const [selectedCurso, setSelectedCurso] = useState(null);
  const [activeVideo, setActiveVideo] = useState(null);
  const [isVerticalVideo, setIsVerticalVideo] = useState(false);
  const [activeImage, setActiveImage] = useState(null);

  const searchInputRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const fetchCapacitaciones = async () => {
      try {
        const data = await getCapacitacionesPublicas();
        setCapacitaciones(Array.isArray(data) ? data : []);
      } catch (err) {
        console.warn("No se pudieron cargar capacitaciones públicas desde el backend:", err);
        setErrorCarga(true);
      } finally {
        setLoading(false);
      }
    };
    fetchCapacitaciones();
  }, []);

  const handleCerrarVideo = () => {
    setActiveVideo(null);
    setIsVerticalVideo(false);
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setFormatoFilter("all");
    setModalidadFilter("all");
  };

  useBloquearScrollFondo(Boolean(selectedCurso || activeVideo || activeImage));
  // Ventanas usables con teclado y lector de pantalla; Escape ya lo maneja el efecto de abajo.
  const cursoRef = useDialogo(Boolean(selectedCurso));
  const videoRef = useDialogo(Boolean(activeVideo));
  const imagenRef = useDialogo(Boolean(activeImage));

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (activeImage) setActiveImage(null);
        else if (activeVideo) handleCerrarVideo();
        else if (selectedCurso) setSelectedCurso(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeImage, activeVideo, selectedCurso]);

  const handleAbrirVideo = (item) => {
    if (!item) return;
    const url = item.videoUrl || (item.archivoTipo === "video" ? item.archivoUrl : "");
    if (!url || url.startsWith("blob:")) {
      setSelectedCurso(item);
      return;
    }
    const parsed = parseVideoUrl(url);
    setIsVerticalVideo(Boolean(parsed.isVertical));
    setActiveVideo({
      titulo: item.titulo,
      ...parsed,
    });
  };

  const itemsFiltrados = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return capacitaciones.map(prepararCapacitacion).filter((item) => {
      const matchFormato =
        formatoFilter === "all" ||
        (formatoFilter === "video" && item.tieneVideo) ||
        (formatoFilter === "imagen" && item.tieneImagen) ||
        (formatoFilter === "pdf" && item.tieneDocumento);
      const matchModalidad = modalidadFilter === "all" || claveDeModalidad(item) === modalidadFilter;
      const matchSearch =
        !term ||
        (item.titulo && item.titulo.toLowerCase().includes(term)) ||
        (item.descripcion && item.descripcion.toLowerCase().includes(term)) ||
        (item.modalidad && item.modalidad.toLowerCase().includes(term)) ||
        (item.disertantes && item.disertantes.toLowerCase().includes(term));

      return matchFormato && matchModalidad && matchSearch;
    });
  }, [capacitaciones, formatoFilter, modalidadFilter, searchTerm]);

  return (
    <main id="contenido" tabIndex={-1} className="documentacion-page capacitacion-page-root">
      <PageBanner
        currentPage="capacitaciones"
        title="CAPACITACIONES Y CHARLAS"
        subtitle="Capacitaciones, talleres formativos y charlas abiertas para toda la comunidad y el equipo de salud."
        image={fondoBanner}
        marginBottom={0}
      />

      <div className="documentacion-container capacitacion-container">
        <div className="doc-search-wrapper">
          <div className="doc-search-bar">
            <svg
              className="doc-search-icon"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              className="doc-search-input"
              aria-label="Buscar capacitación, taller, charla o ateneo"
              placeholder="Buscar capacitación, taller, charla o ateneo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <div className="doc-search-spacer" />
          </div>
        </div>

        <div className="cap-filters-container">
          <div className="cap-filter-row">
            <div className="cap-filter-header">
              <span className="material-symbols-outlined cap-filter-icon" aria-hidden="true">folder_open</span>
              <span>Formato de Contenido:</span>
            </div>
            <div className="cap-filters-group">
              {FILTROS_FORMATO.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  className={`filter-chip ${formatoFilter === fmt.id ? "active" : ""}`}
                  onClick={() => setFormatoFilter(fmt.id)}
                >
                  <span className="material-symbols-outlined filter-chip-icon" aria-hidden="true">{fmt.icon}</span>
                  <span>{fmt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="cap-filter-row">
            <div className="cap-filter-header">
              <span className="material-symbols-outlined cap-filter-icon" aria-hidden="true">tune</span>
              <span>Modalidad:</span>
            </div>
            <div className="cap-filters-group">
              {FILTROS_MODALIDAD.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  className={`filter-chip ${modalidadFilter === mod.id ? "active" : ""}`}
                  onClick={() => setModalidadFilter(mod.id)}
                >
                  <span className="material-symbols-outlined filter-chip-icon" aria-hidden="true">{mod.icon}</span>
                  <span>{mod.label}</span>
                </button>
              ))}
            </div>
          </div>

          {(formatoFilter !== "all" || modalidadFilter !== "all" || searchTerm) && (
            <div className="cap-filter-reset-wrap">
              <button
                type="button"
                className="cap-filter-reset-btn"
                onClick={handleResetFilters}
                title="Restablecer todos los filtros y búsqueda"
              >
                <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: "16px" }}>restart_alt</span>
                <span>Limpiar filtros</span>
              </button>
            </div>
          )}
        </div>

        <div className="w-full-anim-wrapper">
          <AnimatedContent distance={30} direction="vertical" delay={0.08}>
            <div className="cap-grid-section">
              <div className="cap-section-header">
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span className="cap-section-overline">
                    Ciclo de Formación {new Date().getFullYear()}
                  </span>
                  <h2 className="cap-section-title">
                    Capacitaciones y Charlas Comunitarias y Profesionales
                  </h2>
                </div>

                <div
                  className="cap-counter-box"
                  role="status"
                  aria-live="polite"
                >
                  <span className="material-symbols-outlined" aria-hidden="true">auto_stories</span>
                  <span id="training-counter">
                    Mostrando {itemsFiltrados.length} capacitaci
                    {itemsFiltrados.length === 1 ? "ón disponible" : "ones disponibles"}
                  </span>
                </div>
              </div>

              {loading ? (
                <PortalLoader message="Cargando capacitaciones institucionales..." />
              ) : itemsFiltrados.length === 0 ? (
                <div className="cap-no-results">
                  <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: "48px" }}>
                    sentiment_dissatisfied
                  </span>
                  <h3>
                    {errorCarga
                      ? "No pudimos cargar las capacitaciones"
                      : capacitaciones.length === 0
                      ? "Todavía no hay capacitaciones publicadas"
                      : "No se encontraron capacitaciones"}
                  </h3>
                  <p>
                    {errorCarga
                      ? "Probá de nuevo en unos minutos."
                      : capacitaciones.length === 0
                      ? "Volvé a visitar esta página más adelante."
                      : "Probá con otro término de búsqueda o elegí otra categoría."}
                  </p>
                  {capacitaciones.length > 0 && (
                    <button type="button" className="filter-chip active" onClick={handleResetFilters}>
                      Restablecer filtros
                    </button>
                  )}
                </div>
              ) : (
                <div className="cap-cards-grid" id="training-grid">
                  {itemsFiltrados.map((item, index) => (
                    <AnimatedContent
                      key={item.id || index}
                      distance={25}
                      direction="vertical"
                      delay={index * 0.05}
                      threshold={0.1}
                      style={{ height: "100%" }}
                    >
                      <TarjetaCapacitacion item={item} onAbrir={() => setSelectedCurso(item)} />
                    </AnimatedContent>
                  ))}
                </div>
              )}
            </div>
          </AnimatedContent>
        </div>

        <section className="cap-docencia-section">
          <div className="cap-docencia-card">
            <div className="cap-docencia-left">
              <div className="cap-docencia-icon-box" aria-hidden="true">
                <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: "26px" }}>
                  menu_book
                </span>
              </div>
              <div className="cap-docencia-text-group" style={{ display: "flex", flexDirection: "column" }}>
                <h2 className="cap-docencia-title">
                  Revista Científica y Publicaciones Médicas
                </h2>
                <p className="cap-docencia-desc">
                  ¿Querés conocer más? ¿Sos especialista y querés investigar o ver material clínico específico?
                  Ingresá a nuestra revista científica para acceder a artículos, protocolos e investigaciones especializadas del hospital.
                </p>
              </div>
            </div>

            <div className="cap-docencia-right">
              <a
                className="cap-docencia-btn"
                href="https://revista.hospitalinterdistrital.gob.ar"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>INGRESAR A LA REVISTA</span>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="7" y1="17" x2="17" y2="7" />
                  <polyline points="7 7 17 7 17 17" />
                </svg>
              </a>
            </div>
          </div>
        </section>
      </div>

      {selectedCurso && createPortal(
        <div
          className="cap-modal-overlay"
          onClick={() => setSelectedCurso(null)}
        >
          <div
            className="cap-modal-content"
            onClick={(e) => e.stopPropagation()}
            ref={cursoRef}
            role="dialog"
            aria-modal="true"
            aria-label={selectedCurso.titulo}
            tabIndex={-1}
          >
            <FichaCapacitacion
              item={selectedCurso}
              onClose={() => setSelectedCurso(null)}
              onVideo={() => handleAbrirVideo(selectedCurso)}
              onImagen={() => setActiveImage({ url: selectedCurso.archivoUrl, titulo: selectedCurso.titulo })}
            />
          </div>
        </div>,
        document.body
      )}

      {activeVideo && createPortal(
        <div
          className="cap-video-modal-overlay"
          onClick={handleCerrarVideo}
        >
          <div
            className={`cap-video-modal-box ${isVerticalVideo ? "is-vertical" : ""}`}
            onClick={(e) => e.stopPropagation()}
            ref={videoRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Video: ${activeVideo.titulo}`}
            tabIndex={-1}
          >
            <div className="cap-video-modal-header">
              <div className="cap-video-modal-title-wrap">
                <span className={`cap-video-pill ${isVerticalVideo ? "is-vertical-pill" : ""}`}>
                  {isVerticalVideo ? "FORMATO VERTICAL" : "CLASE VIRTUAL"}
                </span>
                <h3 className="cap-video-modal-title" title={activeVideo.titulo}>
                  {activeVideo.titulo}
                </h3>
              </div>
              <div className="cap-video-modal-actions-right">
                <button
                  type="button"
                  className="cap-video-modal-rotate-btn"
                  onClick={() => setIsVerticalVideo((prev) => !prev)}
                  title={isVerticalVideo ? "Cambiar a formato horizontal / panorámico" : "Cambiar a formato vertical / móvil"}
                  aria-label="Cambiar formato del reproductor"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    {isVerticalVideo ? (
                      <rect x="2" y="5" width="20" height="14" rx="2" ry="2" />
                    ) : (
                      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                    )}
                  </svg>
                </button>
                <button
                  type="button"
                  className="cap-video-modal-close"
                  onClick={handleCerrarVideo}
                  aria-label="Cerrar video"
                >
                  &times;
                </button>
              </div>
            </div>

            <div className={`cap-video-frame-container ${isVerticalVideo ? "is-vertical" : ""}`}>
              {activeVideo.isEmbed ? (
                <iframe
                  src={activeVideo.src}
                  title={activeVideo.titulo}
                  className="cap-video-iframe"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : (
                <video
                  src={activeVideo.src}
                  controls
                  autoPlay
                  playsInline
                  className="cap-video-native-player"
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoHeight && v.videoWidth) {
                      setIsVerticalVideo(v.videoHeight > v.videoWidth);
                    }
                  }}
                >
                  Tu navegador no soporta la reproducción de video HTML5.
                </video>
              )}
            </div>

            <div className="cap-video-modal-footer">
              <p className="cap-video-modal-disclaimer">
                Hospital Interdistrital Evita • Formación continua institucional
              </p>
            </div>
          </div>
        </div>,
        document.body
      )}

      {activeImage && createPortal(
        <div
          className="cap-image-lightbox-overlay"
          onClick={() => setActiveImage(null)}
          ref={imagenRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen: ${activeImage.titulo || "capacitación"}`}
          tabIndex={-1}
        >
          <button
            type="button"
            className="cap-image-back-btn"
            onClick={() => setActiveImage(null)}
            title="Volver atrás"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" width="18" height="18">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
            <span>Volver</span>
          </button>

          <img
            src={activeImage.url}
            alt={activeImage.titulo || "Infografía ampliada"}
            className="cap-image-lightbox-clean-img"
            onClick={(e) => e.stopPropagation()}
          />
        </div>,
        document.body
      )}
    </main>
  );
};

export default CapacitacionPage;
