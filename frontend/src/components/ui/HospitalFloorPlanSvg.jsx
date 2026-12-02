import { useState, useRef, useEffect, useLayoutEffect, useEffectEvent } from "react";
import { ZoomIn, ZoomOut, RotateCcw, Crosshair } from "lucide-react";
import {
  BANOS_PUBLICOS_PB,
  MARCADORES_ACCESO_PB,
} from "../../utils/planoHospitalData";
import { activarConTeclado } from "../../utils/accesibilidad";

const VIEWBOX_W = 1200;
const VIEWBOX_H = 840;

const PALETA_TONOS = {
  verde: {
    fill: "#bce6c7",
    fillHover: "#9ddab0",
    fillSelected: "#15803d",
    stroke: "#3b8a57",
    text: "#0c2340",
    textSelected: "#ffffff",
  },
  coral: {
    fill: "#f8b4b4",
    fillHover: "#f49797",
    fillSelected: "#be123c",
    stroke: "#c25555",
    text: "#0c2340",
    textSelected: "#ffffff",
  },
  ambar: {
    fill: "#fde29c",
    fillHover: "#fcd36b",
    fillSelected: "#b45309",
    stroke: "#b88728",
    text: "#0c2340",
    textSelected: "#ffffff",
  },
  tecnico: {
    fill: "#f3f0c4",
    fillHover: "#eae49e",
    fillSelected: "#2b5b94",
    stroke: "#a8a267",
    text: "#1e293b",
    textSelected: "#ffffff",
  },
  neutro: {
    fill: "#d7dce4",
    fillHover: "#c3ccd8",
    fillSelected: "#2b5b94",
    stroke: "#7d8b9e",
    text: "#0c2340",
    textSelected: "#ffffff",
  },
};

