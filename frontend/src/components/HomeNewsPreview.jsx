import { fechaCorta } from "../utils/fechas.js";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getNoticias } from "../api/noticias.api.js";
import { rutaDeNoticia } from "../utils/categoriasNoticias.js";
import "../styles/sections/HomeNewsPreview.css";
import AnimatedContent from "../components/ui/AnimatedContent";
import DefaultNewsImage from "./ui/DefaultNewsImage";
import PortalLoader from "./ui/PortalLoader";

const cleanHtmlText = (html) => {
  if (!html || typeof html !== "string") return "";
  return html.replace(/<[^>]*>?/gm, "").replace(/&nbsp;/g, " ").trim();
};

const HomeNewsPreview = () => {
  const [latestNews, setLatestNews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLatestNews = async () => {
      setLoading(true);
      try {
        const data = await getNoticias(false);
        if (Array.isArray(data)) {
          const ultimasTres = [...data]
            .sort((a, b) => Number(b.id) - Number(a.id))
            .slice(0, 3);
          setLatestNews(ultimasTres);
        }
      } catch (error) {
        console.error("Error al cargar noticias del inicio:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchLatestNews();
  }, []);

  return (
    <section className="home-news-preview">
      <div className="preview-container">
        <AnimatedContent distance={40} direction="vertical" delay={0.1}>
          <div className="preview-header">
            <div className="preview-title-group">
              <span className="preview-subtitle">
                NOVEDADES INSTITUCIONALES
              </span>
              <h2 className="preview-title">NUEVAS NOTICIAS</h2>
            </div>
            <Link to="/noticias" className="preview-view-all">
              <span>VER TODAS</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </Link>
          </div>
        </AnimatedContent>

        <div className="preview-scroll-wrapper">
          {loading ? (
            <PortalLoader message="Cargando últimas noticias..." />
          ) : latestNews.length > 0 ? (
            <div className="preview-grid">
              {latestNews.map((news, index) => {
                const plainText = cleanHtmlText(news.contenido || news.body || "");
                const excerpt = plainText.length > 100 ? plainText.substring(0, 100) + "..." : plainText;
                const date = fechaCorta(news.createdAt) || "Reciente";

                return (
                  <AnimatedContent
                    key={news.id}
                    distance={45}
                    direction="vertical"
                    delay={0.15 + index * 0.12}
                    threshold={0.1}
                  >
                    <article className="preview-card" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
                      <div className="preview-img-container">
                        {news.images && news.images.length > 0 && news.images[0] ? (
                          <img
                            src={news.images[0]}
                            alt={news.titulo || news.title}
                            className="preview-img"
                          />
                        ) : (
                          <DefaultNewsImage alt={news.titulo || news.title} />
                        )}
                      </div>
                      <div 
                    className="preview-content" 
                    style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}
                  >
                        <span className="preview-date">{date}</span>
                        <h3 className="preview-card-title">{news.titulo || news.title}</h3>
                        <p className="preview-excerpt">{excerpt}</p>
                        <Link
                          to={rutaDeNoticia(news)}
                          className="preview-read-more"
                          aria-label={`Más información: ${news.titulo || news.title}`}
                        >
                          <span>MÁS INFORMACIÓN</span>
                          <span className="arrow" aria-hidden="true">→</span>
                        </Link>
                      </div>
                    </article>
                  </AnimatedContent>
                );
              })}
            </div>
          ) : (
            <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
              No hay publicaciones recientes.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default HomeNewsPreview;