import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, RefreshCw, Search, X, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import { AdminCambiosPill, AdminCambiosResaltados } from "../../components/admin/AdminCambiosResaltados";
import AvisoVersionPublicada from "../../components/admin/AvisoVersionPublicada";
import SolicitudEliminacionAcciones, {
  AvisoEliminacionRechazada,
  EtiquetaEliminacion,
  EtiquetaEliminacionRechazada,
} from "../../components/admin/SolicitudEliminacionAcciones";
import SiguePublicado from "../../components/cms/SiguePublicado";
import { AvisoPapelera, NotaPapelera } from "../../components/cms/Papelera";
import MiniaturaInstitucional from "../../components/institucional/MiniaturaInstitucional";
import EtiquetaEstado from "../../components/ui/EtiquetaEstado";
import FiltrosEstado from "../../components/ui/FiltrosEstado";
import MarcaEditado from "../../components/ui/MarcaEditado";
import MotivoRechazo from "../../components/ui/MotivoRechazo";
import Paginacion from "../../components/ui/Paginacion";
import PortalLoader from "../../components/ui/PortalLoader";
import VistaPortalInstitucional from "../../components/ui/VistaPortalInstitucional";
import { textoDeEstado } from "../../components/ui/estados.js";
import { getContenidosInstitucionales, resolverEliminacionInstitucional, revisarInstitucional } from "../../api/autoridades.api.js";
import { usePaginacion } from "../../hooks/usePaginacion";
import { fechaCorta } from "../../utils/fechas.js";
import { SECCIONES, autoriaDe, descripcionDe, textoDeBusqueda } from "../../utils/institucional.js";
import { mensajeDeError } from "../../utils/mensajeDeError";
import {
  enRechazados,
  esperaRevision,
  estaEnPapelera,
  estaPublicadoEnPortal,
  registroReal,
  soloLoPublicado,
  tituloEnLista,
  tituloVistaPrevia,
  versionParaVer,
  vistaPublicados,
} from "../../utils/publicacion.js";
import "../../styles/components/admin/AdminRevisionModal.css";
import "../../styles/pages/admin/AdminEspecialidadesServiciosView.css";
import "../../styles/pages/admin/AdminContenidoGraficoView.css";
import "../../styles/pages/cms/CmsInstitucionView.css";

const fuera = (condicion) => (item) => !item.enPapelera && condicion(item);
const FILTROS = {
  Todos: fuera(() => true),
  PENDIENTE: fuera(esperaRevision),
  PUBLICADO: fuera(estaPublicadoEnPortal),
  RECHAZADO: fuera(enRechazados),
  PAPELERA: estaEnPapelera,
};

