// Comparación "antes / nuevo" de una sección: lo que propone el CM contra lo que muestra hoy el portal.
// Recibe los dos espacios ya armados (formatearEspacioDesdeFilas) y no consulta nada.

const texto = (valor) => String(valor ?? "").replace(/\r\n/g, "\n").trim();

/** Identifica una imagen: su dirección o, si es una de las predeterminadas del portal, "preset:<clave>" (la resuelve el panel). */
const claveDeImagen = (img) => img?.url || (img?.presetKey ? `preset:${img.presetKey}` : "");

const cambioDeTexto = (campo, label, antes, despues) =>
  texto(antes) === texto(despues) ? null : { campo, label, tipo: "text", antes: texto(antes), despues: texto(despues) };

const cambioDeImagen = (campo, label, antes, despues) => {
  const a = claveDeImagen(antes);
  const d = claveDeImagen(despues);
  if (a === d) return null;
  return {
    campo,
    label,
    tipo: "image",
    antes: a ? "Imagen publicada" : "Sin imagen",
    despues: d ? "Imagen nueva" : "Sin imagen",
    imagenes: { antes: [a].filter(Boolean), despues: [d].filter(Boolean) },
  };
};

const cantidad = (n) => `${n} ${n === 1 ? "imagen" : "imágenes"}`;

const cambioDeCarrusel = (antes = [], despues = []) => {
  const a = antes.map(claveDeImagen);
  const d = despues.map(claveDeImagen);
  if (a.join("\n") === d.join("\n")) return null;
  const agregadas = d.filter((x) => !a.includes(x)).length;
  const quitadas = a.filter((x) => !d.includes(x)).length;
  // Las que siguen, ¿están en el mismo orden?
  const siguenAntes = a.filter((x) => d.includes(x)).join("\n");
  const siguenDespues = d.filter((x) => a.includes(x)).join("\n");
  const detalle = [
    agregadas && `${agregadas} ${agregadas === 1 ? "agregada" : "agregadas"}`,
    quitadas && `${quitadas} ${quitadas === 1 ? "quitada" : "quitadas"}`,
    siguenAntes !== siguenDespues && "cambió el orden",
  ].filter(Boolean);
  return {
    campo: "imagenes",
    label: "Imágenes del carrusel",
    tipo: "images",
    antes: cantidad(a.length),
    despues: cantidad(d.length) + (detalle.length ? ` (${detalle.join(", ")})` : ""),
    imagenes: { antes: a, despues: d },
  };
};

// Campos de texto de cada ítem, según la sección.
const CAMPOS_DESPLEGABLE = [["titulo", "Título"], ["textoDesplegable", "Texto"], ["altText", "Texto alternativo"]];
const CAMPOS_PRINCIPAL = [
  ["subtituloEncabezado", "Subtítulo superior"],
  ["titulo", "Título"],
  ["parrafoDescripcion", "Párrafo"],
  ["altText", "Texto alternativo"],
];
const CAMPOS_TARJETA = [
  ["etiquetaSuperior", "Etiqueta superior"],
  ["titulo", "Título"],
  ["enlaceUrl", "Redirección"],
  ["altText", "Texto alternativo"],
];

const cambiosDeItems = (antes, despues, itemDe) =>
  despues.flatMap((item, i) => {
    const previo = antes[i] || {};
    const { nombre, campos } = itemDe(i);
    return [
      ...campos.map(([clave, label]) => cambioDeTexto(`${i}.${clave}`, `${nombre} · ${label}`, previo[clave], item[clave])),
      cambioDeImagen(`${i}.imagen`, `${nombre} · Imagen`, previo, item),
    ];
  });

/** Lista de cambios de una sección (vacía si la propuesta es igual a lo publicado). */
export const cambiosDeEspacio = (def, publicado, propuesta) => {
  const a = publicado.imagenes || [];
  const d = propuesta.imagenes || [];
  let cambios;
  if (def.esAcordeonFijo) {
    cambios = cambiosDeItems(a, d, (i) => ({ nombre: `Desplegable ${i + 1}`, campos: CAMPOS_DESPLEGABLE }));
  } else if (def.esSeccionAprende) {
    cambios = cambiosDeItems(a, d, (i) =>
      i === 0 ? { nombre: "Bloque principal", campos: CAMPOS_PRINCIPAL } : { nombre: `Tarjeta ${i}`, campos: CAMPOS_TARJETA }
    );
  } else {
    const campos = def.esTarjetaResidencias
      ? [["titulo", "Título"], ["parrafoDescripcion", "Párrafo"]]
      : [["textoSuperpuesto", "Texto superpuesto"]];
    cambios = [
      ...[...campos, ["textoBoton", "Texto del botón"], ["enlaceUrl", "Redirección del botón"], ["altText", "Texto alternativo"]].map(([clave, label]) =>
        cambioDeTexto(clave, label, publicado[clave], propuesta[clave])
      ),
      def.esTarjetaResidencias ? cambioDeImagen("imagen", "Imagen", a[0], d[0]) : cambioDeCarrusel(a, d),
    ];
  }
  return cambios.filter(Boolean);
};
