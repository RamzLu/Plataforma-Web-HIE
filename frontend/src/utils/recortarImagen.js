const MAX_ANCHO = 1600;

/** Carga una imagen; falla si el archivo está dañado o no es una imagen. */
export const cargarImagen = (src) =>
  new Promise((resolve, reject) => {
    const imagen = new Image();
    imagen.onload = () => resolve(imagen);
    imagen.onerror = () => reject(new Error("La imagen no se puede leer."));
    imagen.src = src;
  });

/** Recorta la zona `area` (en píxeles) y devuelve { file, url } como JPG, sobre fondo blanco si tenía transparencia. */
export const recortarImagen = async (src, area, nombre) => {
  const imagen = await cargarImagen(src);
  const escala = Math.min(1, MAX_ANCHO / area.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width * escala);
  canvas.height = Math.round(area.height * escala);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(imagen, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("No se pudo recortar la imagen.");
  const file = new File([blob], `${nombre.replace(/\.[^/.]+$/, "") || "foto"}.jpg`, { type: "image/jpeg" });
  return { file, url: URL.createObjectURL(blob) };
};
