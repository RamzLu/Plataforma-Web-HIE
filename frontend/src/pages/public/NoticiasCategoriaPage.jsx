import { useState, useEffect, useRef } from "react";
import { useBloquearScrollFondo } from "../../hooks/useBloquearScrollFondo.js";
import { useDialogo } from "../../hooks/useDialogo.js";
import { sanitizeHtml } from "../../utils/sanitizeHtml.js";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { PAGINAS_CATEGORIA_NOTICIAS, normalizarCategoria } from "../../utils/categoriasNoticias.js";
import { getNoticias } from "../../api/noticias.api.js";
import DefaultNewsImage from "../../components/ui/DefaultNewsImage";
import PortalLoader from "../../components/ui/PortalLoader";
import PageBanner from "../../components/PageBanner";
import avatarHospital from "../../assets/logo-hie-oficial.png";
import fondoBannerNoticias from "../../assets/banner_noticias.png";
import "../../styles/pages/NoticiasPage.css";
import { usePageMeta } from "../../hooks/usePageMeta.js";
import { activarConTeclado } from "../../utils/accesibilidad.js";

const CATEGORY_MAP = PAGINAS_CATEGORIA_NOTICIAS;
const normalizeCategoryName = normalizarCategoria;

const cleanHtmlText = (html) => {
  if (!html || typeof html !== "string") return "";
  return html.replace(/<[^>]*>?/gm, "").replace(/&nbsp;/g, " ").trim();
};

