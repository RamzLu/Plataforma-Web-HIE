import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Upload } from "lucide-react";
import toast from "react-hot-toast";
import VistaPortalInstitucional from "../ui/VistaPortalInstitucional";
import { CmsConfirmDraftModal, CmsUnsavedChangesModal } from "./CmsModals";
import RecortadorImagen from "./RecortadorImagen";
import { useCambiosReales } from "../../hooks/useCambiosReales";
import { cargarImagen } from "../../utils/recortarImagen.js";
import { sanitizeUrl } from "../../utils/sanitizeUrl.js";
import fotoSede from "../../assets/foto-sede.jpg";

const MAX_FOTO_MB = 5;
const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];

// Campos de cada contenido. Los largos son los mismos que acepta el servidor (services/cms/institucional/datos.js).
const CAMPOS = {
  SEDE: [
    { clave: "tagSuperior", etiqueta: "Etiqueta superior", max: 60, requerido: true, ejemplo: "Ej. SEDE CENTRAL" },
    { clave: "titulo", etiqueta: "Título", max: 150, requerido: true, ejemplo: "Ej. Edificio Principal - Hospital Evita" },
    { clave: "direccion", etiqueta: "Ubicación", max: 200, requerido: true, ancho: true, ejemplo: "Ej. Av. José de Luca Barberis N° 250, Formosa" },
    { clave: "parrafoDescripcion", etiqueta: "Descripción", max: 600, requerido: true, filas: 5, ejemplo: "Contá cómo es el edificio y qué funciona ahí..." },
    { clave: "badgeAtencion", etiqueta: "Aviso de atención", max: 60, ejemplo: "Ej. Guardia Activa 24 Hs." },
    {
      clave: "altText",
      etiqueta: "Texto alternativo de la foto",
      max: 150,
      requerido: true,
      ejemplo: "Ej. Frente del edificio principal",
      ayuda: "Describe la foto para quienes usan un lector de pantalla.",
    },
  ],
  AUTORIDAD: [
    { clave: "nombre", etiqueta: "Nombre completo", max: 150, requerido: true, ejemplo: "Ej. Dra. Marcela Ferreyra" },
    { clave: "cargo", etiqueta: "Cargo", max: 150, requerido: true, ejemplo: "Ej. Directora General" },
    { clave: "descripcion", etiqueta: "Reseña", max: 300, filas: 3, ejemplo: "Breve reseña de la autoridad..." },
  ],
  REDES: [
    { clave: "facebook", etiqueta: "Enlace de Facebook", max: 255, requerido: true, ejemplo: "https://www.facebook.com/..." },
    { clave: "instagram", etiqueta: "Enlace de Instagram", max: 255, requerido: true, ejemplo: "https://www.instagram.com/..." },
  ],
  ORDEN: [],
};

// Proporción con la que el portal muestra cada foto.
const FOTOS = {
  SEDE: { aspecto: 484 / 280, sinFoto: "Sin foto propia, el portal muestra la foto predeterminada del edificio.", quitar: "Usar la predeterminada" },
  AUTORIDAD: { aspecto: 287 / 260, sinFoto: "Sin foto, el portal muestra una imagen genérica.", quitar: "Quitar la foto" },
};

const DOMINIOS = { facebook: /(^|\.)(facebook\.com|fb\.com)$/i, instagram: /(^|\.)instagram\.com$/i };
const esEnlaceDe = (valor, red) => {
  const url = sanitizeUrl(valor);
  return Boolean(url) && DOMINIOS[red].test(new URL(url).hostname);
};

const mover = (lista, desde, hasta) => {
  if (hasta < 0 || hasta >= lista.length || desde === hasta) return lista;
  const nueva = [...lista];
  nueva.splice(hasta, 0, ...nueva.splice(desde, 1));
  return nueva;
};

/**
 * Formulario de un contenido institucional, con la vista previa al lado (autoridad) o arriba a todo el ancho (lo demás). Se monta de nuevo para cada `item`.
 * Sin `item.id` es una autoridad nueva. `onGuardar(id, formData)` guarda (y cierra si salió bien).
 */
