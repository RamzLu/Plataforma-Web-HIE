import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getNoticias } from "../api/noticias.api";
import { getDocumentos } from "../api/documentos.api";
import { getEspecialidades } from "../api/especialidades.api";
import { getProfesionales } from "../api/profesionales.api";
import { getResidencias } from "../api/residencias.api";
import { getCapacitaciones } from "../api/capacitaciones.api";
import { getContenidosGraficos } from "../api/contenidoGrafico.api";
import { getContenidosInstitucionales } from "../api/autoridades.api";
import { esperaRevision } from "../utils/publicacion";

// Las claves son las secciones del panel (/admin/<clave>).
const LISTAR = {
  noticias: () => getNoticias(true),
  documentacion: () => getDocumentos(true),
  servicios: () => getEspecialidades(true),
  profesionales: () => getProfesionales(true),
  residencias: () => getResidencias(true),
  capacitaciones: getCapacitaciones,
  graficos: getContenidosGraficos,
  institucional: getContenidosInstitucionales,
};
const SECCIONES = Object.keys(LISTAR);
const CADA_MINUTO = 60000;

/**
 * Los contenidos de todos los módulos, para el menú del Admin (cuántos esperan revisión) y el dashboard.
 * Se cargan al entrar al panel; mientras se ve el dashboard se actualizan al abrirlo y cada minuto. En las demás
 * secciones, cada vista informa sus pendientes con `alCambiarPendientes[seccion]`.
 *
 * `listas[seccion]` es undefined mientras no se pudo cargar; `conError` son las secciones que fallaron la última vez.
 */
export const useContenidosAdmin = (habilitado, enDashboard) => {
  const [listas, setListas] = useState({});
  const [pendientes, setPendientes] = useState({});
  const [conError, setConError] = useState([]);
  const [cargando, setCargando] = useState(true);
  const yaCargo = useRef(false);

  const traer = useCallback(async () => {
    const respuestas = await Promise.allSettled(SECCIONES.map((seccion) => LISTAR[seccion]()));
    const nuevas = {};
    respuestas.forEach((respuesta, i) => {
      if (respuesta.status === "fulfilled" && Array.isArray(respuesta.value)) {
        // Los borradores son del CMS: el Admin no los ve.
        nuevas[SECCIONES[i]] = respuesta.value.filter((item) => String(item.estado || "").toUpperCase() !== "BORRADOR");
      }
    });
    setListas((antes) => ({ ...antes, ...nuevas }));
    setPendientes((antes) => ({
      ...antes,
      ...Object.fromEntries(Object.entries(nuevas).map(([seccion, lista]) => [seccion, lista.filter(esperaRevision).length])),
    }));
    setConError(SECCIONES.filter((seccion) => !nuevas[seccion]));
    setCargando(false);
  }, []);

  useEffect(() => {
    if (!habilitado || (!enDashboard && yaCargo.current)) return undefined;
    yaCargo.current = true;
    traer();
    if (!enDashboard) return undefined;
    const intervalo = setInterval(() => document.visibilityState === "visible" && traer(), CADA_MINUTO);
    return () => clearInterval(intervalo);
  }, [habilitado, enDashboard, traer]);

  const recargar = useCallback(() => {
    setCargando(true);
    return traer();
  }, [traer]);

  const alCambiarPendientes = useMemo(
    () => Object.fromEntries(SECCIONES.map((seccion) => [seccion, (cantidad) => setPendientes((antes) => ({ ...antes, [seccion]: cantidad }))])),
    []
  );

  return { listas, pendientes, conError, cargando, recargar, alCambiarPendientes };
};
