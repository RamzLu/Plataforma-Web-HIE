import { test } from "node:test";
import assert from "node:assert/strict";
import { cambiosDeEspacio } from "../src/services/cms/contenidoGrafico/cambios.js";

const img = (n) => ({ url: `https://x/${n}.jpg` });
const carrusel = { altText: "a", textoSuperpuesto: "t", textoBoton: "b", enlaceUrl: "/", imagenes: [img(1), img(2), { presetKey: "p" }] };

test("una sección igual a la publicada no tiene cambios", () => {
  assert.deepEqual(cambiosDeEspacio({}, carrusel, structuredClone(carrusel)), []);
});

test("carrusel: distingue imágenes agregadas, quitadas y reordenadas", () => {
  const [orden] = cambiosDeEspacio({}, carrusel, { ...carrusel, imagenes: [img(2), img(1), { presetKey: "p" }] });
  assert.equal(orden.despues, "3 imágenes (cambió el orden)");
  const [otras] = cambiosDeEspacio({}, carrusel, { ...carrusel, imagenes: [img(1), img(3), { presetKey: "p" }] });
  assert.equal(otras.despues, "3 imágenes (1 agregada, 1 quitada)");
  assert.deepEqual(otras.imagenes.antes, ["https://x/1.jpg", "https://x/2.jpg", "preset:p"]);
});

test("desplegables y tarjetas: cada cambio dice en qué ítem está", () => {
  const items = [{ ...img(1), titulo: "A", textoDesplegable: "x", altText: "z" }, { ...img(2), titulo: "B", textoDesplegable: "y", altText: "z" }];
  const nuevos = [items[0], { ...img(9), titulo: "B2", textoDesplegable: "y", altText: "z" }];
  const cambios = cambiosDeEspacio({ esAcordeonFijo: true }, { imagenes: items }, { imagenes: nuevos });
  assert.deepEqual(cambios.map((c) => c.label), ["Desplegable 2 · Título", "Desplegable 2 · Imagen"]);
});
