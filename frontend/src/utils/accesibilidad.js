/**
 * Para elementos clickeables que no son <button> (tarjetas, miniaturas, zonas de carga):
 * ejecuta la misma acción con Enter o Espacio, como haría un botón.
 * Uso: <div role="button" tabIndex={0} onClick={abrir} onKeyDown={(e) => activarConTeclado(e, abrir)}>
 */
export const activarConTeclado = (evento, accion) => {
  if (evento.key === "Enter" || evento.key === " ") {
    evento.preventDefault();
    accion?.(evento);
  }
};

const luminancia = ([r, g, b]) => {
  const canal = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
};

/**
 * Oscurece un color (hex de 3 o 6 dígitos) hasta que el texto blanco encima, o el mismo color
 * como texto sobre fondo blanco, llegue a 4,5:1 (WCAG 1.4.3). Si ya alcanza, lo deja igual.
 * Sirve para colores que elige el CMS (por ejemplo, el de cada hito de la historia).
 */
export const colorLegible = (hex, minimo = 4.5) => {
  const limpio = String(hex || "").trim().replace(/^#/, "");
  const completo = limpio.length === 3 ? [...limpio].map((c) => c + c).join("") : limpio;
  if (!/^[0-9a-f]{6}$/i.test(completo)) return hex;
  let rgb = [0, 2, 4].map((i) => parseInt(completo.slice(i, i + 2), 16));
  for (let paso = 0; paso < 40 && 1.05 / (luminancia(rgb) + 0.05) < minimo; paso++) {
    rgb = rgb.map((v) => Math.round(v * 0.93));
  }
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};