const CmsInstitucionalEditModal = ({ item, onClose, onGuardar, isSaving }) => {
  const { tipo } = item;
  const campos = CAMPOS[tipo];
  const foto = FOTOS[tipo];
  // Solo una autoridad que nunca se publicó puede quedar en borrador.
  const admiteBorrador = tipo === "AUTORIDAD" && !item.visibleEnPortal;

  const [valores, setValores] = useState(() => Object.fromEntries(campos.map(({ clave }) => [clave, item[clave] || ""])));
  const [estado, setEstado] = useState(item.estado === "BORRADOR" ? "BORRADOR" : "PUBLICADO");
  const [autoridades, setAutoridades] = useState(item.autoridades || []);
  // archivo: foto nueva ya recortada. archivoId: la que tenía (vacío si se quitó).
  const [imagen, setImagen] = useState({ archivo: null, archivoId: item.archivoId || "", url: item.imagenUrl || null });
  const [tocado, setTocado] = useState(false);
  const [porRecortar, setPorRecortar] = useState(null);
  const [arrastrada, setArrastrada] = useState(null);
  const [aviso, setAviso] = useState(null); // "salir" | "borrador" | null
  const inputFoto = useRef(null);

  const hayCambios = useCambiosReales(tocado, {
    valores,
    estado,
    orden: autoridades.map((a) => a.registroId),
    archivo: imagen.archivo,
    archivoId: imagen.archivoId,
  });

  const cambiar = (clave, valor) => {
    setValores((v) => ({ ...v, [clave]: valor }));
    setTocado(true);
  };
  const moverAutoridad = (desde, hasta) => {
    setAutoridades((lista) => mover(lista, desde, hasta));
    setTocado(true);
  };

  const elegirFoto = async (e) => {
    const archivo = e.target.files[0];
    // Se limpia para poder volver a elegir el mismo archivo.
    e.target.value = "";
    if (!archivo) return;
    if (!TIPOS_FOTO.includes(archivo.type)) {
      toast.error("La fotografía tiene que ser una imagen JPG, PNG o WEBP.");
      return;
    }
    if (archivo.size > MAX_FOTO_MB * 1024 * 1024) {
      toast.error(`La fotografía no puede superar los ${MAX_FOTO_MB} MB.`);
      return;
    }
    const src = URL.createObjectURL(archivo);
    try {
      await cargarImagen(src);
      setPorRecortar({ src, nombre: archivo.name });
    } catch {
      URL.revokeObjectURL(src);
      toast.error("No se pudo leer la imagen: el archivo está dañado. Probá con otro.");
    }
  };

  const intentarCerrar = () => {
    if (isSaving) return;
    if (hayCambios) setAviso("salir");
    else onClose();
  };

  const guardar = (e, estadoPedido = estado, confirmado = false) => {
    e?.preventDefault?.();
    setAviso(null);
    const faltan = campos.filter((c) => c.requerido && !valores[c.clave].trim()).map((c) => c.etiqueta[0].toLowerCase() + c.etiqueta.slice(1));
    if (faltan.length > 0) {
      toast.error(`Completá los datos obligatorios: ${faltan.join(", ")}.`);
      return;
    }
    const redMala = tipo === "REDES" && ["facebook", "instagram"].find((red) => !esEnlaceDe(valores[red].trim(), red));
    if (redMala) {
      const nombre = redMala === "facebook" ? "Facebook" : "Instagram";
      toast.error(`El enlace de ${nombre} no es válido: copiá la dirección completa, que empieza con https:// y es de ${redMala}.com.`);
      return;
    }
    if (admiteBorrador && estadoPedido === "BORRADOR" && !confirmado) {
      setAviso("borrador");
      return;
    }
    const formData = new FormData();
    campos.forEach(({ clave }) => formData.append(clave, valores[clave].trim()));
    if (tipo === "ORDEN") formData.append("ordenIds", autoridades.map((a) => a.registroId).join(","));
    if (admiteBorrador) formData.append("estado", estadoPedido);
    if (imagen.archivo) formData.append("archivo", imagen.archivo);
    else if (imagen.archivoId) formData.append("archivoId", imagen.archivoId);
    onGuardar(item.id, formData);
  };

  const vista = { tipo, ...valores, autoridades, imagenUrl: imagen.url };
  if (tipo === "AUTORIDAD") {
    vista.nombre = valores.nombre.trim() || "Nombre completo";
    vista.cargo = valores.cargo.trim() || "Cargo";
  }
  const titulo = !item.id ? "Añadir autoridad" : tipo === "AUTORIDAD" ? "Editar autoridad" : `Editar: ${item.nombre}`;
  const sinGuardar = isSaving || (Boolean(item.id) && !hayCambios);

  return (
    <>
      <div className="modal-overlay cms-prof-modal-overlay" onClick={intentarCerrar}>
        <div
          className="modal-content-esp esp-modal-wrapper cms-prof-modal-wrapper"
          role="dialog"
          aria-modal="true"
          aria-label={titulo}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header-esp cms-prof-modal-header">
            <h2>{titulo}</h2>
            <button type="button" className="btn-close-modal" onClick={intentarCerrar} disabled={isSaving} aria-label="Cerrar modal">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12"></path>
              </svg>
            </button>
          </div>

          <form onSubmit={guardar} noValidate style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div className={`cms-prof-modal-columnas ${tipo === "AUTORIDAD" ? "" : "cms-inst-vista-arriba"}`}>
              <div className="esp-modal-body cms-prof-modal-body">
                {item.estado === "RECHAZADO" && item.rejectionReason && (
                  <div className="cg-simple-rejection-box" role="alert">
                    <strong>Motivo del rechazo:</strong> {item.rejectionReason}
                  </div>
                )}

                {foto && (
                  <div className="cms-prof-soft-card cms-inst-foto">
                    <img src={imagen.url || (tipo === "SEDE" ? fotoSede : undefined)} alt="" hidden={!imagen.url && tipo !== "SEDE"} />
                    <div className="cms-prof-upload-actions">
                      <span className="esp-form-label cms-prof-photo-label">
                        Fotografía <span className="cms-prof-optional">(opcional)</span>
                      </span>
                      <div className="cms-inst-foto-botones">
                        <button type="button" className="cms-prof-upload-btn" onClick={() => inputFoto.current.click()}>
                          <Upload size={15} aria-hidden="true" /> {imagen.url ? "Cambiar imagen..." : "Seleccionar imagen..."}
                        </button>
                        {imagen.url && (
                          <button
                            type="button"
                            className="cms-prof-upload-btn"
                            onClick={() => {
                              setImagen({ archivo: null, archivoId: "", url: null });
                              setTocado(true);
                            }}
                          >
                            {foto.quitar}
                          </button>
                        )}
                      </div>
                      <span className="cms-prof-upload-hint">
                        {imagen.archivo ? "Foto recortada lista para guardar." : `JPG, PNG o WEBP (hasta ${MAX_FOTO_MB} MB). ${foto.sinFoto}`}
                      </span>
                    </div>
                    <input ref={inputFoto} type="file" accept={TIPOS_FOTO.join(",")} style={{ display: "none" }} onChange={elegirFoto} />
                  </div>
                )}

                {campos.length > 0 && (
                  <div className="cms-prof-soft-card cms-inst-campos">
                    {campos.map(({ clave, etiqueta, max, requerido, filas, ancho, ejemplo, ayuda }) => {
                      const props = {
                        id: `inst-${clave}`,
                        className: "esp-form-input",
                        placeholder: ejemplo,
                        maxLength: max,
                        value: valores[clave],
                        onChange: (e) => cambiar(clave, e.target.value),
                      };
                      return (
                        <div key={clave} className={filas || ancho ? "cms-inst-campo-ancho" : undefined}>
                          <label className="esp-form-label" htmlFor={props.id}>
                            {etiqueta}{" "}
                            {requerido ? <span className="esp-asterisk">*</span> : <span className="cms-prof-optional">(opcional)</span>}
                          </label>
                          {filas ? <textarea {...props} rows={filas} style={{ resize: "none" }} /> : <input {...props} type={tipo === "REDES" ? "url" : "text"} />}
                          {(ayuda || filas) && (
                            <span className="cms-prof-upload-hint">{ayuda || `${valores[clave].length} de ${max} caracteres`}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {tipo === "ORDEN" && (
                  <div className="cms-prof-soft-card">
                    <span className="esp-form-label">Orden en el portal</span>
                    <p className="cms-prof-upload-hint cms-inst-orden-ayuda">Arrastrá cada autoridad o usá las flechas. Solo figuran las que ya están publicadas.</p>
                    <ol className="cms-inst-orden">
                      {autoridades.map((a, i) => (
                        <li
                          key={a.registroId}
                          draggable
                          className={arrastrada === i ? "is-arrastrada" : undefined}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            setArrastrada(i);
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (arrastrada !== null) moverAutoridad(arrastrada, i);
                            setArrastrada(null);
                          }}
                          onDragEnd={() => setArrastrada(null)}
                        >
                          <GripVertical size={16} aria-hidden="true" />
                          <b>{i + 1}</b>
                          <span>
                            {a.nombre}
                            <small>{a.cargo}</small>
                          </span>
                          <button type="button" onClick={() => moverAutoridad(i, i - 1)} disabled={i === 0} aria-label={`Subir a ${a.nombre}`}>
                            <ArrowUp size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moverAutoridad(i, i + 1)}
                            disabled={i === autoridades.length - 1}
                            aria-label={`Bajar a ${a.nombre}`}
                          >
                            <ArrowDown size={16} />
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {admiteBorrador && (
                  <div className="cms-prof-soft-card">
                    <label className="esp-form-label" htmlFor="inst-estado">
                      Estado
                    </label>
                    <select
                      id="inst-estado"
                      className="esp-form-input"
                      value={estado}
                      onChange={(e) => {
                        setEstado(e.target.value);
                        setTocado(true);
                      }}
                    >
                      <option value="PUBLICADO">Publicar (Enviar a aprobación)</option>
                      <option value="BORRADOR">Borrador</option>
                    </select>
                  </div>
                )}
              </div>

              <aside className="cms-prof-vista-previa" aria-label="Vista previa en el portal">
                <span className="esp-form-label">Así se verá en el portal</span>
                <VistaPortalInstitucional item={vista} />
              </aside>
            </div>

            <div className="modal-footer-esp cms-prof-modal-footer">
              <button type="button" className="btn-cancelar-gris" onClick={intentarCerrar} disabled={isSaving}>
                CANCELAR
              </button>
              <button
                type="submit"
                className="btn-cerrar-rojo"
                style={{ backgroundColor: "#2b5b94" }}
                disabled={sinGuardar}
                title={sinGuardar && !isSaving ? "No se detectaron cambios para actualizar" : ""}
              >
                {isSaving ? "GUARDANDO..." : "GUARDAR"}
              </button>
            </div>
          </form>
        </div>
      </div>

      {porRecortar && (
        <RecortadorImagen
          imagen={porRecortar}
          aspecto={foto.aspecto}
          titulo={tipo === "SEDE" ? "Encuadrá la foto de la sede" : "Encuadrá la foto de la autoridad"}
          onCancelar={() => setPorRecortar(null)}
          onListo={({ file, url }) => {
            setImagen({ archivo: file, archivoId: "", url });
            setTocado(true);
            setPorRecortar(null);
          }}
        />
      )}

      <CmsUnsavedChangesModal
        isOpen={aviso === "salir"}
        onKeepEditing={() => setAviso(null)}
        onDiscard={onClose}
        onSaveDraft={admiteBorrador ? (e) => guardar(e, "BORRADOR") : undefined}
        message={tipo === "AUTORIDAD" ? "¿Qué querés hacer con la autoridad actual?" : "¿Qué querés hacer con esta edición?"}
      />
      <CmsConfirmDraftModal
        isOpen={aviso === "borrador"}
        onClose={() => setAviso(null)}
        onConfirm={(e) => guardar(e, "BORRADOR", true)}
        title="Guardar como borrador"
        itemType="esta autoridad"
        loading={isSaving}
      />
    </>
  );
};

export default CmsInstitucionalEditModal;
