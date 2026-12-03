/* Cesta Clara — lógica de comparación (sin DOM). Funciona en navegador y en Node. */
(function (root) {
  "use strict";

  /** Total de la lista en cada tienda. lista = { idProducto: cantidad } */
  function compararCesta(productos, lista, tiendas) {
    const porId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const ids = Object.keys(lista).filter((id) => lista[id] > 0 && porId[id]);
    const filas = tiendas.map((t) => {
      let total = 0;
      const faltan = [];
      for (const id of ids) {
        const pr = porId[id].precios[t];
        if (pr) total += pr.precio * lista[id];
        else faltan.push(porId[id].nombre);
      }
      return { tienda: t, total: redondear(total), disponibles: ids.length - faltan.length, faltan, completa: faltan.length === 0 };
    });
    filas.sort((a, b) => (b.completa - a.completa) || (b.disponibles - a.disponibles) || (a.total - b.total));
    return filas;
  }

  /** Mejor reparto de la lista entre como mucho maxTiendas tiendas (búsqueda exacta). */
  function repartoOptimo(productos, lista, tiendas, maxTiendas) {
    const porId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const ids = Object.keys(lista).filter((id) => lista[id] > 0 && porId[id]);
    if (!ids.length) return null;
    let mejor = null;
    for (const combo of combinaciones(tiendas, Math.min(maxTiendas, tiendas.length))) {
      let total = 0;
      const lineas = [];
      let cubre = true;
      for (const id of ids) {
        let elegido = null;
        for (const t of combo) {
          const pr = porId[id].precios[t];
          if (pr && (!elegido || pr.precio < elegido.pr.precio)) elegido = { t, pr };
        }
        if (!elegido) { cubre = false; break; }
        total += elegido.pr.precio * lista[id];
        lineas.push({ id, nombre: porId[id].nombre, emoji: porId[id].emoji, ref: porId[id].ref_txt, cantidad: lista[id], tienda: elegido.t, precio: elegido.pr.precio, subtotal: redondear(elegido.pr.precio * lista[id]), detalle: elegido.pr });
      }
      if (!cubre) continue;
      total = redondear(total);
      const usadas = [...new Set(lineas.map((l) => l.tienda))].sort();
      if (!mejor || total < mejor.total - 1e-9 || (Math.abs(total - mejor.total) < 1e-9 && usadas.length < mejor.tiendas.length)) {
        mejor = { total, tiendas: usadas, lineas };
      }
    }
    return mejor;
  }

  /** Todas las combinaciones de 1..k elementos. */
  function combinaciones(arr, k) {
    const out = [];
    const rec = (inicio, actual) => {
      if (actual.length) out.push(actual.slice());
      if (actual.length === k) return;
      for (let i = inicio; i < arr.length; i++) { actual.push(arr[i]); rec(i + 1, actual); actual.pop(); }
    };
    rec(0, []);
    return out;
  }

  function redondear(x) { return Math.round(x * 100) / 100; }

  function euros(x) {
    return x.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  }

  function haceCuanto(iso, ahora = new Date()) {
    const min = Math.round((ahora - new Date(iso)) / 60000);
    if (min < 1) return "ahora mismo";
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ayer" : `hace ${d} días`;
  }

  function normalizar(t) { return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }

  const api = { compararCesta, repartoOptimo, combinaciones, redondear, euros, haceCuanto, normalizar };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CestaLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
