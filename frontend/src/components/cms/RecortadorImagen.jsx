import { useState } from "react";
import Cropper from "react-easy-crop";
import { recortarImagen } from "../../utils/recortarImagen.js";
import toast from "react-hot-toast";

const estiloBoton = {
  padding: "12px 28px",
  borderRadius: "50px",
  border: "none",
  cursor: "pointer",
  fontWeight: "700",
  textTransform: "uppercase",
  fontSize: "12px",
  letterSpacing: "1px",
};

/** Encuadre de una foto a la proporción `aspecto` antes de guardarla. `imagen`: { src, nombre }. */
const RecortadorImagen = ({ imagen, aspecto, titulo, onCancelar, onListo }) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);

  const confirmar = async () => {
    try {
      onListo(await recortarImagen(imagen.src, area, imagen.nombre));
    } catch {
      toast.error("No se pudo recortar la imagen. Probá con otra.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--z-lightbox)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        backgroundColor: "rgba(15, 23, 42, 0.92)",
      }}
    >
      <h2 style={{ color: "#fff", margin: "0 0 8px", fontWeight: "400", letterSpacing: "0.5px", fontSize: "1.25rem" }}>{titulo}</h2>
      <p style={{ color: "#94a3b8", margin: "0 0 20px", fontSize: "0.85rem" }}>
        Ajustá el encuadre: es la parte de la foto que se verá en el portal.
      </p>
      <div
        style={{
          position: "relative",
          width: "92%",
          maxWidth: "640px",
          height: "380px",
          overflow: "hidden",
          borderRadius: "12px",
          backgroundColor: "#0c2340",
          boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
        }}
      >
        <Cropper
          image={imagen.src}
          crop={crop}
          zoom={zoom}
          aspect={aspecto}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, pixeles) => setArea(pixeles)}
        />
      </div>
      <div style={{ width: "90%", maxWidth: "420px", marginTop: "20px", display: "flex", alignItems: "center", gap: "15px" }}>
        <span style={{ color: "#94a3b8", fontSize: "14px" }}>Zoom</span>
        <input
          type="range"
          value={zoom}
          min={1}
          max={3}
          step={0.05}
          aria-label="Zoom de la foto"
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ flex: 1, cursor: "pointer" }}
        />
      </div>
      <div style={{ marginTop: "28px", display: "flex", gap: "15px" }}>
        <button type="button" onClick={onCancelar} style={{ ...estiloBoton, backgroundColor: "#cbd5e1", color: "#1e293b" }}>
          Cancelar
        </button>
        <button type="button" onClick={confirmar} disabled={!area} style={{ ...estiloBoton, backgroundColor: "#2b5b94", color: "#fff" }}>
          Recortar
        </button>
      </div>
    </div>
  );
};

export default RecortadorImagen;
