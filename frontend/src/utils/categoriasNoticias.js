// Clasificaciones de las noticias: las mismas para crear una noticia en el CMS y para filtrar en el CMS y el Admin.
export const CATEGORIAS_NOTICIAS = ["General", "Cáncer de Mama", "Tu Corazón", "Donación", "Dengue"];

/** Opciones del filtro "Clasificación" de los listados. */
export const OPCIONES_FILTRO_CATEGORIA = [
  { valor: "Todas", texto: "Todas" },
  ...CATEGORIAS_NOTICIAS.map((c) => ({ valor: c, texto: c })),
];

/** Página del portal de cada clasificación (todas menos General): /noticias/<slug>. */
export const PAGINAS_CATEGORIA_NOTICIAS = {
  "cancer-mama": "Cáncer de Mama",
  "tu-corazon": "Tu Corazón",
  "donacion": "Donación",
  "dengue": "Dengue",
};

/** "Cáncer de Mama" → "cancerdemama": compara clasificaciones sin importar tildes, mayúsculas ni espacios. */
export const normalizarCategoria = (nombre) =>
  (nombre || "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");

/**
 * Dirección que abre una noticia puntual en el portal: en la página de su clasificación
 * (/noticias/dengue?noticia=12) o, si es General, en Noticias (/noticias?noticia=12).
 */
export const rutaDeNoticia = (noticia) => {
  const clave = normalizarCategoria(noticia?.category || noticia?.categoria);
  const slug = Object.keys(PAGINAS_CATEGORIA_NOTICIAS).find(
    (s) => normalizarCategoria(PAGINAS_CATEGORIA_NOTICIAS[s]) === clave || normalizarCategoria(s) === clave
  );
  return `${slug ? `/noticias/${slug}` : "/noticias"}?noticia=${noticia.id}`;
};
