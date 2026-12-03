import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, RefreshCw, Search, X, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { AdminCambiosPill, AdminCambiosResaltados } from "../../components/admin/AdminCambiosResaltados";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { AvisoPapelera, NotaPapelera } from "../../components/cms/Papelera";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import PortalLoader from "../../components/ui/PortalLoader";
import VistaPortalGrafico from "../../components/ui/VistaPortalGrafico";
import { textoDeEstado } from "../../components/ui/estados.js";
import { getContenidosGraficos, revisarContenidoGrafico } from "../../api/contenidoGrafico.api";
import { resolveGraphicImageUrl } from "../../utils/contenidoGraficoPresets";
import { fechaCorta } from "../../utils/fechas.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import {
  enRechazados,
  esperaRevision,
  estaEnPapelera,
  estaPublicadoEnPortal,
  registroReal,
  soloLoPublicado,
  tituloVistaPrevia,
  versionParaVer,
  vistaPublicados,
} from "../../utils/publicacion.js";
import "../../styles/components/admin/AdminRevisionModal.css";
import "../../styles/pages/admin/AdminEspecialidadesServiciosView.css";
import "../../styles/pages/admin/AdminContenidoGraficoView.css";

// Las secciones son fijas: se revisan sus ediciones, pero no se crean, se archivan ni se eliminan.
const FILTROS = {
  Todos: () => true,
  PENDIENTE: esperaRevision,
  PUBLICADO: estaPublicadoEnPortal,
  RECHAZADO: enRechazados,
  PAPELERA: estaEnPapelera,
};

