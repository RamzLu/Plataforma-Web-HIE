import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarOrden, cambiosDe, validarDatos } from "../src/services/cms/institucional/datos.js";

const a = (registroId) => ({ registroId, nombre: `N${registroId}` });

test("autoridad: exige nombre y cargo, y no recorta en silencio", () => {
  assert.throws(() => validarDatos("AUTORIDAD", { nombre: "  ", cargo: "x" }), /nombre/);
  assert.throws(() => validarDatos("AUTORIDAD", { nombre: "x", cargo: "" }), /cargo/);
  assert.throws(() => validarDatos("AUTORIDAD", { nombre: "x".repeat(151), cargo: "x" }), /150/);
  assert.deepEqual(validarDatos("AUTORIDAD", { nombre: " Ana ", cargo: "<b>Dir</b>" }), { nombre: "Ana", cargo: "Dir", descripcion: "" });
});

test("redes: solo enlaces de la red que corresponde", () => {
  const ok = { facebook: "https://www.facebook.com/hie", instagram: "https://instagram.com/hie" };
  assert.equal(validarDatos("REDES", ok).facebook, "https://www.facebook.com/hie");
  for (const facebook of ["javascript:alert(1)", "facebook.com/hie", "https://notfacebook.com/hie", "https://facebook.com.evil.com", ""]) {
    assert.throws(() => validarDatos("REDES", { ...ok, facebook }), { statusCode: 400 });
  }
  assert.throws(() => validarDatos("REDES", { ...ok, facebook: `https://facebook.com/${"x".repeat(300)}` }), /255/);
});

test("orden: saltea las que ya no están y agrega las nuevas al final", () => {
  assert.deepEqual(aplicarOrden([a("1"), a("2"), a("3")], ["3", "9", "1"]).map((x) => x.registroId), ["3", "1", "2"]);
  assert.throws(() => validarDatos("ORDEN", { ordenIds: "1,1" }));
  assert.throws(() => validarDatos("ORDEN", { ordenIds: "" }));
  assert.equal(cambiosDe("ORDEN", { autoridades: [a("1"), a("2")] }, { autoridades: [a("2"), a("1")] }).length, 1);
});

test("la foto predeterminada de la sede cuenta como la imagen anterior", () => {
  const [foto] = cambiosDe("SEDE", { titulo: "t" }, { titulo: "t", imagenUrl: "https://x/1.jpg" });
  assert.deepEqual(foto.imagenes, { antes: ["preset:foto-sede"], despues: ["https://x/1.jpg"] });
});
