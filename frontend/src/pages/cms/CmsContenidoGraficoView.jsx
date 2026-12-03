import { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import toast from "react-hot-toast";
import PortalLoader from "../../components/ui/PortalLoader";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import BarraFiltros from "../../components/ui/BarraFiltros";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import VistaPortalGrafico from "../../components/ui/VistaPortalGrafico";
import { textoDeEstado } from "../../components/ui/estados.js";
import CmsVistaPortalModal from "../../components/cms/CmsVistaPortalModal";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { AccionesPapelera, AvisoPapelera, BotonADescartar, NotaPapelera } from "../../components/cms/Papelera";
import { CmsContenidoGraficoEditModal } from "../../components/cms/CmsContenidoGraficoCorrectionModal";
import {
  descartarContenidoGrafico,
  getContenidosGraficos,
  restaurarContenidoGrafico,
  updateContenidoGrafico,
} from "../../api/contenidoGrafico.api.js";
import { useEditarPublicado } from "../../hooks/useEditarPublicado";
import { usePapelera } from "../../hooks/usePapelera";
import { activarConTeclado } from "../../utils/accesibilidad.js";
import { resolveGraphicImageUrl } from "../../utils/contenidoGraficoPresets.js";
import { fechaCorta } from "../../utils/fechas.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import {
  enRechazados,
  esDescartable,
  esperaRevision,
  estaEnPapelera,
  estaPublicadoEnPortal,
  registroReal,
  versionParaVer,
  vistaPublicados,
} from "../../utils/publicacion.js";
import "../../styles/components/cms/CmsDashboard.css";
import "../../styles/pages/cms/CmsNoticiasView.css";
import "../../styles/pages/cms/CmsEspecialidadesView.css";
import "../../styles/pages/cms/CmsResidenciasView.css";
import "../../styles/pages/cms/CmsContenidoGraficoView.css";

// Las secciones son fijas: se editan, pero no se crean ni se eliminan. Todas están siempre en el portal.
const FILTROS = {
  TODOS: () => true,
  PENDIENTES: esperaRevision,
  PUBLICADOS: estaPublicadoEnPortal,
  RECHAZADOS: enRechazados,
  PAPELERA: estaEnPapelera,
};

