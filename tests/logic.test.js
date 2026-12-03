const test = require("node:test");
const assert = require("node:assert");
const L = require("../web/logic.js");

const P = [
  { id: "a", nombre: "A", precios: { S1: { precio: 1 }, S2: { precio: 2 } } },
  { id: "b", nombre: "B", precios: { S1: { precio: 5 }, S2: { precio: 3 } } },
  { id: "c", nombre: "C", precios: { S2: { precio: 4 } } },
];

test("compararCesta suma por tienda y detecta faltantes", () => {
  const r = L.compararCesta(P, { a: 2, b: 1 }, ["S1", "S2"]);
  assert.deepStrictEqual(r.map((x) => x.total), [7, 7]);
  const r2 = L.compararCesta(P, { a: 1, c: 1 }, ["S1", "S2"]);
  assert.strictEqual(r2[0].tienda, "S2"); assert.strictEqual(r2[0].total, 6);
  assert.deepStrictEqual(r2[1].faltan, ["C"]);
});

test("repartoOptimo combina tiendas y prefiere menos tiendas en empate", () => {
  const o = L.repartoOptimo(P, { a: 2, b: 1 }, ["S1", "S2"], 2);
  assert.strictEqual(o.total, 5); assert.deepStrictEqual(o.tiendas, ["S1", "S2"]);
  assert.strictEqual(L.repartoOptimo(P, { a: 2, b: 1 }, ["S1", "S2"], 1).total, 7);
  assert.strictEqual(L.repartoOptimo(P, { c: 1 }, ["S1"], 1), null);
  const e = L.repartoOptimo([{ id: "x", nombre: "X", precios: { S1: { precio: 1 }, S2: { precio: 1 } } }], { x: 1 }, ["S1", "S2"], 2);
  assert.strictEqual(e.tiendas.length, 1);
});

test("formato y tiempos", () => {
  assert.strictEqual(L.euros(1234.5), "1234,50 €".replace("1234", (1234).toLocaleString("es-ES")));
  const ahora = new Date("2026-12-03T12:00:00Z");
  assert.strictEqual(L.haceCuanto("2026-12-03T10:00:00Z", ahora), "hace 2 h");
  assert.strictEqual(L.haceCuanto("2026-12-02T10:00:00Z", ahora), "ayer");
});
