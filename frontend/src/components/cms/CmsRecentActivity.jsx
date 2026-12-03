import { useState, useEffect } from "react";
import { getCapacitaciones } from "../../api/capacitaciones.api.js";
import { getResidencias } from "../../api/residencias.api.js";
import { getActividadReciente } from "../../api/actividad.api.js";
import { getCmsActivityLog } from "../../utils/cmsActivityLogger";

const formatActivityDate = (timestamp) => {
  if (!timestamp) return "Reciente";
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return "Reciente";

  const meses = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic"
  ];
  const dia = d.getDate();
  const mes = meses[d.getMonth()];
  const anio = d.getFullYear();
  return `${dia} ${mes} ${anio}`;
};

const formatActivityTime = (timestamp) => {
  if (!timestamp) return "Hoy";
  const d = new Date(timestamp);
  if (isNaN(d.getTime())) return "Hoy";

  const now = new Date();
  const isSameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isSameDay) {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (
    d.getDate() === yesterday.getDate() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getFullYear() === yesterday.getFullYear()
  ) {
    return "Ayer";
  }

  const meses = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic"
  ];
  return `${d.getDate()} ${meses[d.getMonth()]}`;
};

const resolveEstado = (rawStatus) => {
  if (!rawStatus) return "PUBLICADO";
  const upper = String(rawStatus).toUpperCase().trim();
  if (upper.includes("BORRADOR") || upper === "DRAFT") return "BORRADOR";
  if (upper.includes("ARCHIVADO") || upper === "ARCHIVED") return "ARCHIVADO";
  if (upper.includes("ELIMINADO") || upper === "DELETED") return "ELIMINADO";
  // Lo que espera la decisión del Admin todavía no está publicado.
  if (upper.includes("PENDIENTE") || upper.includes("SOLICITAR") || upper === "PENDING") return "PENDIENTE";
  // Regla de negocio solicitada: el resto va como Publicado
  return "PUBLICADO";
};

