// Rangos de páginas escritos por la persona: "1-3, 5", "8-", "-2" (se cuentan desde 1).

// "1-3, 5, 8-" → [0,1,2,4,7,...]
export function leerRangos(texto, total) {
  const out = [];
  for (const parte of String(texto).split(/[,;]+/)) {
    const p = parte.trim();
    if (!p) continue;
    const m = p.match(/^(\d*)\s*[-–]\s*(\d*)$/);
    if (m) {
      const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : total;
      if (a < 1 || a > total || b < a || (m[2] && b > total)) return null; // páginas que no existen: se avisa
      for (let k = a; k <= b; k++) out.push(k - 1);
    } else if (/^\d+$/.test(p)) {
      const k = +p;
      if (k < 1 || k > total) return null;
      out.push(k - 1);
    } else return null;
  }
  return out;
}
