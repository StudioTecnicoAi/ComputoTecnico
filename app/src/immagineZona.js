// Immagine PNG di una zona del disegno, da mandare all'AI insieme ai dati di una nota: così vede cosa c'è
// (pannelli, finestre, tipo di copertura) mentre i numeri esatti arrivano dal modello. Solo nel browser
// (pannello Disegno del programma): usa un canvas, colori e sfondo come a schermo.
import { bbEnt, figuraSotto } from "./misureDisegno.js";

const SFONDO = "#0F1A2E";
const ROSSO = "#e0462a";

// zona da inquadrare per una nota: il riquadro con un margine del 25% per lato (contesto attorno);
// per un punto il locale che lo contiene, con margine, oppure un quadrato di circa 10 m
export function zonaDellaNota(m, f, n) {
  if (n.riquadro) {
    const [x0, y0, x1, y1] = n.riquadro;
    const mx = Math.max((x1 - x0) * 0.25, 0.5 / f), my = Math.max((y1 - y0) * 0.25, 0.5 / f);
    return [x0 - mx, y0 - my, x1 + mx, y1 + my];
  }
  const lato = 10 / f;
  const fig = figuraSotto(m, n.x, n.y);
  const bb = fig && bbEnt(fig);
  if (bb && bb[2] - bb[0] < lato * 4 && bb[3] - bb[1] < lato * 4) {
    const mx = Math.max((bb[2] - bb[0]) * 0.3, 1 / f), my = Math.max((bb[3] - bb[1]) * 0.3, 1 / f);
    return [Math.min(bb[0], n.x) - mx, Math.min(bb[1], n.y) - my, Math.max(bb[2], n.x) + mx, Math.max(bb[3], n.y) + my];
  }
  return [n.x - lato / 2, n.y - lato / 2, n.x + lato / 2, n.y + lato / 2];
}

// barra di scala con una lunghezza «tonda» (1, 2, 5, 10… m) pari a circa un quinto dell'immagine
function barraScala(ctx, W, H, s, f) {
  const metriImg = W / s * f;
  const base = Math.pow(10, Math.floor(Math.log10(metriImg / 5)));
  let L = base;
  for (const k of [2, 5, 10]) if (base * k <= metriImg / 4) L = base * k;
  const px = (L / f) * s;
  const x = 16, y = H - 18;
  ctx.fillStyle = "rgba(15,26,46,.85)";
  ctx.fillRect(x - 8, y - 22, px + 70, 32);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 6); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.font = "600 13px Arial, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillText((L >= 1 ? L : L.toFixed(2).replace(".", ",")) + " m", x + px + 8, y);
}

/**
 * m: modello del disegno; f: metri per unità; n: nota {num, x, y, riquadro?, h?}; lato: pixel del lato lungo.
 * Restituisce il PNG in base64 (senza «data:»), o null se non si può disegnare.
 */
export function immagineNota(m, f, n, { lato = 1100, evidenzia = [] } = {}) {
  if (typeof document === "undefined" || !m?.ents?.length) return null;
  const [x0, y0, x1, y1] = zonaDellaNota(m, f, n);
  const w = x1 - x0, h = y1 - y0;
  if (!(w > 0) || !(h > 0)) return null;
  const s = lato / Math.max(w, h);
  const W = Math.max(200, Math.round(w * s)), H = Math.max(200, Math.round(h * s));
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = SFONDO;
  ctx.fillRect(0, 0, W, H);
  const aS = (x, y) => [(x - x0) * s, (y1 - y) * s];
  const vis = m.layers.map((l) => !l.off);
  const colore = (e, p) => { const c = p?.c || e.c || m.layers[e.l]?.c || "#ffffff"; return c === "#000000" ? "#e8e8e8" : c; };
  const dentroZona = (b) => b && b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1;
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const testi = [];
  // prima i riempimenti, poi le linee, come a schermo
  for (const passo of ["pieno", "linea"]) {
    for (const e of m.ents) {
      if (!vis[e.l]) continue;
      const b = bbEnt(e);
      if (!dentroZona(b)) continue;
      if (passo === "linea" && e.tx?.length) testi.push(e);
      for (const p of e.p ?? []) {
        if ((passo === "pieno") !== !!p.f) continue;
        const v = p.v;
        if (v.length < 2) continue;
        ctx.beginPath();
        const [a, c] = aS(v[0], v[1]);
        ctx.moveTo(a, c);
        for (let i = 2; i < v.length; i += 2) { const [q, r] = aS(v[i], v[i + 1]); ctx.lineTo(q, r); }
        if (p.z) ctx.closePath();
        if (p.f) { ctx.fillStyle = colore(e, p); ctx.globalAlpha = e.ht === 2 ? 0.13 : 0.45; ctx.fill("evenodd"); ctx.globalAlpha = 1; }
        else { ctx.strokeStyle = colore(e, p); ctx.lineWidth = 1.2; ctx.stroke(); }
      }
    }
  }
  for (const e of testi) {
    for (const t of e.tx) {
      const px = (t.h ?? 0) * s;
      if (px < 6) continue;
      const [x, y] = aS(t.x, t.y);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(-(t.r ?? 0));
      ctx.fillStyle = t.c || colore(e);
      ctx.font = `${Math.min(px, 60)}px Arial, sans-serif`;
      ctx.textAlign = t.al === 1 ? "center" : t.al === 2 ? "right" : "left";
      const righe = String(t.s ?? "").split("\n");
      const off = t.va === "t" ? px : t.va === "m" ? px / 2 - ((righe.length - 1) * px * 1.3) / 2 : -((righe.length - 1) * px * 1.3);
      righe.forEach((rg, i) => ctx.fillText(rg, 0, off + i * px * 1.3));
      ctx.restore();
    }
  }
  // elementi indicati dalla nota (nota su una selezione) in giallo
  if (evidenzia.length) {
    const s2 = new Set(evidenzia.map(String));
    ctx.strokeStyle = "#ffd400"; ctx.lineWidth = 3;
    for (const e of m.ents) {
      if (!s2.has(String(e.h))) continue;
      for (const p of e.p ?? []) {
        ctx.beginPath();
        p.v.forEach((_, i) => { if (i % 2) return; const [q, r] = aS(p.v[i], p.v[i + 1]); i ? ctx.lineTo(q, r) : ctx.moveTo(q, r); });
        if (p.z) ctx.closePath();
        ctx.stroke();
      }
    }
  }
  // la nota: riquadro rosso tratteggiato (dentro = cosa chiede l'utente, fuori = contesto) o segnaposto
  ctx.save();
  if (n.riquadro) {
    const [a1, b1] = aS(n.riquadro[0], n.riquadro[3]);
    const [a2, b2] = aS(n.riquadro[2], n.riquadro[1]);
    ctx.setLineDash([10, 6]); ctx.lineWidth = 3; ctx.strokeStyle = ROSSO;
    ctx.strokeRect(a1, b1, a2 - a1, b2 - b1);
  } else {
    const [X, Y] = aS(n.x, n.y);
    ctx.fillStyle = ROSSO;
    ctx.beginPath(); ctx.arc(X, Y - 16, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X - 6, Y - 7); ctx.lineTo(X, Y); ctx.lineTo(X + 6, Y - 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "700 12px Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(n.num), X, Y - 16);
  }
  ctx.restore();
  barraScala(ctx, W, H, s, f);
  return cv.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}