const CmsContenidoGraficoView = () => {
  const [espacios, setEspacios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("TODOS");
  const [pagina, setPagina] = useState("TODAS");
  const [searchTerm, setSearchTerm] = useState("");
  const [enEdicion, setEnEdicion] = useState(null);
  const [enVista, setEnVista] = useState(null);
  const [indiceVista, setIndiceVista] = useState(0);

  const traerEspacios = useCallback(
    () =>
      getContenidosGraficos()
        .then(setEspacios)
        .catch((error) => toast.error(mensajeDeError(error, "No se pudieron cargar las secciones.")))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    traerEspacios();
  }, [traerEspacios]);

  const cargarEspacios = async () => {
    setLoading(true);
    await traerEspacios();
  };

  const papelera = usePapelera({
    descartar: (item) => descartarContenidoGrafico(item.id),
    restaurar: (item) => restaurarContenidoGrafico(item.id),
    recargar: traerEspacios,
  });

  // Con una edición en la Papelera, "Editar" parte de lo publicado. Al guardar, el servidor reemplaza esa edición
  // por la nueva en el mismo paso: no hay nada que descartar antes.
  const editarPublicado = useEditarPublicado({ editarPublicado: async () => {}, abrir: setEnEdicion });

  const guardar = async (id, formData) => {
    setIsSaving(true);
    const toastId = toast.loading("Guardando la sección...");
    try {
      const respuesta = await updateContenidoGrafico(id, formData);
      toast.success(respuesta.message, { id: toastId, duration: 6000 });
      setEnEdicion(null);
      await traerEspacios();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo guardar la sección."), { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  const enPapelera = activeTab === "PAPELERA";
  const texto = searchTerm.trim().toLowerCase();
  const filtrados = espacios.filter(
    (e) => FILTROS[activeTab](e) && (pagina === "TODAS" || e.page === pagina) && `${e.nombre} ${e.descripcion} ${e.page}`.toLowerCase().includes(texto)
  );
  const cuenta = (clave) => espacios.filter(FILTROS[clave]).length;
  const paginas = [...new Set(espacios.map((e) => e.page))];

  const ver = (item) => {
    setIndiceVista(0);
    setEnVista(versionParaVer(item, activeTab === "PUBLICADOS", enPapelera));
  };

  return (
    <>
      <div style={{ marginBottom: "18px" }}>
        <FiltrosEstado
          activa={activeTab}
          onCambiar={setActiveTab}
          todos
          onActualizar={cargarEspacios}
          actualizando={loading}
          opciones={[
            { clave: "PENDIENTES", tipo: "pendiente", cuenta: cuenta("PENDIENTES") },
            { clave: "PUBLICADOS", tipo: "publicado", cuenta: cuenta("PUBLICADOS") },
            { clave: "RECHAZADOS", tipo: "rechazado", cuenta: cuenta("RECHAZADOS") },
            { clave: "PAPELERA", tipo: "papelera", cuenta: cuenta("PAPELERA") },
          ]}
        />
      </div>

      <div className="cms-dashboard-card">
        <div className="cms-card-heading news-view-header">
          <div>
            <h3 className="cms-card-title news-view-title">Listado de secciones gráficas</h3>
            <p className="news-view-subtitle">
              Editá las imágenes y los textos de las secciones fijas. Los cambios que apruebe el Administrador se publicarán en el portal.
            </p>
          </div>
          <span className="cms-result-count">
            {filtrados.length} {filtrados.length === 1 ? "resultado" : "resultados"}
          </span>
        </div>

        <BarraFiltros
          busqueda={{ etiqueta: "Buscar sección", placeholder: "Buscar por sección o página...", valor: searchTerm, onCambio: setSearchTerm }}
          select={{
            etiqueta: "Página",
            valor: pagina,
            onCambio: setPagina,
            opciones: [{ valor: "TODAS", texto: "Todas las páginas" }, ...paginas.map((p) => ({ valor: p, texto: p }))],
          }}
        />

        {enPapelera && <AvisoPapelera />}
        <div className="cms-news-table-container cms-tabla cms-tabla--graficos">
          <div className="activity-table-head news-table-head">
            <div>SECCIÓN</div>
            <div>EDITOR / FECHA</div>
            <div>PÁGINA</div>
            <div>ESTADO</div>
            <div style={{ textAlign: "center" }}>ACCIONES</div>
          </div>

          <div className="activity-table-body">
            {loading ? (
              <PortalLoader message="Cargando secciones..." compact />
            ) : filtrados.length === 0 ? (
              <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                No se encontraron secciones que coincidan con los filtros aplicados.
              </div>
            ) : (
              vistaPublicados(filtrados, activeTab === "PUBLICADOS", enPapelera).map((item) => {
                // En "Visibles al público" (o con la edición en la Papelera) la fila muestra lo publicado.
                const visto = item.estadoVista ? item.versionPublicada : item;
                const real = registroReal(item);
                return (
                  <div className="activity-row news-table-row" key={item.id}>
                    <div className="col-content" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "12px" }}>
                      <img src={resolveGraphicImageUrl(visto.imagenes[0]) || undefined} alt="" className="cg-miniatura" />
                      <div
                        className="news-title-interactive"
                        onClick={() => ver(real)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => activarConTeclado(e, () => ver(real))}
                        title="Ver cómo se ve en el portal"
                      >
                        <span className="activity-title news-title-clamped" style={{ fontWeight: "600", color: "#0c2340", fontSize: "0.95rem", display: "block" }}>
                          {item.nombre}
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", display: "block" }}>{item.descripcion}</span>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                      <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "0.9rem" }}>{visto.editor || "Sin modificaciones"}</span>
                      {visto.fechaEdicion && (
                        <small style={{ color: "#475569", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", fontWeight: 500 }}>
                          <CalendarDays size={13} />
                          {fechaCorta(visto.fechaEdicion)}
                        </small>
                      )}
                    </div>

                    <div style={{ color: "#334155", fontSize: "0.85rem" }}>{item.page}</div>

                    <div className="estado-celda">
                      <EtiquetaEstado estado={item.estadoVista || item.estado} texto={textoDeEstado(item.estadoVista || item.estado)} />
                      <SiguePublicado item={item} activo={activeTab === "PUBLICADOS"} />
                      <NotaPapelera item={item} />
                      <MotivoRechazo item={item} pestana={activeTab} />
                    </div>

                    <div style={{ display: "flex", justifyContent: "center", gap: "10px" }}>
                      {enPapelera ? (
                        <AccionesPapelera onRestaurar={() => papelera.restaurarItem(real)} ocupado={papelera.ocupado} />
                      ) : (
                        <>
                          <button type="button" onClick={() => editarPublicado.pedirEditar(real)} className="news-action-btn-edit" title="Editar" aria-label="Editar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                            </svg>
                          </button>
                          {esDescartable(real) && <BotonADescartar item={real} onClick={() => papelera.descartarItem(real)} ocupado={papelera.ocupado} />}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <CmsContenidoGraficoEditModal
        isOpen={Boolean(enEdicion)}
        onClose={() => setEnEdicion(null)}
        espacio={enEdicion}
        onSaveEspacio={guardar}
        isSaving={isSaving}
      />

      {enVista && (
        <CmsVistaPortalModal item={enVista} titulo={enVista.nombre} ancho={980} onClose={() => setEnVista(null)}>
          <VistaPortalGrafico espacio={enVista} indice={indiceVista} onIndice={setIndiceVista} />
        </CmsVistaPortalModal>
      )}
      {editarPublicado.modal}
    </>
  );
};

export default CmsContenidoGraficoView;