const CmsRecentActivity = ({
  newsList = [],
  docsList = [],
  profesionalesList = [],
  userName = "Editor CMS",
}) => {
  const [extraCaps, setExtraCaps] = useState([]);
  const [extraRes, setExtraRes] = useState([]);
  const [, setLoadingExtras] = useState(true);
  const [loggedActivities, setLoggedActivities] = useState(() => getCmsActivityLog());
  const [serverActivities, setServerActivities] = useState([]);

  useEffect(() => {
    const handleUpdate = () => {
      setLoggedActivities(getCmsActivityLog());
    };
    window.addEventListener("cms_activity_updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("cms_activity_updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    Promise.all([
      getCapacitaciones().catch(() => []),
      getResidencias(true).catch(() => []),
      getActividadReciente(30).catch(() => []),
    ]).then(([caps, res, auditoria]) => {
      if (isMounted) {
        if (Array.isArray(caps)) setExtraCaps(caps);
        if (Array.isArray(res)) setExtraRes(res);
        if (Array.isArray(auditoria)) setServerActivities(auditoria);
        setLoadingExtras(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const activities = [];

  (newsList || []).forEach((n) => {
    const rawDate = n.updatedAt || n.createdAt;
    const estado = resolveEstado(n.estado);
    const isDraft = estado === "BORRADOR";
    const title = n.title || n.titulo || "Sin título";
    const hasDiffDates =
      n.updatedAt &&
      n.createdAt &&
      Math.abs(new Date(n.updatedAt).getTime() - new Date(n.createdAt).getTime()) > 1000;
    const isUpdated = Boolean(n.editedBy) || hasDiffDates;

    const matchingLog = (loggedActivities || []).find(
      (log) => log.newsId && String(log.newsId) === String(n.id)
    );

    let activityTitle;
    if (n.actionTitle) {
      activityTitle = n.actionTitle;
    } else if (matchingLog && matchingLog.titulo) {
      activityTitle = matchingLog.titulo;
    } else if (isUpdated) {
      activityTitle = isDraft
        ? `Actualizó contenido de borrador "${title}"`
        : `Actualizó contenido de noticia "${title}"`;
    } else {
      activityTitle = isDraft
        ? `Creó borrador: "${title}"`
        : estado === "PENDIENTE"
        ? `Envió a aprobación la noticia "${title}"`
        : `Publicó noticia "${title}"`;
    }

    const editorName = isUpdated
      ? matchingLog?.editor || n.editedBy || n.editor || userName || "Editor CMS"
      : matchingLog?.editor || n.editor || n.editedBy || userName || "Editor CMS";

    activities.push({
      id: `news-${n.id}`,
      titulo: activityTitle,
      categoria: n.category || "Noticias",
      editor: editorName,
      estado: estado,
      timestamp: matchingLog?.timestamp || (rawDate ? new Date(rawDate).getTime() : 0),
    });
  });

  // 2. Documentación
  (docsList || []).forEach((d) => {
    const rawDate = d.createdAt || d.updatedAt;
    const estado = resolveEstado(d.status);
    const isDraft = estado === "BORRADOR";
    const title = d.title || d.titulo || "Sin título";
    activities.push({
      id: `doc-${d.id}`,
      titulo: isDraft ? `Creó borrador de documento: "${title}"` : estado === "PENDIENTE" ? `Envió a aprobación el documento "${title}"` : `Subió documento "${title}"`,
      categoria: d.category || "Documentación",
      editor: d.editor || "Stella Bernard",
      estado: estado,
      timestamp: rawDate ? new Date(rawDate).getTime() : 0,
    });
  });

  // 3. Profesionales
  (profesionalesList || []).forEach((p) => {
    const rawDate = p.updatedAt || p.createdAt;
    const estado = resolveEstado(p.estado || (p.publicado === false ? "BORRADOR" : "PUBLICADO"));
    activities.push({
      id: `prof-${p.id}`,
      titulo: `Añadió al profesional ${p.nombre} ${p.apellido}`,
      categoria: p.especialidadNombre || "Profesionales",
      editor: p.editor || "Editor CMS",
      estado: estado,
      timestamp: rawDate ? new Date(rawDate).getTime() : 0,
    });
  });

  // 4. Capacitaciones
  (extraCaps || []).forEach((c) => {
    const rawDate = c.updatedAt || c.createdAt;
    const estado = resolveEstado(c.estado);
    const isDraft = estado === "BORRADOR";
    const isArchived = estado === "ARCHIVADO";
    const title = c.titulo || "Sin título";
    activities.push({
      id: `cap-${c.id}`,
      titulo: isDraft
        ? `Creó borrador de capacitación: "${title}"`
        : isArchived
        ? `Archivó capacitación "${title}"`
        : estado === "PENDIENTE"
        ? `Envió a aprobación la capacitación "${title}"`
        : `Publicó capacitación "${title}"`,
      categoria: "Capacitaciones",
      editor: c.editor || "Editor CMS",
      estado: estado,
      timestamp: rawDate ? new Date(rawDate).getTime() : 0,
    });
  });

  // 5. Residencias
  (extraRes || []).forEach((r) => {
    const rawDate = r.updatedAt || r.createdAt;
    const estado = resolveEstado(r.estado);
    const isDraft = estado === "BORRADOR";
    const isArchived = estado === "ARCHIVADO";
    const title = r.nombre || "Sin nombre";
    activities.push({
      id: `res-${r.id}`,
      titulo: isDraft
        ? `Creó borrador de residencia: "${title}"`
        : isArchived
        ? `Archivó residencia "${title}"`
        : estado === "PENDIENTE"
        ? `Envió a aprobación la residencia "${title}"`
        : `Registró residencia "${title}"`,
      categoria: "Residencias",
      editor: r.editor || "Editor CMS",
      estado: estado,
      timestamp: rawDate ? new Date(rawDate).getTime() : 0,
    });
  });

  (loggedActivities || []).forEach((log) => {
    if (log.newsId && (newsList || []).some((n) => String(n.id) === String(log.newsId))) {
      return;
    }
    activities.push({
      id: log.id || `log-${log.timestamp}`,
      titulo: log.titulo,
      categoria: log.categoria || "General",
      editor: log.editor || userName,
      estado: resolveEstado(log.estado),
      timestamp: log.timestamp || 0,
    });
  });

  // Movimientos registrados en el servidor (tabla auditoria), compartidos entre todos los editores.
  // Las altas y ediciones ya salen de las listas de arriba; acá se suman aprobaciones, rechazos,
  // eliminaciones y pedidos de eliminación.
  (serverActivities || []).forEach((a) => {
    const accion = String(a.accion || "").toUpperCase();
    if (["CREAR", "MODIFICAR", "ACTUALIZAR"].includes(accion)) return;
    activities.push({
      id: `audit-${a.id}`,
      titulo: a.descripcion || `${accion} ${a.entidad}`,
      categoria: a.entidad ? a.entidad.charAt(0).toUpperCase() + a.entidad.slice(1) : "General",
      editor: a.usuario || "Editor CMS",
      estado: resolveEstado(["ELIMINAR", "APROBAR_ELIMINACION"].includes(accion) ? "ELIMINADO" : accion === "RECHAZAR_ELIMINACION" ? "PUBLICADO" : accion),
      timestamp: a.fechaHora ? new Date(a.fechaHora).getTime() : 0,
    });
  });

  // Ordenamos cronológicamente: lo más reciente primero
  activities.sort((a, b) => b.timestamp - a.timestamp);
  const recentItems = activities.slice(0, 6);

  return (
    <div className="cms-dashboard-card recent-activity-card">
      <div className="recent-activity-header">
        <h3 className="cms-card-title">Actividad reciente</h3>
        <p className="recent-activity-subtitle">
          Registro de acciones del editor.
        </p>
      </div>

      <div className="recent-activity-table">
        <div className="recent-activity-head">
          <div className="recent-col-content">CONTENIDO</div>
          <div className="recent-col-editor">EDITOR</div>
          <div className="recent-col-estado">ESTADO</div>
          <div className="recent-col-fecha">FECHA</div>
        </div>

        <div className="recent-activity-body">
          {recentItems.length > 0 ? (
            recentItems.map((item) => (
              <div className="recent-activity-row" key={item.id}>
                <div className="recent-col-content">
                  <span className="activity-title">• {item.titulo}</span>
                  <span className="activity-meta">
                    {formatActivityTime(item.timestamp)} | {item.categoria}
                  </span>
                </div>
                <div className="recent-col-editor" data-label="Editor">
                  {item.editor}
                </div>
                <div className="recent-col-estado" data-label="Estado">
                  <span className={`status-badge ${item.estado.toLowerCase()}`}>
                    {item.estado}
                  </span>
                </div>
                <div className="recent-col-fecha" data-label="Fecha">
                  {formatActivityDate(item.timestamp)}
                </div>
              </div>
            ))
          ) : (
            <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
              No hay actividades recientes registradas.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CmsRecentActivity;
