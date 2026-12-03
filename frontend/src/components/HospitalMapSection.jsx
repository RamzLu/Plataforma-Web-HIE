import { useState, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  X,
  Route,
  Accessibility,
  MapPin,
  Layers,
  Compass,
  ArrowRight,
  Info,
} from "lucide-react";
import "../styles/sections/HospitalMapSection.css";
import HospitalFloorPlanSvg from "./ui/HospitalFloorPlanSvg";
import {
  NIVELES_PLANO,
  CATEGORIAS_PLANTA_BAJA,
  SECTORES_HOSPITAL,
} from "../utils/planoHospitalData";

const normalizarTexto = (valor = "") =>
  String(valor)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const HospitalMapSection = () => {
  const [nivelActivo, setNivelActivo] = useState("PB");
  const [categoriaActiva, setCategoriaActiva] = useState("TODOS");
  const [busqueda, setBusqueda] = useState("");
  const [sectorSeleccionado, setSectorSeleccionado] = useState(
    () => SECTORES_HOSPITAL.find((s) => s.id === "admision") || SECTORES_HOSPITAL[0]
  );

  const [resaltarPasillos, setResaltarPasillos] = useState(false);
  const [resaltarBanos, setResaltarBanos] = useState(false);
  const [mostrarAccesos, setMostrarAccesos] = useState(true);
  const visorColRef = useRef(null);

  const desplazarAlVisorEnMobile = () => {
    if (typeof window === "undefined" || window.innerWidth > 1024 || !visorColRef.current) {
      return;
    }
    const rect = visorColRef.current.getBoundingClientRect();
    if (rect.top < 70 || rect.bottom > window.innerHeight) {
      visorColRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const elegirSectorDesdeListado = (sector) => {
    setSectorSeleccionado(sector);
    desplazarAlVisorEnMobile();
  };

  const terminoNormalizado = normalizarTexto(busqueda.trim());

  const coincideBusqueda = (sector, termino) => {
    if (!termino) return true;
    const campos = [
      sector.titulo,
      sector.categoriaEtiqueta,
      sector.descripcion,
      ...(sector.palabrasClave || []),
    ];
    return campos.some((c) => normalizarTexto(c).includes(termino));
  };

  const sectoresFiltrados = useMemo(() => {
    return SECTORES_HOSPITAL.filter((sector) => {
      if (sector.nivel !== nivelActivo) return false;
      const pasaCategoria =
        nivelActivo === "PA" ||
        categoriaActiva === "TODOS" ||
        sector.categoria === categoriaActiva;
      return pasaCategoria && coincideBusqueda(sector, terminoNormalizado);
    });
  }, [nivelActivo, categoriaActiva, terminoNormalizado]);

  const coincidenciasOtroNivel = useMemo(() => {
    if (!terminoNormalizado) return [];
    const otroNivel = nivelActivo === "PB" ? "PA" : "PB";
    return SECTORES_HOSPITAL.filter(
      (s) => s.nivel === otroNivel && coincideBusqueda(s, terminoNormalizado)
    );
  }, [nivelActivo, terminoNormalizado]);

  const idsVisibles = useMemo(() => {
    const hayFiltro =
      (nivelActivo === "PB" && categoriaActiva !== "TODOS") || Boolean(terminoNormalizado);
    if (!hayFiltro) return null;
    return new Set(sectoresFiltrados.map((s) => s.id));
  }, [nivelActivo, categoriaActiva, terminoNormalizado, sectoresFiltrados]);

  const conteosCategoria = useMemo(() => {
    const pb = SECTORES_HOSPITAL.filter((s) => s.nivel === "PB");
    const mapa = { TODOS: pb.length };
    CATEGORIAS_PLANTA_BAJA.forEach((cat) => {
      if (cat.id !== "TODOS") {
        mapa[cat.id] = pb.filter((s) => s.categoria === cat.id).length;
      }
    });
    return mapa;
  }, []);

  const cambiarNivel = (nuevoNivel) => {
    if (nuevoNivel === nivelActivo) return;
    setNivelActivo(nuevoNivel);
    setCategoriaActiva("TODOS");
    const primeroDelNivel = SECTORES_HOSPITAL.find((s) => s.nivel === nuevoNivel);
    if (primeroDelNivel) setSectorSeleccionado(primeroDelNivel);
  };

  const cambiarCategoria = (nuevaCategoria) => {
    setCategoriaActiva(nuevaCategoria);
    const lista = SECTORES_HOSPITAL.filter(
      (s) =>
        s.nivel === "PB" &&
        (nuevaCategoria === "TODOS" || s.categoria === nuevaCategoria) &&
        coincideBusqueda(s, terminoNormalizado)
    );
    if (lista.length > 0 && !lista.some((s) => s.id === sectorSeleccionado?.id)) {
      setSectorSeleccionado(lista[0]);
    }
  };

  const seleccionarDesdeOtroNivel = (sector) => {
    setNivelActivo(sector.nivel);
    setCategoriaActiva("TODOS");
    setSectorSeleccionado(sector);
    desplazarAlVisorEnMobile();
  };

  return (
    <section id="plano-hospital" className="hospital-map-section">
      <div className="hospital-map-container">
        {/* Encabezado + Selector de Nivel */}
        <div className="hospital-map-header">
          <div className="map-title-group">
            <span className="map-subtitle">GUÍA INTERACTIVA DE INSTALACIONES</span>
            <h2 className="map-title">PLANO Y DISTRIBUCIÓN OFICIAL</h2>
            <p className="map-caption">
              Seleccioná un sector en el plano o desde el listado para conocer su ubicación,
              recorrido por los pasillos y accesos de referencia.
            </p>
          </div>

          <div className="map-floor-switcher" role="tablist" aria-label="Nivel del edificio">
            {NIVELES_PLANO.map((piso) => {
              const activo = nivelActivo === piso.id;
              return (
                <button
                  key={piso.id}
                  type="button"
                  role="tab"
                  aria-selected={activo}
                  className={`floor-switch-btn ${activo ? "is-active" : ""}`}
                  onClick={() => cambiarNivel(piso.id)}
                >
                  <Layers size={16} aria-hidden="true" />
                  <div className="floor-switch-copy">
                    <strong>{piso.nombre}</strong>
                    <small>
                      {piso.habilitadoPublico ? "Habilitada al público" : "Solo uso institucional"}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Aviso institucional cuando se consulta Planta Alta */}
        {nivelActivo === "PA" && (
          <div className="map-upper-floor-banner" role="note">
            <Info size={20} aria-hidden="true" />
            <div>
              <strong>Planta Alta — Nivel no habilitado para circulación de público general:</strong>{" "}
              este piso aloja las áreas de conducción directiva (Sector de Gobierno), Gestión Médica
              y el Sector de Docencia y Residencia. Toda la atención asistencial, estudios, guardia e
              internación funciona en <strong>Planta Baja</strong>.
            </div>
          </div>
        )}

        {/* Barra de búsqueda y capas de orientación */}
        <div className="map-toolbar-row">
          <div className="map-search-box">
            <Search size={18} className="map-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar sector o servicio (ej. Farmacia, Rayos, Guardia, UTI, Residencias)..."
              aria-label="Buscar sector o servicio en el plano"
              className="map-search-input"
            />
            {busqueda && (
              <button
                type="button"
                className="map-search-clear"
                onClick={() => setBusqueda("")}
                aria-label="Limpiar búsqueda"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {nivelActivo === "PB" && (
            <div className="map-layer-toggles" role="group" aria-label="Resaltar referencias en el plano">
              <button
                type="button"
                aria-pressed={resaltarPasillos}
                className={`layer-toggle-btn ${resaltarPasillos ? "is-active is-amber" : ""}`}
                onClick={() => setResaltarPasillos((v) => !v)}
              >
                <Route size={15} aria-hidden="true" />
                <span>Pasillos Ambulatorios</span>
              </button>

              <button
                type="button"
                aria-pressed={resaltarBanos}
                className={`layer-toggle-btn ${resaltarBanos ? "is-active is-sky" : ""}`}
                onClick={() => setResaltarBanos((v) => !v)}
              >
                <Accessibility size={15} aria-hidden="true" />
                <span>Baños Públicos (B.P°)</span>
              </button>

              <button
                type="button"
                aria-pressed={mostrarAccesos}
                className={`layer-toggle-btn ${mostrarAccesos ? "is-active is-navy" : ""}`}
                onClick={() => setMostrarAccesos((v) => !v)}
              >
                <MapPin size={15} aria-hidden="true" />
                <span>Accesos Oficiales</span>
              </button>
            </div>
          )}
        </div>

        {/* Pestañas de agrupación por función */}
        {nivelActivo === "PB" && (
          <div className="map-filter-tabs" role="tablist" aria-label="Filtrar sectores por función">
            {CATEGORIAS_PLANTA_BAJA.map((cat) => {
              const activa = categoriaActiva === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  className={`filter-tab-btn ${activa ? "active" : ""}`}
                  onClick={() => cambiarCategoria(cat.id)}
                >
                  <span>{cat.etiqueta}</span>
                  <span className="filter-tab-count">{conteosCategoria[cat.id] || 0}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Grilla Principal */}
        <div className="hospital-map-grid">
          <div className="map-controls-col">
            <div className="areas-list-panel">
              <div className="areas-list-header">
                <span>
                  {nivelActivo === "PB" ? "Sectores en Planta Baja" : "Sectores en Planta Alta"}
                </span>
                <small>
                  {sectoresFiltrados.length}{" "}
                  {sectoresFiltrados.length === 1 ? "sector" : "sectores"}
                </small>
              </div>

              {sectoresFiltrados.length > 0 ? (
                <div className="areas-list-grid">
                  {sectoresFiltrados.map((area) => {
                    const isActive = sectorSeleccionado?.id === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        className={`area-selector-card ${isActive ? "selected" : ""}`}
                        aria-pressed={isActive}
                        onClick={() => elegirSectorDesdeListado(area)}
                      >
                        <div className="area-card-header">
                          <span className="area-block-tag">{area.categoriaEtiqueta}</span>
                          <span className="arrow-indicator" aria-hidden="true">
                            {isActive ? "●" : "→"}
                          </span>
                        </div>
                        <span className="area-card-titulo">{area.titulo}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="areas-empty-state">
                  <p>No se encontraron sectores con ese criterio en este nivel.</p>
                  {coincidenciasOtroNivel.length > 0 && (
                    <div className="areas-cross-floor-box">
                      <span>
                        Encontramos {coincidenciasOtroNivel.length}{" "}
                        {coincidenciasOtroNivel.length === 1 ? "sector" : "sectores"} en{" "}
                        <strong>{nivelActivo === "PB" ? "Planta Alta" : "Planta Baja"}</strong>:
                      </span>
                      <div className="areas-cross-floor-list">
                        {coincidenciasOtroNivel.map((otro) => (
                          <button
                            key={otro.id}
                            type="button"
                            className="cross-floor-jump-btn"
                            onClick={() => seleccionarDesdeOtroNivel(otro)}
                          >
                            Ver {otro.titulo} →
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {sectoresFiltrados.length > 0 && coincidenciasOtroNivel.length > 0 && (
                <div className="areas-cross-floor-inline">
                  <span>
                    También en {nivelActivo === "PB" ? "Planta Alta" : "Planta Baja"}:
                  </span>
                  {coincidenciasOtroNivel.map((otro) => (
                    <button
                      key={otro.id}
                      type="button"
                      className="cross-floor-jump-btn"
                      onClick={() => seleccionarDesdeOtroNivel(otro)}
                    >
                      {otro.titulo} →
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Ficha Informativa Limpia del Sector Seleccionado */}
            {sectorSeleccionado && (
              <article className="area-info-card" aria-live="polite">
                <div className="info-badge-header">
                  <span className="tag-live">
                    {sectorSeleccionado.nivel === "PB" ? "PLANTA BAJA" : "PLANTA ALTA"} ·{" "}
                    {sectorSeleccionado.categoriaEtiqueta}
                  </span>
                  <h3>{sectorSeleccionado.titulo}</h3>
                </div>

                <p className="info-desc">{sectorSeleccionado.descripcion}</p>

                <div className="info-meta-grid">
                  <div className="meta-item">
                    <MapPin size={18} aria-hidden="true" />
                    <div>
                      <strong>INGRESO DE REFERENCIA</strong>
                      <span>{sectorSeleccionado.ingresoReferencia}</span>
                    </div>
                  </div>

                  <div className="meta-item">
                    <Compass size={18} aria-hidden="true" />
                    <div>
                      <strong>CIRCULACIÓN Y ORIENTACIÓN</strong>
                      <span>{sectorSeleccionado.circulacion}</span>
                    </div>
                  </div>

                  <div className="meta-item">
                    <Accessibility size={18} aria-hidden="true" />
                    <div>
                      <strong>BAÑOS PÚBLICOS CERCANOS</strong>
                      <span>{sectorSeleccionado.banosCercanos}</span>
                    </div>
                  </div>
                </div>

                {Array.isArray(sectorSeleccionado.enlaces) &&
                  sectorSeleccionado.enlaces.length > 0 && (
                    <div className="area-links-group">
                      {sectorSeleccionado.enlaces.map((enlace, idx) => (
                        <Link
                          key={`${sectorSeleccionado.id}-link-${idx}`}
                          to={enlace.ruta}
                          className={`area-info-btn ${idx > 0 ? "is-secondary" : ""}`}
                        >
                          <span>{enlace.texto}</span>
                          <ArrowRight size={16} className="arrow" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
              </article>
            )}
          </div>

          {/* Columna Derecha: Plano Vectorial Interactivo */}
          <div className="map-viewer-col" ref={visorColRef}>
            <HospitalFloorPlanSvg
              nivel={nivelActivo}
              sectores={SECTORES_HOSPITAL}
              idsVisibles={idsVisibles}
              sectorSeleccionado={sectorSeleccionado}
              onSeleccionarSector={setSectorSeleccionado}
              resaltarPasillos={resaltarPasillos}
              resaltarBanos={resaltarBanos}
              mostrarAccesos={mostrarAccesos}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default HospitalMapSection;
