/* Cesta Clara — interfaz. Datos: data/precios.json (lo regenera a diario GitHub Actions). */
(function () {
  "use strict";
  const L = window.CestaLogic;
  const $vista = document.getElementById("vista");
  const CLAVE = "cesta-clara:v1";
  const DOMINIOS_OK = ["https://tienda.mercadona.es/", "https://www.dia.es/"];
  const LISTA_EJEMPLO = { "leche-entera": 2, "aceite-oliva-ve": 1, "huevos": 1, "pan-molde": 1, "pechuga-pollo": 1, "platano": 1, "cafe-molido": 1, "tomate-frito": 2 };

  const estado = {
    datos: null, hist: {}, cargando: false, error: null, ultimaCarga: 0,
    tab: tabInicial(), q: "", cat: "Todo", maxTiendas: 2,
    lista: {}, ejemplo: false,
  };

  // ---------- persistencia (solo conveniencia local) ----------
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (g && g.lista) { estado.lista = g.lista; estado.ejemplo = !!g.ejemplo; }
    else { estado.lista = { ...LISTA_EJEMPLO }; estado.ejemplo = true; }
  } catch { estado.lista = { ...LISTA_EJEMPLO }; estado.ejemplo = true; }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify({ lista: estado.lista, ejemplo: estado.ejemplo })); } catch { /* sin almacenamiento */ }
  }

  function tabInicial() {
    const h = (location.hash || "").slice(1);
    return ["buscar", "lista", "comparar"].includes(h) ? h : "buscar";
  }

  // ---------- datos ----------
  async function cargar(forzar) {
    if (estado.cargando) return;
    estado.cargando = true; render();
    try {
      const opts = { cache: forzar ? "reload" : "no-cache" };
      const [d, h] = await Promise.all([
        fetch("data/precios.json", opts).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
        fetch("data/historial.json", opts).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
      ]);
      estado.datos = d; estado.hist = h; estado.error = null; estado.ultimaCarga = Date.now();
      // quitar de la lista productos que ya no existan en el catálogo
      const ids = new Set(d.productos.map((p) => p.id));
      for (const id of Object.keys(estado.lista)) if (!ids.has(id)) delete estado.lista[id];
    } catch (e) {
      estado.error = "No se pudieron cargar los precios. Revisa tu conexión y toca la etiqueta para reintentar.";
    } finally {
      estado.cargando = false; render();
    }
  }
  // Al volver a la app, si hace más de 1 h que no se cargan precios, se recargan solos.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - estado.ultimaCarga > 3600e3) cargar(false);
  });

  // ---------- utilidades ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const urlSegura = (u) => (typeof u === "string" && DOMINIOS_OK.some((d) => u.startsWith(d)) ? u : null);
  const tiendas = () => Object.keys(estado.datos?.tiendas || {});
  const productos = () => estado.datos?.productos || [];
  const porId = (id) => productos().find((p) => p.id === id);
  const nLista = () => Object.values(estado.lista).reduce((a, b) => a + b, 0);
  function masBarato(p) {
    let m = null;
    for (const [t, v] of Object.entries(p.precios)) if (!m || v.precio < m.v.precio) m = { t, v };
    return m;
  }
  function toast(msg) {
    document.querySelector(".toast")?.remove();
    const el = document.createElement("div");
    el.className = "toast"; el.setAttribute("role", "status"); el.textContent = msg;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1800);
  }
  function cambiarCantidad(id, delta) {
    const n = Math.max(0, (estado.lista[id] || 0) + delta);
    if (n) estado.lista[id] = n; else delete estado.lista[id];
    estado.ejemplo = false; guardar(); render();
  }

  // ---------- piezas visuales ----------
  const CORONA = `<svg class="corona" viewBox="0 0 100 70" aria-hidden="true"><path class="garabato" d="M8 58 L4 14 L30 38 L50 6 L68 36 L94 10 L90 58 Z M10 64 Q50 56 90 63"/></svg>`;
  const ESTRELLA = (estilo) => `<svg class="estrella" style="${estilo}" viewBox="0 0 60 60" aria-hidden="true"><path class="garabato" d="M30 4 L37 23 L57 23 L41 35 L47 55 L30 43 L13 55 L19 35 L3 23 L23 23 Z"/></svg>`;
  const SUBRAYA = `<svg class="subraya" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true"><path class="garabato" d="M2 8 Q30 2 60 6 T118 4 M14 11 Q60 6 100 9"/></svg>`;

  function sello() {
    const d = estado.datos;
    const cuando = estado.cargando ? "cargando…" : d ? L.haceCuanto(d.actualizado) : "sin datos";
    return `<button class="pegatina sello-act ${estado.cargando ? "cargando" : ""}" data-accion="recargar" aria-label="Actualizar precios">
      <small>Precios reales</small><span class="titulo">Actualizado</span><span class="cuando">${esc(cuando)}</span>
      <div class="codigo-barras"></div><small style="margin-top:4px">${esc(tiendas().join(" · ") || "—")}</small></button>`;
  }

  function portada(l1, l2, nota, mediana) {
    return `<header class="cover">
      <div class="cover-top">
        <p class="micro">Precios<br>reales<br>cada día</p>
        <p class="micro centro">Compara · Ahorra</p>
        <p class="micro der">Misma<br>compra,<br>menos<br>gasto</p>
      </div>
      <div class="titular"><h1 class="mega ${mediana ? "mediana" : ""}"><span>${l1}</span><span class="linea2">${l2}</span></h1>${CORONA}</div>
      <div class="cover-pie ${mediana ? "" : "solapa"}">
        <p class="rotulador">${nota}${SUBRAYA}</p>
        ${mediana ? "" : sello()}
      </div>
    </header>`;
  }

  function chispa(id) {
    const series = estado.hist?.[id];
    if (!series) return "";
    const pts = Object.values(series).flat();
    const fechas = [...new Set(pts.map((x) => x[0]))].sort();
    if (fechas.length < 2) return "";
    const vals = pts.map((x) => x[1]);
    const min = Math.min(...vals), max = Math.max(...vals), rango = max - min || 1;
    const W = 300, H = 26;
    const lineas = Object.entries(series).map(([t, s], i) => {
      const d = s.map(([f, v]) => `${(fechas.indexOf(f) / (fechas.length - 1)) * W},${H - 3 - ((v - min) / rango) * (H - 6)}`).join(" ");
      return `<polyline points="${d}" fill="none" stroke="${i ? "#8a978d" : "#163f2c"}" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    }).join("");
    return `<svg class="chispa" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolución del precio">${lineas}</svg>`;
  }

  function tarjeta(p) {
    const filas = Object.entries(p.precios).sort((a, b) => a[1].precio - b[1].precio);
    const gana = filas[0];
    const empate = filas.length > 1 && Math.abs(filas[0][1].precio - filas[1][1].precio) < 0.005;
    const dif = filas.length > 1 ? filas[filas.length - 1][1].precio - gana[1].precio : 0;
    const cant = estado.lista[p.id] || 0;
    const control = cant
      ? `<div class="stepper" role="group" aria-label="Cantidad de ${esc(p.nombre)}"><button data-menos="${p.id}" aria-label="Quitar uno">−</button><output>${cant}</output><button data-mas="${p.id}" aria-label="Añadir otro">+</button></div>`
      : `<button class="btn-add" data-mas="${p.id}" aria-label="Añadir ${esc(p.nombre)} a la lista">+</button>`;
    return `<article class="prod">
      <div class="prod-head"><div><h3>${esc(p.nombre)}</h3><p class="ref">Precio por ${esc(p.ref_txt)}</p></div>${control}</div>
      <ul class="tiendas">${filas.map(([t, v], i) => `
        <li class="${i === 0 && !empate ? "gana" : ""}"><span class="t">${esc(t)}${v.oferta ? '<span class="tag-oferta">OFERTA</span>' : ""}</span>
        <span class="pn" title="${esc(v.producto)}">${esc(v.producto)}</span><b>${L.euros(v.precio)}</b></li>`).join("")}
      </ul>
      ${empate ? "" : dif >= 0.01 ? `<p class="nota-gana">${esc(gana[0])} te ahorra ${L.euros(dif)}</p>` : ""}
      ${chispa(p.id)}
    </article>`;
  }

  // ---------- vistas ----------
  function vistaBuscar() {
    const cats = ["Todo", ...new Set(productos().map((p) => p.categoria))];
    const q = L.normalizar(estado.q.trim());
    const vis = productos().filter((p) =>
      (estado.cat === "Todo" || p.categoria === estado.cat) &&
      (!q || L.normalizar(p.nombre + " " + Object.values(p.precios).map((v) => v.producto).join(" ")).includes(q)));
    return `${portada("Cesta", "Clara", "mismo carro,<br>menos gasto")}
      <div class="buscador"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/></svg>
        <input id="q" type="search" inputmode="search" autocomplete="off" placeholder="Busca leche, aceite, huevos…" value="${esc(estado.q)}" aria-label="Buscar producto"></div>
      <div class="chips" role="group" aria-label="Categorías">${cats.map((c) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === estado.cat}">${esc(c)}</button>`).join("")}</div>
      <div class="seccion-titulo"><h2>${estado.cat === "Todo" ? "Básicos" : esc(estado.cat)}</h2><span class="micro">${vis.length} productos</span></div>
      <div class="lista-prod">${vis.length ? vis.map(tarjeta).join("") : `<p class="rotulador" style="transform:none">Nada con “${esc(estado.q)}”. Prueba otra palabra.</p>`}</div>
      ${pie()}`;
  }

  function vistaLista() {
    const ids = Object.keys(estado.lista).filter(porId);
    const cuerpo = ids.length ? `
      ${estado.ejemplo ? `<p class="rotulador" style="transform:rotate(-2deg);margin-top:18px;font-size:18px">↓ lista de ejemplo, ¡cámbiala a tu gusto!</p>` : ""}
      <div>${ids.map((id) => {
        const p = porId(id), m = masBarato(p), c = estado.lista[id];
        return `<div class="fila-lista"><div><h3>${esc(p.nombre)}</h3>
          <p class="desde">${esc(p.ref_txt)} · desde <b>${L.euros(m.v.precio)}</b> en ${esc(m.t)}</p></div>
          <div class="stepper claro" role="group" aria-label="Cantidad de ${esc(p.nombre)}"><button data-menos="${id}" aria-label="Quitar uno">−</button><output>${c}</output><button data-mas="${id}" aria-label="Añadir otro">+</button></div></div>`;
      }).join("")}</div>
      <div class="acciones"><button class="btn mostaza" data-ir="comparar">Ver dónde ahorro</button><button class="btn fantasma" data-ir="buscar">Añadir más</button><button class="btn fantasma" data-accion="vaciar">Vaciar</button></div>`
      : `<div class="vacio">${ESTRELLA("position:static")}<p class="rotulador">tu lista está vacía</p><button class="btn" data-ir="buscar">Buscar productos</button></div>`;
    return `${portada("Mi", "Lista", `${nLista()} ${nLista() === 1 ? "cosa" : "cosas"}<br>que comprar`, true)}${cuerpo}${pie()}`;
  }

  function vistaComparar() {
    const ids = Object.keys(estado.lista).filter(porId);
    if (!ids.length) return `${portada("A", "Ahorrar", "primero,<br>haz tu lista", true)}<div class="vacio"><button class="btn" data-ir="buscar">Añadir productos</button></div>${pie()}`;
    const ts = tiendas();
    const comp = L.compararCesta(productos(), estado.lista, ts);
    const completas = comp.filter((c) => c.completa);
    const opt = L.repartoOptimo(productos(), estado.lista, ts, estado.maxTiendas);
    const mejorUna = completas[0], peorUna = completas[completas.length - 1];
    const ahorro = opt && peorUna ? L.redondear(peorUna.total - opt.total) : 0;
    const maxTotal = Math.max(...comp.map((c) => c.total), 1);

    const ranking = comp.map((c, i) => `<div class="rank ${i === 0 && c.completa ? "primero" : ""}">
        <span class="t">${esc(c.tienda)}</span><span class="total">${L.euros(c.total)}</span>
        <span class="barra"><i style="width:${(c.total / maxTotal) * 100}%"></i></span>
        ${c.completa ? "" : `<span class="falta">Falta: ${esc(c.faltan.join(", "))}</span>`}</div>`).join("");

    const grupos = opt ? opt.tiendas.map((t) => {
      const ls = opt.lineas.filter((l) => l.tienda === t);
      const sub = L.redondear(ls.reduce((a, l) => a + l.subtotal, 0));
      return `<section class="grupo-tienda"><header><h3>${esc(t)}</h3><b>${L.euros(sub)}</b></header><ul>${ls.map((l) => {
        const u = urlSegura(l.detalle.url);
        return `<li><span class="cant">${l.cantidad}×</span><span class="nom">${esc(l.nombre)} <small>${esc(l.detalle.producto)} · ${esc(l.ref)}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">ver ↗</a>` : ""}</small></span><span class="sub">${L.euros(l.subtotal)}</span></li>`;
      }).join("")}</ul></section>`;
    }).join("") : `<p class="aviso">Con ese límite de tiendas no se consigue toda la lista.</p>`;

    const seg = ts.map((_, i) => i + 1).map((k) => `<button data-max="${k}" aria-pressed="${k === estado.maxTiendas}">${k} ${k === 1 ? "tienda" : "tiendas"}</button>`).join("");

    return `${portada("Total", L.euros(opt ? opt.total : 0).replace(/\s€/, "€"), "con el mejor<br>reparto", true)}
      <div class="ahorro">
        <div><p class="micro">Mejor opción</p><p style="margin:4px 0 0;font-weight:700;font-size:17px">${opt ? esc(opt.tiendas.join(" + ")) : "—"}</p>
          <p style="margin:2px 0 0;font-size:13px;opacity:.8">${ids.length} productos · ${nLista()} unidades</p></div>
        ${ahorro >= 0.01 ? `<div class="pegatina mostaza"><small>Te ahorras</small><span class="grande">${L.euros(ahorro)}</span><small>vs. ${esc(peorUna.tienda)}</small></div>` : ""}
      </div>
      <div class="seccion-titulo"><h2>Tu cesta en cada súper</h2></div>
      <div class="ranking">${ranking}</div>
      <div class="seccion-titulo"><h2>Reparto óptimo</h2></div>
      <div class="segmento" role="group" aria-label="Máximo de tiendas">${seg}</div>
      ${opt && mejorUna && opt.total < mejorUna.total - 0.005 ? `<p class="rotulador" style="transform:rotate(-2deg);margin-top:14px;font-size:18px">combinar tiendas te ahorra ${L.euros(L.redondear(mejorUna.total - opt.total))} extra</p>` : ""}
      ${grupos}
      <div class="acciones"><button class="btn" data-accion="copiar">Copiar lista por tienda</button></div>
      ${pie()}`;
  }

  function pie() {
    const d = estado.datos;
    const viejas = d ? Object.entries(d.tiendas)
      .filter(([, v]) => v.ok === false || !v.actualizado || Date.now() - new Date(v.actualizado) > 36 * 3600e3)
      .map(([t, v]) => `${t} (${v.actualizado ? L.haceCuanto(v.actualizado) : "sin fecha"})`) : [];
    return `${estado.error ? `<p class="aviso" style="opacity:1;color:#f0b9a5">${esc(estado.error)}</p>` : ""}
      ${viejas.length ? `<p class="aviso" style="opacity:1;color:#f0b9a5">Precios sin actualizar: ${esc(viejas.join(", "))}. Se muestran los últimos disponibles.</p>` : ""}
      <p class="aviso">Cada precio es la opción más barata de esa tienda para la cantidad indicada (p. ej. 1 L de leche), calculada con su precio por litro, kilo o unidad. Mercadona: almacén de Madrid. Dia: código postal 28041. Los precios pueden variar según tu zona.</p>
      <p class="micro lema">Cada céntimo cuenta</p>`;
  }

  // ---------- render ----------
  function render() {
    document.querySelectorAll(".tabbar button").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === estado.tab ? "page" : "false"));
    const n = nLista(), badge = document.getElementById("badge");
    badge.hidden = !n; badge.textContent = n;
    if (!estado.datos) {
      $vista.innerHTML = `${portada("Cesta", "Clara", "cargando<br>precios…")}${pie()}`;
      return;
    }
    const foco = document.activeElement?.id === "q" ? document.activeElement.selectionStart : null;
    $vista.innerHTML = estado.tab === "lista" ? vistaLista() : estado.tab === "comparar" ? vistaComparar() : vistaBuscar();
    if (foco !== null) { const q = document.getElementById("q"); q?.focus(); q?.setSelectionRange(foco, foco); }
  }

  function irA(tab) {
    estado.tab = tab;
    try { history.replaceState(null, "", "#" + tab); } catch { /* sin historial */ }
    render(); window.scrollTo({ top: 0 });
  }

  // ---------- eventos ----------
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) return irA(b.dataset.tab);
    if (b.dataset.ir) return irA(b.dataset.ir);
    if (b.dataset.cat) { estado.cat = b.dataset.cat; return render(); }
    if (b.dataset.max) { estado.maxTiendas = +b.dataset.max; return render(); }
    if (b.dataset.mas) { const nuevo = !estado.lista[b.dataset.mas]; cambiarCantidad(b.dataset.mas, 1); if (nuevo) toast("Añadido a tu lista"); return; }
    if (b.dataset.menos) return cambiarCantidad(b.dataset.menos, -1);
    const acc = b.dataset.accion;
    if (acc === "recargar") return cargar(true);
    if (acc === "vaciar") { estado.lista = {}; estado.ejemplo = false; guardar(); render(); return toast("Lista vaciada"); }
    if (acc === "copiar") {
      const opt = L.repartoOptimo(productos(), estado.lista, tiendas(), estado.maxTiendas);
      if (!opt) return;
      const txt = opt.tiendas.map((t) => `${t.toUpperCase()}\n` + opt.lineas.filter((l) => l.tienda === t).map((l) => `- ${l.cantidad} x ${l.nombre} (${l.detalle.producto})`).join("\n")).join("\n\n") + `\n\nTotal estimado: ${L.euros(opt.total)}`;
      try { await navigator.clipboard.writeText(txt); toast("Lista copiada"); }
      catch { toast("No se pudo copiar"); }
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "q") { estado.q = e.target.value; render(); }
  });
  window.addEventListener("hashchange", () => { const t = tabInicial(); if (t !== estado.tab) irA(t); });

  // ---------- PWA ----------
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => { /* entorno sin service worker */ });
  }

  render();
  cargar(false);
})();
