// Tablas para "PDF a Word". Un PDF no guarda tablas: guarda líneas dibujadas y textos sueltos en
// posiciones. Acá se reconstruyen las tablas con bordes, que son las de casi todos los documentos
// administrativos: se juntan las líneas horizontales y verticales de la página, se arma la grilla
// de celdas (con celdas combinadas) y cada texto va a la celda donde cae.
// Las tablas sin bordes no se tocan: quedan como texto, igual que antes.

const TOL = 1.6; // puntos: dos líneas a menos de esto se consideran la misma

// ---------------------------------------------------------------- líneas de la página
/**
 * Las líneas rectas (horizontales y verticales) que dibuja la página, y los rectángulos rellenos
 * (fondos de celda). Las coordenadas quedan relativas a la esquina de la página (ox, oy).
 */
export function lineasDePagina(mupdf, pagina, ox = 0, oy = 0) {
  const h = [], v = [], fondos = [];
  const tr = (m, x, y) => [x * m[0] + y * m[2] + m[4] - ox, x * m[1] + y * m[3] + m[5] - oy];
  const recta = (a, b) => {
    const [x0, y0] = a, [x1, y1] = b;
    if (Math.abs(y1 - y0) <= TOL && Math.abs(x1 - x0) > 4) h.push({ y: (y0 + y1) / 2, a: Math.min(x0, x1), b: Math.max(x0, x1) });
    else if (Math.abs(x1 - x0) <= TOL && Math.abs(y1 - y0) > 4) v.push({ x: (x0 + x1) / 2, a: Math.min(y0, y1), b: Math.max(y0, y1) });
  };
  // recorre un trazo y devuelve sus segmentos rectos y si es un rectángulo cerrado
  const segmentos = (path, m) => {
    const segs = [], pts = [];
    let ini = null, ant = null, curvas = false;
    path.walk({
      moveTo(x, y) { ini = ant = tr(m, x, y); pts.push(ant); },
      lineTo(x, y) { const p = tr(m, x, y); if (ant) segs.push([ant, p]); ant = p; pts.push(p); },
      curveTo(_a, _b, _c, _d, x, y) { ant = tr(m, x, y); curvas = true; },
      closePath() { if (ant && ini && (ant[0] !== ini[0] || ant[1] !== ini[1])) segs.push([ant, ini]); ant = ini; },
    });
    return { segs, pts, curvas };
  };
  const caja = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const dev = new mupdf.Device({
    strokePath(path, _s, m) {
      for (const [a, b] of segmentos(path, m).segs) recta(a, b);
    },
    fillPath(path, _eo, m, _cs, color) {
      const { segs, pts, curvas } = segmentos(path, m);
      if (curvas || pts.length < 3) return;
      // solo rectángulos alineados (no dibujos)
      if (!segs.every(([a, b]) => Math.abs(a[0] - b[0]) <= TOL || Math.abs(a[1] - b[1]) <= TOL)) return;
      const [x0, y0, x1, y1] = caja(pts);
      const w = x1 - x0, hh = y1 - y0;
      if (hh <= 3 && w > 4) h.push({ y: (y0 + y1) / 2, a: x0, b: x1 });       // línea dibujada como rectángulo finito
      else if (w <= 3 && hh > 4) v.push({ x: (x0 + x1) / 2, a: y0, b: y1 });
      else if (w > 6 && hh > 6) fondos.push({ x0, y0, x1, y1, color: aHex(color) });
    },
  });
  // solo el contenido de la página: los bordes de los campos de formulario o de las notas no son tablas
  try { pagina.runPageContents(dev, mupdf.Matrix.identity); } finally { dev.close(); }
  return { h: unir(h), v: unir(v), fondos };
}

