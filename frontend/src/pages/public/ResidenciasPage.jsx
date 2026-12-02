import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "../../styles/pages/ResidenciasPage.css";
import PageBanner from "../../components/PageBanner";
import fondoBanner from "../../assets/banner_residencias.png";
import medicosImg from "../../assets/medicos-residencias.jpg";
import AnimatedContent from "../../components/ui/AnimatedContent";
import PortalLoader from "../../components/ui/PortalLoader";
import { getResidencias } from "../../api/residencias.api";
import { getEspacioGraficoPublico } from "../../api/contenidoGrafico.api.js";
import {
  DEFAULT_RESIDENCIAS_HERO,
  normalizeInternalPortalPath,
  resolveGraphicImageUrl,
} from "../../utils/contenidoGraficoPresets.js";
import { usePageMeta } from "../../hooks/usePageMeta.js";
import { TarjetaResidencia } from "../../components/residencias/ResidenciaPortal";

const CACHE_KEY_HERO = "hie_public_residencias_destacado_cache";

const leerCacheHeroInicial = () => {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY_HERO);
    if (!raw) return DEFAULT_RESIDENCIAS_HERO;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed;
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
  return DEFAULT_RESIDENCIAS_HERO;
};

const ResidenciasPage = () => {
  usePageMeta("Residencias", "Residencias médicas del Hospital Interdistrital Evita: programas, requisitos y convocatorias.");
  const [residencias, setResidencias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [heroConfig, setHeroConfig] = useState(leerCacheHeroInicial);

  useEffect(() => {
    let cancelado = false;
    const cargarHeroResidencias = async () => {
      try {
        const data = await getEspacioGraficoPublico(
          "espacio-residencias-destacado"
        );
        if (!cancelado && data && typeof data === "object") {
          setHeroConfig(data);
          try {
            sessionStorage.setItem(CACHE_KEY_HERO, JSON.stringify(data));
          } catch {
            // Ignorar
          }
        }
      } catch (error) {
        console.error(
          "Error al cargar la tarjeta destacada de Residencias:",
          error
        );
      }
    };

    cargarHeroResidencias();
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    const fetchResidencias = async () => {
      try {
        const data = await getResidencias();
        // Filtrar solo las residencias publicadas para el portal público
        const publicadas = Array.isArray(data)
          ? data.filter((item) => item.estado === "PUBLICADO")
          : [];
        setResidencias(publicadas);

        // Expandir por defecto la primera residencia publicada si existe (como en la referencia)
        if (publicadas.length > 0) {
          setExpandedIds(new Set([publicadas[0].id.toString()]));
        }
      } catch (error) {
        console.error("Error al cargar residencias públicas:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchResidencias();
  }, []);

  // Alternar apertura/cierre de una tarjeta
  const toggleExpand = (id) => {
    const stringId = id.toString();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(stringId)) {
        next.delete(stringId);
      } else {
        next.add(stringId);
      }
      return next;
    });
  };


  return (
    <main className="residencias-page">
      {/* 1. Banner Principal Modular */}
      <PageBanner
        currentPage="Residencias"
        title="RESIDENCIAS MÉDICAS"
        subtitle="Conocé las convocatorias y programas formativos de posgrado de nuestra institución"
        image={fondoBanner}
      />

      <div className="residencias-container">
        {/* 2. Hero Card Informativo */}
        <AnimatedContent
          distance={25}
          direction="vertical"
          delay={0.08}
          className="res-hero-animation-wrapper"
        >
          <section
            className="res-hero-card"
            aria-label={
              heroConfig?.titulo ||
              "Excelencia en Alta Complejidad y Vocación Pública"
            }
          >
            <div className="res-hero-content">
              <h2 className="res-hero-title">
                {(() => {
                  const texto =
                    heroConfig?.titulo || DEFAULT_RESIDENCIAS_HERO.titulo;
                  if (texto.includes("&")) {
                    const partes = texto.split("&");
                    return (
                      <>
                        {partes[0]}
                        <span className="res-hero-amp">&</span>
                        {partes.slice(1).join("&")}
                      </>
                    );
                  }
                  return texto;
                })()}
              </h2>
              <p className="res-hero-description">
                {String(
                  heroConfig?.parrafoDescripcion ||
                    DEFAULT_RESIDENCIAS_HERO.parrafoDescripcion,
                )
                  .split("\n")
                  .map((linea, idxL, lineas) => (
                    <React.Fragment key={idxL}>
                      {linea}
                      {idxL < lineas.length - 1 && <br />}
                    </React.Fragment>
                  ))}
              </p>
              {heroConfig?.textoBoton && (
                <Link
                  to={
                    normalizeInternalPortalPath(heroConfig?.enlaceUrl) ||
                    "/especialidades"
                  }
                  className="res-hero-btn"
                  title={heroConfig?.textoBoton}
                >
                  <span>{heroConfig?.textoBoton}</span>
                  <svg
                    className="res-hero-btn-arrow"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </Link>
              )}
            </div>

            <div className="res-hero-media">
              <img
                src={
                  resolveGraphicImageUrl(heroConfig?.imagenes?.[0]) ||
                  medicosImg
                }
                alt={
                  heroConfig?.altText ||
                  heroConfig?.imagenes?.[0]?.altText ||
                  "Equipo médico y residentes del Hospital Interdistrital Evita"
                }
                className="res-hero-img"
                loading="eager"
              />
            </div>
          </section>
        </AnimatedContent>

        {/* 3. Sección Especialidades Médicas Acreditadas */}
        <section className="res-programs-section" aria-label="Especialidades Médicas Acreditadas">
          <div className="res-section-header">
            <span className="res-section-eyebrow">OFERTA ACADÉMICA DE POSGRADO</span>
            <h2 className="res-section-title">ESPECIALIDADES MÉDICAS ACREDITADAS</h2>
            <p className="res-section-subtitle">
              Seleccioná cualquiera de los programas para consultar sus contenidos curriculares, requisitos ministeriales y acceder a los programas oficiales.
            </p>
          </div>

          {loading ? (
            <PortalLoader message="Cargando programas de residencias médicas..." />
          ) : residencias.length === 0 ? (
            <div className="res-empty-state">
              Actualmente no hay convocatorias de residencias publicadas.
            </div>
          ) : (
            <div className="res-cards-list">
              {residencias.map((residencia) => {
                const isExpanded = expandedIds.has(residencia.id.toString());
                return (
                  <TarjetaResidencia
                    key={residencia.id}
                    residencia={residencia}
                    isExpanded={isExpanded}
                    onToggle={() => toggleExpand(residencia.id)}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default ResidenciasPage;
