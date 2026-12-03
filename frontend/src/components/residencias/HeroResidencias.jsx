import React from "react";
import { Link } from "react-router-dom";
import "../../styles/pages/ResidenciasPage.css";
import medicosImg from "../../assets/medicos-residencias.jpg";
import { DEFAULT_RESIDENCIAS_HERO, normalizeInternalPortalPath, resolveGraphicImageUrl } from "../../utils/contenidoGraficoPresets.js";

/** Tarjeta de bienvenida de Residencias. La usan el portal y la vista previa de los paneles. */
const HeroResidencias = ({ config }) => {
  return (
    <section
      className="res-hero-card"
      aria-label={
        config?.titulo ||
        "Excelencia Médica y Vocación Pública"
      }
    >
      <div className="res-hero-content">
        <h2 className="res-hero-title">
          {(() => {
            const texto =
              config?.titulo || DEFAULT_RESIDENCIAS_HERO.titulo;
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
            config?.parrafoDescripcion ||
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
        {config?.textoBoton && (
          <Link
            to={
              normalizeInternalPortalPath(config?.enlaceUrl) ||
              "/especialidades"
            }
            className="res-hero-btn"
            title={config?.textoBoton}
          >
            <span>{config?.textoBoton}</span>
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
            resolveGraphicImageUrl(config?.imagenes?.[0]) ||
            medicosImg
          }
          alt={
            config?.altText ||
            config?.imagenes?.[0]?.altText ||
            "Equipo médico y residentes del Hospital Interdistrital Evita"
          }
          className="res-hero-img"
          loading="eager"
        />
      </div>
    </section>
  );
};

export default HeroResidencias;