const NoticiasCategoriaPage = () => {
  const { categoria } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // /noticias/dengue?noticia=ID abre esa noticia. Se lee una sola vez al entrar.
  const noticiaPedidaRef = useRef(searchParams.get("noticia"));
  
  const sliderRef = useRef(null);
  // Mismo carrusel que "Últimas noticias": flechas en PC, deslizar con el dedo en el celular.
  const desplazarNoticias = (direccion) => {
    const lista = sliderRef.current;
    if (!lista) return;
    const tarjeta = lista.querySelector(".full-news-card");
    const paso = (tarjeta ? tarjeta.offsetWidth + 20 : 320) * (window.innerWidth < 900 ? 1 : 2);
    lista.scrollBy({ left: direccion === "left" ? -paso : paso, behavior: "smooth" });
  };
  const [noticias, setNoticias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedNews, setSelectedNews] = useState(null);
  const [lightbox, setLightbox] = useState({ isOpen: false, images: [], index: 0 });
  useBloquearScrollFondo(Boolean(selectedNews) || lightbox.isOpen);
  // Al cerrar se quita ?noticia= de la dirección: recargar no la vuelve a abrir.
  const cerrarNoticia = () => {
    setSelectedNews(null);
    if (searchParams.has("noticia")) {
      const siguientes = new URLSearchParams(searchParams);
      siguientes.delete("noticia");
      setSearchParams(siguientes, { replace: true });
    }
  };
  const noticiaRef = useDialogo(Boolean(selectedNews), cerrarNoticia);
  const galeriaRef = useDialogo(lightbox.isOpen, () => setLightbox({ isOpen: false, images: [], index: 0 }));

  const dbCategoryName = CATEGORY_MAP[categoria];
  usePageMeta(dbCategoryName ? `Noticias: ${dbCategoryName}` : "Noticias");

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!dbCategoryName) {
      navigate("/noticias");
      return;
    }
    localStorage.setItem(`visited_${categoria}`, Date.now().toString());

    const fetchNoticiasCategoria = async () => {
      setLoading(true);
      try {
        const data = await getNoticias(false);
        // Coincide con el nombre de la clasificación ("Cáncer de Mama") o con su dirección ("cancer-mama").
        const clavesValidas = [normalizeCategoryName(dbCategoryName), normalizeCategoryName(categoria)];

        const noticiasFiltradas = data
          .filter(n => clavesValidas.includes(normalizeCategoryName(n.category)))
          .map(noticia => ({
            id: noticia.id,
            title: noticia.title || noticia.titulo,
            body: noticia.body || [noticia.contenido],
            date: noticia.date || "Hoy",
            category: noticia.category,
            images: noticia.images || []
          }))
          .sort((a, b) => b.id - a.id);

        setNoticias(noticiasFiltradas);
        const pedida = noticiaPedidaRef.current && noticiasFiltradas.find((n) => String(n.id) === String(noticiaPedidaRef.current));
        if (pedida) setSelectedNews(pedida);
      } catch (error) {
        console.error("Error al cargar noticias de la categoría:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchNoticiasCategoria();
  }, [categoria, dbCategoryName, navigate]);

  const openLightbox = (images, index) => setLightbox({ isOpen: true, images, index });
  const closeLightbox = () => setLightbox({ isOpen: false, images: [], index: 0 });

  return (
    <main id="contenido" tabIndex={-1} className="noticias-page">
      <PageBanner
        parentLabel="NOTICIAS"
        parentPath="/noticias"
        currentPage={dbCategoryName?.toUpperCase()}
        title={`NOTICIAS: ${dbCategoryName?.toUpperCase()}`}
        subtitle={`Artículos médicos, novedades y campañas de concientización sobre ${dbCategoryName}.`}
        image={fondoBannerNoticias}
      >
        <button type="button" 
          onClick={() => navigate('/noticias')}
          style={{ 
            display: 'inline-flex', 
            alignItems: 'center', 
            gap: '8px', 
            padding: '10px 20px', 
            backgroundColor: '#006eb3', 
            color: '#ffffff', 
            border: 'none', 
            borderRadius: '6px', 
            cursor: 'pointer', 
            fontWeight: '600', 
            fontSize: '0.9rem',
            transition: 'all 0.2s ease',
            boxShadow: '0 4px 6px rgba(0, 110, 179, 0.2)'
          }}
          onMouseOver={(e) => { 
            e.currentTarget.style.backgroundColor = '#004d80'; 
            e.currentTarget.style.transform = 'translateY(-2px)'; 
          }}
          onMouseOut={(e) => { 
            e.currentTarget.style.backgroundColor = '#006eb3'; 
            e.currentTarget.style.transform = 'translateY(0)'; 
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          Volver a Noticias Generales
        </button>
      </PageBanner>

      <div className="noticias-page-container" style={{ padding: "60px 20px", margin: "0 auto" }}>
        <h2 className="solo-lector">Publicaciones</h2>
        
        {loading ? (
          <PortalLoader message="Cargando artículos..." />
        ) : noticias.length > 0 ? (
          <div className="slider-wrapper">
            <button type="button" className="slider-arrow left-arrow" onClick={() => desplazarNoticias("left")} aria-label="Ver noticias anteriores"><span aria-hidden="true">&#10094;</span></button>
            <div className="news-slider" ref={sliderRef}>
            {noticias.map((news) => {
              const plainText = cleanHtmlText(news.body[0]);
              return (
                 <article
                   key={news.id}
                   className="full-news-card"
                   onClick={() => setSelectedNews(news)}
                 >
                  <div className="full-news-header">
                    <div className="hospital-avatar">
                      <img src={avatarHospital} alt="" />
                    </div>
                    <div className="post-meta">
                      <p className="autor-nombre">Hospital Interdistrital Evita Formosa</p>
                      <span>{news.date}</span>
                    </div>
                  </div>
                  <div className="full-news-body">
                    <h3 className="full-news-title">{news.title}</h3>
                    <p className="clamped-text">{plainText}</p>
                    <button
                      type="button"
                      className="read-more-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNews(news);
                      }}
                      aria-label={`Ver más: ${news.title}`}
                    >
                      Ver más
                    </button>
                  </div>
                  <div className="full-news-images">
                    {news.images && news.images.length > 0 && news.images[0] ? (
                      <img src={news.images[0]} alt={news.title} className="clickable-img" loading="lazy" decoding="async" />
                    ) : (
                      <DefaultNewsImage alt={news.title} />
                    )}
                  </div>
                </article>
              );
            })}
            </div>
            <button type="button" className="slider-arrow right-arrow" onClick={() => desplazarNoticias("right")} aria-label="Ver noticias siguientes"><span aria-hidden="true">&#10095;</span></button>
          </div>
        ) : (
          <div style={{ padding: "60px 0", textAlign: "center", color: "#64748b", width: "100%" }}>
            Aún no hay publicaciones en la categoría {dbCategoryName}.
          </div>
        )}

      </div>

      {selectedNews && (
        <div className="modal-overlay" onClick={cerrarNoticia}>
          <div
            className="modal-content-esp"
            onClick={(e) => e.stopPropagation()}
            ref={noticiaRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-noticia-abierta"
            tabIndex={-1}
          >
            <div className="modal-header-esp">
              <h2>ARTÍCULO MÉDICO</h2>
              <button type="button" className="btn-close-modal" onClick={cerrarNoticia} title="Cerrar ventana" aria-label="Cerrar noticia">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"></path></svg>
              </button>
            </div>
            <div className="modal-body-esp">
              <div className="modal-left-content">
                <div className="modal-author-row">
                  <div className="hospital-avatar"><img src={avatarHospital} alt="" /></div>
                  <div className="author-meta">
                    <p className="autor-nombre">Hospital Interdistrital Evita Formosa</p>
                    <span>{selectedNews.date}</span>
                  </div>
                </div>
                <h3 className="news-modal-title" id="titulo-noticia-abierta">{selectedNews.title}</h3>
                <div className="news-modal-body-text">
                  {selectedNews.body.map((paragraph, idx) => (
                    <div key={idx} className="info-text" dangerouslySetInnerHTML={{ __html: sanitizeHtml(paragraph) }} />
                  ))}
                </div>
              </div>
              {selectedNews.images && selectedNews.images.length > 0 && selectedNews.images[0] ? (
                <div className={`mosaic-gallery layout-${selectedNews.images.length >= 4 ? 4 : selectedNews.images.length}`}>
                  {selectedNews.images.slice(0, 4).map((img, index) => {
                    const isLastAndHidden = index === 3 && selectedNews.images.length > 4;
                    const fotosRestantes = selectedNews.images.length - 4;
                    return (
                      <div key={index} className="mosaic-item" onClick={() => openLightbox(selectedNews.images, index)} role="button" tabIndex={0} onKeyDown={(e) => activarConTeclado(e, () => openLightbox(selectedNews.images, index))}>
                        <img src={img} alt={`Foto noticia ${index + 1}`} />
                        {isLastAndHidden && (
                          <div className="mosaic-overlay"><span>+{fotosRestantes}</span></div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="news-modal-default-img-wrap">
                  <DefaultNewsImage alt={selectedNews.title} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lightbox.isOpen && (
        <div
          className="lightbox-overlay"
          onClick={closeLightbox}
          ref={galeriaRef}
          role="dialog"
          aria-modal="true"
          aria-label="Galería de imágenes de la noticia"
          tabIndex={-1}
        >
          <button type="button" className="lightbox-close" onClick={closeLightbox} aria-label="Cerrar galería"><span aria-hidden="true">&times;</span></button>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            {lightbox.images.length > 1 && (
              <button type="button" className="lightbox-arrow lb-left" aria-label="Imagen anterior" onClick={(e) => { e.stopPropagation(); setLightbox(prev => ({ ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length })); }}>&#10094;</button>
            )}
            <img src={lightbox.images[lightbox.index]} alt="Ampliada" className="lightbox-img" />
            {lightbox.images.length > 1 && (
              <button type="button" className="lightbox-arrow lb-right" aria-label="Imagen siguiente" onClick={(e) => { e.stopPropagation(); setLightbox(prev => ({ ...prev, index: (prev.index + 1) % prev.images.length })); }}>&#10095;</button>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

export default NoticiasCategoriaPage;