const AdminContenidoGraficoView = ({ onPendingCountChange }) => {
  const [espacios, setEspacios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [pagina, setPagina] = useState("TODAS");
  const [search, setSearch] = useState("");
  const [elegido, setElegido] = useState(null);
  const [indice, setIndice] = useState(0);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const traerEspacios = useCallback(
    (silencioso = false) =>
      getContenidosGraficos()
        .then((data) => {
          setEspacios(data);
          onPendingCountChange?.(data.filter(esperaRevision).length);
        })
        .catch((error) => {
          if (!silencioso) toast.error(mensajeDeError(error, "No se pudieron cargar las secciones."));
        })
        .finally(() => setLoading(false)),
    [onPendingCountChange]
  );

  useEffect(() => {
    traerEspacios();
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") traerEspacios(true);
    }, 60000);
    return () => clearInterval(intervalo);
  }, [traerEspacios]);

  const actualizar = async () => {
    setLoading(true);
    await traerEspacios();
  };

  const cerrar = () => {
    setElegido(null);
    setIsRejecting(false);
    setRejectReason("");
  };

  const enPapelera = statusFilter === "PAPELERA";
  const abrir = (item) => {
    setIndice(0);
    setElegido(versionParaVer(item, statusFilter === "PUBLICADO", enPapelera));
  };

  const revisar = async (decision) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const respuesta = await revisarContenidoGrafico(elegido.id, decision, rejectReason.trim(), elegido.version);
      toast.success(respuesta.message, { duration: 6000 });
      cerrar();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo guardar la decisión."));
      // Si el CM la volvió a modificar, hay que abrir la versión nueva.
      if (error.response?.status === 409) cerrar();
    } finally {
      setSubmitting(false);
      await traerEspacios(true);
    }
  };

  const texto = search.trim().toLowerCase();
  const filtrados = espacios.filter(
    (e) =>
      FILTROS[statusFilter](e) &&
      (pagina === "TODAS" || e.page === pagina) &&
      `${e.nombre} ${e.descripcion} ${e.page} ${e.editor || ""}`.toLowerCase().includes(texto)
  );
  const cuenta = (clave) => espacios.filter(FILTROS[clave]).length;
  const paginas = [...new Set(espacios.map((e) => e.page))];
  const pendiente = elegido?.estado === "PENDIENTE_APROBACION";

  return (
    <div className="admin-es-page">
      <header className="admin-es-page-header admin-view-heading">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <span className="admin-es-overtitle">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión de Contenido Gráfico</h1>
            <p>Evaluá las ediciones de las secciones del portal enviadas por el equipo del CMS para decidir su aprobación o rechazo.</p>
          </div>
          <button type="button" className="admin-refresh-btn" onClick={actualizar} disabled={loading}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Actualizar
          </button>
        </div>
      </header>

      <div className="admin-es-summary-toolbar">
        <button
          type="button"
          className={`admin-es-reset-filter ${statusFilter === "Todos" ? "is-active" : ""}`}
          aria-pressed={statusFilter === "Todos"}
          onClick={() => setStatusFilter("Todos")}
        >
          Todos
        </button>
      </div>
      <FiltrosEstado
        activa={statusFilter}
        onCambiar={setStatusFilter}
        opciones={[
          { clave: "PENDIENTE", tipo: "pendiente", cuenta: cuenta("PENDIENTE") },
          { clave: "PUBLICADO", tipo: "publicado", cuenta: cuenta("PUBLICADO") },
          { clave: "RECHAZADO", tipo: "rechazado", cuenta: cuenta("RECHAZADO") },
          { clave: "PAPELERA", tipo: "papelera", cuenta: cuenta("PAPELERA") },
        ]}
      />

      <section className="admin-es-card" aria-labelledby="admin-cg-list-title">
        <div className="admin-es-card-heading">
          <div>
            <h2 id="admin-cg-list-title">Listado de secciones gráficas</h2>
            <p>Área de revisión: aprobación y rechazo de las ediciones recibidas desde el CMS</p>
          </div>
          <span className="admin-es-result-count">
            {filtrados.length} {filtrados.length === 1 ? "resultado" : "resultados"}
          </span>
        </div>

        <div className="admin-es-toolbar">
          <label className="admin-es-search">
            <Search size={18} aria-hidden="true" />
            <span className="admin-es-visually-hidden">Buscar por sección, página o editor</span>
            <input type="search" placeholder="Buscar por sección, página o editor..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="admin-es-filter">
            <select aria-label="Página" value={pagina} onChange={(e) => setPagina(e.target.value)}>
              <option value="TODAS">Todas las páginas</option>
              {paginas.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>

        {enPapelera && <AvisoPapelera soloLectura />}
        <div className="admin-es-table-wrap">
          {loading ? (
            <PortalLoader message="Cargando secciones..." />
          ) : (
            <table className="admin-es-table">
              <thead>
                <tr>
                  <th scope="col">Sección</th>
                  <th scope="col">Editor / fecha</th>
                  <th scope="col">Página</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {vistaPublicados(filtrados, statusFilter === "PUBLICADO", enPapelera).map((item) => {
                  const visto = item.estadoVista ? item.versionPublicada : item;
                  return (
                    <tr key={item.id}>
                      <td data-label="Sección">
                        <button type="button" className="admin-es-name-button" onClick={() => abrir(registroReal(item))}>
                          <img src={resolveGraphicImageUrl(visto.imagenes[0]) || undefined} alt="" className="cg-miniatura" />
                          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3px" }}>
                            <span>{item.nombre}</span>
                            <AdminCambiosPill
                              oculto={statusFilter === "PUBLICADO" || soloLoPublicado(item, enPapelera)}
                              count={item.cambios?.length}
                              esActualizacion={item.esActualizacion}
                            />
                          </span>
                        </button>
                      </td>
                      <td data-label="Editor / fecha">
                        <div className="admin-es-editor-cell" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                          <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "0.9rem" }}>{visto.editor || "Sin modificaciones"}</span>
                          {visto.fechaEdicion && (
                            <small style={{ color: "#475569", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", fontWeight: 500 }}>
                              <CalendarDays size={13} />
                              {fechaCorta(visto.fechaEdicion)}
                            </small>
                          )}
                        </div>
                      </td>
                      <td data-label="Página">{item.page}</td>
                      <td data-label="Estado">
                        <div className="estado-celda">
                          <EtiquetaEstado estado={item.estadoVista || item.estado} texto={textoDeEstado(item.estadoVista || item.estado)} />
                          <SiguePublicado item={item} activo={statusFilter === "PUBLICADO"} />
                          <NotaPapelera item={item} />
                          <MotivoRechazo item={item} pestana={statusFilter} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtrados.length === 0 && (
                  <tr>
                    <td className="admin-es-empty" colSpan="4">
                      No se encontraron secciones.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {elegido && (
        <div className="admin-es-modal-overlay admin-rev-overlay admin-es-rv-overlay" onClick={cerrar}>
          <section
            className="admin-es-modal admin-rev-modal admin-es-rv-modal admin-cg-rv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-cg-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="admin-es-rv-header">
              <h2 id="admin-cg-modal-title" className="admin-es-rv-title">
                {elegido.nombre}
              </h2>
              <button type="button" className="admin-es-rv-close" aria-label="Cerrar detalle" onClick={cerrar}>
                <X size={20} />
              </button>
            </header>

            <div className="admin-es-rv-body">
              <section className="admin-es-rv-card admin-es-rv-status">
                <span className="admin-es-rv-status-label">Estado actual</span>
                <EtiquetaEstado estado={elegido.estado} texto={textoDeEstado(elegido.estado)} />
              </section>

              <AvisoVersionPublicada item={elegido} />
              {elegido.estado !== "PUBLICADO" && <AdminCambiosResaltados cambios={elegido.cambios} esActualizacion />}

              <section className="admin-rev-portal-preview" aria-label="Vista previa en el portal">
                <span className="admin-rev-portal-preview-label">{tituloVistaPrevia(elegido)}</span>
                <VistaPortalGrafico espacio={elegido} indice={indice} onIndice={setIndice} />
              </section>

              {elegido.editor && (
                <section className="admin-es-rv-audit">
                  <div>
                    Editado por <strong>{elegido.editor}</strong>
                  </div>
                  <div>
                    Última modificación: <strong>{fechaCorta(elegido.fechaEdicion)}</strong>
                  </div>
                </section>
              )}

              {elegido.rejectionReason && (
                <div className="admin-rev-note">
                  <strong>Motivo del rechazo</strong>
                  <p>{elegido.rejectionReason}</p>
                </div>
              )}

              {isRejecting && (
                <label className="admin-rev-field">
                  <span>
                    Motivo del rechazo <b>(requerido)</b>
                  </span>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Indicá qué debe corregir el Editor CMS..."
                    rows="3"
                    maxLength="1000"
                    autoFocus
                  />
                </label>
              )}
            </div>

            <footer className="admin-es-rv-footer">
              {isRejecting ? (
                <>
                  <button type="button" className="admin-es-rv-btn is-secondary" onClick={() => setIsRejecting(false)} disabled={submitting}>
                    Cancelar
                  </button>
                  <button type="button" className="admin-es-rv-btn is-danger" onClick={() => revisar("RECHAZAR")} disabled={submitting || !rejectReason.trim()}>
                    Confirmar rechazo
                  </button>
                </>
              ) : pendiente ? (
                <>
                  <button type="button" className="admin-es-rv-btn is-danger" onClick={() => setIsRejecting(true)} disabled={submitting}>
                    <XCircle size={16} /> Rechazar
                  </button>
                  <button type="button" className="admin-es-rv-btn is-primary" onClick={() => revisar("APROBAR")} disabled={submitting}>
                    <Check size={16} strokeWidth={2.5} /> Aprobar
                  </button>
                </>
              ) : (
                <button type="button" className="admin-es-rv-btn is-secondary" onClick={cerrar}>
                  Cerrar
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminContenidoGraficoView;