function aHex(c) {
  if (!c || !c.length) return "000000";
  const rgb = c.length === 1 ? [c[0], c[0], c[0]] : c.length === 4
    ? [(1 - c[0]) * (1 - c[3]), (1 - c[1]) * (1 - c[3]), (1 - c[2]) * (1 - c[3])] : c;
  return rgb.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// junta segmentos de la misma línea que se tocan o casi (una línea dibujada en pedazos)
function unir(segs) {
  const clave = segs[0] && "y" in segs[0] ? "y" : "x";
  const orden = [...segs].sort((p, q) => p[clave] - q[clave] || p.a - q.a);
  const r = [];
  for (const s of orden) {
    const u = r[r.length - 1];
    if (u && Math.abs(u[clave] - s[clave]) <= TOL && s.a <= u.b + 2) { u.b = Math.max(u.b, s.b); u[clave] = (u[clave] + s[clave]) / 2; }
    else r.push({ ...s });
  }
  return r.filter((s) => s.b - s.a > 4);
}

// ---------------------------------------------------------------- grillas
// valores parecidos (a menos de TOL) se cuentan como uno
function agrupar(valores) {
  const ord = [...valores].sort((a, b) => a - b);
  const r = [];
  for (const v of ord) {
    if (r.length && v - r[r.length - 1].ultimo <= TOL * 1.5) { const g = r[r.length - 1]; g.suma += v; g.n++; g.ultimo = v; }
    else r.push({ suma: v, n: 1, ultimo: v });
  }
  return r.map((g) => g.suma / g.n);
}

const cubre = (s, desde, hasta) => s.a <= desde + 2.5 && s.b >= hasta - 2.5;

/**
 * Busca tablas con bordes: grupos de líneas horizontales y verticales que se cruzan formando una
 * grilla de al menos 2×2 celdas (o 1 fila con 3 columnas, o 1 columna con 3 filas). Un recuadro
 * suelto alrededor de un texto no es una tabla.
 */
export function buscarTablas({ h, v, fondos = [] }) {
  if (h.length < 2 || v.length < 2) return [];
  // componentes conexas: líneas que se tocan
  const todas = [...h.map((s) => ({ ...s, t: "h" })), ...v.map((s) => ({ ...s, t: "v" }))];
  const padre = todas.map((_, i) => i);
  const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  const tocan = (p, q) => {
    if (p.t === q.t) return false;
    const [hh, vv] = p.t === "h" ? [p, q] : [q, p];
    return vv.x >= hh.a - 3 && vv.x <= hh.b + 3 && hh.y >= vv.a - 3 && hh.y <= vv.b + 3;
  };
  for (let i = 0; i < todas.length; i++) for (let j = i + 1; j < todas.length; j++) if (tocan(todas[i], todas[j])) padre[raiz(i)] = raiz(j);
  const grupos = new Map();
  todas.forEach((s, i) => { const k = raiz(i); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(s); });

  const tablas = [];
  for (const g of grupos.values()) {
    const hs = g.filter((s) => s.t === "h"), vs = g.filter((s) => s.t === "v");
    if (hs.length < 2 || vs.length < 2) continue;
    const ys = agrupar(hs.map((s) => s.y)), xs = agrupar(vs.map((s) => s.x));
    const filas = ys.length - 1, cols = xs.length - 1;
    if (filas < 1 || cols < 1 || filas * cols < 3) continue;
    // ¿hay borde entre la columna c y c+1 en la fila r? ¿y entre la fila r y r+1 en la columna c?
    const bordeV = (c, r) => vs.some((s) => Math.abs(s.x - xs[c]) <= TOL * 1.5 && cubre(s, ys[r], ys[r + 1]));
    const bordeH = (r, c) => hs.some((s) => Math.abs(s.y - ys[r]) <= TOL * 1.5 && cubre(s, xs[c], xs[c + 1]));
    // celdas: arranca una celda donde hay borde a la izquierda; se extiende mientras no haya borde
    const celdas = [];
    for (let r = 0; r < filas; r++) {
      const fila = [];
      let c = 0;
      while (c < cols) {
        let span = 1;
        while (c + span < cols && !bordeV(c + span, r)) span++;
        // combinada hacia arriba: no hay borde entre esta fila y la de arriba en esa columna
        const continua = r > 0 && !bordeH(r, c);
        fila.push({ c, span, continua, r });
        c += span;
      }
      celdas.push(fila);
    }
    // una "tabla" de una sola celda real (todo combinado) es un recuadro, no una tabla
    const reales = celdas.flat().filter((x) => !x.continua).length;
    if (reales < 3) continue;
    const t = { x0: xs[0], y0: ys[0], x1: xs[xs.length - 1], y1: ys[ys.length - 1], xs, ys, celdas };
    // fondo de cada celda: un rectángulo relleno que la cubre casi entera (y no es blanco)
    for (const fila of celdas) for (const cel of fila) {
      const x0 = xs[cel.c], x1 = xs[cel.c + cel.span], y0 = ys[cel.r], y1 = ys[cel.r + 1];
      // (un rectángulo que tapa la tabla entera es el fondo de la página o de un recuadro, no de una celda)
      const toda = (q) => q.x0 <= t.x0 + 3 && q.x1 >= t.x1 - 3 && q.y0 <= t.y0 + 3 && q.y1 >= t.y1 - 3;
      const f = fondos.find((q) => q.color !== "FFFFFF" && !toda(q) && q.x0 <= x0 + 3 && q.x1 >= x1 - 3 && q.y0 <= y0 + 3 && q.y1 >= y1 - 3);
      if (f) cel.fondo = f.color;
    }
    tablas.push(t);
  }
  return tablas.sort((a, b) => a.y0 - b.y0);
}

// ---------------------------------------------------------------- textos a las celdas
/**
 * Mete los renglones de texto en las celdas de las tablas. Las corridas que caen dentro de una
 * tabla salen de su bloque de texto y van a su celda; los bloques que quedan vacíos se quitan.
 * Cada corrida trae `xs` (la posición de cada letra) para poder cortarla si cruza un borde.
 */
export function llenarTablas(bloques, tablas) {
  if (!tablas.length) return bloques;
  const enTabla = (x, y) => tablas.find((t) => x > t.x0 && x < t.x1 && y > t.y0 && y < t.y1);
  const celdaDe = (t, x, y) => {
    let r = 0; while (r < t.ys.length - 2 && y > t.ys[r + 1]) r++;
    const fila = t.celdas[r];
    let cel = fila.find((k) => x >= t.xs[k.c] && x <= t.xs[k.c + k.span]) || fila[fila.length - 1];
    // si es la continuación de una combinada, el texto va a la celda donde empezó
    for (let rr = r; cel.continua && rr > 0; rr--) cel = t.celdas[rr - 1].find((k) => k.c === cel.c) || cel;
    return cel;
  };
  for (const t of tablas) for (const fila of t.celdas) for (const cel of fila) cel.lineas = [];

  const salida = [];
  for (const b of bloques) {
    if (b.tipo !== "t") { salida.push(b); continue; }
    const quedan = [];
    for (const l of b.lineas) {
      const cy = (l.y0 + l.y1) / 2;
      const fuera = [];
      const porCelda = new Map();
      for (const c of l.corridas) {
        // cortar la corrida donde cruza un borde de celda
        const pedazos = cortar(c, (x) => { const t = enTabla(x, cy); return t ? celdaDe(t, x, cy) : null; });
        for (const p of pedazos) {
          if (!p.celda) { fuera.push(p.corrida); continue; }
          if (!porCelda.has(p.celda)) porCelda.set(p.celda, []);
          porCelda.get(p.celda).push(p.corrida);
        }
      }
      for (const [cel, cs] of porCelda) {
        const x0 = Math.min(...cs.map((c) => c.x0)), x1 = Math.max(...cs.map((c) => c.x1));
        cel.lineas.push({ x0, y0: l.y0, x1, y1: l.y1, corridas: cs });
      }
      if (fuera.length && fuera.some((c) => c.t.trim())) quedan.push({ ...l, corridas: fuera });
    }
    if (quedan.length) salida.push({ ...b, lineas: quedan });
  }
  for (const t of tablas) {
    for (const fila of t.celdas) for (const cel of fila) cel.lineas.sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
    salida.push({ tipo: "tabla", x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, xs: t.xs, ys: t.ys, celdas: t.celdas });
  }
  return salida;
}

// corta una corrida según en qué celda cae cada letra
function cortar(c, donde) {
  const xs = c.xs;
  if (!xs || xs.length !== [...c.t].length) {
    return [{ celda: donde((c.x0 + c.x1) / 2), corrida: sinXs(c) }];
  }
  const letras = [...c.t];
  const r = [];
  // dónde termina cada letra: donde empieza la siguiente (o el final de la corrida)
  const fin = (k) => (k + 1 < xs.length ? xs[k + 1] : c.x1);
  letras.forEach((ch, k) => {
    const x = (xs[k] + fin(k)) / 2;
    const cel = ch.trim() ? donde(x) : (r.length ? r[r.length - 1].celda : donde(x));
    const u = r[r.length - 1];
    if (u && u.celda === cel) { u.corrida.t += ch; u.corrida.x1 = Math.max(u.corrida.x1, fin(k)); }
    else r.push({ celda: cel, corrida: { ...sinXs(c), t: ch, x0: xs[k], x1: fin(k) } });
  });
  return r;
}

function sinXs(c) {
  const { xs: _xs, ...resto } = c;
  return resto;
}