const HospitalFloorPlanSvg = ({
  nivel = "PB",
  sectores = [],
  idsVisibles = null,
  sectorSeleccionado,
  onSeleccionarSector,
  resaltarPasillos = false,
  resaltarBanos = false,
  mostrarAccesos = true,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const estadoCamaraRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const animacionRef = useRef(null);
  const nivelPrevioRef = useRef(nivel);

  // La animación y los botones leen la cámara actual sin esperar un nuevo render.
  useLayoutEffect(() => {
    estadoCamaraRef.current = { zoom, panX: pan.x, panY: pan.y };
  }, [zoom, pan]);

  const cancelarAnimacion = () => {
    if (animacionRef.current) {
      cancelAnimationFrame(animacionRef.current);
      animacionRef.current = null;
    }
  };

  useEffect(() => () => cancelarAnimacion(), []);

  const limitarPan = (nuevoX, nuevoY, nivelZoom) => {
    if (nivelZoom <= 1) return { x: 0, y: 0 };
    const maxOffsetX = (VIEWBOX_W - VIEWBOX_W / nivelZoom) / 2;
    const maxOffsetY = (VIEWBOX_H - VIEWBOX_H / nivelZoom) / 2;
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nuevoX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nuevoY)),
    };
  };

  const animarCamaraHacia = (destinoPanX, destinoPanY, destinoZoom) => {
    cancelarAnimacion();
    const inicioZoom = estadoCamaraRef.current.zoom;
    const inicioPanX = estadoCamaraRef.current.panX;
    const inicioPanY = estadoCamaraRef.current.panY;
    const panLimitado = limitarPan(destinoPanX, destinoPanY, destinoZoom);

    const sinCambio =
      Math.abs(inicioZoom - destinoZoom) < 0.01 &&
      Math.abs(inicioPanX - panLimitado.x) < 0.5 &&
      Math.abs(inicioPanY - panLimitado.y) < 0.5;

    if (sinCambio) {
      setZoom(destinoZoom);
      setPan(panLimitado);
      return;
    }

    const duracionMs = 280;
    const inicioTiempo = performance.now();

    const paso = (ahora) => {
      const progreso = Math.min(1, (ahora - inicioTiempo) / duracionMs);
      // Curva suave easeOutCubic
      const ease = 1 - Math.pow(1 - progreso, 3);
      const zActual = inicioZoom + (destinoZoom - inicioZoom) * ease;
      const xActual = inicioPanX + (panLimitado.x - inicioPanX) * ease;
      const yActual = inicioPanY + (panLimitado.y - inicioPanY) * ease;

      setZoom(Number(zActual.toFixed(3)));
      setPan(limitarPan(xActual, yActual, zActual));

      if (progreso < 1) {
        animacionRef.current = requestAnimationFrame(paso);
      } else {
        animacionRef.current = null;
      }
    };

    animacionRef.current = requestAnimationFrame(paso);
  };

  // Al cambiar de piso restablecemos la vista general
  useEffect(() => {
    if (nivelPrevioRef.current !== nivel) {
      nivelPrevioRef.current = nivel;
      cancelarAnimacion();
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [nivel]);

  // Si el usuario tiene zoom aplicado y elige otro sector (desde filtro, lista o buscador),
  // desplazamos suavemente el plano hasta ubicar ese sector en pantalla.
  const centrarEnSeleccionado = useEffectEvent(() => {
    const zActual = estadoCamaraRef.current.zoom;
    if (zActual <= 1 || !sectorSeleccionado?.centroZoom || sectorSeleccionado.nivel !== nivel) {
      return;
    }
    const offsetX = VIEWBOX_W / 2 - sectorSeleccionado.centroZoom.x;
    const offsetY = VIEWBOX_H / 2 - sectorSeleccionado.centroZoom.y;
    animarCamaraHacia(offsetX, offsetY, zActual);
  });

  useEffect(() => {
    centrarEnSeleccionado();
  }, [sectorSeleccionado?.id, nivel]);

  const cambiarZoom = (delta) => {
    cancelarAnimacion();
    const zActual = estadoCamaraRef.current.zoom;
    const siguiente = Number(Math.min(2.4, Math.max(1, zActual + delta)).toFixed(2));
    if (siguiente > 1 && sectorSeleccionado?.centroZoom && zActual === 1) {
      const offsetX = VIEWBOX_W / 2 - sectorSeleccionado.centroZoom.x;
      const offsetY = VIEWBOX_H / 2 - sectorSeleccionado.centroZoom.y;
      animarCamaraHacia(offsetX, offsetY, siguiente);
      return;
    }
    setZoom(siguiente);
    setPan((p) => limitarPan(p.x, p.y, siguiente));
  };

  const enfocarSeleccionado = () => {
    if (!sectorSeleccionado?.centroZoom) return;
    const objetivoZoom = Math.max(estadoCamaraRef.current.zoom, 1.65);
    const offsetX = VIEWBOX_W / 2 - sectorSeleccionado.centroZoom.x;
    const offsetY = VIEWBOX_H / 2 - sectorSeleccionado.centroZoom.y;
    animarCamaraHacia(offsetX, offsetY, objetivoZoom);
  };

  const restablecerVista = () => {
    animarCamaraHacia(0, 0, 1);
  };

  const iniciarArrastre = (e) => {
    if (zoom <= 1) return;
    cancelarAnimacion();
    setArrastrando(true);
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const moverArrastre = (e) => {
    if (!arrastrando || zoom <= 1) return;
    // Píxeles de pantalla → unidades del plano, según el ancho con que se ve el plano (en celular es más chico).
    const anchoVisible = e.currentTarget.getBoundingClientRect().width || VIEWBOX_W;
    const factor = VIEWBOX_W / zoom / anchoVisible;
    const dx = (e.clientX - dragOrigin.current.x) * factor;
    const dy = (e.clientY - dragOrigin.current.y) * factor;
    setPan(limitarPan(dragOrigin.current.panX + dx, dragOrigin.current.panY + dy, zoom));
  };

  const finalizarArrastre = () => {
    setArrastrando(false);
  };

  const vbWidth = VIEWBOX_W / zoom;
  const vbHeight = VIEWBOX_H / zoom;
  const vbX = (VIEWBOX_W - vbWidth) / 2 - pan.x;
  const vbY = (VIEWBOX_H - vbHeight) / 2 - pan.y;

  const sectoresDelNivel = sectores.filter((s) => s.nivel === nivel);

  return (
    <div className="plano-svg-shell">
      {/* Barra superior del visor */}
      <div className="plano-viewer-top-bar">
        <div className="plano-active-chip" aria-live="polite">
          <span className="plano-active-dot" aria-hidden="true" />
          <span>
            {sectorSeleccionado
              ? `Sector: ${sectorSeleccionado.titulo}`
              : "Seleccioná un sector del plano"}
          </span>
        </div>

        <div className="plano-zoom-controls" role="group" aria-label="Controles de visualización del plano">
          <button
            type="button"
            className="plano-zoom-btn"
            onClick={() => cambiarZoom(0.3)}
            disabled={zoom >= 2.4}
            title="Acercar plano"
            aria-label="Acercar plano"
          >
            <ZoomIn size={16} />
          </button>
          <button
            type="button"
            className="plano-zoom-btn"
            onClick={() => cambiarZoom(-0.3)}
            disabled={zoom <= 1}
            title="Alejar plano"
            aria-label="Alejar plano"
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            className="plano-zoom-btn"
            onClick={enfocarSeleccionado}
            disabled={!sectorSeleccionado}
            title="Enfocar sector seleccionado"
            aria-label="Enfocar sector seleccionado"
          >
            <Crosshair size={16} />
          </button>
          <button
            type="button"
            className="plano-zoom-btn"
            onClick={restablecerVista}
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            title="Restablecer vista completa"
            aria-label="Restablecer vista completa"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Lienzo SVG interactivo */}
      <div
        className={`plano-svg-stage ${zoom > 1 ? "is-zoomable" : ""} ${arrastrando ? "is-dragging" : ""}`}
        onPointerDown={iniciarArrastre}
        onPointerMove={moverArrastre}
        onPointerUp={finalizarArrastre}
        onPointerLeave={finalizarArrastre}
      >
        <svg
          viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`}
          className="plano-oficial-svg"
          role="img"
          aria-label={
            nivel === "PB"
              ? "Plano interactivo de Planta Baja del Hospital Interdistrital Evita"
              : "Plano interactivo de Planta Alta institucional del Hospital Interdistrital Evita"
          }
        >
          <defs>
            <pattern id="patronGrillaSitio" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#eef2f7" strokeWidth="1" />
            </pattern>
            <filter id="sombraSeleccion" x="-12%" y="-12%" width="124%" height="124%">
              <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#0c2340" floodOpacity="0.28" />
            </filter>
          </defs>

          {/* 1. Fondo general y calles perimetrales */}
          <rect x="0" y="0" width={VIEWBOX_W} height={VIEWBOX_H} fill="#f4f7fb" />

          {/* Calle San Juan (Norte / Arriba) */}
          <rect x="65" y="20" width="1070" height="32" rx="4" fill="#e2e8f0" />
          <text x="600" y="40" textAnchor="middle" className="svg-calle-label">
            CALLE SAN JUAN
          </text>

          {/* Av. José de Luca Barbieris (Sur / Frente Principal) */}
          <rect x="65" y="778" width="1070" height="36" rx="4" fill="#dbe3ee" />
          <text x="580" y="800" textAnchor="middle" className="svg-calle-label is-avenida">
            AVENIDA JOSÉ DE LUCA BARBIERIS
          </text>

          {/* Calle O'Higgins */}
          <rect x="556" y="810" width="38" height="30" fill="#e2e8f0" />
          <text x="575" y="835" textAnchor="middle" className="svg-calle-sub">
            C. O&apos;HIGGINS
          </text>

          {/* Calle Coronel Bogado (Oeste) */}
          <rect x="52" y="20" width="32" height="794" rx="4" fill="#e2e8f0" />
          <text
            x="72"
            y="420"
            textAnchor="middle"
            transform="rotate(-90 72 420)"
            className="svg-calle-label"
          >
            CALLE CORONEL BOGADO
          </text>

          {/* Calle Pacífico Scozzina (Este) */}
          <rect x="1116" y="20" width="32" height="794" rx="4" fill="#e2e8f0" />
          <text
            x="1136"
            y="420"
            textAnchor="middle"
            transform="rotate(-90 1136 420)"
            className="svg-calle-label"
          >
            CALLE PACÍFICO SCOZZINA
          </text>

          {/* Predio interno del Hospital */}
          <rect
            x="104"
            y="68"
            width="992"
            height="694"
            rx="14"
            fill="url(#patronGrillaSitio)"
            stroke="#cbd5e1"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />

          {/* Rosa de los vientos */}
          <g transform="translate(148, 114)" aria-hidden="true">
            <circle cx="0" cy="0" r="22" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
            <circle cx="0" cy="0" r="16" fill="none" stroke="#e2e8f0" strokeWidth="1" />
            <polygon points="0,-16 4,0 0,-4 -4,0" fill="#0c2340" />
            <polygon points="0,16 4,0 0,4 -4,0" fill="#94a3b8" />
            <polygon points="-16,0 0,-4 -4,0 0,4" fill="#94a3b8" />
            <polygon points="16,0 0,-4 4,0 0,4" fill="#94a3b8" />
            <text x="0" y="-25" textAnchor="middle" className="svg-compass-text">N</text>
            <text x="0" y="32" textAnchor="middle" className="svg-compass-text">S</text>
            <text x="-28" y="3" textAnchor="middle" className="svg-compass-text">O</text>
            <text x="28" y="3" textAnchor="middle" className="svg-compass-text">E</text>
          </g>

          {nivel === "PB" ? (
            <>
              {/* Estacionamientos laterales izquierdos */}
              <g opacity="0.72" aria-hidden="true">
                <rect x="148" y="314" width="66" height="178" rx="4" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <line
                    key={`pk-l-${i}`}
                    x1="148"
                    y1={332 + i * 20}
                    x2="178"
                    y2={332 + i * 20}
                    stroke="#cbd5e1"
                    strokeWidth="1"
                  />
                ))}
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <line
                    key={`pk-r-${i}`}
                    x1="186"
                    y1={332 + i * 20}
                    x2="214"
                    y2={332 + i * 20}
                    stroke="#cbd5e1"
                    strokeWidth="1"
                  />
                ))}
              </g>

              {/* Estacionamientos técnicos y dársena derecha */}
              <g opacity="0.78" aria-hidden="true">
                <rect x="986" y="138" width="76" height="284" rx="5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1" />
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                  <line
                    key={`pk-e-${i}`}
                    x1="986"
                    y1={158 + i * 24}
                    x2="1020"
                    y2={158 + i * 24}
                    stroke="#cbd5e1"
                    strokeWidth="1"
                  />
                ))}
                <path
                  d="M 1096 472 L 1010 472 L 1010 756 L 1096 756"
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="2"
                />
              </g>

              {/* Proyección punteada superior izquierda de Planta Alta */}
              <rect
                x="198"
                y="84"
                width="310"
                height="62"
                rx="5"
                fill="#f8fafc"
                stroke="#cbd5e1"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text x="353" y="112" textAnchor="middle" className="svg-ghost-note">
                PROYECCIÓN SECTOR PLANTA ALTA (NO HABILITADA AL PÚBLICO)
              </text>
              <text x="353" y="127" textAnchor="middle" className="svg-ghost-sub">
                Ver detalle en pestaña &quot;Planta Alta&quot;
              </text>

              {/* Base arquitectónica del edificio (Planta Baja) */}
              <path
                d="M 212 152 H 816 V 202 H 838 V 136 H 970 V 468 H 996 V 760 H 920 V 740 H 264 V 504 H 384 V 288 H 212 Z"
                fill="#ffffff"
                stroke="#94a3b8"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Bloque de apoyo sin rótulo público (arriba del Oratorio) */}
              <rect
                x="248"
                y="318"
                width="124"
                height="50"
                rx="4"
                fill="#f5f2ce"
                stroke="#cbd5e1"
                strokeWidth="1.2"
              />

              {/* ── RED DE PASILLOS TÉCNICOS O RESTRINGIDOS (CREMA) ── */}
              <g className="svg-capa-pasillos-tecnicos" aria-hidden="true">
                {/* Conector técnico entre Internación B y Quirófano / Esterilización */}
                <rect x="506" y="284" width="16" height="52" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
                <rect x="406" y="320" width="216" height="16" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
                {/* Conexión técnica hacia Mantenimiento y Servicios Generales */}
                <rect x="814" y="204" width="26" height="260" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
                <rect x="812" y="204" width="28" height="18" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
                {/* Conector intermedio gris/técnico entre Consultorios Externos y Hospital de Día */}
                <rect x="626" y="484" width="20" height="172" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
                <rect x="756" y="484" width="20" height="172" fill="#f7f3cf" stroke="#dfd89e" strokeWidth="1" />
              </g>

              {/* ── RED DE PASILLOS AMBULATORIOS (NARANJA OFICIAL CON DOBLE PASILLO EN INTERNACIÓN) ── */}
              <g className={`svg-capa-pasillos-ambulatorios ${resaltarPasillos ? "is-highlighted" : ""}`}>
                {/* DOBLE PASILLO AMBULATORIO EN INTERNACIÓN A, B Y C (alrededor de las islas centrales) */}
                {/* 1° Pasillo paralelo superior (y: 192..208) */}
                <rect x="216" y="192" width="596" height="16" fill="#fbd38d" />
                {/* 2° Pasillo paralelo inferior (y: 228..244) */}
                <rect x="216" y="228" width="596" height="16" fill="#fbd38d" />
                {/* Cierres y cruces del anillo de Internación (extremo izq A, centro B y extremo der C) */}
                <rect x="216" y="192" width="16" height="52" fill="#fbd38d" />
                <rect x="506" y="192" width="16" height="52" fill="#fbd38d" />
                <rect x="796" y="192" width="16" height="52" fill="#fbd38d" />

                {/* Corredor vertical ambulatorio izquierdo (x: 386..406) */}
                <rect x="386" y="156" width="20" height="524" fill="#fbd38d" />
                {/* Segundo corredor vertical ambulatorio oficial entre Internación B/C y Esterilización/UTI (x: 622..642) */}
                <rect x="622" y="156" width="20" height="328" fill="#fbd38d" />

                {/* Acceso peatonal hacia Oratorio */}
                <rect x="346" y="439" width="42" height="14" fill="#fbd38d" />

                {/* Corredor horizontal central (debajo de Quirófano, Esterilización, UTI y UCO) */}
                <rect x="386" y="464" width="526" height="20" fill="#fbd38d" />

                {/* Corredor vertical derecho hacia Emergencias (Quemados, Observación, Shock Room, Triage, Guardia) */}
                <rect x="894" y="464" width="18" height="240" fill="#fbd38d" />

                {/* DOS corredores ambulatorios internos de Consultorios Externos */}
                <rect x="512" y="534" width="16" height="124" fill="#fbd38d" />
                <rect x="568" y="534" width="16" height="124" fill="#fbd38d" />

                {/* Gran corredor horizontal ambulatorio inferior (frente principal) */}
                <rect x="322" y="656" width="618" height="24" fill="#fbd38d" />
                {/* Hall de ingreso principal junto a Admisión */}
                <rect x="356" y="678" width="52" height="58" fill="#fde68a" />
              </g>
            </>
          ) : (
            /* ── BASE ARQUITECTÓNICA PLANTA ALTA (INSTITUCIONAL) ── */
            <>
              <rect
                x="180"
                y="545"
                width="910"
                height="185"
                rx="10"
                fill="#eef2f7"
                stroke="#cbd5e1"
                strokeWidth="1.5"
                strokeDasharray="6 5"
              />
              <text x="635" y="635" textAnchor="middle" className="svg-ghost-note">
                PROYECCIÓN DE TECHOS DE PLANTA BAJA (INTERNACIÓN Y SERVICIOS)
              </text>
              <text x="635" y="654" textAnchor="middle" className="svg-ghost-sub">
                La Planta Alta es de uso exclusivo institucional, docente y administrativo
              </text>

              <rect
                x="224"
                y="158"
                width="864"
                height="366"
                rx="10"
                fill="#ffffff"
                stroke="#94a3b8"
                strokeWidth="2"
              />

              <path
                d="M 332 250 H 592 V 360 H 1070 V 386 H 530 V 488 H 332 Z"
                fill="#e2e8f0"
              />

              <rect x="358" y="276" width="164" height="96" rx="4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.3" />
              <line x1="358" y1="276" x2="522" y2="372" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="522" y1="276" x2="358" y2="372" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
              <text x="440" y="328" textAnchor="middle" className="svg-patio-label">
                VACÍO / CLARABOYA
              </text>

              <rect x="358" y="392" width="164" height="84" rx="4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.3" />
              <line x1="358" y1="392" x2="522" y2="476" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
              <line x1="522" y1="392" x2="358" y2="476" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="4 4" />
              <text x="440" y="438" textAnchor="middle" className="svg-patio-label">
                DOBLE ALTURA HALL
              </text>

              <rect x="534" y="334" width="48" height="48" rx="3" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.2" />
              <text x="558" y="361" textAnchor="middle" className="svg-patio-label">
                NÚCLEO
              </text>
            </>
          )}

          {/* ── SECTORES INTERACTIVOS ── */}
          <g className="svg-capa-sectores">
            {sectoresDelNivel.map((sector) => {
              const isSelected = sectorSeleccionado?.id === sector.id;
              const isHovered = hoveredId === sector.id;
              const isDimmed =
                idsVisibles !== null && !idsVisibles.has(sector.id) && !isSelected;

              const paleta = PALETA_TONOS[sector.tonoPlano] || PALETA_TONOS.verde;
              const fillActual = isSelected
                ? paleta.fillSelected
                : isHovered
                ? paleta.fillHover
                : paleta.fill;
              const strokeActual = isSelected ? "#0c2340" : paleta.stroke;
              const colorTexto = isSelected ? paleta.textSelected : paleta.text;

              return (
                <g
                  key={sector.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${sector.titulo} (${sector.categoriaEtiqueta})`}
                  aria-pressed={isSelected}
                  className={`svg-sector-grupo ${isSelected ? "is-selected" : ""} ${
                    isDimmed ? "is-dimmed" : ""
                  }`}
                  filter={isSelected ? "url(#sombraSeleccion)" : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeleccionarSector(sector);
                  }}
                  onKeyDown={(e) => activarConTeclado(e, () => onSeleccionarSector(sector))}
                  onMouseEnter={() => setHoveredId(sector.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {sector.formas.map((forma, idx) =>
                    forma.tipo === "polygon" ? (
                      <polygon
                        key={`${sector.id}-poly-${idx}`}
                        points={forma.points}
                        fill={fillActual}
                        stroke={strokeActual}
                        strokeWidth={isSelected ? 2.6 : 1.5}
                      />
                    ) : (
                      <rect
                        key={`${sector.id}-rect-${idx}`}
                        x={forma.x}
                        y={forma.y}
                        width={forma.width}
                        height={forma.height}
                        rx={forma.rx || 4}
                        fill={fillActual}
                        stroke={strokeActual}
                        strokeWidth={isSelected ? 2.6 : 1.5}
                      />
                    )
                  )}

                  {/* Etiqueta del sector */}
                  <text
                    x={sector.labelPos.x}
                    y={sector.labelPos.y}
                    textAnchor="middle"
                    fill={colorTexto}
                    fontSize={sector.labelPos.fontSize || 9.5}
                    fontWeight="700"
                    className="svg-sector-label"
                    pointerEvents="none"
                  >
                    {sector.rotuloPlano.map((linea, i) => (
                      <tspan
                        key={`${sector.id}-lbl-${i}`}
                        x={sector.labelPos.x}
                        dy={i === 0 ? 0 : (sector.labelPos.fontSize || 9.5) + 2.2}
                      >
                        {linea}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </g>

          {/* ── TRAZADO PUNTEADO COMPLETO DE TODAS LAS ÁREAS AMBULATORIAS (incluidos ambos pasillos de Internación) ── */}
          {nivel === "PB" && resaltarPasillos && (
            <path
              d={[
                "M 224 200 H 804",
                "M 224 236 H 804",
                "M 224 200 V 236",
                "M 514 200 V 236",
                "M 804 200 V 236",
                "M 396 164 V 668",
                "M 632 164 V 474",
                "M 350 446 H 396",
                "M 396 474 H 903 V 696",
                "M 520 540 V 668",
                "M 576 540 V 668",
                "M 328 668 H 932",
                "M 382 732 V 668",
              ].join(" ")}
              fill="none"
              stroke="#b45309"
              strokeWidth="2.8"
              strokeDasharray="7 5"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
              className="svg-flujo-animado"
            />
          )}

          {/* ── BAÑOS PÚBLICOS OFICIALES (B.P°) EN PLANTA BAJA ── */}
          {nivel === "PB" && (
            <g className={`svg-capa-banos ${resaltarBanos ? "is-highlighted" : ""}`}>
              {BANOS_PUBLICOS_PB.map((bp) => (
                <g
                  key={bp.id}
                  transform={`translate(${bp.x}, ${bp.y})`}
                  className="svg-bp-marker"
                >
                  <title>{bp.etiqueta}</title>
                  {resaltarBanos && (
                    <circle
                      cx="0"
                      cy="0"
                      r="16"
                      fill="rgba(2, 132, 199, 0.24)"
                      className="svg-bp-pulse"
                    />
                  )}
                  <rect
                    x="-13"
                    y="-7.5"
                    width="26"
                    height="15"
                    rx="4"
                    fill={resaltarBanos ? "#0284c7" : "#bae6fd"}
                    stroke="#0369a1"
                    strokeWidth={resaltarBanos ? "1.8" : "1.2"}
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill={resaltarBanos ? "#ffffff" : "#0c2340"}
                    fontSize="7.2"
                    fontWeight="800"
                  >
                    B.P°
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* ── MARCADORES DE ACCESOS OFICIALES (PLANTA BAJA) ── */}
          {nivel === "PB" && mostrarAccesos && (
            <g className="svg-capa-accesos">
              {MARCADORES_ACCESO_PB.map((acc) => {
                const esArriba = acc.orientacion === "arriba";
                return (
                  <g key={acc.id} transform={`translate(${acc.x}, ${acc.y})`}>
                    <rect
                      x={esArriba ? -64 : -4}
                      y={esArriba ? -2 : -18}
                      width={esArriba ? 128 : 96}
                      height="34"
                      rx="8"
                      fill="#0c2340"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    <text
                      x={esArriba ? 0 : 44}
                      y={esArriba ? 12 : -4}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="8.2"
                      fontWeight="700"
                    >
                      {esArriba ? `▲ ${acc.titulo}` : `◀ ${acc.titulo}`}
                    </text>
                    <text
                      x={esArriba ? 0 : 44}
                      y={esArriba ? 23 : 7}
                      textAnchor="middle"
                      fill="#bae6fd"
                      fontSize="7"
                      fontWeight="600"
                    >
                      {acc.subtitulo}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Leyenda oficial inferior integrada al visor */}
      <div className="plano-official-legend" aria-label="Referencias del plano oficial">
        <span className="plano-legend-title">REFERENCIAS OFICIALES:</span>
        {nivel !== "PB" ? (
          // En Planta Alta no hay pasillos ambulatorios ni baños públicos: la referencia son sus propios sectores.
          <div className="plano-legend-items">
            {sectoresDelNivel.map((sector) => {
              const paleta = PALETA_TONOS[sector.tonoPlano] || PALETA_TONOS.verde;
              return (
                <span key={sector.id} className="plano-legend-item">
                  <i
                    className="plano-swatch"
                    style={{ backgroundColor: paleta.fill, borderColor: paleta.stroke }}
                    aria-hidden="true"
                  />
                  {sector.categoriaEtiqueta}
                </span>
              );
            })}
            <span className="plano-legend-item">
              <i className="plano-swatch is-proyeccion" aria-hidden="true" />
              Proyección de Planta Baja (sin acceso)
            </span>
          </div>
        ) : (
        <div className="plano-legend-items">
          <span className="plano-legend-item">
            <i className="plano-swatch is-ambulatorio" aria-hidden="true" />
            Pasillos Ambulatorios
          </span>
          <span className="plano-legend-item">
            <i className="plano-swatch is-restringido" aria-hidden="true" />
            Pasillos Técnicos o Restringidos
          </span>
          <span className="plano-legend-item">
            <i className="plano-swatch is-banos" aria-hidden="true" />
            Baños Públicos (B.P°)
          </span>
          <span className="plano-legend-item">
            <i className="plano-swatch is-asistencial" aria-hidden="true" />
            Áreas Asistenciales
          </span>
          <span className="plano-legend-item">
            <i className="plano-swatch is-critico" aria-hidden="true" />
            Áreas Especiales / Guardia / Internación
          </span>
        </div>
        )}
      </div>
    </div>
  );
};

export default HospitalFloorPlanSvg;