const AdminInstitucionalView = ({ onPendingCountChange }) => {
  const [contenidos, setContenidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [search, setSearch] = useState("");
  const [elegido, setElegido] = useState(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const traerContenidos = useCallback(
    (silencioso = false) =>
      getContenidosInstitucionales()
        .then((data) => {
          // Los borradores son del CMS: el Admin no los revisa. Primero lo que espera una decisión.
          const lista = data
            .filter((item) => item.estado !== "BORRADOR")
            .sort((a, b) => Number(FILTROS.PENDIENTE(b)) - Number(FILTROS.PENDIENTE(a)));
          setContenidos(lista);
          onPendingCountChange?.(lista.filter(FILTROS.PENDIENTE).length);
        })
        .catch((error) => {
          if (!silencioso) toast.error(mensajeDeError(error, "No se pudo cargar el contenido institucional."));
        })
        .finally(() => setLoading(false)),
    [onPendingCountChange]
  );

  useEffect(() => {
    traerContenidos();
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") traerContenidos(true);
    }, 60000);
    return () => clearInterval(intervalo);
  }, [traerContenidos]);

  const actualizar = async () => {
    setLoading(true);
    await traerContenidos();
  };

  const cerrar = () => {
    setElegido(null);
    setIsRejecting(false);
    setRejectReason("");
  };

  const enPapelera = statusFilter === "PAPELERA";
  const publicados = statusFilter === "PUBLICADO";
  const abrir = (item) => setElegido(versionParaVer(item, publicados, enPapelera));

  const revisar = async (decision) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const respuesta = await revisarInstitucional(elegido.id, decision, rejectReason.trim(), elegido.version);
      toast.success(respuesta.message, { duration: 6000 });
      cerrar();
    } catch (error) {
      toast.error(mensajeDeError(error, "No se pudo guardar la decisión."));
      // Si el CM lo volvió a modificar (o lo borró), hay que abrir la versión nueva.
      if ([404, 409].includes(error.response?.status)) cerrar();
    } finally {
      setSubmitting(false);
      await traerContenidos(true);
    }
  };

  const texto = search.trim().toLowerCase();
  // El buscador es del listado de autoridades: las otras secciones tienen un solo contenido.
  const filtradosDe = ({ clave, tipos }) =>
    contenidos.filter(
      (item) => tipos.includes(item.tipo) && FILTROS[statusFilter](item) && (clave !== "autoridades" || textoDeBusqueda(item).includes(texto))
    );
  const autoridades = filtradosDe(SECCIONES.find((s) => s.clave === "autoridades"));
  const cuenta = (clave) => contenidos.filter(FILTROS[clave]).length;
  const paginacion = usePaginacion(vistaPublicados(autoridades, publicados, enPapelera), 10, [search, statusFilter]);
  const pendiente = elegido?.estado === "PENDIENTE_APROBACION";

  const fila = (item) => {
    const visto = item.estadoVista ? item.versionPublicada : item;
    const autoria = autoriaDe(visto);
    return (
      <tr key={item.id}>
        <td data-label="Contenido">
          <button type="button" className="admin-es-name-button" onClick={() => abrir(registroReal(item))}>
            <MiniaturaInstitucional item={visto} />
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3px" }}>
              <span>{tituloEnLista(item, publicados, item.nombre, enPapelera)}</span>
              <small style={{ color: "#64748b", fontSize: "0.75rem", fontWeight: 400 }}>{descripcionDe(visto)}</small>
              {autoria.editadoPor && (
                <small style={{ color: "#64748b", fontSize: "0.75rem", fontWeight: 400 }}>Editado por {autoria.editadoPor}</small>
              )}
              <AdminCambiosPill
                oculto={publicados || soloLoPublicado(item, enPapelera)}
                count={item.cambios?.length}
                esActualizacion={item.esActualizacion}
              />
            </span>
          </button>
        </td>
        <td data-label="Editor / fecha">
          <div className="admin-es-editor-cell" style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{ fontWeight: 600, color: "#1e293b", fontSize: "0.9rem" }}>{autoria.nombre}</span>
            {autoria.fecha && (
              <small style={{ color: "#475569", display: "flex", alignItems: "center", gap: "4px", fontSize: "0.8rem", fontWeight: 500 }}>
                <CalendarDays size={13} />
                {fechaCorta(autoria.fecha)}
                {autoria.editadoPor && <MarcaEditado />}
              </small>
            )}
          </div>
        </td>
        <td data-label="Estado">
          <div className="estado-celda">
            {item.solicitudEliminacion && !publicados ? (
              <EtiquetaEliminacion />
            ) : (
              <>
                <EtiquetaEstado estado={item.estadoVista || item.estado} texto={textoDeEstado(item.estadoVista || item.estado)} />
                <SiguePublicado item={item} activo={publicados} />
                <NotaPapelera item={item} />
                <MotivoRechazo item={item} pestana={statusFilter} />
                {item.solicitudEliminacion && (
                  <div style={{ marginTop: "4px" }}>
                    <EtiquetaEliminacion nota />
                  </div>
                )}
                {item.eliminacionRechazada && <EtiquetaEliminacionRechazada item={item} pestana={statusFilter} />}
              </>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="admin-es-page">
      <header className="admin-es-page-header admin-view-heading">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <span className="admin-es-overtitle">PANEL DE CONTROL DIRECTIVO</span>
            <h1>Revisión de Contenido Institucional</h1>
            <p>Evaluá los cambios de la sede central, las autoridades y las redes sociales enviados por el equipo del CMS.</p>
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

      <div className="inst-secciones">
        {enPapelera && <AvisoPapelera soloLectura />}
        {SECCIONES.map((seccion) => {
          const esAutoridades = seccion.clave === "autoridades";
          const filtrados = esAutoridades ? autoridades : filtradosDe(seccion);
          const filas = esAutoridades ? paginacion.itemsPagina : vistaPublicados(filtrados, publicados, enPapelera);
          return (
            <section className="admin-es-card" key={seccion.clave} aria-labelledby={`admin-inst-${seccion.clave}`}>
              <div className="admin-es-card-heading">
                <div>
                  <h2 id={`admin-inst-${seccion.clave}`}>{seccion.titulo}</h2>
                  <p>{seccion.descripcion}</p>
                </div>
                {esAutoridades && (
                  <span className="admin-es-result-count">
                    {filtrados.length} {filtrados.length === 1 ? "resultado" : "resultados"}
                  </span>
                )}
              </div>

              {esAutoridades && (
                <div className="admin-es-toolbar">
                  <label className="admin-es-search">
                    <Search size={18} aria-hidden="true" />
                    <span className="admin-es-visually-hidden">Buscar por nombre, cargo o editor</span>
                    <input type="search" placeholder="Buscar por nombre, cargo o editor..." value={search} onChange={(e) => setSearch(e.target.value)} />
                  </label>
                </div>
              )}

              <div className="admin-es-table-wrap">
                {loading ? (
                  <PortalLoader message="Cargando..." compact />
                ) : (
                  <>
                    <table className="admin-es-table inst-tabla-admin">
                      <thead>
                        <tr>
                          <th scope="col">Contenido</th>
                          <th scope="col">Editor / fecha</th>
                          <th scope="col">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filas.map(fila)}
                        {filas.length === 0 && (
                          <tr>
                            <td className="inst-vacio" colSpan="3">
                              {esAutoridades ? "No se encontraron autoridades con esos filtros." : "No hay contenido de esta sección en el estado elegido."}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                    {esAutoridades && <Paginacion {...paginacion} etiqueta="contenidos" />}
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {elegido && (
        <div className="admin-es-modal-overlay admin-rev-overlay admin-es-rv-overlay" onClick={cerrar}>
          <section
            className="admin-es-modal admin-rev-modal admin-es-rv-modal admin-cg-rv-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-inst-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="admin-es-rv-header">
              <h2 id="admin-inst-modal-title" className="admin-es-rv-title">
                {elegido.tipo === "AUTORIDAD" ? "Revisión de autoridad" : elegido.nombre}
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
              {elegido.estado !== "PUBLICADO" && <AdminCambiosResaltados cambios={elegido.cambios} esActualizacion={elegido.esActualizacion} />}

              <section className="admin-rev-portal-preview" aria-label="Vista previa en el portal">
                <span className="admin-rev-portal-preview-label">{tituloVistaPrevia(elegido)}</span>
                <VistaPortalInstitucional item={elegido} />
              </section>

              {(elegido.creador || elegido.editor) && (
                <section className="admin-es-rv-audit">
                  <div>
                    {elegido.creador ? "Cargado por" : "Editado por"} <strong>{elegido.creador || elegido.editor}</strong>
                    {autoriaDe(elegido).editadoPor && (
                      <>
                        {" "}
                        · Editado por <strong>{elegido.editor}</strong>
                      </>
                    )}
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

              <AvisoEliminacionRechazada item={elegido} pestana={statusFilter} />
            </div>

            {/* Fijo debajo del cuerpo, como el pie: las acciones se ven sin desplazarse. */}
            {elegido.solicitudEliminacion && (
              <div className="admin-rev-solicitud">
                <SolicitudEliminacionAcciones
                  solicitud={elegido.solicitudEliminacion}
                  resolver={(aprobar, motivo) => resolverEliminacionInstitucional(elegido.id, aprobar, motivo)}
                  titulo={elegido.nombre}
                  onResuelto={async () => {
                    cerrar();
                    await traerContenidos(true);
                  }}
                />
              </div>
            )}

            {!elegido.solicitudEliminacion && (
              <footer className="admin-es-rv-footer">
                {isRejecting ? (
                  <>
                    <button type="button" className="admin-es-rv-btn is-secondary" onClick={() => setIsRejecting(false)} disabled={submitting}>
                      Cancelar
                    </button>
                    <button type="button" className="admin-es-rv-btn is-danger" onClick={() => revisar("RECHAZAR")} disabled={submitting || !rejectReason.trim()}>
                      {submitting ? "Rechazando..." : "Confirmar rechazo"}
                    </button>
                  </>
                ) : pendiente ? (
                  <>
                    <button type="button" className="admin-es-rv-btn is-danger" onClick={() => setIsRejecting(true)} disabled={submitting}>
                      <XCircle size={16} /> Rechazar
                    </button>
                    <button type="button" className="admin-es-rv-btn is-primary" onClick={() => revisar("APROBAR")} disabled={submitting}>
                      <Check size={16} strokeWidth={2.5} /> {submitting ? "Aprobando..." : "Aprobar"}
                    </button>
                  </>
                ) : (
                  <button type="button" className="admin-es-rv-btn is-secondary" onClick={cerrar}>
                    Cerrar
                  </button>
                )}
              </footer>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminInstitucionalView;
