// Clasificaciones de las noticias: las mismas para crear una noticia en el CMS y para filtrar en el CMS y el Admin.
export const CATEGORIAS_NOTICIAS = ["General", "Cáncer de Mama", "Tu Corazón", "Donación", "Dengue"];

/** Opciones del filtro "Clasificación" de los listados. */
export const OPCIONES_FILTRO_CATEGORIA = [
  { valor: "Todas", texto: "Todas" },
  ...CATEGORIAS_NOTICIAS.map((c) => ({ valor: c, texto: c })),
];
