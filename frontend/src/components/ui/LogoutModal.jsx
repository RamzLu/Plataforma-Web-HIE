import "../../styles/ui/LogoutModal.css";

/**
 * Confirmación de "Cerrar sesión": la misma en el CMS y en el Admin.
 * `rol` y `panel` cambian solo el texto ("Redactor" / "panel CMS", "Administrador" / "panel de administración").
 */
const LogoutModal = ({ abierto, onCerrar, onConfirmar, rol, panel, usuario }) => {
  if (!abierto) return null;

  return (
    <div className="modal-overlay-logout" onClick={onCerrar} role="dialog" aria-modal="true" aria-labelledby="logout-title">
      <div className="modal-card-logout" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close-button-logout" onClick={onCerrar} aria-label="Cerrar modal">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>

        <div className="logout-header-flex">
          <div className="icon-badge-logout">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
          </div>
          <div className="logout-text-content">
            <h2 id="logout-title" className="modal-title-logout">Cerrar sesión</h2>
            <p className="modal-description-logout">
              ¿Estás seguro de que deseas cerrar tu sesión en el {panel}?
            </p>
          </div>
        </div>

        <div className="session-info-badge-logout">
          <span className="session-label">Sesión actual:</span>
          <div className="session-user-details">
            <span className="user-dot"></span>
            <span className="user-text-logout">
              <strong>{rol}</strong> ({usuario})
            </span>
          </div>
        </div>

        <div className="modal-actions-logout">
          <button type="button" className="btn-cancel-logout" onClick={onCerrar}>
            CANCELAR
          </button>
          <button type="button" className="btn-confirm-logout" onClick={onConfirmar}>
            SÍ, SALIR
          </button>
        </div>
      </div>
    </div>
  );
};

export default LogoutModal;
